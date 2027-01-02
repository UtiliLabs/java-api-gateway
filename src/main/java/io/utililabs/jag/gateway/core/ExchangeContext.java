package io.utililabs.jag.gateway.core;

import io.utililabs.jag.adapter.HttpChannels;
import io.utililabs.jag.adapter.HttpTarget;
import io.utililabs.jag.apicatalog.TradeAccess;
import io.utililabs.jag.shared.TransactionContext;
import io.utililabs.jag.transaction.DispatchLedger;
import java.time.Duration;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 거래 한 건이 점유하는 스냅샷·송신 연결·본문·기록 여유다. 원천 처리 스레드가 순서대로 소유한다.
 * 취소 타이머는 HC5 요청만 중단하고 자원 반환은 원천 처리의 종료 경계에 맡긴다.
 */
public final class ExchangeContext implements AutoCloseable {
    private static final Logger LOG = LoggerFactory.getLogger(ExchangeContext.class);
    private final CompletionGuard completion = new CompletionGuard();
    final DispatchLedger.Reservation reservation;
    private final long started;
    private final TransactionContext trace;
    final ExecutionPlan plan;
    final ExchangeDeadline deadline;
    DispatchLedger.Receipt receipt;
    private TradeAccess.Result authorization;
    final CompletionGuard dispatch = new CompletionGuard();
    final CompletionGuard responseEnd = new CompletionGuard();
    final CompletionGuard finalRecord = new CompletionGuard();
    DispatchLedger.Attempt attempt;
    DispatchLedger.Result settled;
    HttpChannels.Lease lease;
    HttpTarget.Response target;
    BoundedBodyStream request;
    TraceBody traceBody;
    TraceBody checkedResponse;
    BoundedBodyStream response;
    CollectedBody collected;
    Integer targetStatus;
    java.util.UUID responsePolicyVersion;
    int status;
    String error;
    DispatchLedger.State outcome;
    boolean confirming;
    boolean download;
    boolean consumed;
    long written;

    ExchangeContext(DispatchLedger.Reservation reservation, long started,
                    ExecutionPlan plan, DispatchLedger.Receipt receipt, TransactionContext trace) {
        this.reservation = reservation;
        this.started = started;
        this.plan = plan;
        this.receipt = receipt;
        this.trace = trace;
        long nanos = TimeUnit.MILLISECONDS.toNanos(plan == null ? 5000 : plan.trade().timeoutMillis());
        deadline = new ExchangeDeadline(Duration.ofNanos(Math.max(1L, nanos - (System.nanoTime() - started))));
    }

    /** 거래를 찾지 못한 거절 요청에서는 null이다. 승인된 버전의 참조만 노출한다. */
    public ExecutionPlan plan() {
        return plan;
    }

    /** 수신 필터의 판정만 연결한다. 인가 거절 시에도 확인한 주체가 있으면 기록한다. */
    public void authorize(TradeAccess.Result result) {
        if (authorization != null || attempt != null || settled != null) {
            throw new IllegalStateException("이미 판정한 거래입니다.");
        }
        authorization = result;
        if (result.clientId() != null) receipt = receipt.identify(result.clientId());
    }

    /** 인가가 끝난 요청의 검증된 속성만 추출 경계에 전달한다. */
    TradeAccess.Identity identity() { return authorization==null?null:authorization.identity(); }

    /** 확인이 불가능해진 권한은 대상 호출 전에 거절한다. */
    boolean permitted() {
        return authorization != null && authorization.decision() == TradeAccess.Decision.GRANTED
                && authorization.current().getAsBoolean();
    }

    /** 실행 로그에서만 쓰는 거래 문맥이다. 사용 뒤 원래 스레드의 MDC로 복원한다. */
    public TransactionContext.Scope attach() {
        return trace.attach();
    }

    /** 최초 수신부터 현재까지의 단조 경과다. 시스템 시각을 변경해도 음수가 되지 않는다. */
    long elapsed() {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
    }

    /** 요청·응답이 완료되지 않은 상태에서 발생한 예외도 모든 점유를 반환한다. */
    @Override
    public void close() {
        if (!completion.claim()) return;
        release(collected);
        release(checkedResponse);
        try {
            releaseTransport();
        } finally {
            release(reservation);
        }
    }

    /** 본문을 다 읽은 일반 응답은 호출자 쓰기와 기록 저장이 끝날 때까지 송신 풀을 점유하지 않는다. */
    void releaseTransport() {
        try {
            if (target != null && !consumed) target.cancel();
        } catch (RuntimeException failed) {
            LOG.warn("대상 요청 취소 실패 {}", failed.getClass().getSimpleName());
        } finally {
            release(target);
            target = null;
            release(traceBody);
            release(request);
            release(lease);
            lease = null;
        }
    }

    private static void release(AutoCloseable resource) {
        if (resource == null) return;
        try {
            resource.close();
        } catch (Exception failure) {
            LOG.warn("거래 자원 반환 오류 {}", failure.getClass().getSimpleName());
        }
    }
}

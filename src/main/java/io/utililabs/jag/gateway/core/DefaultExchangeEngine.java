package io.utililabs.jag.gateway.core;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpChannels;
import io.utililabs.jag.adapter.HttpTarget;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.gateway.Arrival;
import io.utililabs.jag.shared.TimeOrderedId;
import io.utililabs.jag.shared.TransactionContext;
import io.utililabs.jag.transaction.DispatchLedger;
import io.utililabs.jag.transaction.DispatchLedger.State;
import java.io.IOException;
import java.io.InputStream;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** 동기 거래의 접수·송신 확정·결과와 종료를 조립한다. 원천 프레임워크와 DB 연결에 의존하지 않는다. */
public final class DefaultExchangeEngine {
    private static final Logger LOG = LoggerFactory.getLogger(DefaultExchangeEngine.class);
    private final LocalNode node;
    private final String environment;
    private final DispatchLedger ledger;
    private final HttpChannels channels;
    private final BodyBudget budget;

    /** 노드 공통 실행 자원이다. 요청별 상태는 ExchangeContext에만 저장한다. */
    public DefaultExchangeEngine(LocalNode node, String environment, DispatchLedger ledger, HttpChannels channels,
                                 BodyBudget budget) {
        this.node = node;
        this.environment = environment;
        this.ledger = ledger;
        this.channels = channels;
        this.budget = budget;
    }

    /** 접수 가능량을 확보한 거래에만 내부 ID를 발급한다. 예약 실패는 접수 전 거절이다. */
    public ExchangeContext prepare(Arrival arrival, ConfigurationSnapshot snapshot, ExecutionPlan plan) {
        var reservation = ledger.reserve();
        if (reservation == null) return null;
        try {
            var issued = node.transactions().issue();
            var id = issued.transaction();
            var trace = TransactionContext.received(id, node.identity().name());
            var receipt = new DispatchLedger.Receipt(TimeOrderedId.next(), id, arrival.at(), arrival.method(),
                    environment, snapshot.release(), snapshot.generation(), plan == null ? null : route(snapshot, plan),
                    null, io.utililabs.jag.transaction.FlowId.start(null,null,issued.gid()), null);
            var context = new ExchangeContext(reservation, arrival.startedNanos(), plan, receipt, trace);
            // 접수 세대의 풀 수명만 확보한다. 인증 전에는 연결하지 않으며 전환 후에도 다른 풀을 빌리지 않는다.
            if (plan != null && plan.available())
                context.lease = channels.acquire(snapshot, plan.targetVersion(), plan.sender().key());
            return context;
        } catch (RuntimeException | Error failure) {
            reservation.close();
            throw failure;
        }
    }

    private static DispatchLedger.Route route(ConfigurationSnapshot snapshot, ExecutionPlan plan) {
        var trade = plan.trade();
        var api = snapshot.find(TradeDocument.TYPE, plan.code()).orElseThrow();
        var source = snapshot.find(AdapterDocument.TYPE, plan.source().adapter()).orElseThrow();
        var target = snapshot.find(AdapterDocument.TYPE, trade.target().adapter()).orElseThrow();
        return new DispatchLedger.Route(api.id(), api.version(), api.code(), trade.name(), trade.transfer().name(),
                source.id(), source.code(), plan.source().channel(), target.id(), target.code(), trade.target().channel(), target.version());
    }

    /** 미송신 거절도 건별 기록을 확인한 뒤에만 응답한다. */
    public StepResult reject(ExchangeContext context, int status, String code) {
        // 거절 이후에는 다른 필터가 같은 거래를 송신할 수 없다.
        context.dispatch.claim();
        context.outcome = State.REJECTED;
        context.error = code;
        context.status = status;
        return gatewayError(context);
    }

    /** 허가된 거래를 한 번만 보낸다. URL의 호스트는 선택한 서버에서만 가져온다. */
    public StepResult dispatch(ExchangeContext context, Arrival arrival, InputStream input,
                               Map<String, List<String>> headers, Function<URI, URI> destination) {
        if (!context.dispatch.claim()) throw new IllegalStateException("이미 송신을 처리한 거래입니다.");
        if (!context.permitted()) return reject(context, 503, "ACCESS_UNAVAILABLE");
        var plan = context.plan;
        if (!plan.available()) return reject(context, 503, "ADAPTER_STOPPED");
        if (context.lease == null) return reject(context, 503, "CHANNEL_REVISION_CHANGED");
        var sender = context.lease.target();
        var endpoint = sender.select(server -> server.enabled());
        if (endpoint == null) return reject(context, 503, "NO_TARGET");
        URI uri;
        try {
            uri = destination.apply(endpoint.base());
            if (input != null) context.request = new BoundedBodyStream(input, arrival.length(), plan.requestLimit(), context.deadline);
            var prepared=TraceBody.capture(context,headers,arrival.length(),budget);
            if (prepared!=null) {
                if (prepared.error()!=null) return reject(context,400,prepared.error());
                if (prepared.result()!=null) headers=prepared.result().headers();
            }
        } catch (BodyFailure failure) {
            return switch (failure.reason()) {
                case CAPACITY -> reject(context,503,"REQUEST_CAPACITY");
                case TOO_LARGE -> reject(context,413,"REQUEST_TOO_LARGE");
                case TIMEOUT,CANCELLED -> reject(context,408,"REQUEST_TIMEOUT");
                default -> reject(context,400,"REQUEST_BODY");
            };
        } catch (IOException failure) {
            return reject(context,400,"REQUEST_BODY");
        } catch (IllegalArgumentException invalid) {
            return reject(context, 400, "REQUEST_URI");
        }
        if (context.deadline.remainingNanos() == 0) return reject(context, 503, "ADMISSION_TIMEOUT");
        if (!context.reservation.admit()) return reject(context, 503, "JOURNAL_ADMISSION_FULL");
        var attempt = new DispatchLedger.Attempt(TimeOrderedId.next(), 1, endpoint.id(), Instant.now());
        try {
            context.confirming = true;
            ledger.confirm(context.receipt, attempt, context.deadline.remainingNanos());
            context.attempt = attempt;
            context.confirming = false;
        } catch (IOException unconfirmed) {
            return StepResult.reject(503);
        }
        if (context.deadline.remainingNanos() == 0) return failure(context, 503, State.FAILED, "NOT_SENT_TIMEOUT");
        try {
            context.target = sender.send(new HttpTarget.Request(endpoint, uri, arrival.method(), headers,
                    context.traceBody==null?context.request:context.traceBody.replay(),
                    context.traceBody==null?arrival.length():context.traceBody.bytes().length, context::permitted), context.deadline::remainingNanos);
            if (context.traceBody!=null) context.traceBody.close();
            return receive(context);
        } catch (HttpTarget.Withdrawn stopped) {
            return failure(context, 503, State.REJECTED, "NOT_SENT_ACCESS");
        } catch (HttpTarget.NotSent stopped) {
            return failure(context, stopped.timedOut() ? 504 : 502, State.FAILED,
                    stopped.timedOut() ? "NOT_SENT_TIMEOUT" : "NOT_SENT_CONNECT");
        } catch (IOException | RuntimeException failed) {
            if (failed instanceof BodyFailure body && body.reason() == BodyFailure.Reason.CAPACITY)
                return failure(context, 502, context.outcome, "RESPONSE_CAPACITY");
            if (failed instanceof BodyFailure body && body.reason() == BodyFailure.Reason.TOO_LARGE && context.target == null)
                return failure(context, 413, State.UNKNOWN, "REQUEST_TOO_LARGE");
            if (failed instanceof BodyFailure body && body.reason() == BodyFailure.Reason.TOO_LARGE)
                return failure(context, 502, context.outcome, "RESPONSE_TOO_LARGE");
            boolean timeout = failed instanceof SocketTimeoutException || context.deadline.remainingNanos() == 0;
            return failure(context, timeout ? 504 : 502, context.target == null ? State.UNKNOWN : context.outcome,
                    timeout ? "TARGET_TIMEOUT" : "TARGET_IO");
        }
    }

    private StepResult receive(ExchangeContext context) throws IOException {
        var target = context.target;
        context.targetStatus = target.status();
        context.status = context.targetStatus;
        context.outcome = context.status >= 400 ? State.FAILED : State.SUCCESS;
        var original=target.headers();
        var headers=original;
        var mapping=context.plan.responses().target(context.targetStatus);
        if (mapping!=null) {
            context.responsePolicyVersion=mapping.version();
            context.status=mapping.mapping().status();
            if (context.status>=400) context.error=mapping.mapping().internal();
        }
        context.response = new BoundedBodyStream(target.body(), target.length(), context.plan.trade().responseBytes(), context.deadline);
        var check=context.plan.responseCheck();
        var assignment=context.plan.responseAssignment();
        if (check!=null || assignment!=null) {
            // 대상의 실제 응답은 이미 도착했다. 검증·변경 실패 시에도 재송신하지 않는다.
            if (check!=null && check.inputs().needsBody() || assignment!=null && assignment.needsBody()) {
                if (TraceBody.encoded(headers)) return failure(context,502,State.FAILED,"VALIDATION_ENCODING");
                context.checkedResponse=TraceBody.read(context.response,target.length(),budget,true);
                context.consumed=true;
            }
            var prepared=TraceBody.prepare(context,headers,context.checkedResponse,false);
            if (prepared.error()!=null) return failure(context,502,State.FAILED,prepared.error());
            if (prepared.result()!=null) headers=prepared.result().headers();
        }
        StepResult replacement;
        try {
            headers=ResponseDelivery.headers(context,mapping,original,headers);
            replacement=ResponseDelivery.replacement(context,mapping,headers);
        } catch (IllegalArgumentException invalid) {
            return failure(context,502,State.FAILED,"RESPONSE_POLICY");
        }
        if (replacement!=null || context.checkedResponse!=null) {
            if (replacement==null) context.written=context.checkedResponse.bytes().length;
            context.releaseTransport();
            if (!settle(context,false)) return StepResult.reject(503);
            return replacement!=null?replacement:new StepResult(context.status,headers,context.checkedResponse::writeTo);
        }
        if (context.plan.streamingResponse()) {
            context.download = true;
            return new StepResult(context.status, headers, output -> {
                var bytes = new byte[BodyBudget.BLOCK];
                for (int count; (count = context.response.read(bytes)) != -1;) {
                    output.write(bytes, 0, count);
                    context.written += count;
                }
                context.consumed = true;
            });
        }
        context.collected = CollectedBody.read(context.response, budget, context.deadline);
        context.consumed = true;
        context.releaseTransport();
        if (!settle(context, false)) return StepResult.reject(503);
        return new StepResult(context.status, headers, context.collected::writeTo);
    }

    private StepResult failure(ExchangeContext context, int status, State state, String error) {
        context.releaseTransport();
        context.status = status;
        // 대상 변환이 끝나기 전에 실패하면 최종 오류에 적용된 정책만 기록한다.
        context.responsePolicyVersion = null;
        context.error = error;
        context.outcome = state;
        return gatewayError(context);
    }

    private StepResult gatewayError(ExchangeContext context) {
        context.responsePolicyVersion=null;
        var response=ResponseDelivery.gateway(context);
        return settle(context,false)?response:StepResult.reject(503);
    }

    private boolean settle(ExchangeContext context, boolean delivered) {
        if (!context.finalRecord.claim()) return false;
        var now = Instant.now();
        long received = context.request == null ? 0 : context.request.consumed();
        long sent = context.collected == null ? context.written : context.collected.size();
        var result = new DispatchLedger.Result(context.outcome, context.targetStatus, context.status, context.error,
                now, delivered ? now : null, delivered ? context.elapsed() : null, received, sent,context.responsePolicyVersion);
        try {
            // 처리 제한 시각이 지나도 이미 접수한 거래의 마감은 유한한 별도 시간 안에 보존한다.
            ledger.settle(context.receipt, context.attempt, result, TimeUnit.SECONDS.toNanos(5));
            context.settled = result;
            return true;
        } catch (IOException problem) {
            LOG.error("거래 최종 기록 미확인 tx={}", context.receipt.txId());
            return false;
        }
    }

    /** 다운로드는 실제 복사를 마친 뒤에만 결과를 기록한다. 이미 전송한 응답에 오류 본문을 덧붙이지 않는다. */
    public void complete(ExchangeContext context, boolean delivered) {
        if (!context.responseEnd.claim()) return;
        try {
            if (context.download) {
                context.releaseTransport();
                if (!delivered) {
                    context.outcome = State.PARTIAL;
                    context.error = "PARTIAL_DELIVERY";
                }
                settle(context, delivered);
            } else if (context.settled == null && !context.confirming) {
                // 필터 예외로 응답 작성까지 진입하지 못한 경우에도 접수 기록은 마감한다.
                // 이미 시도한 마감은 finalRecord가 막는다. 확인 중인 송신 의도는 기동 대조에 남긴다.
                if (context.attempt == null) reject(context, 500, "HANDLER_FAILED");
                else failure(context, 502, State.UNKNOWN, "HANDLER_FAILED");
            } else if (delivered && context.settled != null) {
                // 먼저 확정한 업무 결과와 실제 flush를 분리한다. 이미 보낸 응답을 실패로 다시 쓰지 않는다.
                var result = context.settled;
                if (context.collected != null) context.collected.close();
                if (context.checkedResponse!=null) context.checkedResponse.close();
                var completion = new DispatchLedger.Result(result.state(), result.targetStatus(), result.status(),
                        result.error(), result.completedAt(), Instant.now(), context.elapsed(),
                        result.requestBytes(), result.responseBytes(),result.responsePolicyVersion());
                try {
                    ledger.delivered(context.receipt, context.attempt, completion, TimeUnit.SECONDS.toNanos(5));
                } catch (IOException unavailable) {
                    LOG.error("응답 완료 기록 미확인 tx={}", context.receipt.txId());
                }
            }
        } finally {
            context.close();
        }
    }
}

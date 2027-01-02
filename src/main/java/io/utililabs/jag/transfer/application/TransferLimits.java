package io.utililabs.jag.transfer.application;

import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import io.utililabs.jag.transfer.manifest.TransferPackageCodec;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

/** 관리 노드 하나에서 업로드·파일 생성·복호화가 동일한 메모리 예산을 나눠 쓴다. */
public final class TransferLimits {
    private final ActiveConfiguration active;
    private final AtomicInteger running = new AtomicInteger();
    private static final ScopedValue<Limits> REQUEST = ScopedValue.newInstance();

    /** 이미 적용된 공통 코드만 사용한다. 요청 실행 중에는 같은 세대를 유지한다. */
    public TransferLimits(ActiveConfiguration active) {
        this.active = active;
    }

    record Limits(int items,int mib,int hours,int parallel) {
        void check(int bytes,int count) {
            if (bytes > mib*1024*1024 || count > items) {
                throw SafeFailure.invalid("file","참조 포함 "+items+"개, 파일 "+mib+"MiB까지 허용합니다.");
            }
        }
    }

    static Limits current() { return REQUEST.get(); }

    Limits read() {
        return active.current().previous(CodeBook.class).<Limits>map(book -> new Limits(setting(book,"MAX_ITEMS",TransferPackage.MAX_ITEMS),
                setting(book,"MAX_MIB",TransferPackageCodec.LIMIT/(1024*1024)),
                setting(book,"RETENTION_HOURS",24),setting(book,"PARALLEL",2))).orElseThrow(TransferLimits::invalid);
    }

    /** 본문을 읽기 전에 진입하고 실패·예외·취소 시에도 즉시 반납한다. 대기열은 만들지 않는다. */
    public <T> T execute(Supplier<T> task) {
        var limits = read();
        if (running.incrementAndGet() > limits.parallel()) {
            running.decrementAndGet();
            throw SafeFailure.limited();
        }
        try {
            return ScopedValue.where(REQUEST,limits).call(task::get);
        } finally {
            running.decrementAndGet();
        }
    }

    private static int setting(CodeBook book,String key,int max) {
        if (!book.codes("TRANSFER_POLICY").contains(key)) throw invalid();
        try {
            int n = Integer.parseInt(book.name("TRANSFER_POLICY",key));
            if (n >= 1 && n <= max) return n;
        } catch (NumberFormatException malformed) {
            throw invalid();
        }
        throw invalid();
    }

    private static SafeFailure invalid() {
        return SafeFailure.unavailable("TRANSFER.POLICY","설정 이관 제한 공통 코드를 확인하세요.");
    }
}

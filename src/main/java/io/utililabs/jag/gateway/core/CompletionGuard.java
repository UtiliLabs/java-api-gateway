package io.utililabs.jag.gateway.core;

import java.util.concurrent.atomic.AtomicBoolean;

/** 1회 실행 경계다. 예외·클라이언트 종료와 정상 종료가 겹쳐도 처음 들어온 처리만 실행한다. */
public final class CompletionGuard {
    private final AtomicBoolean claimed = new AtomicBoolean();

    /** 최초 종료 호출이면 true다. 실패 시에도 다시 실행하지 않는다. */
    public boolean claim() {
        return claimed.compareAndSet(false, true);
    }
}

package io.utililabs.jag.adapter.http;

import java.io.IOException;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** 업무 송신의 제한 시간을 한 스레드에서 감시한다. 예약 수는 설치한 업무 Connector 동시 연결 한도로 제한한다. */
public final class HttpDeadlineWatch implements AutoCloseable {
    private final ScheduledThreadPoolExecutor timer;
    private final Semaphore slots;

    /** 실행 중인 업무 연결을 초과해 감시 작업이 쌓이면 새 송신을 거절한다. */
    public HttpDeadlineWatch(int capacity) {
        if (capacity <= 0) throw new IllegalArgumentException("송신 감시 상한이 필요합니다.");
        slots = new Semaphore(capacity);
        timer = new ScheduledThreadPoolExecutor(1, Thread.ofPlatform().daemon().name("jag-http-deadline").factory());
        timer.setRemoveOnCancelPolicy(true);
        timer.setExecuteExistingDelayedTasksAfterShutdownPolicy(false);
    }

    /** 만료된 요청도 호출자가 소켓 반환을 완료할 때까지 한 자리를 점유한다. */
    Runnable arm(Runnable cancel, long nanos) throws IOException {
        if (!slots.tryAcquire()) throw new IOException("송신 감시 상한 초과");
        try {
            var scheduled = timer.schedule(cancel, nanos, TimeUnit.NANOSECONDS);
            var released = new AtomicBoolean();
            return () -> {
                if (released.compareAndSet(false, true)) {
                    scheduled.cancel(false);
                    slots.release();
                }
            };
        } catch (RuntimeException failure) {
            slots.release();
            throw failure;
        }
    }

    /** 업무 수신과 진행 중 송신이 끝난 뒤 예약 스레드를 회수한다. */
    @Override
    public void close() {
        timer.shutdownNow();
    }
}

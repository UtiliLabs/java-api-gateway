package io.utililabs.jag.gateway.core;

import java.util.concurrent.Semaphore;
import static io.utililabs.jag.gateway.core.BodyFailure.Reason.*;
import static java.util.concurrent.TimeUnit.NANOSECONDS;

/** 노드 전체의 모음 본문 메모리 상한이다. 설정 세대가 바뀌어도 같은 예산을 사용한다. */
public final class BodyBudget {
    static final int BLOCK = 8192;
    private final Semaphore available;
    private final int capacity;

    /** 지정한 바이트 수 안에 온전히 들어가는 블록만 사용한다. 한 블록 미만이면 기동할 수 없다. */
    public BodyBudget(long bytes) {
        if (bytes < BLOCK) throw new IllegalArgumentException("본문 예산은 최소 한 블록 이상이어야 합니다.");
        capacity = Math.toIntExact(bytes / BLOCK);
        available = new Semaphore(capacity);
    }

    /** 읽기 전에 블록을 예약한다. 현재 본문 하나가 노드 전체 상한을 넘는 경우 기다리지 않는다. */
    void acquire(int held, ExchangeDeadline deadline) throws BodyFailure {
        if (held >= capacity) throw new BodyFailure(CAPACITY);
        long remaining = deadline.remainingNanos();
        if (remaining == 0) throw new BodyFailure(TIMEOUT);
        try {
            if (!available.tryAcquire(remaining, NANOSECONDS)) throw new BodyFailure(CAPACITY);
        } catch (InterruptedException cancelled) {
            Thread.currentThread().interrupt();
            throw new BodyFailure(CANCELLED);
        }
    }

    /** 부가 정보 추출은 본문 예산을 기다리지 않는다. 한 요청이 전체 예산을 점유할 수 없다. */
    int tryCapture(long length) {
        if (length<=0 || length>Integer.MAX_VALUE) return 0;
        int blocks=(int)((length+BLOCK-1)/BLOCK);
        return blocks<capacity && available.tryAcquire(blocks)?blocks:0;
    }

    void release(int blocks) {
        available.release(blocks);
    }
}

package io.utililabs.jag.transaction.journal;

import io.utililabs.jag.transaction.DispatchLedger.Reservation;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/** 수신 직전의 거절 자리와 정상 송신 이후의 마감 자리를 분리한다. 디스크 예산은 두 단계가 공유한다. */
final class JournalCapacity {
    static final int REJECTIONS = 256;
    private static final long PER_EXCHANGE = 3L * JournalRecord.MAX_BYTES;
    private final Semaphore incoming = new Semaphore(REJECTIONS);
    private final Semaphore admitted;
    private record Budget(long issued, long remaining) {}
    private final AtomicLong released = new AtomicLong();
    private final AtomicReference<Budget> budget = new AtomicReference<Budget>(new Budget(0, 0));

    JournalCapacity(int concurrent) {
        if (concurrent < 1) throw new IllegalArgumentException("정상 거래 마감 상한이 필요합니다.");
        admitted = new Semaphore(concurrent);
    }

    /** 디스크 조회를 시작하기 전 반환된 거래만 사용량 표본에 이미 반영됐다고 본다. */
    long sampleStart() {
        return released.get();
    }

    /** 조회 중 끝난 거래는 다음 표본에서 회수한다. 표본 갱신과 동시에 들어온 차감을 잃지 않는다. */
    boolean refresh(long start, long freeBytes) {
        var current = budget.updateAndGet(old -> new Budget(old.issued(),
                Math.max(0, freeBytes / PER_EXCHANGE - (old.issued() - start))));
        return current.remaining() > 0;
    }

    void block() {
        budget.updateAndGet(old -> new Budget(old.issued(), 0));
    }

    Reservation reserve() {
        if (!incoming.tryAcquire()) return null;
        // 발급과 차감을 같은 시점에 확정한다. 용량 부족으로 접근만 한 요청은 다음 표본에서 빼지 않는다.
        Budget current;
        do {
            current = budget.get();
            if (current.remaining() == 0) {
                incoming.release();
                return null;
            }
        } while (!budget.compareAndSet(current, new Budget(current.issued() + 1, current.remaining() - 1)));
        return new Slot();
    }

    /** 한 번만 인계하고 현재 소유한 자리만 반환한다. 인계와 예외 정리가 겹쳐도 총량을 유지한다. */
    private final class Slot implements Reservation {
        private static final int INCOMING = 0;
        private static final int ADMITTED = 1;
        private static final int CLOSED = 2;
        private final AtomicInteger state = new AtomicInteger(INCOMING);

        @Override
        public boolean admit() {
            if (!admitted.tryAcquire()) return false;
            if (!state.compareAndSet(INCOMING, ADMITTED)) {
                admitted.release();
                return false;
            }
            incoming.release();
            return true;
        }

        @Override
        public void close() {
            int previous = state.getAndSet(CLOSED);
            if (previous == CLOSED) return;
            released.incrementAndGet();
            if (previous == ADMITTED) admitted.release();
            else incoming.release();
        }
    }
}

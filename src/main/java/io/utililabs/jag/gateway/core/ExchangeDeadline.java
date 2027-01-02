package io.utililabs.jag.gateway.core;

import java.time.Duration;
import java.util.Objects;
import java.util.function.LongSupplier;

/** 요청 수신 시 한 번 정한 단조 시각 기준이다. 단계마다 전체 허용 시간을 다시 부여하지 않는다. */
public final class ExchangeDeadline {
    private final long end;
    private final LongSupplier clock;

    /** 양수인 전체 시간 예산을 설정한다. 나노초 범위를 넘어서는 설정은 적용 전에 거절한다. */
    public ExchangeDeadline(Duration budget) {
        this(budget, System::nanoTime);
    }

    ExchangeDeadline(Duration budget, LongSupplier clock) {
        this.clock = Objects.requireNonNull(clock);
        if (!budget.isPositive()) throw new IllegalArgumentException("거래 제한 시간은 양수여야 합니다.");
        end = clock.getAsLong() + budget.toNanos();
    }

    /** 대기 가능한 시간이다. 0은 즉시 거절이며 외부 API의 무제한 시간으로 전달하지 않는다. */
    public long remainingNanos() {
        return Math.max(0L, end - clock.getAsLong());
    }
}

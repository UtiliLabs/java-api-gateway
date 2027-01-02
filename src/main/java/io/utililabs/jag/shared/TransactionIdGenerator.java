package io.utililabs.jag.shared;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;
import java.util.function.LongUnaryOperator;

/**
 * 모든 거래가 함께 쓰는 거래 ID를 만든다. 형식은 {@code 시각 17자리-서버 코드 6자리-기동 세대 1자리와 순번 4자리}다.
 * DB를 쓰지 않고 원자 변수 하나로 채번하며 여러 스레드가 함께 쓴다.
 *
 * <p>시각은 미리 예약한 범위 안에서만 쓴다. 예약은 디스크와 DB에 남으므로 갑자기 종료해도 다시 쓰지 않는 값을 알 수 있다.
 * 시계가 뒤로 가면 마지막으로 쓴 시각 이후로만 진행하고, 한 밀리초의 순번을 다 쓰면 다음 밀리초 번호로 이어 간다.
 */
public final class TransactionIdGenerator {
    private static final int SEQUENCES = 10_000;
    private static final DateTimeFormatter SECOND = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private final String node;
    private final char generation;
    private final ZoneOffset zone;
    private final LongSupplier clock;
    private final LongUnaryOperator reservation;
    /** 마지막으로 발급한 값이다. 밀리초에 10,000을 곱하고 순번을 더한다. */
    private final AtomicLong last;
    private volatile long reserved;
    private volatile GidFormat gid;

    /** DB 확정 후 상태 보고 스레드가 검증한 발급 규격을 한 번에 교체한다. */
    public void configureGid(GidFormat format) { gid = Objects.requireNonNull(format); }

    /** 규격 적재가 끝나지 않은 기동은 업무 접수를 시작할 수 없다. */
    public long gidRevision() { return Objects.requireNonNull(gid).revision(); }

    /** 같은 원자 예약으로 만든 표시 ID와 흐름 시작용 GID 후보이다. */
    public record Issued(String transaction, String gid) {
        @Override public String toString() { return transaction; }
    }

    /** 동시 갱신 중에도 한 거래에는 같은 규격을 적용한다. DB 조회나 별도 시계는 사용하지 않는다. */
    public Issued issue() {
        var format = Objects.requireNonNull(gid);
        long value = last.updateAndGet(previous -> format.align(Math.max(previous + 1, clock.getAsLong() * SEQUENCES)));
        if (value / SEQUENCES > reserved) reserve(value / SEQUENCES);
        var id = format(value);
        return new Issued(id, format.render(id, value, generation));
    }
    private volatile Second second = new Second(Long.MIN_VALUE, "");

    /**
     * 기동할 때 하나만 만든다.
     *
     * @param generation 기동 세대. 끝자리만 ID에 들어간다
     * @param start 이 값보다 이른 시각은 쓰지 않는다(밀리초)
     * @param clock 현재 시각(밀리초)
     * @param reservation 주어진 시각까지 쓸 수 있도록 예약하고 실제로 예약한 끝 시각을 돌려준다. 실패하면 예외를 던진다
     */
    public TransactionIdGenerator(String node, int generation, ZoneOffset zone, long start, LongSupplier clock,
                                  LongUnaryOperator reservation) {
        if (!node.matches("[A-Z0-9_-]{6}") || generation < 0 || start < 0 || start >= Long.MAX_VALUE / SEQUENCES) {
            throw new IllegalArgumentException("거래 ID 서버 코드·기동 세대와 시작 시각을 확인하십시오.");
        }
        this.node = Objects.requireNonNull(node);
        this.generation = (char) ('0' + generation % 10);
        this.zone = Objects.requireNonNull(zone);
        this.clock = Objects.requireNonNull(clock);
        this.reservation = Objects.requireNonNull(reservation);
        this.last = new AtomicLong(start * SEQUENCES - 1);
        long first = Math.max(start, clock.getAsLong());
        this.reserved = reservation.applyAsLong(first);
        if (reserved < first) {
            throw new IllegalStateException("거래 ID 최초 예약 범위가 부족합니다.");
        }
    }

    /**
     * 거래 ID 하나를 발급한다. 예약한 범위를 벗어나면 그 자리에서 예약을 늘린다.
     * 예약을 남길 수 없으면 중복 위험이 있으므로 예외를 던지고 호출자는 거래를 받지 않는다.
     */
    public String next() {
        long value = last.updateAndGet(previous -> Math.max(previous + 1, clock.getAsLong() * SEQUENCES));
        long millis = value / SEQUENCES;
        if (millis > reserved) {
            reserve(millis);
        }
        return format(value);
    }

    /**
     * 로그 출력 중에는 디스크 오류를 다시 기록하다가 재귀 호출될 수 있어 예약을 늘리지 않는다.
     * 예약이 소진되면 다음 배경 갱신까지 null을 반환한다. 거래와 같은 순번을 원자적으로 소비한다.
     */
    public String reservedEvent() {
        long previous;
        long candidate;
        do {
            previous = last.get();
            candidate = Math.max(previous + 1, clock.getAsLong() * SEQUENCES);
            if (candidate / SEQUENCES > reserved) return null;
        } while (!last.compareAndSet(previous, candidate));
        return "EVT-" + format(candidate);
    }

    private String format(long value) {
        long millis = value / SEQUENCES;
        String sequence = Long.toString(value % SEQUENCES);
        var text = new StringBuilder(24 + node.length()).append(prefix(Math.floorDiv(millis, 1000)));
        pad(text, Long.toString(Math.floorMod(millis, 1000)), 3);
        text.append('-').append(node).append('-').append(generation);
        return pad(text, sequence, 4).toString();
    }

    /** 거래가 없는 시스템 사건의 식별자다. 같은 채번기를 쓰므로 거래 ID와 시간 순서가 맞는다. */
    public String event() {
        return "EVT-" + next();
    }

    /** 남은 예약이 margin(밀리초)보다 적으면 미리 늘린다. 배경 작업이 주기적으로 부른다. */
    public void refill(long margin) {
        long now = Math.max(clock.getAsLong(), last.get() / SEQUENCES);
        if (reserved - now < margin) {
            reserve(now);
        }
    }

    /** ID에 쓰는 시각이 실제 시각보다 얼마나 앞서 있는지다(밀리초). 시계가 뒤로 가면 커진다. */
    public long ahead() {
        return Math.max(0, last.get() / SEQUENCES - clock.getAsLong());
    }

    /** 예약은 한 번에 하나만 한다. 기다리는 동안 다른 스레드가 늘렸으면 디스크를 다시 쓰지 않는다. */
    private void reserve(long millis) {
        long seen = reserved;
        synchronized (last) {
            if (reserved == seen || millis > reserved) {
                reserved = Math.max(reserved, reservation.applyAsLong(millis));
            }
            if (millis > reserved) {
                throw new IllegalStateException("거래 ID 예약 범위를 벗어났습니다.");
            }
        }
    }

    /** 초까지의 문자열은 같은 초 안에서 다시 만들지 않는다. 경합하면 각자 만들지만 값은 같다. */
    private String prefix(long epochSecond) {
        var cached = second;
        if (cached.epoch() != epochSecond) {
            cached = new Second(epochSecond, LocalDateTime.ofInstant(Instant.ofEpochSecond(epochSecond), zone).format(SECOND));
            second = cached;
        }
        return cached.text();
    }

    private static StringBuilder pad(StringBuilder text, String digits, int width) {
        for (int i = digits.length(); i < width; i++) {
            text.append('0');
        }
        return text.append(digits);
    }

    private record Second(long epoch, String text) {}
}

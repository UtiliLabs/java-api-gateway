package io.utililabs.jag.gateway.core;

import java.io.IOException;
import java.io.InputStream;
import java.util.Objects;
import static io.utililabs.jag.gateway.core.BodyFailure.Reason.*;

/**
 * 송수신 본문 한 건을 순서대로 한 번만 읽는다. 압축·문자셋·폼을 해석하지 않는다.
 * 소유 스레드 하나가 읽고 닫는다. 컨테이너와 송신기는 별도로 소켓 제한 시간을 적용한다.
 */
public final class BoundedBodyStream extends InputStream {
    private final InputStream input;
    private final long declared;
    private final long maximum;
    private final ExchangeDeadline deadline;
    private long consumed;
    private boolean ended;
    private boolean closed;
    private final byte[] single = new byte[1];

    /** 길이 미상은 -1이다. 선언 길이가 상한보다 크면 원본을 읽거나 소유권을 받기 전에 거절한다. */
    public BoundedBodyStream(InputStream input, long declared, long maximum, ExchangeDeadline deadline) throws BodyFailure {
        if (declared < -1 || maximum < 0) throw new IllegalArgumentException("본문 크기를 확인하세요.");
        if (declared > maximum) throw new BodyFailure(TOO_LARGE);
        this.input = Objects.requireNonNull(input);
        this.declared = declared;
        this.maximum = maximum;
        this.deadline = Objects.requireNonNull(deadline);
    }

    /** 원본에서 소비한 유효 바이트 수다. 한 바이트라도 읽으면 원본 스트림을 다시 송신하지 않는다. */
    public long consumed() {
        return consumed;
    }

    /** 단일 바이트도 일괄 읽기와 같은 크기·시간 검사를 거친다. */
    @Override
    public int read() throws IOException {
        return read(single, 0, 1) < 0 ? -1 : Byte.toUnsignedInt(single[0]);
    }

    /** 경계에 도달하면 한 바이트만 더 확인한다. 초과한 본문을 정상 EOF로 잘라 보내지 않는다. */
    @Override
    public int read(byte[] target, int offset, int length) throws IOException {
        Objects.checkFromIndexSize(offset, length, target.length);
        if (closed) throw new IOException("닫힌 본문입니다.");
        if (length == 0) return 0;
        if (ended) return -1;
        checkTime();
        long left = (declared < 0 ? maximum : declared) - consumed;
        int count = left == 0 ? (input.read() == -1 ? -1 : 1)
                : input.read(target, offset, (int) Math.min(left, length));
        if (count > 0 && left > 0) consumed += count;
        checkTime();
        if (count < 0) {
            if (declared >= 0 && consumed != declared) throw new BodyFailure(TRUNCATED);
            ended = true;
            return -1;
        }
        if (left == 0) throw new BodyFailure(TOO_LARGE);
        if (count == 0) throw new IOException("본문 읽기가 진행되지 않았습니다.");
        return count;
    }

    private void checkTime() throws BodyFailure {
        if (Thread.currentThread().isInterrupted()) throw new BodyFailure(CANCELLED);
        if (deadline.remainingNanos() == 0) throw new BodyFailure(TIMEOUT);
    }

    /** 원본 스트림은 한 번만 반환한다. 실패한 본문을 닫을 때 나머지를 직접 읽지 않는다. */
    @Override
    public void close() throws IOException {
        if (!closed) {
            closed = true;
            input.close();
        }
    }
}

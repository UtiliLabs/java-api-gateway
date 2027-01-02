package io.utililabs.jag.gateway.core;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

import static io.utililabs.jag.gateway.core.BodyFailure.Reason.*;
import static org.junit.jupiter.api.Assertions.*;

/** 전송 경계에서 길이 미상·정확한 블록 배수·부분 입력·예산 부족과 취소 후 메모리 반환을 확인한다. */
class BoundedBodyStreamTest {
    private final ExchangeDeadline deadline = new ExchangeDeadline(Duration.ofSeconds(30));
    private final BodyBudget budget = new BodyBudget(BodyBudget.BLOCK);

    private CollectedBody collect(byte[] bytes, long declared, long maximum) throws IOException {
        try (var input = new BoundedBodyStream(new ByteArrayInputStream(bytes), declared, maximum, deadline)) {
            return CollectedBody.read(input, budget, deadline);
        }
    }

    @Test
    void binaryRoundTripAndRelease() throws IOException {
        byte[] bytes = new byte[BodyBudget.BLOCK];
        for (int i = 0; i < bytes.length; i++) bytes[i] = (byte) i;
        try (var content = collect(bytes, -1, bytes.length)) {
            var output = new ByteArrayOutputStream();
            content.writeTo(output);
            assertArrayEquals(bytes, output.toByteArray());
        }
        try (var content = collect(new byte[0], 0, 0)) {
            assertEquals(0, content.size());
        }
    }

    @Test
    void noSilentTruncationOrLeakedBudget() throws IOException {
        assertEquals(TOO_LARGE, assertThrows(BodyFailure.class, () -> collect(new byte[3], 3, 2)).reason());
        assertEquals(TOO_LARGE, assertThrows(BodyFailure.class, () -> collect(new byte[3], -1, 2)).reason());
        assertEquals(TRUNCATED, assertThrows(BodyFailure.class, () -> collect(new byte[2], 3, 3)).reason());
        var large = new byte[BodyBudget.BLOCK + 1];
        assertEquals(CAPACITY, assertThrows(BodyFailure.class, () -> collect(large, -1, large.length)).reason());
        try (var content = collect(new byte[5], 5, 5)) {
            assertEquals(5, content.size());
        }
    }

    @Test
    void deadlineIsNotRenewedByProgress() throws IOException {
        var clock = new AtomicLong();
        var limit = new ExchangeDeadline(Duration.ofNanos(5), clock::get);
        try (var input = new BoundedBodyStream(new ByteArrayInputStream(new byte[2]), 2, 2, limit)) {
            clock.set(4);
            assertEquals(0, input.read());
            clock.set(5);
            assertEquals(TIMEOUT, assertThrows(BodyFailure.class, input::read).reason());
        }
    }
}

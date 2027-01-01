package io.utililabs.jag.shared;

import java.security.SecureRandom;
import java.util.UUID;

/**
 * 대량 기록의 기본 키로 쓰는 시간순 UUID(RFC 9562 버전 7)를 만든다.
 * 무작위 UUID보다 색인 페이지 분할이 적다. 추측할 수 없는 값이 필요한 토큰·세션에는 쓰지 않는다.
 */
public final class TimeOrderedId {
    private static final SecureRandom RANDOM = new SecureRandom();

    private TimeOrderedId() {}

    /** 현재 시각(밀리초)과 74비트 난수로 새 식별자를 만든다. 같은 밀리초 안의 순서는 보장하지 않는다. */
    public static UUID next() {
        long random = RANDOM.nextLong();
        long high = System.currentTimeMillis() << 16 | 0x7000L | random & 0x0FFFL;
        long low = RANDOM.nextLong() & 0x3FFF_FFFF_FFFF_FFFFL | 0x8000_0000_0000_0000L;
        return new UUID(high, low);
    }
}

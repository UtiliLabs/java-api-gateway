package io.utililabs.jag.admin.identity.password;

import io.utililabs.jag.shared.SafeFailure;
import java.nio.CharBuffer;
import java.util.concurrent.Semaphore;
import java.util.function.Supplier;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

/**
 * 계정 생성·변경·인증에서 같은 인코더를 사용한다. 원문과 검증값을 로그에 출력하지 않는다.
 * 한 번에 약 19MB를 쓰므로 노드마다 동시에 4건만 계산하고 넘치면 기다리지 않고 거절한다. DB 연결을 잡기 전에 호출한다.
 */
public final class AdminPasswordEncoder {
    private static final int MIN_LENGTH = 12;
    private static final int MAX_LENGTH = 256;
    // 설치 환경의 비용 보정은 최종 부하 시험에서 수행한다. salt는 인코더가 호출마다 새로 만든다.
    private final Argon2PasswordEncoder encoder = new Argon2PasswordEncoder(16, 32, 1, 19456, 2);
    private final Semaphore slots = new Semaphore(4);

    /** 저장할 검증값을 만든다. 호출자가 원본 배열을 지운다. */
    public String encode(char[] password) {
        return limited(() -> encoder.encode(CharBuffer.wrap(password)));
    }

    /** 원문과 저장된 검증값을 대조한다. 검증값이 없는 계정은 거절한다. */
    public boolean matches(char[] input, String hash) {
        return hash != null && comparable(input) && limited(() -> encoder.matches(CharBuffer.wrap(input), hash));
    }

    /** 비교할 수 있는 길이의 입력인지 먼저 확인해 불필요한 계산을 막는다. */
    public static boolean comparable(char[] input) {
        return input != null && input.length > 0 && input.length <= MAX_LENGTH;
    }

    /** 새 비밀번호의 공통 규칙을 검사한다. 규칙에 맞으면 null, 아니면 사용자에게 보일 사유를 돌려준다. */
    public static String violation(String login, char[] next) {
        if (next == null || next.length < MIN_LENGTH || next.length > MAX_LENGTH) {
            return "새 비밀번호는 " + MIN_LENGTH + "자 이상 " + MAX_LENGTH + "자 이하로 입력하세요.";
        }
        var text = CharBuffer.wrap(next);
        if (text.chars().distinct().count() < 5) {
            return "같은 글자를 반복하지 않은 비밀번호를 입력하세요.";
        }
        if (login != null && contains(next, login)) {
            return "로그인 ID가 들어 있지 않은 비밀번호를 입력하세요.";
        }
        return null;
    }

    private static boolean contains(char[] password, String login) {
        for (int start = 0; start + login.length() <= password.length; start++) {
            int matched = 0;
            while (matched < login.length()
                    && Character.toLowerCase(password[start + matched]) == Character.toLowerCase(login.charAt(matched))) {
                matched++;
            }
            if (matched == login.length()) {
                return true;
            }
        }
        return false;
    }

    private <T> T limited(Supplier<T> operation) {
        if (!slots.tryAcquire()) {
            throw SafeFailure.limited();
        }
        try {
            return operation.get();
        } finally {
            slots.release();
        }
    }
}

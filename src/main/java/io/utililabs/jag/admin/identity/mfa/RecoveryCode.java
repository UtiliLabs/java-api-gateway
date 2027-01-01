package io.utililabs.jag.admin.identity.mfa;

import io.javacryptokit.security.Digests;
import io.javacryptokit.security.SecureRandoms;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 인증 앱을 쓸 수 없을 때 한 번만 쓰는 복구 코드다. 손으로 옮겨 적기 쉽게 헷갈리는 글자(I·O·0·1)를 뺀 32종으로 만든다.
 * 16자리는 80비트라 단방향 다이제스트만 저장해도 되돌려 찾을 수 없다.
 */
final class RecoveryCode {
    private static final String LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final Pattern FORMAT = Pattern.compile("[A-HJ-NP-Z2-9]{16}");

    private RecoveryCode() {}

    /** 새 코드를 네 자리씩 끊어 만든다. 글자 수가 32개라 난수 바이트의 아래 다섯 비트를 그대로 쓴다. */
    static String generate() {
        var code = new StringBuilder(19);
        for (byte random : SecureRandoms.bytes(16)) {
            if (code.length() % 5 == 4) {
                code.append('-');
            }
            code.append(LETTERS.charAt(random & 31));
        }
        return code.toString();
    }

    /** 입력한 코드의 저장용 다이제스트다. 대소문자·빈칸·하이픈 차이는 무시하고 형식이 틀리면 비어 있다. */
    static Optional<byte[]> digest(String input) {
        if (input == null || input.length() > 64) {
            return Optional.empty();
        }
        String code = input.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        return FORMAT.matcher(code).matches()
                ? Optional.of(Digests.sha256(code.getBytes(StandardCharsets.US_ASCII))) : Optional.empty();
    }
}

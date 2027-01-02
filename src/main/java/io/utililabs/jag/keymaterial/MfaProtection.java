package io.utililabs.jag.keymaterial;

import io.javacryptokit.CredentialCryptoException;
import io.javacryptokit.security.AesGcm;
import io.javacryptokit.security.AesKeySize;
import io.javacryptokit.security.SecureRandoms;
import io.javacryptokit.security.Totp;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.keymaterial.protection.ProtectionKeyStore;
import io.utililabs.jag.keymaterial.protection.ProtectionPurpose;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.OptionalLong;
import java.util.UUID;
import org.springframework.core.env.Environment;

/**
 * 관리자 MFA 전용 JCK 경계. 키 버전·환경·사용자·등록 세션을 인증 문맥에 포함한다.
 * 불변 키 묶음을 공유하고 복호화한 원문은 호출 스레드에서 즉시 지운다. 암호 오류를 비활성 MFA로 해석하지 않는다.
 */
public final class MfaProtection {
    private final String environment;
    private final int current;
    private final Map<Integer, AesGcm> keys;

    /** 관리 노드와 설치 검사에서 같은 외부 키 설정을 사용한다. 지정 버전이 없으면 초기화를 중단한다. */
    public static MfaProtection load(Environment env, DeploymentEnvironment environment) {
        int version = env.getProperty("jag.keys.mfa-version", Integer.class, 1);
        var material = ProtectionKeyStore.read(env, ProtectionPurpose.ADMIN_MFA);
        try {
            return new MfaProtection(environment.name(), version, material);
        } finally {
            ProtectionKeyStore.clear(material);
        }
    }

    /** 외부 보호 저장소에서 읽은 활성·이전 버전의 전용 데이터 키를 받는다. 원본 버퍼는 호출자가 폐기한다. */
    public MfaProtection(String environment, int current, Map<Integer, byte[]> material) {
        if (!material.containsKey(current) || current <= 0) {
            throw new IllegalArgumentException("MFA 키 버전 누락");
        }
        this.environment = environment;
        this.current = current;
        var loaded = new HashMap<Integer, AesGcm>();
        material.forEach((version, bytes) -> loaded.put(version, AesGcm.of(AesKeySize.AES_256, bytes)));
        keys = Map.copyOf(loaded);
    }

    /** 등록 세션에 한정된 QR과 암호문을 만든다. 주소는 최초 응답에서만 사용자에게 표시한다. */
    public Enrollment enroll(UUID user, String loginId, UUID session) {
        byte[] secret = Totp.generateSecret();
        try {
            return new Enrollment(seal(secret, user, session), Totp.of(secret).otpauthUri("JAG", loginId));
        } finally {
            Arrays.fill(secret, (byte) 0);
        }
    }

    /** 등록 중에는 해당 세션, 활성 자격에는 null을 전달한다. 일회성 재사용 차단은 계정 잠금 안에서 수행한다. */
    public OptionalLong verify(byte[] cipher, UUID user, UUID session, String code, Instant now) {
        if (code == null || !code.matches("[0-9]{6}")) {
            return OptionalLong.empty();
        }
        byte[] secret = open(cipher, user, session);
        try {
            return Totp.of(secret).verify(code, now, 1);
        } finally {
            Arrays.fill(secret, (byte) 0);
        }
    }

    /** 등록 코드가 일치한 뒤 같은 트랜잭션 안에서만 세션 한정을 풀고 활성 키 버전으로 다시 보호한다. */
    public byte[] activate(byte[] cipher, UUID user, UUID session) {
        byte[] secret = open(cipher, user, java.util.Objects.requireNonNull(session));
        try {
            return seal(secret, user, null);
        } finally {
            Arrays.fill(secret, (byte) 0);
        }
    }

    private byte[] context(int version, UUID user, UUID session) {
        return ("admin_user.mfa_secret_enc|" + environment + "|" + version + "|" + user + "|"
                + (session == null ? "active" : session)).getBytes(StandardCharsets.UTF_8);
    }

    private byte[] seal(byte[] secret, UUID user, UUID session) {
        byte[] encrypted = keys.get(current).encrypt(secret, context(current, user, session));
        return ByteBuffer.allocate(Integer.BYTES + encrypted.length).putInt(current).put(encrypted).array();
    }

    /** 기동 시 활성 자격의 키 일치만 확인한다. OTP를 생성하거나 사용 시각과 복구 코드를 바꾸지 않는다. */
    public void requireReadable(UUID user, byte[] cipher) {
        byte[] secret = open(cipher, user, null);
        Arrays.fill(secret, (byte) 0);
    }

    private byte[] open(byte[] cipher, UUID user, UUID session) {
        if (cipher == null || cipher.length <= Integer.BYTES || cipher.length > 4096) {
            throw new IllegalStateException("MFA 보호 값 형식 오류");
        }
        int version = ByteBuffer.wrap(cipher).getInt();
        var key = keys.get(version);
        if (key == null) {
            throw new IllegalStateException("MFA 복호화 키 누락");
        }
        try {
            return key.decrypt(Arrays.copyOfRange(cipher, Integer.BYTES, cipher.length), context(version, user, session));
        } catch (CredentialCryptoException failure) {
            throw new IllegalStateException("MFA 보호 정보 검증 실패");
        }
    }

    /** 인증 및 복구에 사용하는 예측할 수 없는 새 값을 만든다. 원문은 사용자에게만 한 번 전달한다. */
    public static String newToken() {
        return SecureRandoms.token(32);
    }

    /** 등록 결과. QR 원문은 화면 한 번 표시용이며 진단 출력에서 제거한다. */
    public record Enrollment(byte[] cipher, String uri) {
        /** 보호 정보를 진단 문자열에 노출하지 않는다. */
        @Override
        public String toString() {
            return "Enrollment[protected]";
        }
    }
}

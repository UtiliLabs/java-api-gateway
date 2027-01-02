package io.utililabs.jag.keymaterial;

import io.javacryptokit.CredentialCryptoException;
import io.javacryptokit.security.AesGcm;
import io.javacryptokit.security.AesKeySize;
import io.javacryptokit.security.Hmac;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.keymaterial.protection.ProtectionKeyStore;
import io.utililabs.jag.keymaterial.protection.ProtectionPurpose;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.core.env.Environment;

/**
 * 관리자 계정의 개인정보를 JCK로 암호화하고 정확 일치 검색용 색인을 만든다.
 * 암호문은 환경·계정·칸·키 버전에 묶여 다른 행이나 칸으로 옮기면 열리지 않는다. 색인에는 별도 키를 쓴다.
 * 키 교체 중에도 이전 버전을 읽고 검색할 수 있게 저장소의 모든 버전을 들고 있다. 여러 스레드가 함께 쓴다.
 */
public final class PersonalDataProtection {
    private static final int MAX_CIPHER = 8192;
    private final String environment;
    private final int current;
    private final Map<Integer, AesGcm> ciphers;
    private final Map<Integer, Hmac> indexes;

    private PersonalDataProtection(String environment, int current, Map<Integer, AesGcm> ciphers, Map<Integer, Hmac> indexes) {
        if (!ciphers.containsKey(current) || !ciphers.keySet().equals(indexes.keySet())) {
            throw new IllegalStateException("개인정보 보호 키와 색인 키의 버전을 확인하십시오.");
        }
        this.environment = environment;
        this.current = current;
        this.ciphers = Map.copyOf(ciphers);
        this.indexes = Map.copyOf(indexes);
    }

    /** 관리 노드와 설치 점검이 같은 외부 키 설정을 사용한다. 현재 버전이 없으면 기동을 중단한다. */
    public static PersonalDataProtection load(Environment env, DeploymentEnvironment environment) {
        int version = env.getProperty("jag.keys.privacy-version", Integer.class, 1);
        var ciphers = new HashMap<Integer, AesGcm>();
        var indexes = new HashMap<Integer, Hmac>();
        var material = ProtectionKeyStore.read(env, ProtectionPurpose.ADMIN_PRIVACY);
        try {
            material.forEach((number, key) -> ciphers.put(number, AesGcm.of(AesKeySize.AES_256, key)));
        } finally {
            ProtectionKeyStore.clear(material);
        }
        var index = ProtectionKeyStore.read(env, ProtectionPurpose.ADMIN_INDEX);
        try {
            index.forEach((number, key) -> indexes.put(number, Hmac.of(key)));
        } finally {
            ProtectionKeyStore.clear(index);
        }
        return new PersonalDataProtection(environment.name(), version, ciphers, indexes);
    }

    /** 원문을 현재 키로 암호화하고 검색 색인을 함께 만든다. 비어 있으면 둘 다 null인 값을 돌려준다. */
    public Sealed seal(Field field, UUID owner, String value) {
        if (value == null || value.isBlank()) {
            return new Sealed(null, null);
        }
        byte[] plain = value.strip().getBytes(StandardCharsets.UTF_8);
        try {
            byte[] encrypted = ciphers.get(current).encrypt(plain, context(field, owner, current));
            byte[] stored = ByteBuffer.allocate(Integer.BYTES + encrypted.length).putInt(current).put(encrypted).array();
            return new Sealed(stored, index(field, value, current));
        } finally {
            Arrays.fill(plain, (byte) 0);
        }
    }

    /** 저장된 값을 연다. 비어 있으면 null이다. 훼손되었거나 키가 없으면 빈 값으로 바꾸지 않고 예외를 던진다. */
    public String open(Field field, UUID owner, byte[] stored) {
        if (stored == null) {
            return null;
        }
        if (stored.length <= Integer.BYTES || stored.length > MAX_CIPHER) {
            throw new IllegalStateException("개인정보 보호 값 형식 오류");
        }
        int version = ByteBuffer.wrap(stored).getInt();
        var cipher = ciphers.get(version);
        if (cipher == null) {
            throw new IllegalStateException("개인정보 복호화 키 누락");
        }
        try {
            byte[] plain = cipher.decrypt(Arrays.copyOfRange(stored, Integer.BYTES, stored.length),
                    context(field, owner, version));
            try {
                return new String(plain, StandardCharsets.UTF_8);
            } finally {
                Arrays.fill(plain, (byte) 0);
            }
        } catch (CredentialCryptoException failure) {
            throw new IllegalStateException("개인정보 보호 값 검증 실패");
        }
    }

    /** 검색어의 색인을 키 버전마다 만든다. 교체 중에는 이전 키로 저장된 행도 찾아야 한다. */
    public byte[][] candidates(Field field, String text) {
        return indexes.keySet().stream().map(version -> index(field, text, version)).toArray(byte[][]::new);
    }

    /** 기동 검사에서 기존 암호문과 같은 버전의 색인을 대조한다. 원문과 색인 값은 반환하지 않는다. */
    public void requireReadable(Field field, UUID owner, byte[] stored, byte[] expectedIndex) {
        String value = open(field, owner, stored);
        if (value == null || expectedIndex == null) throw new IllegalStateException("개인정보 보호 값 누락");
        byte[] calculated = index(field, value, ByteBuffer.wrap(stored).getInt());
        try {
            if (!java.security.MessageDigest.isEqual(calculated, expectedIndex)) {
                throw new IllegalStateException("개인정보 색인 키를 확인하십시오.");
            }
        } finally {
            Arrays.fill(calculated, (byte) 0);
        }
    }

    private byte[] index(Field field, String value, int version) {
        return indexes.get(version).sign(environment + "|" + field.name() + "|" + field.normalize(value));
    }

    private byte[] context(Field field, UUID owner, int version) {
        return ("admin_user." + field.name() + "|" + environment + "|" + version + "|" + owner)
                .getBytes(StandardCharsets.UTF_8);
    }

    /** 보호하는 칸이다. 상수 이름이 암호 문맥과 색인에 들어가므로 바꾸지 않는다. */
    public enum Field {
        /** 직원명. */ NAME,
        /** 사번. */ EMPLOYEE_NO,
        /** 이메일. */ EMAIL,
        /** 전화번호. */ PHONE,
        /** 조직. */ ORGANIZATION;

        /** 표기만 다른 같은 값이 같은 색인을 갖게 한다. 화면에 돌려주는 원문은 바꾸지 않는다. */
        private String normalize(String value) {
            String text = Normalizer.normalize(value.strip(), Normalizer.Form.NFC);
            return switch (this) {
                case EMAIL, EMPLOYEE_NO -> text.toLowerCase(Locale.ROOT);
                case PHONE -> text.replaceAll("[^0-9+]", "");
                case NAME, ORGANIZATION -> text;
            };
        }
    }

    /** 한 칸에 저장할 암호문과 색인이다. 칸을 비우면 둘 다 null이다. */
    public record Sealed(byte[] cipher, byte[] index) {
        /** 보호 값을 진단 출력에 남기지 않는다. */
        @Override
        public String toString() {
            return "Sealed[protected]";
        }
    }
}

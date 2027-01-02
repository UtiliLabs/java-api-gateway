package io.utililabs.jag.keymaterial;

import io.javacryptokit.CredentialCryptoException;
import io.javacryptokit.security.AesGcm;
import io.javacryptokit.security.AesKeySize;
import io.utililabs.jag.keymaterial.protection.ProtectionKeyStore;
import io.utililabs.jag.keymaterial.protection.ProtectionPurpose;
import io.utililabs.jag.shared.SafeFailure;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import org.springframework.core.env.Environment;

/** 채널 주소의 보호 키와 승인 전 검증 자료를 환경·목적·채널별로 구분한다. 서버 안에서만 사용한다. */
public final class AlertProtection {
    private final Map<Integer,AesGcm> ciphers;
    private final int current;
    private final String environment;

    /** 외부 채널을 쓰지 않는 설치에서는 키가 없더라도 콘솔 기동이 가능하다. */
    public AlertProtection(Environment env) {
        current=env.getRequiredProperty("jag.keys.alert-version",Integer.class);
        environment=env.getRequiredProperty("jag.environment");
        var material=ProtectionKeyStore.read(env,ProtectionPurpose.ALERT);
        var versions=new HashMap<Integer,AesGcm>();
        try {
            material.forEach((number,key)->versions.put(number,AesGcm.of(AesKeySize.AES_256,key)));
            ciphers=Map.copyOf(versions);
        } finally {
            ProtectionKeyStore.clear(material);
        }
    }

    /** 입력 버퍼는 호출자가 소유하고 종료 시 삭제한다. 저장 값에는 키 버전이 들어간다. */
    public byte[] seal(String binding,byte[] plain) {
        var cipher=ciphers.get(current);
        if (cipher==null) throw unavailable();
        try {
            byte[] bytes=cipher.encrypt(plain,context(binding,current));
            return ByteBuffer.allocate(Integer.BYTES+bytes.length).putInt(current).put(bytes).array();
        } catch (IllegalArgumentException | IllegalStateException failure) {
            throw unavailable();
        }
    }

    /** 복호화 결과는 사용 직후 호출자가 삭제한다. 키 누락과 검증 실패를 같은 안전한 오류로 반환한다. */
    public byte[] open(String binding,byte[] value) {
        if (value==null || value.length<=Integer.BYTES) throw unavailable();
        int version=ByteBuffer.wrap(value).getInt();
        var cipher=ciphers.get(version);
        if (cipher==null) throw unavailable();
        try {
            return cipher.decrypt(Arrays.copyOfRange(value,Integer.BYTES,value.length),context(binding,version));
        } catch (CredentialCryptoException failure) {
            throw unavailable();
        }
    }

    private byte[] context(String binding,int version) {
        return (environment+"|"+version+"|"+binding).getBytes(StandardCharsets.UTF_8);
    }

    private static SafeFailure unavailable() {
        return SafeFailure.rejected("ALERT.PROTECTION","알림 채널 보호 키와 검증 자료를 확인하세요.");
    }
}

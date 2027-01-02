package io.utililabs.jag.keymaterial;

import io.javacryptokit.CredentialCryptoException;
import io.javacryptokit.security.AesGcm;
import io.javacryptokit.security.AesKeySize;
import io.utililabs.jag.keymaterial.protection.ProtectionKeyStore;
import io.utililabs.jag.keymaterial.protection.ProtectionPurpose;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.core.env.Environment;

/** 이관 임시 파일의 각 조각을 해당 환경·작업·순번에 한정한다. 관리 노드 간에 외부 키 저장소를 공유한다. */
public final class TransferProtection {
    private final Map<String,AesGcm> keys;
    private final int current;

    /** 이관을 사용하는 경우에만 키를 읽는다. 이전 설치에 키가 없어도 다른 관리 기능은 영향받지 않는다. */
    public static TransferProtection load(Environment env) {
        int version = env.getProperty("jag.keys.transfer-version",Integer.class,1);
        var material = ProtectionKeyStore.read(env,ProtectionPurpose.TRANSFER);
        try {
            return new TransferProtection(version,material);
        } finally {
            ProtectionKeyStore.clear(material);
        }
    }

    TransferProtection(int version, Map<Integer,byte[]> material) {
        if (version<1 || !material.containsKey(version)) throw new IllegalStateException("이관 보호 키를 확인하세요.");
        var loaded = new HashMap<String,AesGcm>();
        material.forEach((v,bytes) -> loaded.put(ProtectionPurpose.TRANSFER.alias(v),AesGcm.of(AesKeySize.AES_256,bytes)));
        keys = Map.copyOf(loaded);
        current = version;
    }

    /** 현재 저장에 사용하는 외부 별칭이며 원문 키는 반환하지 않는다. */
    public String keyId() {
        return ProtectionPurpose.TRANSFER.alias(current);
    }

    /** 운영 키 교체 후에도 각 조각의 기존 키 버전을 확인한다. */
    public int version() {
        return current;
    }

    /** 다른 작업의 조각을 섞지 못하도록 작업·파일·조각 순서와 원본 크기를 함께 인증한다. */
    public record Position(String environment,UUID job,int part,int chunk,int size) {
        private byte[] context(String key) {
            return ("operation_artifact_chunk|" + environment + "|" + job + "|" + part + "|" + chunk + "|" + size
                    + "|" + key).getBytes(StandardCharsets.UTF_8);
        }
    }

    /** 원본 배열의 소유자는 호출자이며 저장 후 원본을 지운다. */
    public byte[] seal(Position at, byte[] bytes) {
        if (at.size()!=bytes.length) throw new IllegalArgumentException("산출물 크기가 다릅니다.");
        return keys.get(keyId()).encrypt(bytes,at.context(keyId()));
    }

    /** 인증을 통과한 조각만 반환한다. 키 누락이나 인증 실패 시 파일 전체 반환을 중단한다. */
    public byte[] open(String key, Position at, byte[] cipher) {
        var loaded = keys.get(key);
        if (loaded == null) throw new IllegalStateException("이관 보호 키를 확인하세요.");
        try {
            return loaded.decrypt(cipher,at.context(key));
        } catch (CredentialCryptoException invalid) {
            throw new IllegalStateException("이관 산출물 검증에 실패했습니다.");
        }
    }
}

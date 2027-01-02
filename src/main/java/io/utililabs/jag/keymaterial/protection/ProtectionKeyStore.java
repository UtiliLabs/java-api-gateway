package io.utililabs.jag.keymaterial.protection;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import io.utililabs.jag.shared.ProtectedFile;
import org.springframework.core.env.Environment;

/**
 * 외부 PKCS12에서 한 용도의 대칭 키를 버전별로 읽는다. 별칭은 {@code <용도>-<버전>}이다.
 * 용도마다 다른 키를 쓰므로 MFA·개인정보·검색 색인 키가 서로를 대신할 수 없다. 설치 점검과 노드 기동이 같은 검사를 한다.
 */
public final class ProtectionKeyStore {
    private static final String TYPE = "PKCS12";
    private static final int BITS = 256;

    private ProtectionKeyStore() {}

    /**
     * 지정한 용도의 모든 버전을 읽는다. 반환한 원문은 호출자가 {@link #clear}로 지운다.
     * 파일이 없거나 형식이 다르면 기동을 중단하도록 예외를 던진다. 예외에 경로와 암호를 적지 않는다.
     */
    public static Map<Integer, byte[]> read(Environment env, ProtectionPurpose purpose) {
        var path = Path.of(env.getRequiredProperty("jag.keys.store"));
        char[] password = env.getRequiredProperty("jag.keys.password").toCharArray();
        var material = new HashMap<Integer, byte[]>();
        boolean complete = false;
        try {
            collect(path, password, purpose, material);
            complete = true;
            return material;
        } finally {
            Arrays.fill(password, '\0');
            if (!complete) {
                clear(material);
            }
        }
    }

    private static void collect(Path path, char[] password, ProtectionPurpose purpose, Map<Integer, byte[]> material) {
        if (!path.isAbsolute() || !Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException("외부 키 저장소 위치를 확인하십시오.");
        }
        try (var stream = Files.newInputStream(path, LinkOption.NOFOLLOW_LINKS)) {
            var store = KeyStore.getInstance(TYPE);
            store.load(stream, password);
            var aliases = store.aliases();
            while (aliases.hasMoreElements()) {
                String alias = aliases.nextElement();
                if (!alias.startsWith(purpose.prefix())) {
                    continue;
                }
                String version = alias.substring(purpose.prefix().length());
                if (!version.matches("[1-9][0-9]{0,8}") || !(store.getKey(alias, password) instanceof SecretKey key)
                        || !purpose.algorithm().equalsIgnoreCase(key.getAlgorithm())) {
                    throw new IllegalStateException(purpose.prefix() + " 키의 버전과 알고리즘을 확인하십시오.");
                }
                byte[] bytes = key.getEncoded();
                if (bytes == null || bytes.length != BITS / Byte.SIZE) {
                    if (bytes != null) Arrays.fill(bytes, (byte) 0);
                    throw new IllegalStateException("보호 키 길이는 256비트여야 합니다.");
                }
                material.put(Integer.valueOf(version), bytes);
            }
        } catch (IOException | GeneralSecurityException failure) {
            throw new IllegalStateException("외부 키 저장소를 읽을 수 없습니다.");
        }
    }

    /** 모든 용도의 첫 번째 키를 담은 새 파일을 만든다. 같은 이름의 파일이 있으면 바꾸지 않고 예외를 던진다. */
    public static void create(Path file, char[] password) throws IOException {
        try {
            var store = KeyStore.getInstance(TYPE);
            store.load(null, null);
            for (var purpose : ProtectionPurpose.values()) {
                var generator = KeyGenerator.getInstance(purpose.algorithm());
                generator.init(BITS);
                store.setKeyEntry(purpose.alias(1), generator.generateKey(), password, null);
            }
            var content = new ByteArrayOutputStream();
            store.store(content, password);
            ProtectedFile.create(file, content.toByteArray());
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException("키 파일을 만들 수 없습니다.", failure);
        }
    }

    /** 보호 객체를 만든 뒤 남은 키 원문을 지운다. */
    public static void clear(Map<Integer, byte[]> material) {
        material.values().forEach(bytes -> Arrays.fill(bytes, (byte) 0));
        material.clear();
    }
}

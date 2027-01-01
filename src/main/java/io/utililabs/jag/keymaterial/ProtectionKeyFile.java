package io.utililabs.jag.keymaterial;

import java.io.IOException;
import java.nio.file.Path;
import io.utililabs.jag.keymaterial.protection.ProtectionKeyStore;

/**
 * 설치할 때 외부 키 파일을 처음 한 번 만든다. 키를 잃으면 저장한 비밀과 개인정보를 열 수 없으므로 DB와 따로 백업해야 한다.
 */
public final class ProtectionKeyFile {
    /** 암호의 최소 길이다. 파일이 유출되었을 때 암호를 대입해 여는 것을 어렵게 한다. */
    public static final int MIN_PASSWORD = 16;

    private ProtectionKeyFile() {}

    /**
     * 용도별 새 키를 담은 파일을 소유자만 읽을 수 있게 만든다. 이미 있는 파일은 바꾸지 않는다.
     *
     * @param password 파일 암호. 호출자가 사용 뒤 지운다
     * @throws java.nio.file.FileAlreadyExistsException 같은 위치에 파일이 있다
     */
    public static void create(Path file, char[] password) throws IOException {
        if (!file.isAbsolute() || password.length < MIN_PASSWORD) {
            throw new IllegalArgumentException("키 파일은 절대 경로로, 암호는 " + MIN_PASSWORD + "자 이상으로 정하십시오.");
        }
        ProtectionKeyStore.create(file, password);
    }
}

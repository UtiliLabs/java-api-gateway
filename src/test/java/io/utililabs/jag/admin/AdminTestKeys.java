package io.utililabs.jag.admin;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.keymaterial.ProtectionKeyFile;
import java.nio.file.Path;
import java.util.Arrays;
import org.springframework.mock.env.MockEnvironment;

/** 각 시험의 임시 폴더에만 독립된 설치 키를 만든다. */
public final class AdminTestKeys {
    private AdminTestKeys() {}

    /** 실행마다 새 암호를 사용하며 저장소는 JUnit이 시험 종료 시 지운다. */
    public static MockEnvironment create(Path file) throws Exception {
        char[] password = MfaProtection.newToken().toCharArray();
        try {
            ProtectionKeyFile.create(file, password);
            return new MockEnvironment().withProperty("jag.keys.store", requireNonNull(file.toString()))
                    .withProperty("jag.keys.password", new String(password));
        } finally {
            Arrays.fill(password, (char) 0);
        }
    }
}

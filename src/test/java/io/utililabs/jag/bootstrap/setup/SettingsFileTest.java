package io.utililabs.jag.bootstrap.setup;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

/** 공백·한글 경로에서 실행 설정을 다시 읽고 설치 계정과 기존 파일을 보호한다. */
class SettingsFileTest {
    @TempDir Path base;

    @Test
    void roundTripWithoutOverwrite() throws IOException {
        var folder = base.resolve("한글 경로");
        var env = new MockEnvironment().withProperty("spring.config.additional-location",
                "optional:file:" + folder.toString().replace('\\', '/') + "/");
        var target = SettingsFile.location(env);
        assertEquals(folder.resolve("application.properties"), target);
        var values = Map.of("jag.environment", "TEST", "jag.keys.store", folder.resolve("키 파일.p12").toString(),
                "jag.modules.enabled", "GATEWAY,JOB,FILE", "jag.node.roles", "ADMIN");
        SettingsFile.write(target, values);
        var data = new Properties();
        try (var reader = Files.newBufferedReader(target, StandardCharsets.UTF_8)) {
            data.load(reader);
        }
        assertEquals(values, data);
        assertThrows(FileAlreadyExistsException.class, () -> SettingsFile.write(target, Map.of("jag.environment", "PROD")));
        assertTrue(Files.readString(target, StandardCharsets.UTF_8).contains("# jag.modules.enabled=GATEWAY,TCP"));
    }

    @Test
    void installationUserNeverGoesToRuntimeSettings() {
        var target = base.resolve("application.properties");
        assertThrows(IllegalArgumentException.class, () -> SettingsFile.write(target,
                Map.of("jag.setup.migration.username", "installer")));
        assertFalse(Files.exists(target));
    }
}

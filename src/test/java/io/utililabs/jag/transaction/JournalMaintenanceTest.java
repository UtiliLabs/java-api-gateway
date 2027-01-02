package io.utililabs.jag.transaction;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

/** 복원 도구가 원본이나 그 하위 저장소를 다시 열지 않도록 실제 경로를 대조한다. */
class JournalMaintenanceTest {
    @Test
    void isolatedDirectoryOnly(@TempDir Path home) throws IOException {
        var live = Files.createDirectory(home.resolve("live"));
        var nested = Files.createDirectory(live.resolve("journal"));
        var restored = Files.createDirectory(home.resolve("restored"));
        assertThrows(IllegalArgumentException.class, () -> JournalMaintenance.checkIsolation(live, live));
        assertThrows(IllegalArgumentException.class, () -> JournalMaintenance.checkIsolation(nested, live));
        assertThrows(IllegalArgumentException.class, () -> JournalMaintenance.checkIsolation(home, live));
        assertThrows(IllegalArgumentException.class, () -> JournalMaintenance.checkIsolation(nested, nested.resolve("new")));
        assertDoesNotThrow(() -> JournalMaintenance.checkIsolation(restored, live));
    }
}

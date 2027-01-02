package io.utililabs.jag.configuration.node;

import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.configuration.PostgresInstallation;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

/** 디스크 복제·정상 재기동·인수 직후의 이전 기동을 실제 저장소에서 구분한다. */
class NodeMembershipTest {
    @TempDir Path directory;

    private NodeMembership open(PostgresInstallation database, Path location) {
        var settings = new NodeSettings("NODE01", "TEST", "it", location, ZoneOffset.UTC,
                "127.0.0.1", 8443, 9443, "", List.of(), 4);
        return new NodeMembership(database.owner(), database.transactions(), settings);
    }

    @Test
    void restartReusesNodeButRejectsClonesAndStaleHeartbeats() throws Exception {
        try (var database = new PostgresInstallation()) {
            database.install(false, false, () -> {});
            String version = database.installer().version();
            NodeIdentity first;
            try (var original = open(database, directory)) {
                assertFalse(original.known());
                assertThrows(NodeRefused.class, () -> open(database, directory));
                assertThrows(NodeRefused.class, () -> original.join("0.000"));
                first = original.join(version);
                long now = System.currentTimeMillis();
                assertEquals(now + 60_000, original.reserve(now));
                database.runtime(sql -> assertTrue(original.beat(first, NodeMembership.State.READY, true, null)));
                Path copy = Files.createDirectory(directory.resolve("copy"));
                Files.copy(directory.resolve("node.json"), copy.resolve("node.json"));
                try (var clone = open(database, copy)) {
                    assertThrows(NodeRefused.class, () -> clone.join(version));
                }
                database.runtime(sql -> original.leave(first));
            }
            try (var next = open(database, directory)) {
                assertTrue(next.known());
                var second = next.join(version);
                assertEquals(first.id(), second.id());
                assertNotEquals(first.boot(), second.boot());
                assertNotEquals(first.generation(), second.generation());
                assertFalse(next.beat(first, NodeMembership.State.READY, true, null));
                database.owner().sql("UPDATE node_instance SET boot_id = NULL WHERE node_id = :id")
                        .param("id", second.id()).update();
                assertFalse(next.beat(second, NodeMembership.State.READY, true, null));
            }
        }
    }

    @Test
    void corruptReservationNeverStartsAsNewOrRetainsLock() throws Exception {
        Path record = directory.resolve("node.json");
        Files.writeString(record, "null", java.nio.charset.StandardCharsets.UTF_8);
        assertThrows(NodeRefused.class, () -> new NodeMembership(null, null,
                new NodeSettings("NODE01", "TEST", "it", directory, ZoneOffset.UTC,
                        "127.0.0.1", 8443, 9443, "", List.of(), 4)));
        try (var locked = NodeRecordFile.open(directory)) {
            assertThrows(NodeRefused.class, locked::read);
        }
    }
}

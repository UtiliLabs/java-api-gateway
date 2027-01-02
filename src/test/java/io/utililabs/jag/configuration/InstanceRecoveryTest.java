package io.utililabs.jag.configuration;

import io.utililabs.jag.admin.RestoredSessions;
import io.utililabs.jag.admin.session.AdminSessionService;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 인스턴스 인수와 백업 복원 시 실행 중 차단, 실패 원자성, 이전 기동·일회용 링크 무효화를 확인한다. */
class InstanceRecoveryTest {
    @Test
    void recoveryRequiresStoppedNodesAndCommitsRevocationWithEpoch() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(true, true, () -> {});
            var db = pg.owner();
            var recovery = new InstanceRecovery(pg.installationSource(), DeploymentEnvironment.TEST);
            var restored = new RestoredSessions(pg.installationSource());
            var sessions = new AdminSessionService(db);
            var user = db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            String token = pg.transactions().execute(status -> sessions.issueSetup(user));
            db.sql("""
                    INSERT INTO node_instance (node_id, node_name, environment, software_version, boot_id, state, lease_until)
                    VALUES (:id, 'JAG1', 'TEST', 'it', :boot, 'STARTING', clock_timestamp() + interval '2 minutes')
                    """).param("id", UUID.randomUUID()).param("boot", UUID.randomUUID()).update();
            assertThrows(IllegalStateException.class, () -> recovery.takeover("JAG1", "인수", "운영자"));
            assertThrows(IllegalStateException.class, () -> recovery.restored("backup", "복원", "운영자", restored::revoke));
            db.sql("UPDATE node_instance SET lease_until = clock_timestamp()").update();
            assertThrows(IllegalStateException.class, () -> recovery.restored("backup", "복원", "운영자", () -> {
                restored.revoke();
                throw new IllegalStateException("복구 중단");
            }));
            assertTrue(sessions.pendingSetup(token).isPresent());
            assertTrue(db.sql("SELECT boot_id IS NOT NULL FROM node_instance").query(Boolean.class).single());
            recovery.takeover("jag1", "인수", "운영자");
            assertTrue(db.sql("SELECT boot_id IS NULL AND NOT ready FROM node_instance").query(Boolean.class).single());
            assertEquals(1L, recovery.restored("backup", "복원", "운영자", restored::revoke));
            assertTrue(sessions.pendingSetup(token).isEmpty());
            assertTrue(db.sql("SELECT boot_generation = 1 AND 0 < ALL(txid_hwm) FROM node_instance")
                    .query(Boolean.class).single());
        }
    }
}

package io.utililabs.jag.configuration;

import io.utililabs.jag.admin.FirstAdministrator;
import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.configuration.SchemaInstallation.State;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 실제 migration과 계정 생성의 트랜잭션 경계 및 초기화 중단 복구를 확인한다. */
class SchemaInstallationTest {
    @Test
    void resumeAfterCommittedMigrationAndRejectEnvironmentMismatch() throws SQLException {
        try (var db = new PostgresInstallation()) {
            db.migrateThrough("0.002");
            assertEquals(State.NEEDS_MIGRATION, db.installer().inspect());
            db.migrateThrough("0.005");
            assertEquals(State.NEEDS_MIGRATION, db.installer().inspect());
            assertEquals(State.CONFLICT, db.installer(DeploymentEnvironment.PROD).inspect());
            assertEquals(State.INSTALLED, db.install(true, true, () -> {}));
            assertEquals("OPTIONAL/HANDOVER", db.owner().sql("""
                    SELECT (safe_value->>'mfa') || '/' || (safe_value->>'setupLink')
                      FROM system_setting WHERE setting_key = 'admin.authentication'
                    """).query(String.class).single());
            assertEquals(State.CONFLICT, db.installer(DeploymentEnvironment.PROD).inspect());
        }
    }

    @Test
    void failureRollsBackCredentialsAndRetryCannotOverwriteInstallation() throws SQLException {
        try (var db = new PostgresInstallation()) {
            assertEquals(State.EMPTY, db.installer().inspect());
            assertThrows(IllegalStateException.class, () -> db.install(false, false, () -> {
                db.installer().markTrial();
                throw new IllegalStateException("최초 관리자 저장 중단");
            }));
            assertEquals(State.NEEDS_ADMIN, db.installer().inspect());
            assertFalse(db.installer().trial());
            assertEquals(State.INSTALLED, db.install(false, false, db.installer()::markTrial));
            assertEquals("사용자 관리", db.owner().sql(
                    "SELECT display_name FROM admin_menu WHERE route_key = 'admin-accounts'").query(String.class).single());
            assertTrue(db.installer().trial());
            String hash = db.owner().sql("SELECT password_hash FROM admin_user WHERE password_expires_at <= now()")
                    .query(String.class).single();
            String id = db.owner().sql("SELECT login_id FROM admin_user").query(String.class).single();
            assertEquals("admin", id);
            assertNotEquals(id, hash);
            assertTrue(new AdminPasswordEncoder().matches(id.toCharArray(), hash));
            assertEquals(State.INSTALLED, db.install(true, true, () -> fail("기존 계정 재생성")));
            db.runtime(sql -> {
                assertEquals(hash, sql.sql("SELECT password_hash FROM admin_user").query(String.class).single());
                assertEquals("REQUIRED/EMAIL", sql.sql("""
                        SELECT (safe_value->>'mfa') || '/' || (safe_value->>'setupLink')
                          FROM system_setting WHERE setting_key = 'admin.authentication'
                        """).query(String.class).single());
                assertEquals(0, sql.sql("UPDATE system_setting SET version = 2 WHERE setting_key = 'admin.authentication'").update());
                assertFalse(sql.sql("SELECT has_schema_privilege(current_schema(), 'CREATE')").query(Boolean.class).single());
            });
        }
    }

    @Test
    void upgradePreservesBootstrapAndRefusesLiveNodes() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.migrateThrough("0.008");
            new FirstAdministrator(pg.installationSource()).create(DeploymentEnvironment.TEST, true, true, () -> {});
            var db = pg.owner();
            var user = db.sql("SELECT user_id FROM admin_user").query(java.util.UUID.class).single();
            var install = pg.installer();
            assertEquals(State.UPGRADE_REQUIRED, install.inspect());
            db.sql("""
                    INSERT INTO node_instance(node_id, node_name, environment, software_version, state, lease_until)
                    VALUES (gen_random_uuid(), 'UPGRADE', 'TEST', 'it', 'STARTING', clock_timestamp() + interval '1 minute')
                    """).update();
            assertThrows(IllegalStateException.class, () -> install.upgrade("backup", "중지 확인"));
            db.sql("UPDATE node_instance SET lease_until = clock_timestamp()").update();
            assertEquals(State.INSTALLED, install.upgrade("backup", "중지 확인"));
            assertEquals(user, db.sql("SELECT user_id FROM admin_user").query(java.util.UUID.class).single());
            assertTrue(db.sql("SELECT safe_value->>'setupLink' = 'HANDOVER' FROM system_setting "
                    + "WHERE setting_key = 'admin.authentication'").query(Boolean.class).single());
        }
    }
}

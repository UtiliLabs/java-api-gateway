package io.utililabs.jag.configuration;

import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.configuration.SchemaInstallation.State;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 실제 migration과 계정 생성의 트랜잭션 경계 및 초기화 중단 복구를 확인한다. */
class SchemaInstallationTest {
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
}

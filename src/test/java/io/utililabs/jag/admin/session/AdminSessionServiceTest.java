package io.utililabs.jag.admin.session;

import io.utililabs.jag.admin.session.AdminSessionService.Hold;
import io.utililabs.jag.admin.session.AdminSessionService.Proof;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 실제 DB에서 제한 단계·기기 표시·다른 노드 세션 회수·설정 링크 단회성을 확인한다. */
class AdminSessionServiceTest {
    @Test
    void sessionAndSetupAreBoundToAccountAndEpoch() throws SQLException {
        try (var db = new PostgresInstallation()) {
            db.install(true, true, () -> {});
            db.runtime(sql -> {
                var sessions = new AdminSessionService(sql);
                UUID user = sql.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
                assertTrue(sessions.allowsPasswordOnly(user));
                String csrf = UUID.randomUUID().toString();
                var device = SessionDevice.from("Windows NT 10.0 Chrome/140");
                var stage = sessions.issue(user, csrf, Proof.PENDING, true, device);
                assertFalse(sessions.current(SessionCredential.of(stage.raw(), csrf), Hold.UPDATE).complete());
                assertTrue(sessions.live(user).isEmpty());
                sessions.revoke(stage.id());
                // 최초 비밀번호가 만료된 상태에서는 제한 세션을 넘을 수 없다.
                sql.sql("UPDATE admin_user SET password_expires_at = now() + interval '1 day'").update();
                var ticket = sessions.issue(user, csrf, Proof.PASSWORD_ONLY, false, device);
                var credential = SessionCredential.of(ticket.raw(), csrf);
                assertTrue(sessions.current(credential, Hold.SHARE).complete());
                assertTrue(sessions.authenticate(SessionCredential.of(ticket.raw(), UUID.randomUUID().toString())).isEmpty());
                assertEquals("Chrome · Windows", sessions.live(user).getFirst().device());
                assertFalse(sessions.revokeOwned(UUID.randomUUID(), ticket.id()));
                assertTrue(sessions.revokeOwned(user, ticket.id()));
                assertThrows(SafeFailure.class, () -> sessions.current(credential, Hold.NONE));
                var next = sessions.issue(user, csrf, Proof.PASSWORD_ONLY, false, device);
                var other = SessionCredential.of(next.raw(), csrf);
                sql.sql("UPDATE admin_user SET auth_epoch = auth_epoch + 1").update();
                assertTrue(sessions.authenticate(other).isEmpty());
                String old = sessions.issueSetup(user);
                String current = sessions.issueSetup(user);
                assertTrue(sessions.consumeSetup(old).isEmpty());
                assertEquals(user, sessions.consumeSetup(current).orElseThrow());
                assertTrue(sessions.consumeSetup(current).isEmpty());
                sql.sql("UPDATE admin_user SET mfa_reenroll = true").update();
                assertFalse(sessions.allowsPasswordOnly(user));
            });
        }
    }
}

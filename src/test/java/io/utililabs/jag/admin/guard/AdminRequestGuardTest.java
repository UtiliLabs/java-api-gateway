package io.utililabs.jag.admin.guard;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.admin.identity.AdminReauthentication;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.SessionCredential;
import io.utililabs.jag.admin.session.SessionDevice;
import io.utililabs.jag.admin.session.web.AdminAuthentication;
import io.utililabs.jag.admin.session.web.AdminRequestTrace;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.SQLException;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** HTTP 인증 경계만 대역으로 제공하고 실제 요청 가드·계정·세션·권한·감사 트랜잭션을 연결한다. */
class AdminRequestGuardTest {
    @Test
    void duplicateMutationAndLateRevocationAreRejected() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(true, true, () -> {});
            var db = pg.owner();
            var user = db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            db.sql("UPDATE admin_user SET password_expires_at = NULL").update();
            var sessions = new AdminSessionService(db);
            var csrf = UUID.randomUUID().toString();
            var ticket = pg.transactions().execute(_ -> sessions.issue(user, csrf,
                    AdminSessionService.Proof.PASSWORD_ONLY, false, SessionDevice.from(null)));
            var credential = SessionCredential.of(requireNonNull(ticket).raw(), csrf);
            var authenticated = mock(AdminAuthentication.class);
            when(authenticated.subject()).thenReturn(sessions.authenticate(credential).orElseThrow());
            when(authenticated.credential()).thenReturn(credential);
            var key = UUID.randomUUID().toString();
            var http = new MockHttpServletRequest("PUT", ManagementApi.ROOT + "/role-groups/OPS/grants");
            http.addHeader(AdminRequestTrace.IDEMPOTENCY, requireNonNull(key));
            var attributes = new ServletRequestAttributes(http);
            var audit = new AdministrationAudit(db);
            var ledger = new AdminChangeLedger(db, audit, pg.transactions(), "TEST");
            var guard = new AdminRequestGuard(db, requireNonNull(pg.transactions().getTransactionManager()), sessions,
                    new AdminAccessQuery(db, "TEST", Set.of()), mock(AdminReauthentication.class), ledger, "TEST", () -> io.utililabs.jag.configuration.ConfigurationSnapshot.EMPTY);
            try {
                RequestContextHolder.setRequestAttributes(attributes);
                SecurityContextHolder.getContext().setAuthentication(authenticated);
                guard.change("role-groups:grant", actor -> audit.record(actor,
                        AuditEntry.of(AuditAction.PERMISSION, "role-groups", null, "OPS").summary("권한 변경")));
                assertTrue(ledger.done(user, key));
                assertFalse(ledger.done(UUID.randomUUID(), key));
                assertThrows(SafeFailure.class, () -> guard.change("role-groups:grant", _ -> fail("중복 실행")));
                assertTrue(guard.download("common-codes", true, false, scope -> scope.create()).booleanValue());
                assertThrows(SafeFailure.class, () -> guard.download("common-codes", false, true,
                        _ -> fail("민감 권한 없는 양식")));
                var other = new org.springframework.transaction.support.TransactionTemplate(requireNonNull(pg.transactions().getTransactionManager()));
                other.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
                assertThrows(SafeFailure.class, () -> guard.read("role-groups:view", _ -> {
                    other.executeWithoutResult(_ -> sessions.revoke(ticket.id()));
                    return "회수 후 응답 금지";
                }));
            } finally {
                SecurityContextHolder.clearContext();
                RequestContextHolder.resetRequestAttributes();
                attributes.requestCompleted();
            }
        }
    }

    @Test
    void perUserLimitReleasesEveryPermitAfterFailure() {
        var limit = new AdminHistoryLimit();
        var user = UUID.randomUUID();
        assertThrows(SafeFailure.class, () -> limit.run(user, () -> limit.run(user, () ->
                limit.run(user, () -> fail("사용자별 조회 한도 초과")))));
        assertTrue(limit.run(user, () -> Boolean.TRUE).booleanValue());
    }
}

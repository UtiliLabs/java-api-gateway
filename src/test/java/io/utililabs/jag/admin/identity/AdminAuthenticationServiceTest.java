package io.utililabs.jag.admin.identity;

import static java.util.Objects.requireNonNull;
import io.javacryptokit.security.Totp;
import io.utililabs.jag.admin.AdminKeyInspection;
import io.utililabs.jag.admin.AdminTestKeys;
import io.utililabs.jag.admin.identity.AdminAuthenticationService.Progress;
import io.utililabs.jag.admin.identity.AdminAuthenticationService.Stage;
import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository;
import io.utililabs.jag.admin.identity.mfa.AdminMfaService;
import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.AdminSessionService.Hold;
import io.utililabs.jag.admin.session.SessionCredential;
import io.utililabs.jag.admin.session.SessionDevice;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.InstallationFinding.Level;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.shared.SafeFailure;
import java.net.URI;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

/** 설치한 DB와 실제 보호 저장소에서 최초 로그인부터 세션 회수·재인증까지 연결한다. */
class AdminAuthenticationServiceTest {
    @TempDir Path directory;
    private final String csrf = MfaProtection.newToken();
    private final String trace = UUID.randomUUID().toString();
    private final SessionDevice device = SessionDevice.from("Windows NT 10.0 Chrome/140");
    private final char[] password = MfaProtection.newToken().toCharArray();
    private AdminAuthenticationService auth;
    private AdminSessionService sessions;
    private AdminKeyInspection keys;

    private SessionCredential credential(Progress step) {
        return SessionCredential.of(step.ticket().raw(), csrf);
    }

    private Progress login() {
        return auth.login("admin", password, csrf, trace, device);
    }

    private UUID installAndChange(PostgresInstallation pg, boolean optional) throws Exception {
        pg.install(optional, optional, () -> {});
        var db = pg.owner();
        var env = AdminTestKeys.create(directory.resolve("인증.p12"));
        var mfa = MfaProtection.load(env, DeploymentEnvironment.TEST);
        var personal = PersonalDataProtection.load(env, DeploymentEnvironment.TEST);
        keys = new AdminKeyInspection(db, mfa, personal);
        sessions = new AdminSessionService(db);
        var accounts = new JdbcAdminAccountRepository(db);
        var audit = new AdministrationAudit(db);
        var access = new AdminAccessQuery(db, "TEST", Set.of());
        var failures = new AdminLoginFailures(accounts, audit, pg.transactions(), "TEST");
        auth = new AdminAuthenticationService(accounts, sessions, new AdminMfaService(db, mfa),
                new AdminPasswordEncoder(), failures, access,
                new SessionViewQuery(accounts, personal, access, "TEST", Set.of("GATEWAY")),
                audit, pg.transactions(), "TEST");
        var first = auth.login("admin", "admin".toCharArray(), csrf, trace, device);
        assertEquals(Stage.CHANGE_PASSWORD, first.stage());
        var limited = credential(first);
        var subject = pg.transactions().execute(_ -> sessions.current(limited, Hold.NONE));
        assertFalse(requireNonNull(subject).complete());
        auth.changePassword(subject, limited, "admin".toCharArray(), password, password.clone(), trace);
        assertTrue(sessions.authenticate(limited).isEmpty());
        return subject.user();
    }

    @Test
    void optionalLoginAndSingleUseLink() throws Exception {
        try (var pg = new PostgresInstallation()) {
            UUID user = installAndChange(pg, true);
            var signedIn = login();
            assertEquals(Stage.AUTHENTICATED, signedIn.stage());
            assertTrue(sessions.authenticate(credential(signedIn)).orElseThrow().passwordOnly());
            var token = pg.transactions().execute(_ -> sessions.issueSetup(user));
            var next = MfaProtection.newToken().toCharArray();
            assertThrows(SafeFailure.class, () -> auth.setup(token, next, password, trace));
            auth.setup(token, next, next.clone(), trace);
            assertTrue(sessions.authenticate(credential(signedIn)).isEmpty());
            assertThrows(SafeFailure.class, () -> auth.setup(token, next, next.clone(), trace));
            assertThrows(SafeFailure.class, this::login);
            assertEquals(Stage.AUTHENTICATED, auth.login("admin", next, csrf, trace, device).stage());
        }
    }

    @Test
    void enrollmentAndRecoveryRejectReplay() throws Exception {
        try (var pg = new PostgresInstallation()) {
            installAndChange(pg, false);
            var old = login();
            assertEquals(Stage.ENROLL, old.stage());
            assertEquals(Level.PASS, keys.inspect().level());
            var enroll = login();
            assertTrue(sessions.authenticate(credential(old)).isEmpty());
            String code = authenticator(enroll.uri());
            var activated = auth.verify(credential(enroll), csrf, code, false, trace, device);
            assertEquals(Stage.RECOVERY_CODES, activated.stage());
            assertEquals(8, Set.copyOf(activated.recoveryCodes()).size());
            assertEquals(Level.PASS, keys.inspect().level());
            var challenge = login();
            assertEquals(Stage.MFA, challenge.stage());
            assertThrows(SafeFailure.class, () -> auth.verify(credential(challenge), csrf, code, false, trace, device));
            var recovery = activated.recoveryCodes().getFirst();
            var recovered = auth.verify(credential(challenge), csrf, recovery, true, trace, device);
            assertEquals(Stage.AUTHENTICATED, recovered.stage());
            assertTrue(recovered.recoveryCodes().isEmpty());
            var another = credential(login());
            assertThrows(SafeFailure.class, () -> auth.verify(another, csrf, recovery, true, trace, device));
        }
    }

    /** 인증 앱처럼 이 시험에서 방금 발급한 URI의 Base32 값을 읽고 JCK로 현재 코드를 만든다. */
    private static String authenticator(String uri) {
        var encoded = Arrays.stream(URI.create(uri).getQuery().split("&"))
                .filter(value -> value.startsWith("secret=")).findFirst().orElseThrow().substring(7).replace("=", "");
        byte[] key = new byte[encoded.length() * 5 / 8];
        try {
            int bits = 0, buffer = 0, index = 0;
            for (char c : encoded.toCharArray()) {
                int value = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);
                assertTrue(value >= 0);
                buffer = (buffer << 5) | value;
                bits += 5;
                if (bits >= 8) {
                    bits -= 8;
                    key[index++] = (byte) (buffer >>> bits);
                }
            }
            return Totp.of(key).generate(Instant.now());
        } finally {
            Arrays.fill(key, (byte) 0);
        }
    }
}

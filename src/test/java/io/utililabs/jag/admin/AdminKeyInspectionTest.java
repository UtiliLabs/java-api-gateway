package io.utililabs.jag.admin;

import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.InstallationFinding.Level;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

/** 같은 버전의 다른 설치 키와 손상된 검색 색인을 거절하고 기존 인증 상태를 보존한다. */
class AdminKeyInspectionTest {
    @TempDir Path directory;

    @Test
    void wrongStoreOrIndexFailsBeforeServingRequests() throws Exception {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var original = AdminTestKeys.create(directory.resolve("원본.p12"));
            var other = AdminTestKeys.create(directory.resolve("다른 설치.p12"));
            var mfa = MfaProtection.load(original, DeploymentEnvironment.TEST);
            var personal = PersonalDataProtection.load(original, DeploymentEnvironment.TEST);
            var check = new AdminKeyInspection(db, mfa, personal);
            var id = db.sql("SELECT user_id FROM admin_user WHERE login_id = 'admin'").query(UUID.class).single();
            var session = UUID.randomUUID();
            var enrolled = mfa.enroll(id, "admin", session);
            var email = personal.seal(Field.EMAIL, id, "사용자@example.invalid");
            db.sql("""
                    UPDATE admin_user SET mfa_secret_enc = :secret, mfa_enabled = true, mfa_last_step = 123,
                           email_enc = :email, email_bidx = :idx WHERE user_id = :id
                    """).param("secret", mfa.activate(enrolled.cipher(), id, session))
                    .param("email", email.cipher()).param("idx", email.index()).param("id", id).update();
            assertEquals(Level.PASS, check.inspect().level());
            assertEquals(Level.FAIL, new AdminKeyInspection(db, MfaProtection.load(other, DeploymentEnvironment.TEST),
                    personal).inspect().level());
            assertEquals(Level.FAIL, new AdminKeyInspection(db, mfa,
                    PersonalDataProtection.load(other, DeploymentEnvironment.TEST)).inspect().level());
            db.sql("UPDATE admin_user SET email_bidx = :idx WHERE user_id = :id")
                    .param("idx", new byte[32]).param("id", id).update();
            assertEquals(Level.FAIL, check.inspect().level());
            assertEquals(123L, db.sql("SELECT mfa_last_step FROM admin_user").query(Long.class).single());
        }
    }
}

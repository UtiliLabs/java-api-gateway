package io.utililabs.jag.bootstrap.setup;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 설치와 저널 복구의 명령·대상·확인 범위를 구분한다. */
class SetupOptionsTest {
    @Test
    void missingRangeRequiresSeparateConfirmation() {
        var boot = java.util.UUID.randomUUID().toString();
        var target = "TEST/db/jag/GW-01/" + boot + "/30-35/CORRUPTED";
        var args = new String[]{"journal", "confirm-gap", "--instance", "GW-01", "--operator", "담당자",
                "--reason", "격리 복원 대조", "--boot", boot, "--from-seq", "30", "--to-seq", "35",
                "--loss", "CORRUPTED", "--target", target, "--approve", "journal-confirm-gap", "--json"};
        var options = SetupOptions.parse(args);
        assertTrue(options.confirmed(target));
        assertFalse(options.confirmed(target.replace("30-35", "30-36")));
        args[13] = "29";
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(args));
        args[13] = "35";
        args[15] = "DELAYED";
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(args));
    }

    @Test
    void journalApprovalBindsOperationAndNode() {
        var args = new String[]{"journal", "recover", "--path", "/opt/jag", "--instance", "GW-01",
                "--operator", "operator", "--reason", "디스크 복구", "--target", "TEST/db/jag/GW-01",
                "--approve", "journal-recover", "--json"};
        var load = SetupOptions.parse(args);
        assertTrue(load.confirmed("TEST/db/jag/GW-01"));
        assertFalse(load.confirmed("TEST/db/jag/GW-02"));
        args[1] = "replay-held";
        assertFalse(SetupOptions.parse(args).confirmed("TEST/db/jag/GW-01"));
        args[1] = "import";
        assertFalse(SetupOptions.parse(args).confirmed("TEST/db/jag/GW-01"));
        args[13] = "journal-import";
        assertTrue(SetupOptions.parse(args).confirmed("TEST/db/jag/GW-01"));
        args[0] = "setup";
        args[1] = "journal_replay";
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(args));
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(new String[]{"journal", "recover"}));
    }

    @Test
    void unattendedChangesBindToExactTargetAndCommand() {
        var upgrade = SetupOptions.parse(new String[]{"setup", "upgrade", "--backup-ref", "backup",
                "--drain-ref", "drained", "--target", "TEST/db/jag", "--approve", "upgrade", "--json"});
        assertTrue(upgrade.confirmed("TEST/db/jag"));
        assertFalse(upgrade.confirmed("PROD/db/jag"));
        assertFalse(upgrade.interactive());
        assertFalse(SetupOptions.parse(new String[]{"setup", "init", "--target", "TEST/db/jag",
                "--approve", "upgrade"}).confirmed("TEST/db/jag"));
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(
                new String[]{"setup", "recover", "--backup-ref", "id", "--reason", "복원"}));
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(
                new String[]{"setup", "takeover", "--instance", "NODE", "--reason", "교체", "--operator", "a\nb"}));
        assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(
                new String[]{"setup", "check", "--target", "TEST/db/jag"}));
    }

    @Test
    void authenticationOptionsAreIndependentAndExplicit() {
        var defaults = SetupOptions.parse(new String[]{"setup", "init"});
        assertNull(defaults.value(SetupOptions.MFA));
        assertNull(defaults.value(SetupOptions.SETUP_LINK));
        var offline = SetupOptions.parse(new String[]{"setup", "init", "--setup-link", "handover"});
        assertEquals("handover", offline.value(SetupOptions.SETUP_LINK));
        assertNull(offline.value(SetupOptions.MFA));
        var optional = SetupOptions.parse(new String[]{"setup", "init", "--mfa", "optional", "--setup-link", "email"});
        assertEquals("optional", optional.value(SetupOptions.MFA));
        assertEquals("email", optional.value(SetupOptions.SETUP_LINK));
        for (String[] bad : new String[][] {
                {"setup", "init", "--setup-link", "auto"},
                {"setup", "init", "--mfa", "off"},
                {"setup", "init", "--mfa", "required", "--mfa", "optional"},
                {"setup", "status", "--mfa", "optional"},
                {"setup", "upgrade", "--backup-ref", "b", "--drain-ref", "d", "--setup-link", "handover"}
        }) {
            assertThrows(IllegalArgumentException.class, () -> SetupOptions.parse(bad));
        }
    }

    @Test
    void verifyAcceptsOnlyHostWithoutOtherUriParts() {
        for (String host : new String[]{"console.example.invalid", "192.0.2.1", "2001:db8::1", "[::1]"}) {
            var parsed = SetupOptions.parse(new String[]{"setup", "verify", "--host", host});
            assertEquals(host.replace("[", "").replace("]", ""), parsed.value(SetupOptions.HOST));
        }
        for (String host : new String[]{"name@other", "console:8443", "console/", "name?x", "name#x", "[::1]:443"}) {
            assertThrows(IllegalArgumentException.class, () ->
                    SetupOptions.parse(new String[]{"setup", "verify", "--host", host}));
        }
    }
}

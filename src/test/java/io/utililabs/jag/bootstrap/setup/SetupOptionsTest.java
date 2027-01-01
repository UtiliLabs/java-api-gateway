package io.utililabs.jag.bootstrap.setup;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 인증 방식을 고르는 인자는 최초 설치에서만 허용한다. */
class SetupOptionsTest {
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
}

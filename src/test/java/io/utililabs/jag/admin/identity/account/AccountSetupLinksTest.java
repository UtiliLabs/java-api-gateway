package io.utililabs.jag.admin.identity.account;

import io.utililabs.jag.admin.SetupLinkDelivery;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.shared.SafeFailure;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 메일 서버가 전혀 없는 설치와 메일로만 전달하는 설치의 실패 경계를 비교한다. */
class AccountSetupLinksTest {
    @Test
    void isolatedSiteNeverResolvesMail() throws Exception {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, true, () -> {});
            var links = new AccountSetupLinks(pg.owner(), () -> fail("직접 전달에서 메일을 조회했습니다."));
            assertFalse(links.policy().optionalMfa());
            assertTrue(links.check());
            var token = MfaProtection.newToken();
            var delivery = links.deliver("operator", null, token, true);
            assertSame(token, delivery.token());
            assertNull(delivery.to());
            assertFalse(delivery.toString().contains(token));
        }
    }

    @Test
    void mailFailureNeverExposesLink() throws Exception {
        try (var pg = new PostgresInstallation()) {
            pg.install(true, false, () -> {});
            var mail = mock(SetupLinkDelivery.class);
            var links = new AccountSetupLinks(pg.owner(), () -> mail);
            assertTrue(links.policy().optionalMfa());
            assertThrows(SafeFailure.class, links::check);
            when(mail.available()).thenReturn(true);
            assertFalse(links.check());
            when(mail.send(anyString(), anyString(), anyString())).thenThrow(new IllegalStateException());
            var result = links.deliver("operator", "operator@example.invalid", MfaProtection.newToken(), false);
            assertFalse(result.accepted());
            assertNull(result.token());
            assertNotEquals("operator@example.invalid", result.to());
        }
    }
}

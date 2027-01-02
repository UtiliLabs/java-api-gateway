package io.utililabs.jag.bootstrap.node;

import static java.util.Objects.requireNonNull;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

/** 서버 요청과 관계없이 설치자가 지정한 관리 화면에만 비밀번호 설정 링크를 연결한다. */
class AccountMailDeliveryTest {
    @Test
    void onlyFixedHttpsConsoleIsAccepted() {
        var env = new MockEnvironment().withProperty("jag.mail.host", "relay.example.invalid")
                .withProperty("jag.mail.from", "gateway@example.invalid");
        for (String address : new String[]{"http://console/admin/ui/", "https://user@console/admin/ui/",
                "https://console/admin/ui/?to=x", "https://console/admin/ui/#other", "https://console/../admin/ui/",
                "https://console:65536/admin/ui/", "https://console/admin/api/"}) {
            assertFalse(AccountMailDelivery.configured(env.withProperty("jag.admin.console-url", requireNonNull(address))).available());
        }
        env.setProperty("jag.admin.console-url", "https://console:8443/jag/admin/ui/");
        assertTrue(AccountMailDelivery.configured(env).available());
        env.setProperty("jag.mail.username", "operator");
        assertFalse(AccountMailDelivery.configured(env).available());
    }
}

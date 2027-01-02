package io.utililabs.jag.oauth;

import io.utililabs.jag.oauth.ClientRegistration.Method;
import io.utililabs.jag.oauth.ClientRegistration.Type;
import io.utililabs.jag.oauth.ClientRegistration.VirtualUse;
import io.utililabs.jag.oauth.OAuthPolicyDocument.Grant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 관리 API와 엑셀이 공유하는 Client 발급 조건 및 인증서 전용 호출자의 경계를 확인한다. */
class ClientRegistrationTest {
    private final UUID issuer=UUID.randomUUID();

    private ClientRegistration confidential(Method method,List<String> networks,List<String> scopes) {
        return new ClientRegistration(issuer,"ATH-01",Type.CONFIDENTIAL,method,List.of(Grant.CLIENT_CREDENTIALS),
                "ORD","API",networks,scopes,List.of("orders"),null,null,List.of(),VirtualUse.DENY);
    }

    private ClientRegistration mobile(Grant grant,String redirect) {
        return new ClientRegistration(issuer,"ATH-01",Type.PUBLIC,Method.NONE,List.of(grant),
                "ORD","APP",List.of(),List.of("orders.read"),List.of("orders"),null,"IDP-01",List.of(redirect),VirtualUse.DENY);
    }

    @Test
    void certificateOnlyAndOAuthCredentialsStaySeparate() {
        var secret=confidential(Method.SECRET_BASIC,List.of("192.0.2.5"),List.of("orders.read"));
        var tls=confidential(Method.TLS_CLIENT_AUTH,List.of("192.0.2.5"),List.of("orders.read"));
        assertNull(new ClientDocument("단독",true,List.of("KEY-01")).registration());
        assertEquals(secret,new ClientDocument("주문",false,List.of(),secret).registration());
        assertThrows(IllegalArgumentException.class,()->new ClientDocument("주문",false,List.of("KEY-01"),secret));
        assertThrows(IllegalArgumentException.class,()->new ClientDocument("주문",false,List.of(),tls));
    }

    @Test
    void publicClientRequiresAuthorizationCodeAndExactRedirect() {
        var redirect="http://[::1]:8080/login";
        assertEquals(List.of(redirect),mobile(Grant.AUTHORIZATION_CODE,redirect).redirects());
        assertThrows(IllegalArgumentException.class,()->mobile(Grant.CLIENT_CREDENTIALS,redirect));
        assertThrows(IllegalArgumentException.class,()->mobile(Grant.AUTHORIZATION_CODE,"https://name@example.invalid/login"));
    }

    @Test
    void duplicateScopesAndEquivalentNetworksAreRejected() {
        assertThrows(IllegalArgumentException.class,()->confidential(Method.SECRET_BASIC,
                List.of("192.0.2.5/24","192.0.2.0/24"),List.of("orders.read")));
        assertThrows(IllegalArgumentException.class,()->confidential(Method.SECRET_BASIC,
                List.of("192.0.2.5"),List.of("orders.read","orders.read")));
    }
}

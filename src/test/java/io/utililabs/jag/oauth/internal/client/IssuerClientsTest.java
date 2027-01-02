package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.oauth.ClientDocument;
import io.utililabs.jag.oauth.ClientRegistration;
import io.utililabs.jag.oauth.ClientRegistration.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.jspecify.annotations.NonNull;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.server.authorization.settings.OAuth2TokenFormat;
import static org.junit.jupiter.api.Assertions.*;

/** 운영 세대마다 고정한 발급자별 읽기 전용 등록 범위와 Spring의 토큰 설정을 대조한다. */
class IssuerClientsTest {
    @Test
    void publicAuthorizationRequiresProofAndConsent() {
        var profile=new ClientRegistration(UUID.randomUUID(),"ATH-01",Type.PUBLIC,Method.NONE,
                List.of(Grant.AUTHORIZATION_CODE,Grant.REFRESH_TOKEN),"ORD","APP",List.of(),
                List.of("orders.read"),List.of("orders"),null,"IDP-01",
                List.of("https://orders.example/callback"),VirtualUse.DENY);
        var item=registration(profile);
        var access=new Access(Format.OPAQUE,null,720,30,profile.audiences(),new Refresh(3600,900,2));
        var client=IssuerClients.compile(item,access);
        assertTrue(client.getClientSettings().isRequireProofKey());
        assertTrue(client.getClientSettings().isRequireAuthorizationConsent());
        assertNull(client.getClientSecret());
        assertEquals(java.util.Set.of(ClientAuthenticationMethod.NONE),client.getClientAuthenticationMethods());
        assertFalse(client.getAuthorizationGrantTypes().contains(AuthorizationGrantType.CLIENT_CREDENTIALS));
        assertEquals(OAuth2TokenFormat.REFERENCE,client.getTokenSettings().getAccessTokenFormat());
        assertFalse(client.getTokenSettings().isReuseRefreshTokens());
        assertEquals(900,client.getTokenSettings().getRefreshTokenTimeToLive().toSeconds());
        assertEquals(720,client.getTokenSettings().getAccessTokenTimeToLive().toSeconds());
    }

    @Test
    void serverAndCaseArePartOfLookup() {
        var profile=new ClientRegistration(UUID.randomUUID(),"ATH-02",Type.CONFIDENTIAL,Method.SECRET_BASIC,
                List.of(Grant.CLIENT_CREDENTIALS),"ORD","API",List.of("192.0.2.4"),List.of("orders.read"),
                List.of("orders"),null,null,List.of(),VirtualUse.DENY);
        var item=registration(profile);
        var access=new Access(Format.JWT,Algorithm.RS256,600,0,profile.audiences(),null);
        var client=IssuerClients.compile(item,access);
        var clients=new IssuerClients(Map.of("CLI-01",client));
        assertSame(client,clients.findById(client.getId()));
        assertSame(client,clients.findByClientId("CLI-01"));
        assertNull(clients.findByClientId("cli-01"));
        assertNull(new IssuerClients(Map.of()).findById(client.getId()));
        assertEquals(java.util.Set.of(AuthorizationGrantType.CLIENT_CREDENTIALS),client.getAuthorizationGrantTypes());
        assertEquals(OAuth2TokenFormat.SELF_CONTAINED,client.getTokenSettings().getAccessTokenFormat());
        assertThrows(UnsupportedOperationException.class,()->clients.save(client));
    }

    private ConfigurationItem<@NonNull ClientDocument> registration(ClientRegistration profile) {
        return new ConfigurationItem<>(UUID.randomUUID(),UUID.randomUUID(),1,ClientDocument.TYPE,"CLI-01",
                new ClientDocument("주문 조회",true,List.of(),profile),null,"ab".repeat(32));
    }
}

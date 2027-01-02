package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.oauth.ClientDocument;
import io.utililabs.jag.oauth.OAuthPolicyDocument.Access;
import io.utililabs.jag.oauth.OAuthPolicyDocument.Format;
import io.utililabs.jag.oauth.OAuthPolicyDocument.Grant;
import java.time.Duration;
import static java.util.Objects.requireNonNull;
import java.util.HashMap;
import java.util.Map;
import org.jspecify.annotations.NonNull;
import org.jspecify.annotations.Nullable;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.settings.OAuth2TokenFormat;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;

/**
 * 발급 서버 하나에 속하는 승인본만 제공한다. 세대 교체 전까지 불변이고 요청 중 DB를 읽지 않는다.
 * 자격 증명과 긴급 차단은 별도 인증 단계에서 확인한다. 등록 조회 자체는 인증 성공을 의미하지 않는다.
 */
public final class IssuerClients implements RegisteredClientRepository {
    private final Map<String,RegisteredClient> byCode;
    private final Map<String,RegisteredClient> byId;

    IssuerClients(Map<String,RegisteredClient> clients) {
        byCode=Map.copyOf(clients);
        var ids=new HashMap<String,RegisteredClient>();
        for (var client:byCode.values()) {
            if (ids.put(client.getId(),client)!=null) throw new IllegalStateException("Client 내부 ID가 중복되었습니다.");
        }
        byId=Map.copyOf(ids);
    }

    /** 서버별 허용 범위를 대조한 등록본을 한 번만 변환한다. 갱신의 절대 기한과 횟수는 계열 단위로 추가 검사한다. */
    static RegisteredClient compile(ConfigurationItem<? extends ClientDocument> item,Access access) {
        var profile=item.document().registration();
        var method=switch (profile.method()) {
            case SECRET_BASIC -> ClientAuthenticationMethod.CLIENT_SECRET_BASIC;
            case SECRET_POST -> ClientAuthenticationMethod.CLIENT_SECRET_POST;
            case PRIVATE_KEY_JWT -> ClientAuthenticationMethod.PRIVATE_KEY_JWT;
            case TLS_CLIENT_AUTH -> ClientAuthenticationMethod.TLS_CLIENT_AUTH;
            case NONE -> ClientAuthenticationMethod.NONE;
        };
        var code=profile.grants().contains(Grant.AUTHORIZATION_CODE);
        var settings=ClientSettings.builder().requireProofKey(code).requireAuthorizationConsent(code).build();
        var tokens=TokenSettings.builder().reuseRefreshTokens(false)
                .accessTokenTimeToLive(requireNonNull(Duration.ofSeconds(access.seconds())))
                .accessTokenFormat(access.format()==Format.JWT ? OAuth2TokenFormat.SELF_CONTAINED : OAuth2TokenFormat.REFERENCE);
        if (profile.grants().contains(Grant.REFRESH_TOKEN))
            tokens.refreshTokenTimeToLive(requireNonNull(Duration.ofSeconds(access.refresh().idle())));
        var client=RegisteredClient.withId(requireNonNull(item.id().toString()))
                .clientId(requireNonNull(item.code())).clientName(requireNonNull(item.document().name()))
                .clientAuthenticationMethod(method).clientSettings(settings).tokenSettings(tokens.build());
        for (var grant:profile.grants()) client.authorizationGrantType(switch (grant) {
            case CLIENT_CREDENTIALS -> AuthorizationGrantType.CLIENT_CREDENTIALS;
            case AUTHORIZATION_CODE -> AuthorizationGrantType.AUTHORIZATION_CODE;
            case REFRESH_TOKEN -> AuthorizationGrantType.REFRESH_TOKEN;
        });
        profile.redirects().forEach(uri->client.redirectUri(requireNonNull(uri)));
        profile.scopes().forEach(scope->client.scope(requireNonNull(scope)));
        return client.build();
    }

    /** 동적 등록으로 승인 절차를 우회할 수 없다. 항상 예외를 반환한다. */
    @Override public void save(@NonNull RegisteredClient client) {
        throw new UnsupportedOperationException("Client는 관리 콘솔의 승인 설정에서만 변경할 수 있습니다.");
    }

    /** 현재 발급 서버에 속하지 않는 내부 식별자는 null이다. */
    @Override public @Nullable RegisteredClient findById(@NonNull String id) { return byId.get(id); }

    /** 대소문자·공백 변환 없이 등록한 Client 코드를 대조하며 일치하지 않으면 null이다. */
    @Override public @Nullable RegisteredClient findByClientId(@NonNull String clientId) { return byCode.get(clientId); }
}

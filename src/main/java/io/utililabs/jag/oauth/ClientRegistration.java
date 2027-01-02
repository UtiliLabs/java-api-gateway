package io.utililabs.jag.oauth;

import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.configuration.ScopeReference;
import io.utililabs.jag.shared.SourceNetworks;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.Grant;

/** 자체 발급 서버의 Client 기본 설정이다. Secret·토큰·거래 grant와 긴급 차단 상태는 포함하지 않는다. */
public record ClientRegistration(UUID serverId,String server,Type type,Method method,List<Grant> grants,
                                 String system,String channel,List<String> networks,List<String> scopes,
                                 List<String> audiences,String accessPolicy,String identityProvider,
                                 List<String> redirects,VirtualUse virtualUse) {
    /** 등록한 뒤에는 변경할 수 없는 자격 증명 보관 유형이다. */
    public enum Type { CONFIDENTIAL, PUBLIC }
    /** 인증 서버에서 검증할 방식이다. NONE은 공개 Client의 인가 코드 흐름에만 사용한다. */
    public enum Method { SECRET_BASIC, SECRET_POST, PRIVATE_KEY_JWT, TLS_CLIENT_AUTH, NONE }
    /** 개발·검증 환경의 추가 허용 조건이다. 운영 환경은 이 값과 무관하게 가상 응답을 거부한다. */
    public enum VirtualUse { DENY, ALLOW }

    /** 단건·이관·엑셀 모두 같은 조합 규칙을 거친다. 등록된 URI는 변환하지 않고 정확히 비교한다. */
    public ClientRegistration {
        if (serverId==null || type==null || method==null || virtualUse==null)
            throw new IllegalArgumentException("인증 서버, Client 유형, 인증 방식과 가상 응답 이용을 확인하세요.");
        ConfigurationCode.require(server);
        if (accessPolicy!=null) ConfigurationCode.require(accessPolicy);
        if (identityProvider!=null) ConfigurationCode.require(identityProvider);
        if (system==null || system.isBlank() || channel==null || channel.isBlank())
            throw new IllegalArgumentException("호출 시스템과 허용 채널을 선택하세요.");
        grants=unique(grants,true);
        redirects=unique(redirects,grants.contains(Grant.AUTHORIZATION_CODE));
        validateFlow(type,method,grants,identityProvider,redirects);
        networks=unique(networks,type==Type.CONFIDENTIAL);
        // 거래 사용 권한에서도 검사하는 주소 범위와 같은 자원 상한을 적용한다.
        if (networks.size()>256) throw new IllegalArgumentException("허용 IP/CIDR은 256개까지 지정하세요.");
        networks=unique(networks.stream().<String>map(SourceNetworks::canonical).toList(),false);
        scopes=unique(scopes,true);
        scopes.forEach(scope->ScopeReference.key(serverId,scope));
        audiences=unique(audiences,true);
        if (audiences.stream().anyMatch(text->text.isBlank())) throw new IllegalArgumentException("Audience를 선택하세요.");
    }

    private static void validateFlow(Type type,Method method,List<Grant> grants,String identityProvider,
                                     List<String> redirects) {
        var code=grants.contains(Grant.AUTHORIZATION_CODE);
        if ((type==Type.PUBLIC)!=(method==Method.NONE) || type==Type.PUBLIC && grants.contains(Grant.CLIENT_CREDENTIALS)
                || !code && grants.contains(Grant.REFRESH_TOKEN))
            throw new IllegalArgumentException("Client 유형과 인증 방식, 인가 코드와 갱신 Grant 조합을 확인하세요.");

        if (code!=(identityProvider!=null) || !code && !redirects.isEmpty())
            throw new IllegalArgumentException("인가 코드 방식에만 업무 IdP와 S256용 Redirect URI를 지정하세요.");
        redirects.forEach(OAuthAddress::requireRedirect);
    }

    private static <T> List<T> unique(List<T> values,boolean required) {
        if (values==null || required && values.isEmpty() || values.stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(values).size()!=values.size())
            throw new IllegalArgumentException("필수 항목이 없거나 목록의 값이 중복되었습니다.");
        return List.copyOf(values);
    }
}

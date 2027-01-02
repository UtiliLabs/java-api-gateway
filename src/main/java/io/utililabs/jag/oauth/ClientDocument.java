package io.utililabs.jag.oauth;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationLink;
import io.utililabs.jag.configuration.ConfigurationType;
import java.util.List;
import java.util.ArrayList;
import io.utililabs.jag.configuration.ScopeReference;
import com.fasterxml.jackson.annotation.JsonInclude;

/** 업무 호출자의 승인 버전이다. 인증서 교체 기간에는 같은 호출자에 여러 공개 인증서를 연결한다. */
public record ClientDocument(String name, boolean enabled, List<String> certificates,
                             @JsonInclude(JsonInclude.Include.NON_NULL) ClientRegistration registration)
        implements ConfigurationDocument {
    /** 인증서 전용 등록의 기존 문서와 승인 해시를 유지한다. */
    public ClientDocument(String name,boolean enabled,List<String> certificates) {
        this(name,enabled,certificates,null);
    }

    /** 관리와 게이트웨이가 같은 승인 문서를 해석한다. */
    public static final ConfigurationType<@NonNull ClientDocument> TYPE =
            new ConfigurationType<>(ConfigurationKind.CLIENT, "clients", ClientDocument.class, 1, false, true);

    /** 인증서가 없는 Client에는 인증서 방식의 권한이 생기지 않는다. */
    public ClientDocument {
        if (certificates==null || certificates.stream().anyMatch(java.util.Objects::isNull)
                || name==null || name.length()>200 || name.chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("Client 이름과 인증서 항목을 확인하세요.");
        if (registration!=null && (registration.method()==ClientRegistration.Method.TLS_CLIENT_AUTH)==certificates.isEmpty())
            throw new IllegalArgumentException("인증서 방식에만 호출자 인증서가 필요합니다.");
        certificates = List.copyOf(certificates);
        if (name.isBlank() || certificates.size() > 32 || certificates.stream().anyMatch(text -> text.isBlank())
                || certificates.stream().distinct().count() != certificates.size()) {
            throw new IllegalArgumentException("Client 이름과 중복되지 않는 인증서 목록을 확인하세요.");
        }
    }

    /** 인증서별 자산 참조를 저장하므로 사용 중인 자산을 삭제할 수 없다. */
    @Override
    public List<ConfigurationLink> links() {
        var links=new ArrayList<ConfigurationLink>();
        for (var code:certificates) links.add(new ConfigurationLink("CLIENT_CERT",code,ConfigurationKind.KEY_ASSET,code,null));
        var profile=registration;
        if (profile!=null) {
            links.add(ConfigurationLink.to("AUTH_SERVER",ConfigurationKind.AUTH_SERVER,profile.server()));
            if (profile.accessPolicy()!=null)
                links.add(ConfigurationLink.to("ACCESS",ConfigurationKind.ACCESS_POLICY,profile.accessPolicy()));
            if (profile.identityProvider()!=null)
                links.add(ConfigurationLink.to("IDP",ConfigurationKind.BUSINESS_IDP,profile.identityProvider()));
            for (var scope:profile.scopes()) links.add(new ConfigurationLink("SCOPE",scope,ConfigurationKind.SCOPE,
                    ScopeReference.key(profile.serverId(),scope),null));
            for (var audience:profile.audiences()) links.add(code("AUDIENCE",audience));
            links.add(code("SYSTEM_CODE",profile.system()));
            links.add(code("CHANNEL",profile.channel()));
        }
        return List.copyOf(links);
    }

    private static ConfigurationLink code(String group,String code) {
        return new ConfigurationLink(group,code,ConfigurationKind.COMMON_CODE,group,code);
    }
}

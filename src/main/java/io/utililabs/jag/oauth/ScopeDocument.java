package io.utililabs.jag.oauth;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import java.util.*;

/** 발급 서버마다 독립된 Scope다. 허용 거래가 비어 있으면 호출할 수 있는 거래가 없다. */
public record ScopeDocument(UUID serverId,String server,String scope,String name,String description,
                            boolean enabled,List<String> trades) implements ScopeReference.Definition {
    /** 식별자는 발급 서버의 불변 ID와 Scope 원문으로 구성한다. */
    public static final ConfigurationType<@NonNull ScopeDocument> TYPE=
            new ConfigurationType<>(ConfigurationKind.SCOPE,"scopes",ScopeDocument.class,1,false,true);

    /** 발급 서버·업무 ID와 목록형 참조를 검사한다. 중복 거래나 빈 식별자는 허용하지 않는다. */
    public ScopeDocument {
        ScopeReference.key(serverId,scope);
        ConfigurationCode.require(server);
        if (name==null || name.isBlank() || name.length()>80 || name.chars().anyMatch(Character::isISOControl)
                || description!=null && description.length()>500)
            throw new IllegalArgumentException("Scope 이름과 설명 길이를 확인하세요.");
        if (trades==null || new HashSet<>(trades).size()!=trades.size())
            throw new IllegalArgumentException("허용 거래 목록이 없거나 중복되었습니다.");
        trades.forEach(ConfigurationCode::require);
        trades=List.copyOf(trades);
    }

    /** 거래 양식과 관리 API가 같은 발급 서버 식별자를 사용한다. */
    @Override public ScopeReference reference() { return new ScopeReference(serverId,server,scope); }

    /** 업무 ID만 표시하고 공통 저장기는 대상 객체와 버전을 확인한다. */
    @Override public List<ConfigurationLink> links() {
        var links=new ArrayList<ConfigurationLink>();
        links.add(ConfigurationLink.to("AUTH_SERVER",ConfigurationKind.AUTH_SERVER,server));
        for (var trade:trades) links.add(new ConfigurationLink("ALLOWED_API",trade,ConfigurationKind.TRADE,trade,null));
        return List.copyOf(links);
    }
}

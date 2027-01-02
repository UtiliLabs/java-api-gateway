package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import java.util.UUID;
import io.utililabs.jag.shared.SafeFailure;
import java.util.stream.Stream;

/** 서로 다른 발급 서버의 동명 Scope를 구분하는 설정 참조다. 이 참조 자체는 호출 권한이 아니다. */
public record ScopeReference(UUID serverId,String server,String scope) {
    /** 발급자와 원문을 보존한다. 화면 표시 코드만으로 식별하지 않는다. */
    public ScopeReference {
        ConfigurationCode.require(server);
        key(serverId,scope);
    }

    /** 정의 소유 모듈이 다른 업무에 공개하는 최소 정보다. */
    public interface Definition extends ConfigurationDocument {
        /** 활성 서버와 대조할 참조를 반환한다. */
        ScopeReference reference();
    }

    /** 콜론을 포함한 Scope도 앞의 고정 길이 UUID와 구분된다. 발급 시 원문을 그대로 비교한다. */
    public static String key(UUID serverId,String scope) {
        if (serverId==null || scope==null || !scope.matches("[A-Za-z0-9][A-Za-z0-9._:-]{0,63}"))
            throw new IllegalArgumentException("인증 서버를 선택하고 Scope ID를 영문·숫자로 시작하는 1~64자로 입력하세요.");
        return serverId.toString().replace("-","")+":"+scope;
    }

    /** 신청·승인에 고정할 참조를 만든다. */
    public ConfigurationLink link() {
        return ConfigurationLink.to("SCOPE",ConfigurationKind.SCOPE,key(serverId,scope));
    }

    /** 초안에서 기존 연결을 제거할 때도 원래 Scope와 인증 서버를 볼 수 있어야 한다. */
    static void requireAccess(ManagementActor actor, ConfigurationSnapshot base, ConfigurationDocument document) {
        for (var link:document.links()) {
            if (link.kind()!=ConfigurationKind.SCOPE) continue;
            var target=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
            actor.requireObject(target.type().menu()+":view",target.id());
            if (!(target.document() instanceof Definition definition)) throw SafeFailure.conflict();
            actor.requireObject("auth-policies:view",definition.reference().serverId());
        }
    }

    /** 같은 운영 세대에서 조회할 수 있는 활성 정의와 발급 서버의 교집합만 제공한다. */
    public static Stream<ScopeReference> available(ConfigurationSnapshot base, ManagementActor actor) {
        var definitions=actor.scope("scopes:view");
        var servers=actor.scope("auth-policies:view");
        if (!definitions.present() || !servers.present()) return Stream.empty();
        return base.items().values().stream()
            .filter(item->item.type().kind()==ConfigurationKind.SCOPE && item.document().enabled()
                    && definitions.allows(item.id()) && item.document() instanceof Definition)
            .map(item->((Definition)item.document()).reference())
            .filter(ref->servers.allows(ref.serverId()) && base.find(ConfigurationKind.AUTH_SERVER,ref.server())
                    .filter(server->server.id().equals(ref.serverId()) && server.document().enabled()).isPresent());
    }
}

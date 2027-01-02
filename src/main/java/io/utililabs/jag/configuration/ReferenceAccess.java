package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;

/** 기존 참조를 제거하거나 교체하는 경우에도 이전과 새 대상의 객체 조회 범위를 확인한다. */
final class ReferenceAccess {
    private ReferenceAccess() {}

    /** 수신 채널 단독 변경도 운영 그룹의 동기화 권한을 따른다. 운영본을 한 번만 순회한다. */
    static boolean canSyncOwners(ManagementActor actor,ConfigurationSnapshot base,java.util.List<String> channels) {
        if (channels.isEmpty()) return true;
        var changed=java.util.Set.copyOf(channels);
        for (var group:base.all(ConfigurationKind.ALERT_CHANNEL)) {
            if (group.document().links().stream().noneMatch(link->changed.contains(link.code()))) continue;
            var menu=group.type().menu();
            if (!actor.scope(menu+":view").allows(group.id()) || !actor.scope(menu+":sync").allows(group.id())) return false;
        }
        return true;
    }

    static void requireAccess(ManagementActor actor,ConfigurationSnapshot base,ConfigurationDocument document) {
        for (var link:document.links()) {
            if (link.kind()!=ConfigurationKind.SCOPE && link.kind()!=ConfigurationKind.CEL
                    && link.kind()!=ConfigurationKind.FORWARD) continue;
            var target=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
            actor.requireObject(target.type().menu()+":view",target.id());
            if (link.kind()==ConfigurationKind.SCOPE) {
                if (!(target.document() instanceof ScopeReference.Definition definition)) throw SafeFailure.conflict();
                actor.requireObject("auth-policies:view",definition.reference().serverId());
            }
        }
    }
}

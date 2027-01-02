package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import java.util.List;
import java.util.UUID;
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

    /** 반려·회수한 후보에서 제거한 참조도 운영 중이면 변경 전 권한 대조에 포함한다. */
    static void requirePrevious(ManagementActor actor,ConfigurationSnapshot base,ConfigurationItem<?> latest) {
        requireAccess(actor,base,latest.document());
        var active=base.items().get(latest.id());
        if (active!=null && !active.version().equals(latest.version())) requireAccess(actor,base,active.document());
    }

    // 거래에서 값 설정 ID를 그대로 유지하는 작업과 연결을 바꾸는 작업을 구분한다.
    static boolean assignment(ConfigurationDocument document,ConfigurationLink link) {
        return document instanceof ConfigurationTopology.Trade && link.kind()==ConfigurationKind.FORWARD;
    }

    private static List<ConfigurationLink> assignments(ConfigurationDocument document) {
        return document.links().stream().filter(link->assignment(document,link)).toList();
    }

    /** 방향도 연결의 일부다. 미적용 후보를 기존 연결로 인정하지 않는다. */
    static void requireAssignments(ManagementActor actor,ConfigurationSnapshot base,ConfigurationSnapshot destination,
                                   UUID object,ConfigurationDocument document) {
        if (!(document instanceof ConfigurationTopology.Trade)) return;
        var active=object==null?null:base.items().get(object);
        var before=active==null?List.<ConfigurationLink>of():assignments(active.document());
        var after=assignments(document);
        if (before.equals(after)) return;
        actor.requireObject("apis:edit",object);
        actor.requireObject("apis:assign",object);
        for (var link:before) requirePolicy(actor,base,link);
        for (var link:after) requirePolicy(actor,destination,link);
    }

    private static void requirePolicy(ManagementActor actor,ConfigurationSnapshot snapshot,ConfigurationLink link) {
        var policy=snapshot.find(link.kind(),link.code()).orElseThrow(SafeFailure::forbidden);
        actor.requireObject(policy.type().menu()+":view",policy.id());
    }

    static void requireAccess(ManagementActor actor,ConfigurationSnapshot base,ConfigurationDocument document) {
        for (var link:document.links()) {
            if (assignment(document,link)) continue;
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

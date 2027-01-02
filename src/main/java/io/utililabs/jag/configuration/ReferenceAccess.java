package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;

/** 기존 참조를 제거하거나 교체하는 경우에도 이전과 새 대상의 객체 조회 범위를 확인한다. */
final class ReferenceAccess {
    private ReferenceAccess() {}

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

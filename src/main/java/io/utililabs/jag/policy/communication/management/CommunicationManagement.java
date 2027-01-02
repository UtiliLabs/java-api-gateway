package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.PolicyManagement;
import io.utililabs.jag.policy.communication.CommunicationPolicy;
import io.utililabs.jag.shared.ManagementGuard;
import java.util.EnumMap;
import org.jspecify.annotations.NonNull;

/** 정책 유형으로 저장기를 선택한다. 메뉴·권한·승인 여부는 서버에서 다시 확인한다. */
public final class CommunicationManagement {
    private final EnumMap<CommunicationPolicy.@NonNull Kind,Handler> handlers=new EnumMap<CommunicationPolicy.@NonNull Kind,Handler>(CommunicationPolicy.Kind.class);

    /** 정책 유형 수만큼 고정된 처리기를 만들며 요청별 가변 상태를 보관하지 않는다. */
    public CommunicationManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                                   ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        for (var kind:CommunicationPolicy.Kind.values())
            handlers.put(kind,new Handler(kind,guard,authority,batch,submission,audit));
    }

    /** 유형과 업무 ID를 독립적으로 대조한다. */
    public PolicyManagement<@NonNull CommunicationPolicy> handler(CommunicationPolicy.Kind kind) {
        return handlers.get(kind);
    }

    private static final class Handler extends PolicyManagement<@NonNull CommunicationPolicy> {
        Handler(CommunicationPolicy.Kind kind,ManagementGuard guard,ConfigurationAuthority authority,
                ConfigurationBatch batch,ConfigurationBatch.Submission submission,AdministrationAudit audit) {
            super(kind.type(),"통신·비동기 정책",guard,authority,batch,submission,audit);
        }
    }
}

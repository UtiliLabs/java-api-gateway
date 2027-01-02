package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.logconfig.policy.LogPolicy;
import io.utililabs.jag.policy.PolicyManagement;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 파일 예외만 폐기할 수 있다. 상속으로 돌리는 조작과 설정 자체 폐기는 별개다. */
public final class LogRetirement extends PolicyManagement<@NonNull LogPolicy> {
    private final LogExceptionRule rule;

    /** 공통 정책 삭제 절차의 세대·변경 번호·사용처·감사를 재사용한다. */
    public LogRetirement(ManagementGuard guard,LogExceptionRule rule,ConfigurationAuthority authority,
                         ConfigurationBatch batch,ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(LogPolicy.TYPE,"파일 로그 예외",guard,authority,batch,submission,audit);
        this.rule=rule;
    }

    /** 공통 처리와 같은 변경 트랜잭션에서 폐기 원본의 유형과 참조 접근을 확인한다. */
    @Override public ConfigurationAuthority.Receipt retire(String code,long revision,long generation,String reason) {
        return retire(code,revision,generation,reason,(actor,doc)->{
            if (doc.kind()!=LogPolicy.Kind.FILE || doc.scope()==LogPolicy.Scope.ENV) throw SafeFailure.forbidden();
            if (doc.scope()==LogPolicy.Scope.NODE) rule.requireNode(actor,doc.target());
            var active=authority.operating(actor);
            for (var link:doc.links()) {
                var target=active.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
                actor.requireObject(target.type().menu()+":view",target.id());
            }
        });
    }
}

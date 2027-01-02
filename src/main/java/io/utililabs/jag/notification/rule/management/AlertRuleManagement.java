package io.utililabs.jag.notification.rule.management;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.rule.*;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 알림 조건 시험에서 실제 발송과 운영 사건 저장 경로를 호출하지 않는다. */
public final class AlertRuleManagement extends ConfigurationPolicyService<@NonNull AlertRule> {
    private static final String OPERATE=AlertRule.TYPE.menu()+":operate";

    /** 일반 저장·결재·동기화는 공통 정책 처리기에서 수행한다. */
    public AlertRuleManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(AlertRule.TYPE,"알림 발송 규칙",guard,authority,batch,submission,audit);
    }

    @Override protected void checkDetail(ManagementActor actor,ConfigurationSnapshot current,@NonNull AlertRule rule) {
        for (var link:rule.links()) {
            var ref=current.find(link.kind(),link.code()).orElseThrow(SafeFailure::forbidden);
            actor.requireObject(ref.type().menu()+":view",ref.id());
        }
    }

    @Override public ConfigurationAuthority.Receipt retire(String code,long revision,long generation,String reason) {
        return retire(code,revision,generation,reason,(actor,doc)->checkDetail(actor,authority.operating(actor),doc));
    }

    /** 결과에는 사용한 운영 세대와 문서 요약값을 함께 반환한다. */
    public record Trial(long generation,String digest,AlertCondition.Result result) {}

    /** 승인된 운영본을 시험할 때는 편집 권한이나 미승인 후보를 사용하지 않는다. */
    public Trial applied(String code,long revision,AlertCondition.State previous,AlertCondition.Sample sample) {
        ConfigurationCode.require(code);
        return guard.readScoped(OPERATE,actor->{
            var current=authority.operating(actor);
            var active=current.find(AlertRule.TYPE,code).orElseThrow(SafeFailure::missing);
            actor.requireObject(OPERATE,active.id());
            RowRevision.require(active.revision(),revision);
            checkDetail(actor,current,active.document());
            return evaluate(current.generation(),active.digest(),active.document(),previous,sample);
        });
    }

    /** 편집 중에는 동일한 입력·권한·세대를 검증한 근거가 있어야 한다. */
    public Trial candidate(ConfigurationChange<@NonNull AlertRule> change,ConfigurationBatch.Evidence evidence,
                           AlertCondition.State previous,AlertCondition.Sample sample) {
        return guard.readScoped(OPERATE,actor->{
            var checked=batch.inspectForm(actor,change);
            if (!checked.equals(evidence)) throw SafeFailure.conflict();
            var id=change.revision()==null?null:authority.latest(actor,AlertRule.TYPE,change.code()).id();
            actor.requireObject(OPERATE,id);
            return evaluate(checked.generation(),checked.checks().getFirst().digest(),change.requiredDocument(),previous,sample);
        });
    }

    private static Trial evaluate(long generation,String digest,AlertRule rule,
                                  AlertCondition.State previous,AlertCondition.Sample sample) {
        if (sample==null) throw SafeFailure.invalid("sample","시험 관측값을 입력하세요.");
        var state=previous==null?new AlertCondition.State(null,null,null):previous;
        try {
            return new Trial(generation,digest,AlertCondition.evaluate(rule,state,sample));
        } catch (IllegalArgumentException invalid) {
            throw SafeFailure.invalid("sample",invalid.getMessage());
        }
    }
}

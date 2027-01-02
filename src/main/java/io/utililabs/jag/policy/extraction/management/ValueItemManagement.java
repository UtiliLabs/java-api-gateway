package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import java.util.List;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.ValueSample;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public final class ValueItemManagement {
    private static final String MENU=ValueItemDocument.TYPE.menu();
    private final ManagementGuard guard;
    private final AdministrationAudit audit;
    private final ConfigurationAuthority authority;
    private final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;

    /** 관리 노드의 저장·승인 경계만 공유하며 실행 중인 설정을 직접 교체하지 않는다. */
    public ValueItemManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        this.audit=audit;
        this.guard=guard;
        this.authority=authority;
        this.batch=batch;
        this.submission=submission;
    }

    /** 후보와 실제 적용본을 분리한다. 아직 적용한 적 없는 항목은 운영 변경 번호가 없다. */
    public record Detail(String code,long revision,Long appliedRevision,ValueItemDocument document,
                         boolean edit,boolean status,boolean create,boolean sync,boolean delete,boolean referenced,ConfigurationAuthority.Impact impact) {}

    /** 현재 환경에서 볼 수 있는 항목과 참조 영향만 반환한다. */
    public Detail detail(String code) {
        ConfigurationCode.require(code);
        return guard.readScoped(MENU+":view",actor->{
            var item=authority.latest(actor,ValueItemDocument.TYPE,code);
            var current=authority.operating(actor);
            var active=current.find(ValueItemDocument.TYPE,code);
            return new Detail(code,item.revision(),active.map(row->row.revision()).orElse(null),item.document(),
                    actor.scope(MENU+":edit").allows(item.id()) && actor.scope(MENU+":request").allows(item.id()),
                    actor.scope(MENU+":status").allows(item.id()),
                    ObjectActions.of(actor,MENU).create() && actor.scope(MENU+":request").allows(null),
                    actor.scope(MENU+":sync").allows(item.id()),actor.scope(MENU+":delete").allows(item.id()),
                    referenced(current,code),authority.impact(actor,item,null));
        });
    }

    private static boolean referenced(ConfigurationSnapshot current,String code) {
        return current.items().values().stream().anyMatch(owner->owner.document().links().stream()
                .anyMatch(link->link.kind()==ConfigurationKind.VALUE_ITEM && link.code().equals(code)));
    }

    /** 사용 중지 적용과 참조 해제를 재검사한다. 조회 권한이 없는 사용처의 이름을 반환하지 않는다. */
    public ConfigurationAuthority.Receipt retire(String code,long revision,long generation,String reason) {
        ConfigurationCode.require(code);
        return guard.changeObject(MENU+":delete",actor->{
            var item=authority.latest(actor,ValueItemDocument.TYPE,code);
            actor.requireObject(MENU+":delete",item.id());
            RowRevision.require(item.revision(),revision);
            authority.impact(actor,item,generation);
            var current=authority.operating(actor);
            if (item.document().enabled() || current.find(ValueItemDocument.TYPE,code)
                    .filter(row->row.version().equals(item.version())).isEmpty())
                throw SafeFailure.rejected("CONFIG.ENABLED","사용 중지를 적용한 뒤 삭제하세요.");
            if (referenced(current,code))
                throw SafeFailure.rejected("CONFIG.IN_USE","사용처에서 이 항목의 연결을 먼저 해제하세요.");
            if (reason==null || reason.isBlank() || reason.length()>500 || reason.chars().anyMatch(Character::isISOControl))
                throw SafeFailure.invalid("reason","삭제 사유를 한 줄로 1~500자 입력하세요.");
            var result=authority.apply(actor,reason.strip(),List.of(ConfigurationChange.retire(ValueItemDocument.TYPE,code,revision)));
            audit.record(actor,AuditEntry.of(AuditAction.DELETE,MENU,item.id(),code).linked(result.approval(),null,result.deployment())
                    .reason(reason.strip()).summary("값 추출 항목 삭제"));
            return result;
        });
    }

    /** 화면에서 편집 중인 설정만 시험하며 설정 저장·승인·외부 송신은 수행하지 않는다. */
    public ValueSample.Result sample(ConfigurationChange<@NonNull ValueItemDocument> change,ValueSample sample) {
        if (sample==null) throw SafeFailure.invalid("sample","시험할 입력을 확인하세요.");
        var evidence=guard.readScoped(MENU+":edit",actor->batch.inspectForm(actor,change));
        return sample.evaluate(change.requiredDocument(),evidence.checks().getFirst().digest());
    }

    /** 검증 결과는 같은 입력·설정 세대와 권한 정책에서만 유효하다. */
    public ConfigurationBatch.Evidence validate(ConfigurationChange<@NonNull ValueItemDocument> change) {
        return guard.readScoped(MENU+":edit",actor->batch.validateForm(actor,change));
    }

    /** 승인 대기 중인 수정은 처리 중인 운영본에 영향을 주지 않는다. */
    public ConfigurationBatch.Result save(ConfigurationChange<@NonNull ValueItemDocument> change,
            ConfigurationBatch.Evidence evidence,String reason,boolean immediate) {
        return guard.changeObject(MENU+":edit",actor->batch.saveForm(actor,change,evidence,reason,submission,immediate));
    }
}

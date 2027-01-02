package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public final class ValueItemManagement {
    private static final String MENU=ValueItemDocument.TYPE.menu();
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;

    /** 관리 노드의 저장·승인 경계만 공유하며 실행 중인 설정을 직접 교체하지 않는다. */
    public ValueItemManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission) {
        this.guard=guard;
        this.authority=authority;
        this.batch=batch;
        this.submission=submission;
    }

    /** 후보와 실제 적용본을 분리한다. 아직 적용한 적 없는 항목은 운영 변경 번호가 없다. */
    public record Detail(String code,long revision,Long appliedRevision,ValueItemDocument document,
                         boolean edit,boolean status,boolean create,boolean sync,ConfigurationAuthority.Impact impact) {}

    /** 현재 환경에서 볼 수 있는 항목과 참조 영향만 반환한다. */
    public Detail detail(String code) {
        ConfigurationCode.require(code);
        return guard.readScoped(MENU+":view",actor->{
            var item=authority.latest(actor,ValueItemDocument.TYPE,code);
            var active=authority.operating(actor).find(ValueItemDocument.TYPE,code);
            return new Detail(code,item.revision(),active.map(row->row.revision()).orElse(null),item.document(),
                    actor.scope(MENU+":edit").allows(item.id()) && actor.scope(MENU+":request").allows(item.id()),
                    actor.scope(MENU+":status").allows(item.id()),
                    ObjectActions.of(actor,MENU).create() && actor.scope(MENU+":request").allows(null),
                    actor.scope(MENU+":sync").allows(item.id()),authority.impact(actor,item,null));
        });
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

package io.utililabs.jag.configuration;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.shared.*;

/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public abstract class ConfigurationPolicyService<T extends ConfigurationDocument> {
    private final String menu;
    private final String title;
    private final ConfigurationType<T> type;
    protected final ManagementGuard guard;
    private final AdministrationAudit audit;
    protected final ConfigurationAuthority authority;
    protected final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;

    /** 업무 모듈이 지정한 형식과 감사 명칭만 사용한다. */
    protected ConfigurationPolicyService(ConfigurationType<T> type,String title,ManagementGuard guard,
            ConfigurationAuthority authority,ConfigurationBatch batch,ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        this.type=type;
        this.menu=type.menu();
        this.title=title;
        this.audit=audit;
        this.guard=guard;
        this.authority=authority;
        this.batch=batch;
        this.submission=submission;
    }

    /** 후보와 실제 적용본을 분리한다. 아직 적용한 적 없는 항목은 운영 변경 번호가 없다. */
    public record Detail<D extends ConfigurationDocument>(String code,long revision,Long appliedRevision,D document,
                         boolean edit,boolean status,boolean create,boolean sync,boolean delete,boolean referenced,ConfigurationAuthority.Impact impact) {}

    /** 현재 환경에서 볼 수 있는 항목과 참조 영향만 반환한다. */
    public Detail<T> detail(String code) {
        ConfigurationCode.require(code);
        return guard.readScoped(menu+":view",actor->{
            var item=authority.latest(actor,type,code);
            var current=authority.operating(actor);
            checkDetail(actor,current,item.document());
            var active=current.find(type,code);
            return new Detail<>(code,item.revision(),active.map(row->row.revision()).orElse(null),item.document(),
                    actor.scope(menu+":edit").allows(item.id()) && (!type.approval() || actor.scope(menu+":request").allows(item.id())),
                    actor.scope(menu+":status").allows(item.id()),
                    ObjectActions.of(actor,menu).create() && (!type.approval() || actor.scope(menu+":request").allows(null)),
                    actor.scope(menu+":sync").allows(item.id()),actor.scope(menu+":delete").allows(item.id()),
                    referenced(current,code),authority.impact(actor,item,null));
        });
    }

    /** 참조 대상을 표시하는 업무는 현재 조회 트랜잭션에서 하위 권한까지 검사한다. */
    protected void checkDetail(ManagementActor actor,ConfigurationSnapshot current,T document) {
        // 하위 권한이 없는 경우 상위 객체의 조회 권한으로 충분하다.
    }

    private boolean referenced(ConfigurationSnapshot current,String code) {
        return current.items().values().stream().anyMatch(owner->owner.document().links().stream()
                .anyMatch(link->link.kind()==type.kind() && link.code().equals(code)));
    }

    /** 사용 중지 적용과 참조 해제를 재검사한다. 조회 권한이 없는 사용처의 이름을 반환하지 않는다. */
    public ConfigurationAuthority.Receipt retire(String code,long revision,long generation,String reason) {
        return retire(code,revision,generation,reason,(_,_) -> {});
    }

    /** 하위 권한이 있는 메뉴는 같은 변경 트랜잭션에서 원본의 대상까지 검사한다. */
    protected final ConfigurationAuthority.Receipt retire(String code,long revision,long generation,String reason,
            java.util.function.BiConsumer<ManagementActor,T> verify) {
        ConfigurationCode.require(code);
        return guard.changeObject(menu+":delete",actor->{
            var item=authority.latest(actor,type,code);
            actor.requireObject(menu+":delete",item.id());
            RowRevision.require(item.revision(),revision);
            verify.accept(actor,item.document());
            authority.impact(actor,item,generation);
            var current=authority.operating(actor);
            if (item.document().enabled() || current.find(type,code)
                    .filter(row->row.version().equals(item.version())).isEmpty())
                throw SafeFailure.rejected("CONFIG.ENABLED","사용 중지를 적용한 뒤 삭제하세요.");
            if (referenced(current,code))
                throw SafeFailure.rejected("CONFIG.IN_USE","사용처에서 이 항목의 연결을 먼저 해제하세요.");
            if (reason==null || reason.isBlank() || reason.length()>500 || reason.chars().anyMatch(Character::isISOControl))
                throw SafeFailure.invalid("reason","삭제 사유를 한 줄로 1~500자 입력하세요.");
            var result=authority.retireApplied(actor,reason.strip(),item);
            audit.record(actor,AuditEntry.of(AuditAction.DELETE,menu,item.id(),code).linked(result.approval(),null,result.deployment())
                    .reason(reason.strip()).summary(title+" 삭제"));
            return result;
        });
    }

    /** 검증 결과는 같은 입력·설정 세대와 권한 정책에서만 유효하다. */
    public ConfigurationBatch.Evidence validate(ConfigurationChange<T> change) {
        return guard.readScoped(menu+":edit",actor->batch.validateForm(actor,change));
    }

    /** 승인 대기 중인 수정은 처리 중인 운영본에 영향을 주지 않는다. */
    public ConfigurationBatch.Result save(ConfigurationChange<T> change,
            ConfigurationBatch.Evidence evidence,String reason,boolean immediate) {
        return guard.changeObject(menu+":edit",actor->batch.saveForm(actor,change,evidence,reason,submission,immediate));
    }
}

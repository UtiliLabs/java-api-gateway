package io.utililabs.jag.operations.control;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.DraftWorkbook.Original;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 편집 상태에서만 예약 또는 삭제로 한 번 전환한다. 승인된 통제의 취소는 별도 경로에서 처리한다. */
final class MaintenanceDraftActions {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final MaintenanceDraftQuery query;
    private final MaintenancePreview preview;
    private final MaintenanceReservations reservations;
    private final AdministrationAudit audit;
    private final JdbcClient db;

    MaintenanceDraftActions(ManagementGuard guard,ConfigurationAuthority authority,MaintenanceDraftQuery query,
                            MaintenancePreview preview,MaintenanceReservations reservations,
                            AdministrationAudit audit,JdbcClient db) {
        this.guard=guard;
        this.authority=authority;
        this.query=query;
        this.preview=preview;
        this.reservations=reservations;
        this.audit=audit;
        this.db=db;
    }

    /** 파일 본문을 다시 받지 않고 저장된 원본의 검증 결과를 확인한다. */
    record Confirmation(UUID version,String validationId,char[] password) {
        @Override public String toString() { return "점검 편집 자료 예약"; }
    }
    /** 삭제 사유만 감사한다. */
    record Deletion(UUID version,String reason) {
        @Override public String toString() { return "점검 편집 자료 삭제"; }
    }

    /** 소유자이면서 삭제 권한이 모든 대상에 유효한 경우만 삭제 버튼을 제공한다. */
    record Detail(Original<MaintenanceDraft> source,boolean deletable) {}

    Detail detail(UUID group) {
        return guard.readScoped("service-controls:edit",actor->{
            var source=load(actor,group,false);
            var access=actor.scope("service-controls:delete-draft");
            var selection=source.document().selection();
            var allowed=selection.targets().isEmpty() ? access.allows(null)
                    : selection.targets().stream().allMatch(t->access.allows(t.object()));
            var owned=allowed && db.sql("""
                    SELECT bool_and(created_by=:owner) FROM operational_override
                    WHERE environment=:env AND control_group_id=:id AND state='DRAFT'
                    """).param("owner",actor.userId()).param("env",actor.environment()).param("id",group)
                    .query(Boolean.class).optional().orElse(false);
            return new Detail(source,owned);
        });
    }

    MaintenancePreview.Result inspect(UUID group,UUID version) {
        return guard.readScoped("service-controls:edit",actor->check(actor,group,load(actor,group,false),version));
    }

    MaintenanceReservations.Receipt schedule(UUID group,Confirmation request) {
        return guard.confirmedObject("service-controls:edit",request.password(),actor->{
            preview.lockEnvironment(actor);
            var saved=load(actor,group,true);
            var checked=check(actor,group,saved,request.version());
            if (!checked.validationId().equals(request.validationId())) throw SafeFailure.conflict();
            var receipt=reservations.register(actor,saved.document(),checked,null);
            retire(actor,group,Math.max(1,saved.document().selection().targets().size()));
            audit.record(actor,AuditEntry.of(AuditAction.SAVE,"service-controls",group,group.toString())
                    .reason(saved.document().reason()).linked(receipt.decision(),null,null)
                    .change("예약 ID",null,receipt.controlGroup()).summary("점검 편집 자료 예약 전환"));
            return receipt;
        });
    }

    private MaintenancePreview.Result check(ManagementActor actor,UUID group,Original<MaintenanceDraft> saved,UUID version) {
        if (!saved.version().equals(version)) throw SafeFailure.conflict();
        return preview.stored(actor,saved.document(),group,version);
    }

    private Original<MaintenanceDraft> load(ManagementActor actor,UUID group,boolean lock) {
        var id=group.toString();
        var item=query.load(actor,authority.operating(actor),List.of(id),lock,"service-controls:edit").get(id);
        if (item==null) throw SafeFailure.missing();
        return item;
    }

    /** 비활성화된 대상도 정리할 수 있도록 현재 운영본 대신 고정된 원본 ID로 소유권과 접근 범위를 대조한다. */
    UUID delete(UUID group,Deletion request) {
        return guard.changeObject("service-controls:delete-draft",actor->{
            var input=InputDocument.of(Map.of("reason",Objects.toString(request.reason(),"")));
            var reason=input.text("reason",500);
            input.finish();
            preview.lockEnvironment(actor);
            var rows=db.sql("""
                    SELECT override_id,target_id,target_kind,created_by FROM operational_override
                    WHERE environment=:env AND control_group_id=:id AND mode='PLANNED'
                      AND state='DRAFT' AND approval_id IS NULL ORDER BY override_id FOR UPDATE
                    """).param("env",actor.environment()).param("id",group).query((rs,_)->{
                        if (!actor.userId().equals(rs.getObject(4,UUID.class))) throw SafeFailure.missing();
                        var id=JdbcRows.value(rs,2,UUID.class);
                        actor.requireObject("service-controls:delete-draft",id);
                        actor.requireObject("service-controls:edit",id);
                        if (id!=null && !actor.scope("API".equals(rs.getString(3))?"apis:view":"adapters:view").allows(id))
                            throw SafeFailure.missing();
                        return JdbcRows.required(rs,1,UUID.class);
                    }).list();
            if (rows.isEmpty()) throw SafeFailure.missing();
            if (!rows.getFirst().equals(request.version())) throw SafeFailure.conflict();
            retire(actor,group,rows.size());
            audit.record(actor,AuditEntry.of(AuditAction.DELETE,"service-controls",group,group.toString())
                    .reason(reason).summary("미사용 점검 편집 자료 삭제"));
            return group;
        });
    }

    private void retire(ManagementActor actor,UUID group,int expected) {
        int rows=db.sql("""
                UPDATE operational_override SET state='DELETED',revision=revision+1
                WHERE control_group_id=:id AND environment=:env AND mode='PLANNED'
                  AND state='DRAFT' AND approval_id IS NULL
                """).param("id",group).param("env",actor.environment()).update();
        if (rows!=expected) throw SafeFailure.conflict();
    }
}

package io.utililabs.jag.operations.control;

import io.utililabs.jag.operations.control.ControlTargets.Kind;
import io.utililabs.jag.operations.control.ControlTargets.Reference;
import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 관리 트랜잭션 안에서 묶음 전체를 읽는다. 쓰기는 환경 세대 행을 잠근 경로에서만 호출한다. */
final class MaintenanceSchedule {
    private final JdbcClient db;

    MaintenanceSchedule(JdbcClient db) {
        this.db=db;
    }

    /** 응답 유실 시 같은 그룹을 다시 조회한다. 변경 번호는 그룹의 모든 대상이 공유한다. */
    record Status(UUID group,long revision,String state,MaintenanceWindow period,ControlTargets selection,
                  boolean beforeStart) {
        boolean pending() { return beforeStart && "SCHEDULED".equals(state); }
    }

    /** 확인 화면에만 제공한다. 사유·응답 본문을 진단 로그에 남기지 않는다. */
    record Detail(Status status,ControlResponse response,String reason,boolean cancellable,boolean editable) {
        @Override public String toString() { return "점검 예약 상세"; }
    }

    Detail detail(ManagementActor actor,UUID group) {
        var status=load(actor,group,false,"service-controls:view");
        // 묶음 공통 응답은 대상 수와 관계없이 한 번만 읽고 중간에 변경되었으면 상세 재조회를 요청한다.
        var data=db.sql("""
                SELECT response_mode,response_status,content_type,charset,response_body,reason
                FROM operational_override WHERE environment=:env AND control_group_id=:id AND revision=:revision
                  AND state=:state AND mode='PLANNED' ORDER BY override_id LIMIT 1
                """).param("env",actor.environment()).param("id",group).param("revision",status.revision())
                .param("state",status.state()).query((rs,_)->{
                    var response=new ControlResponse(ControlResponse.Mode.valueOf(JdbcRows.required(rs,1,String.class)),
                            JdbcRows.value(rs,2,Integer.class),rs.getString(3),rs.getString(4),rs.getString(5));
                    var access=actor.scope("service-controls:operate");
                    var targets=status.selection().targets();
                    boolean allowed=targets.isEmpty()?access.allows(null):targets.stream().allMatch(t->access.allows(t.object()));
                    var edit=actor.scope("service-controls:edit");
                    boolean editable=targets.isEmpty()?edit.allows(null):targets.stream().allMatch(t->edit.allows(t.object()));
                    return new Detail(status,response,JdbcRows.required(rs,6,String.class),
                            allowed && status.pending(),editable && status.pending());
                });
        return JdbcRows.required(JdbcRows.optional(data),SafeFailure::conflict);
    }

    /** 변경 대상은 그대로 유지하고 기간·응답만 다시 확인한다. 대상 교체에는 별도 취소와 등록이 필요하다. */
    record Previous(UUID group,long revision) {
        Previous {
            if (group==null || revision<1) throw SafeFailure.conflict();
        }

        void verify(Status current,ControlTargets selected) {
            var stored=current.selection();
            if (!group.equals(current.group()) || revision!=current.revision() || !current.pending()
                    || stored.kind()!=selected.kind()
                    || !new HashSet<>(stored.targets()).equals(new HashSet<>(selected.targets())))
                throw SafeFailure.conflict();
        }
    }

    void retire(ManagementActor actor,Status current) {
        // 선행 잠금 대기 중 시작 시각이 지날 수 있어 마지막 쓰기에서 DB 시각을 다시 확인한다.
        int rows=db.sql("""
                UPDATE operational_override SET state='CANCELED',revision=revision+1
                WHERE environment=:env AND control_group_id=:id AND revision=:revision
                  AND mode='PLANNED' AND state='SCHEDULED' AND start_at>clock_timestamp()
                """).param("env",actor.environment()).param("id",current.group())
                .param("revision",current.revision()).update();
        if (rows!=Math.max(1,current.selection().targets().size())) throw SafeFailure.conflict();
    }

    private record Row(long revision,String state,MaintenanceWindow period,Kind kind,Reference target,boolean beforeStart) {}

    Status load(ManagementActor actor,UUID group,boolean lock,String permission) {
        var rows=db.sql("""
                SELECT revision,state,start_at,end_at,timezone,target_kind,target_id,channel_key,endpoint_id,
                       start_at>statement_timestamp()
                FROM operational_override WHERE environment=:env AND control_group_id=:id AND mode='PLANNED'
                  AND state NOT IN ('DRAFT','DELETED') ORDER BY override_id
                """+(lock ? " FOR UPDATE" : "")).param("env",actor.environment()).param("id",group)
                .query((rs,_)->{
                    var kind=Kind.valueOf(JdbcRows.required(rs,6,String.class));
                    var window=new MaintenanceWindow(JdbcRows.required(rs,3,OffsetDateTime.class).toInstant(),
                            JdbcRows.required(rs,4,OffsetDateTime.class).toInstant(),JdbcRows.required(rs,5,String.class));
                    var target=kind==Kind.ALL ? null : new Reference(JdbcRows.required(rs,7,UUID.class),
                            rs.getString(8),JdbcRows.value(rs,9,UUID.class));
                    return new Row(rs.getLong(1),JdbcRows.required(rs,2,String.class),window,kind,target,rs.getBoolean(10));
                }).list();
        if (rows.isEmpty()) throw SafeFailure.missing();
        var first=rows.getFirst();
        var targets=new ArrayList<Reference>();
        for (var row:rows) {
            var id=row.target()==null ? null : row.target().object();
            if (!actor.scope("service-controls:view").allows(id)
                    || id!=null && !actor.scope(row.kind()==Kind.API ? "apis:view" : "adapters:view").allows(id))
                throw SafeFailure.missing();
            actor.requireObject(permission,id);
            if (row.revision()!=first.revision() || !row.state().equals(first.state())
                    || !row.period().equals(first.period()) || row.kind()!=first.kind()) throw SafeFailure.conflict();
            if (row.target()!=null) targets.add(row.target());
        }
        return new Status(group,first.revision(),first.state(),first.period(),new ControlTargets(first.kind(),targets),first.beforeStart());
    }
}

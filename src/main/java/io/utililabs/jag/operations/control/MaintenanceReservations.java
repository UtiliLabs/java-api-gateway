package io.utililabs.jag.operations.control;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.TimeOrderedId;
import java.sql.Types;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 계획 점검의 시스템 결정·대상 전체·감사를 한 관리 트랜잭션에서 확정한다. 긴급 차단은 이 경로에서 받지 않는다. */
final class MaintenanceReservations {
    private final ManagementGuard guard;
    private final MaintenancePreview preview;
    private final JdbcClient db;
    private final AdministrationAudit audit;

    MaintenanceReservations(ManagementGuard guard,MaintenancePreview preview,JdbcClient db,AdministrationAudit audit) {
        this.guard=guard;
        this.preview=preview;
        this.db=db;
        this.audit=audit;
    }

    /** 단건 예약을 요청한다. 비밀번호는 공통 재인증 처리기가 비교 직후 지운다. */
    record Request(MaintenanceDraft draft,String validationId,char[] password) {
        @Override public String toString() { return "점검 예약"; }
    }

    /** DB 접수만 확인한다. 노드의 실행·해제를 보장하는 응답으로 쓰지 않는다. */
    record Receipt(UUID controlGroup,UUID decision,MaintenanceWindow period) {}

    Receipt schedule(Request request) {
        return guard.confirmedObject("service-controls:edit",request.password(),actor->{
            var draft=request.draft();
            if (draft==null) throw SafeFailure.invalid("draft","점검 설정을 입력하세요.");
            var checked=preview.confirm(actor,draft,request.validationId());
            var group=TimeOrderedId.next();
            var decision=TimeOrderedId.next();
            var targets=JsonMapper.shared().writeValueAsString(checked.preview().impact().targets());
            recordDecision(actor,group,decision,draft,checked,targets);
            reserve(actor,group,decision,draft,checked.preview(),targets);
            audit.record(actor,AuditEntry.of(AuditAction.SAVE,"service-controls",group,group.toString())
                    .linked(decision,null,null).reason(draft.reason()).summary("계획 점검 예약"));
            return new Receipt(group,decision,checked.preview().period());
        });
    }

    private void recordDecision(ManagementActor actor,UUID group,UUID decision,MaintenanceDraft draft,
                                MaintenancePreview.Result checked,String targets) {
        // 응답 본문을 승인 원장에 복제하지 않는다. 검증 식별자에는 입력과 확인된 영향 범위가 포함된다.
        int count=db.sql("""
                WITH evidence AS (
                    SELECT jsonb_build_object('decisionBy','SYSTEM','operation','MAINTENANCE',
                        'environment',CAST(:env AS text),'controlGroup',CAST(:groupId AS uuid),
                        'generation',CAST(:generation AS bigint),'revision',1,'scope',CAST(:kind AS text),
                        'targets',CAST(:targets AS jsonb),'validation',CAST(:validation AS text)) AS payload
                )
                INSERT INTO approval_request(approval_id,kind,environment,actor,target_ref,requested_payload,
                    digest,validation_digest,validated_at,status,request_reason,decision_reason,submitted_at,decided_at)
                SELECT :decision,'OPERATION',:env,:actor,CAST(:groupId AS text),payload,
                    sha256(convert_to(CAST(payload AS text),'UTF8')),decode(:validation,'hex'),
                    statement_timestamp(),'APPROVED',:reason,'시스템 결정(계획 점검)',statement_timestamp(),statement_timestamp()
                FROM evidence
                """).param("env",actor.environment()).param("actor",actor.userId())
                .param("decision",decision).param("groupId",group).param("kind",draft.selection().kind().name())
                .param("generation",checked.preview().impact().generation()).param("targets",targets)
                .param("reason",draft.reason()).param("validation",checked.validationId()).update();
        if (count!=1) throw SafeFailure.conflict();
    }

    private void reserve(ManagementActor actor,UUID group,UUID decision,MaintenanceDraft draft,
                         MaintenanceDraft.Preview checked,String targets) {
        var period=checked.period();
        var response=draft.response();
        // ALL은 명시한 경우만 한 행으로 만든다. 일반 대상의 빈 목록을 전체 차단으로 바꾸지 않는다.
        int rows=db.sql("""
                WITH chosen AS (
                    SELECT reference,version FROM jsonb_to_recordset(CAST(:targets AS jsonb))
                        AS t(reference jsonb,version uuid)
                    UNION ALL SELECT NULL,NULL WHERE :kind='ALL'
                )
                INSERT INTO operational_override(override_id,control_group_id,environment,target_kind,target_id,
                    target_version_id,channel_key,endpoint_id,mode,start_at,end_at,timezone,priority,
                    response_mode,response_status,content_type,charset,response_body,state,reason,
                    created_by,approval_id,epoch)
                SELECT gen_random_uuid(),:groupId,:env,:kind,CAST(reference->>'object' AS uuid),
                    version,reference->>'channel',CAST(reference->>'endpoint' AS uuid),'PLANNED',
                    :begin,:finish,:zone,0,:mode,:status,:content,:charset,:body,'SCHEDULED',:reason,
                    :actor,:decision,:epoch
                FROM chosen WHERE statement_timestamp()<:begin
                """).param("targets",targets).param("kind",draft.selection().kind().name()).param("groupId",group)
                .param("env",actor.environment()).param("actor",actor.userId()).param("decision",decision)
                .param("begin",period.start().atOffset(ZoneOffset.UTC)).param("finish",period.end().atOffset(ZoneOffset.UTC))
                .param("zone",period.zone()).param("epoch",checked.impact().generation()).param("reason",draft.reason())
                .param("mode",response.mode().name()).param("status",response.status(),Types.SMALLINT)
                .param("content",response.contentType(),Types.VARCHAR).param("charset",response.charset(),Types.VARCHAR)
                .param("body",response.body(),Types.VARCHAR).update();
        if (rows!=Math.max(1,checked.impact().targets().size())) throw SafeFailure.conflict();
    }
}

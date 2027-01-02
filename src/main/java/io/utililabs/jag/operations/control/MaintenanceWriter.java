package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.Types;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 점검 자료 저장의 단일 경로다. 승인 결정이 없는 편집 자료는 예약으로 등록할 수 없다. */
final class MaintenanceWriter {
    private final JdbcClient db;

    MaintenanceWriter(JdbcClient db) { this.db=db; }

    void insert(ManagementActor actor,UUID group,UUID decision,MaintenanceDraft draft,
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
                    :begin,:finish,:zone,0,:mode,:status,:content,:charset,:body,:state,:reason,
                    :actor,:decision,:epoch
                FROM chosen WHERE statement_timestamp()<:begin
                """).param("targets",targets).param("kind",draft.selection().kind().name()).param("groupId",group)
                .param("env",actor.environment()).param("actor",actor.userId()).param("decision",decision,Types.OTHER)
                .param("state",decision==null?"DRAFT":"SCHEDULED")
                .param("begin",period.start().atOffset(ZoneOffset.UTC)).param("finish",period.end().atOffset(ZoneOffset.UTC))
                .param("zone",period.zone()).param("epoch",checked.impact().generation()).param("reason",draft.reason())
                .param("mode",response.mode().name()).param("status",response.status(),Types.SMALLINT)
                .param("content",response.contentType(),Types.VARCHAR).param("charset",response.charset(),Types.VARCHAR)
                .param("body",response.body(),Types.VARCHAR).update();
        if (rows!=Math.max(1,checked.impact().targets().size())) throw SafeFailure.conflict();
    }
}

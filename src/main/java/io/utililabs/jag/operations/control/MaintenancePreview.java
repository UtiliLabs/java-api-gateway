package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 검증 시각은 관리 DB에서 읽고 동일 환경·로그인·운영 세대에만 확인 결과를 사용한다. */
final class MaintenancePreview {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final JdbcClient db;

    MaintenancePreview(ManagementGuard guard,ConfigurationAuthority authority,JdbcClient db) {
        this.guard=guard;
        this.authority=authority;
        this.db=db;
    }

    /** 검증 식별자는 자격 증명이 아니다. 실제 저장 권한은 매 요청마다 다시 확인한다. */
    record Result(MaintenanceDraft.Preview preview,boolean overlapping,String validationId) {}

    Result inspect(MaintenanceDraft draft) {
        return guard.readScoped("service-controls:edit",actor->inspect(actor,draft));
    }

    Result confirm(ManagementActor actor,MaintenanceDraft draft,String validationId) {
        if (validationId==null || validationId.length()!=64) throw SafeFailure.conflict();
        // 예약·취소가 같은 환경에서 동시에 다른 중첩 결과를 확정하지 않도록 활성 세대 행을 먼저 잠근다.
        db.sql("SELECT generation FROM active_release WHERE environment=:env FOR UPDATE")
                .param("env",actor.environment()).query(Long.class).single();
        var checked=inspect(actor,draft);
        if (!checked.validationId().equals(validationId)) throw SafeFailure.conflict();
        return checked;
    }

    private Result inspect(ManagementActor actor,MaintenanceDraft draft) {
        var base=authority.operating(actor);
        var now=db.sql("SELECT clock_timestamp()").query(OffsetDateTime.class).single().toInstant();
        var preview=draft.validate(base,actor,now);
        var overlap=overlap(actor,draft,preview.period());
        return new Result(preview,!overlap.isEmpty(),binding(actor,draft,preview,overlap));
    }

    // [시작,종료) 구간으로 비교한다. 다른 통제의 대상·사유·건수는 응답으로 내보내지 않는다.
    private String overlap(ManagementActor actor,MaintenanceDraft draft,MaintenanceWindow period) {
        return db.sql("""
                WITH selected AS (
                    SELECT * FROM jsonb_to_recordset(CAST(:targets AS jsonb))
                        AS t(object uuid, channel text, endpoint uuid)
                ), matching AS (
                    SELECT DISTINCT o.control_group_id,o.revision
                      FROM operational_override o
                     WHERE o.environment=:env AND o.state IN ('ACTIVE','SCHEDULED')
                       AND o.start_at<:finish AND (o.end_at IS NULL OR o.end_at>:begin)
                       AND (o.target_kind='ALL' OR :kind='ALL' OR EXISTS (
                           SELECT 1 FROM selected s WHERE s.object=o.target_id
                             AND s.channel IS NOT DISTINCT FROM o.channel_key
                             AND (s.endpoint IS NULL OR o.endpoint_id IS NULL OR s.endpoint=o.endpoint_id)))
                )
                SELECT COALESCE(string_agg(control_group_id::text||':'||revision,',' ORDER BY control_group_id,revision),'')
                FROM matching
                """).param("targets",JsonMapper.shared().writeValueAsString(draft.selection().targets()))
                .param("kind",draft.selection().kind().name()).param("env",actor.environment())
                .param("begin",period.start().atOffset(java.time.ZoneOffset.UTC))
                .param("finish",period.end().atOffset(java.time.ZoneOffset.UTC)).query(String.class).single();
    }

    static String binding(ManagementActor actor,MaintenanceDraft draft,MaintenanceDraft.Preview preview,String overlap) {
        try {
            var data=List.<Object>of(actor.environment(),actor.sessionId(),actor.userId(),draft,preview,overlap);
            var digest=MessageDigest.getInstance("SHA-256").digest(JsonMapper.shared().writeValueAsBytes(data));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("검증 식별자를 만들 수 없습니다.",failure);
        }
    }
}

package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.operations.control.MaintenanceSchedule.Previous;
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

    private final MaintenanceSchedule schedule;

    MaintenancePreview(ManagementGuard guard,ConfigurationAuthority authority,JdbcClient db,MaintenanceSchedule schedule) {
        this.schedule=schedule;
        this.guard=guard;
        this.authority=authority;
        this.db=db;
    }

    /** 검증 식별자는 자격 증명이 아니다. 실제 저장 권한은 매 요청마다 다시 확인한다. */
    record Result(MaintenanceDraft.Preview preview,boolean overlapping,String validationId) {}

    /** 검색 결과가 잘렸으면 사용자가 검색어를 좁힐 수 있게 알린다. */
    record Options(boolean global,List<ControlTargetCatalog.Choice> items,boolean more) {}

    Options options(ControlTargets.Kind kind,String text,int size) {
        if (text.length()>100 || size<1 || size>io.utililabs.jag.shared.ListQuery.MAX_SIZE)
            throw SafeFailure.invalid("query","검색어 길이와 조회 건수를 확인하세요.");
        return guard.readScoped("service-controls:edit",actor->{
            var scope=actor.scope("service-controls:view").intersect(actor.scope("service-controls:edit"));
            if (!scope.present()) throw SafeFailure.forbidden();
            var catalog=new ControlTargetCatalog(authority.operating(actor),actor);
            var targets=catalog.choices(kind,scope,text.strip().toLowerCase(java.util.Locale.ROOT),size+1);
            return new Options(scope.allows(null),targets.stream().limit(size).toList(),targets.size()>size);
        });
    }

    Result inspect(MaintenanceDraft draft) {
        return guard.readScoped("service-controls:edit",actor->inspect(actor,draft,null));
    }

    Result replacement(Previous previous,MaintenanceDraft draft) {
        return guard.readScoped("service-controls:edit",actor->{
            if (draft==null) throw SafeFailure.invalid("draft","점검 설정을 입력하세요.");
            previous.verify(schedule.load(actor,previous.group(),false,"service-controls:edit"),draft.selection());
            return inspect(actor,draft,previous);
        });
    }

    Result confirm(ManagementActor actor,MaintenanceDraft draft,String validationId,Previous previous) {
        if (validationId==null || validationId.length()!=64) throw SafeFailure.conflict();
        lockEnvironment(actor);
        var current=previous==null ? null : schedule.load(actor,previous.group(),true,"service-controls:edit");
        if (previous!=null) previous.verify(current,draft.selection());
        var checked=inspect(actor,draft,previous);
        if (!checked.validationId().equals(validationId)) throw SafeFailure.conflict();
        // 뒤따르는 시스템 결정·신규 예약·감사 중 하나라도 실패하면 기존 예약 취소도 롤백된다.
        if (current!=null) schedule.retire(actor,current);
        return checked;
    }

    void lockEnvironment(ManagementActor actor) {
        // 예약·취소가 같은 환경에서 동시에 다른 중첩 결과를 확정하지 않도록 활성 세대 행을 먼저 잠근다.
        db.sql("SELECT generation FROM active_release WHERE environment=:env FOR UPDATE")
                .param("env",actor.environment()).query(Long.class).single();
    }

    Result stored(ManagementActor actor,MaintenanceDraft draft,java.util.UUID group,java.util.UUID version) {
        return inspect(actor,draft,null,group+"/"+version+"/");
    }

    private Result inspect(ManagementActor actor,MaintenanceDraft draft,Previous previous) {
        return inspect(actor,draft,previous,"");
    }

    private Result inspect(ManagementActor actor,MaintenanceDraft draft,Previous previous,String source) {
        var base=authority.operating(actor);
        var now=db.sql("SELECT clock_timestamp()").query(OffsetDateTime.class).single().toInstant();
        var preview=draft.validate(base,actor,now);
        var overlap=overlap(actor,draft.selection().kind(),preview.period(),ControlOverlap.candidates(base,draft.selection()),previous);
        var evidence=previous==null ? overlap : previous.group()+"/"+previous.revision()+"/"+overlap;
        return new Result(preview,!overlap.isEmpty(),binding(actor,draft,preview,source+evidence));
    }

    // [시작,종료) 구간으로 비교한다. 다른 통제의 대상·사유·건수는 응답으로 내보내지 않는다.
    private String overlap(ManagementActor actor,ControlTargets.Kind kind,MaintenanceWindow period,
                           List<ControlTargets.Reference> candidates,Previous previous) {
        return db.sql("""
                WITH selected AS (
                    SELECT * FROM jsonb_to_recordset(CAST(:targets AS jsonb))
                        AS t(object uuid, channel text, endpoint uuid)
                ), relevant AS (
                    SELECT o.control_group_id,o.revision,o.target_kind,o.target_id,o.channel_key,o.endpoint_id
                      FROM operational_override o
                     WHERE o.environment=:env AND o.state IN ('ACTIVE','SCHEDULED')
                       AND o.start_at<:finish AND (o.end_at IS NULL OR o.end_at>:begin)
                       AND o.control_group_id IS DISTINCT FROM CAST(:previous AS uuid)
                ), matching AS (
                    SELECT control_group_id,revision FROM relevant WHERE target_kind='ALL' OR :kind='ALL'
                    UNION
                    SELECT o.control_group_id,o.revision FROM relevant o JOIN selected s ON s.object=o.target_id
                       AND s.channel IS NOT DISTINCT FROM o.channel_key
                       AND (s.endpoint IS NULL OR o.endpoint_id IS NULL OR s.endpoint=o.endpoint_id)
                )
                SELECT COALESCE(string_agg(control_group_id::text||':'||revision,',' ORDER BY control_group_id,revision),'')
                FROM matching
                """).param("targets",JsonMapper.shared().writeValueAsString(candidates))
                .param("previous",previous==null ? null : previous.group(),java.sql.Types.OTHER)
                .param("kind",kind.name()).param("env",actor.environment())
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

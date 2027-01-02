package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.UUID;
import java.util.HexFormat;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 점검과 긴급 차단의 권한은 분리하고 대상 검색·중첩·확인값 계산은 공유한다. */
final class ControlInspection {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final JdbcClient db;

    ControlInspection(ManagementGuard guard,ConfigurationAuthority authority,JdbcClient db) {
        this.guard=guard;
        this.authority=authority;
        this.db=db;
    }

    /** 검색 결과가 잘렸으면 사용자가 검색어를 좁힐 수 있게 알린다. */
    record Options(boolean global,List<ControlTargetCatalog.Choice> items,boolean more) {}

    Options planned(ControlTargets.Kind kind,String text,int size) {
        return options(kind,text,size,"service-controls:edit");
    }

    Options emergency(ControlTargets.Kind kind,String text,int size) {
        return options(kind,text,size,"service-controls:operate");
    }

    private Options options(ControlTargets.Kind kind,String text,int size,String permission) {
        if (text.length()>100 || size<1 || size>io.utililabs.jag.shared.ListQuery.MAX_SIZE)
            throw SafeFailure.invalid("query","검색어 길이와 조회 건수를 확인하세요.");
        return guard.readScoped(permission,actor->{
            var scope=actor.scope("service-controls:view").intersect(actor.scope(permission));
            if (!scope.present()) throw SafeFailure.forbidden();
            var catalog=new ControlTargetCatalog(authority.operating(actor),actor);
            var targets=catalog.choices(kind,scope,text.strip().toLowerCase(java.util.Locale.ROOT),size+1);
            return new Options(scope.allows(null),targets.stream().limit(size).toList(),targets.size()>size);
        });
    }

    /** 긴급 통제는 시작 예약과 종료 예약을 입력받지 않는다. 명시적인 해제까지 중첩을 검사한다. */
    record Emergency(ControlTargets selection,String reason,ControlResponse response) {
        Emergency {
            if (selection==null) throw SafeFailure.invalid("targets","통제 대상을 선택하세요.");
            if (response==null) throw SafeFailure.invalid("response","차단 응답을 선택하세요.");
            reason=ControlInspection.reason(reason);
        }

        @Override public String toString() { return "긴급 차단 확인"; }
    }

    /** 현재 시점의 영향이다. 실행 번호나 인스턴스 반영 결과로 사용할 수 없다. */
    record Impact(ControlTargetCatalog.Impact impact,int status,boolean overlapping,String validationId) {}

    Impact preview(Emergency request) {
        return guard.readScoped("service-controls:operate",actor->inspect(actor,request));
    }

    private Impact inspect(ManagementActor actor,Emergency request) {
        var scope=actor.scope("service-controls:view").intersect(actor.scope("service-controls:operate"));
        if (!scope.present()) throw SafeFailure.forbidden();
        var base=authority.operating(actor);
        var codes=base.part(io.utililabs.jag.configuration.CodeBook.class);
        var selection=request.selection();
        if (!codes.codes("CONTROL_TARGET").contains(selection.kind().name()))
            throw SafeFailure.invalid("targets","활성 통제 대상 유형을 선택하세요.");
        request.response().validate(codes);
        var impact=new ControlTargetCatalog(base,actor).inspect(selection,scope);
        var now=db.sql("SELECT clock_timestamp()").query(java.time.OffsetDateTime.class).single().toInstant();
        var matches=overlap(db,actor,selection.kind(),now,null,ControlOverlap.candidates(base,selection),null);
        return new Impact(impact,request.response().effectiveStatus(),!matches.isEmpty(),
                binding(actor,"EMERGENCY",request,impact,matches));
    }

    static String reason(String value) {
        var input=io.utililabs.jag.shared.InputDocument.of(java.util.Map.of("reason",java.util.Objects.toString(value,"")));
        var reason=input.text("reason",500);
        input.finish();
        return reason;
    }

    // [시작,종료) 구간으로 비교한다. 다른 통제의 대상·사유·건수는 응답으로 내보내지 않는다.
    static String overlap(JdbcClient db,ManagementActor actor,ControlTargets.Kind kind,Instant start,Instant end,
                           List<ControlTargets.Reference> candidates,UUID previous) {
        return db.sql("""
                WITH selected AS (
                    SELECT * FROM jsonb_to_recordset(CAST(:targets AS jsonb))
                        AS t(object uuid, channel text, endpoint uuid)
                ), relevant AS (
                    SELECT o.control_group_id,o.revision,o.target_kind,o.target_id,o.channel_key,o.endpoint_id
                      FROM operational_override o
                     WHERE o.environment=:env AND o.state IN ('ACTIVE','SCHEDULED')
                       AND (CAST(:finish AS timestamptz) IS NULL OR o.start_at<:finish) AND (o.end_at IS NULL OR o.end_at>:begin)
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
                .param("previous",previous,java.sql.Types.OTHER)
                .param("kind",kind.name()).param("env",actor.environment())
                .param("begin",start.atOffset(java.time.ZoneOffset.UTC))
                .param("finish",end==null ? null : end.atOffset(java.time.ZoneOffset.UTC),java.sql.Types.TIMESTAMP_WITH_TIMEZONE).query(String.class).single();
    }

    static String binding(ManagementActor actor,String mode,Object draft,Object preview,String overlap) {
        try {
            var data=List.<Object>of(actor.environment(),actor.sessionId(),actor.userId(),mode,draft,preview,overlap);
            var digest=MessageDigest.getInstance("SHA-256").digest(JsonMapper.shared().writeValueAsBytes(data));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("검증 식별자를 만들 수 없습니다.",failure);
        }
    }
}

package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.logconfig.policy.DatabaseDefaults;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.JdbcRows;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.shared.SafeFailure;
import java.time.*;
import java.time.format.DateTimeFormatter;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 관리자가 보존을 단축할 때만 메타데이터로 예상 범위를 산출한다. 삭제나 본문 조회를 하지 않는다. */
public final class LogRetentionPreview {
    private static final DateTimeFormatter DISPLAY=DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss");
    private static final String ELIGIBLE="""
            WHERE t.environment=:env AND t.state IN ('SUCCESS','FAILED','REJECTED')
              AND t.completed_at IS NOT NULL AND t.result_loaded_at IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM transaction_attempt a WHERE a.tx_id=t.tx_id
                               AND (a.dispatch_state='UNKNOWN' OR a.completed_at IS NULL))
              AND NOT EXISTS (SELECT 1 FROM retention_hold h WHERE (h.valid_until IS NULL OR h.valid_until>:run)
                               AND (h.scope_ref IN (CAST(t.tx_id AS text),CAST(t.api_id AS text),t.api_code,t.environment)
                                    OR h.scope_ref='*'))
            """;
    private static final String HISTORY="""
            SELECT min(t.received_at),max(t.received_at),count(*) FROM transaction_trace t
            """+ELIGIBLE+" AND t.received_at<:cutoff";
    private static final String DETAIL="""
            SELECT min(p.received_at),max(p.received_at),count(*) FROM transaction_payload_log p
              JOIN transaction_trace t ON t.tx_id=p.tx_id AND t.environment=p.environment
              JOIN config_version v ON v.version_id=p.policy_version_id
            """+ELIGIBLE+"""
              AND p.received_at<:cutoff AND v.document#>>'{override,retentionDays}' IS NULL
              AND NOT EXISTS (SELECT 1 FROM retention_hold h WHERE h.scope_ref=CAST(p.payload_id AS text)
                               AND (h.valid_until IS NULL OR h.valid_until>:run))
            """;
    private final JdbcClient db;

    /** 일정은 서버 시간대에 관계없이 해당 정책의 시간대로 계산한다. */
    public LogRetentionPreview(JdbcClient db) { this.db=db; }

    /** 실제 대상이 없는 경우에도 변경 사실과 0건을 표시한다. */
    public record Range(String from,String to,long rows) {}
    /** 변경이 없는 항목은 null이다. */
    public record Impact(Range history,Range detail,String firstRun,String digest) {}

    static boolean shorter(DatabaseDefaults previous,DatabaseDefaults next) {
        return next.retentionDays()<previous.retentionDays() || historyShorter(previous,next);
    }

    private static boolean historyShorter(DatabaseDefaults previous,DatabaseDefaults next) {
        return next.historyRetentionDays()!=null && (previous.historyRetentionDays()==null
                || next.historyRetentionDays()<previous.historyRetentionDays());
    }

    Impact inspect(ManagementActor actor,ConfigurationBatch.Evidence evidence,DatabaseDefaults previous,DatabaseDefaults next) {
        if (!shorter(previous,next)) throw SafeFailure.invalid("retentionDays","보존 단축 항목이 없습니다.");
        var run=firstRun(next);
        var history=historyShorter(previous,next) ? estimate(actor,run,next.historyRetentionDays(),HISTORY) : null;
        var detail=next.retentionDays()<previous.retentionDays() ? estimate(actor,run,next.retentionDays(),DETAIL) : null;
        return new Impact(history,detail,DISPLAY.format(run),digest(actor,evidence,run));
    }

    /** 보존 단축의 검증 세대·변경 번호·입력 문서·첫 실행 시각이 달라지면 다시 확인받는다. */
    void confirm(ManagementActor actor,ConfigurationBatch.Evidence evidence,DatabaseDefaults next,String expected) {
        if (!digest(actor,evidence,firstRun(next)).equals(expected))
            throw SafeFailure.conflict("LOG.PREVIEW_CHANGED","보존 설정 또는 첫 정리 시각이 변경됐습니다. 다시 확인하세요.");
    }

    private String digest(ManagementActor actor,ConfigurationBatch.Evidence evidence,ZonedDateTime run) {
        var check=evidence.checks().getFirst();
        // 같은 운영 환경의 다른 로그인에서 받은 미리보기를 재사용하지 않는다.
        var value=actor.sessionId()+"."+evidence.generation()+"."+check.revision()+"."+check.digest()+"."+run.toEpochSecond();
        return db.sql("SELECT encode(sha256(convert_to(:value,'UTF8')),'hex')")
                .param("value",value).query(String.class).single();
    }

    private ZonedDateTime firstRun(DatabaseDefaults next) {
        var now=db.sql("SELECT CURRENT_TIMESTAMP").query(OffsetDateTime.class).single()
                .atZoneSameInstant(ZoneId.of(next.timezone()));
        var time=LocalTime.parse(next.cleanupTime());
        var run=now.toLocalDate().atTime(time).atZone(now.getZone());
        return run.isAfter(now) ? run : now.toLocalDate().plusDays(1).atTime(time).atZone(now.getZone());
    }

    private Range estimate(ManagementActor actor,ZonedDateTime run,int days,@NonNull String sql) {
        return db.sql(sql).param("env",actor.environment()).param("run",run.toOffsetDateTime())
                .param("cutoff",run.minusDays(days).toOffsetDateTime()).query((rs,_)->{
                    long rows=rs.getLong(3);
                    if (rows==0) return new Range("—","—",0);
                    return new Range(DISPLAY.format(JdbcRows.required(rs,1,OffsetDateTime.class).atZoneSameInstant(run.getZone())),
                            DISPLAY.format(JdbcRows.required(rs,2,OffsetDateTime.class).atZoneSameInstant(run.getZone())),rows);
                }).single();
    }
}

package io.utililabs.jag.configuration.deployment;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 작업 성공과 세대 전체의 복구를 구분한다. 운영 상태 갱신과 과거 버전 복구 모두 같은 원장을 사용한다. */
public final class DeploymentConfirmation {
    private DeploymentConfirmation() {}

    private static final String SETTLED = """
                NOT EXISTS (
                    SELECT 1 FROM operation_job j
                     WHERE j.kind='SYNC' AND j.scope=source.scope AND j.state='PARTIAL'
                       AND j.payload->>'cause'<>'NODE_RESYNC'
                       AND j.payload->>'release'=source.payload->>'release'
                       AND j.payload->>'from'=source.payload->>'from' AND EXISTS (
                """ + NodeResult.OUTSTANDING + """
                       ))
                """;

    /** 현재 재시도는 호출자가 성공을 확인한다. 다른 작업에 남은 미확인 인스턴스가 없어야 한다. */
    static boolean settled(JdbcClient db,UUID job) {
        return Boolean.TRUE.equals(db.sql("SELECT "+SETTLED+"""
                  FROM operation_job source WHERE source.job_id=:job AND source.kind='SYNC'
                """).param("job",job).query(Boolean.class).optional().orElse(false));
    }

    /** 과거 운영 세대와 그때의 불변 스냅샷 식별자다. */
    public record Source(UUID release,long generation) {}

    /** 정상 종료한 작업 중 모든 대상이 확인된 과거 구성만 복구한다. 호출자는 조회 권한을 먼저 확인한다. */
    public static Optional<@org.jspecify.annotations.NonNull Source> restorable(JdbcClient db,String environment,UUID job) {
        return db.sql("""
                SELECT r.snapshot_id,CAST(source.payload->>'from' AS bigint)+1
                  FROM operation_job source JOIN release_snapshot r ON r.snapshot_id=CAST(source.payload->>'release' AS uuid)
                 WHERE source.scope=:env AND source.job_id=:job AND source.kind='SYNC' AND source.state='SUCCESS'
                   AND source.payload->>'cause'<>'NODE_RESYNC' AND r.environment=source.scope
                   AND r.state='RETIRED' AND r.manifest_hash=source.digest AND
                """+SETTLED).param("env",environment).param("job",job)
                .<Source>query((r,_)->new Source(r.getObject(1,UUID.class),r.getLong(2))).optional();
    }
}

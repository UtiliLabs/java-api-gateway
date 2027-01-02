package io.utililabs.jag.configuration.deployment;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 적용 작업의 진행과 인스턴스별 결과를 읽는다. 저장한 화면이 실제로 적용됐는지 확인할 때도 쓴다. */
public final class DeploymentQuery {
    private static final String HISTORY = "deployment-history:view";
    private final JdbcClient db;

    /** 업무 조회와 같은 데이터 원천을 쓴다. */
    public DeploymentQuery(JdbcClient db) {
        this.db = db;
    }

    /** 적용 작업 하나를 읽는다. 요청한 본인이거나 적용 이력 조회 권한이 있어야 한다. 그 밖에는 없는 작업으로 답한다. */
    public Progress find(ManagementActor actor, UUID id) {
        var job = db.sql("""
                SELECT state, last_error, created_at, completed_at, owner FROM operation_job
                 WHERE job_id = :id AND kind = 'SYNC' AND scope = :env
                """).param("id", id).param("env", actor.environment())
                .query((row, n) -> new Job(row.getString("state"), row.getString("last_error"),
                        row.getObject("created_at", OffsetDateTime.class), row.getObject("completed_at", OffsetDateTime.class),
                        row.getObject("owner", UUID.class)))
                .optional().filter(found -> actor.userId().equals(found.owner()) || actor.can(HISTORY))
                .orElseThrow(SafeFailure::missing);
        var targets = db.sql("""
                SELECT n.node_name,
                """ + NodeResult.STATE + """
                       AS state, min(s.reason_code) AS reason, min(s.safe_error) AS error,
                       max(s.acked_at) AS acked_at
                  FROM node_deployment_status s JOIN operation_job j ON j.job_id=s.job_id
                  JOIN node_instance n ON n.node_id = s.node_id
                 WHERE s.job_id = :id GROUP BY j.job_id,s.node_id,s.boot_id,n.node_name ORDER BY n.node_name
                """).param("id", id)
                .query((row, n) -> new Target(row.getString("node_name"), row.getString("state"), row.getString("reason"),
                        row.getString("error"), row.getObject("acked_at", OffsetDateTime.class))).list();
        return new Progress(id, job.state(), job.reason(), job.requestedAt(), job.completedAt(), targets);
    }

    private record Job(String state, String reason, OffsetDateTime requestedAt, OffsetDateTime completedAt, UUID owner) {}

    /**
     * 적용 작업의 현재 상태다.
     *
     * @param state PENDING 대기 · RUNNING 진행 중 · SUCCESS 모두 적용 · PARTIAL 확인되지 않은 대상 있음 · FAILED 적용하지 않음
     * @param reason 끝까지 적용하지 못한 이유 코드. 정상이면 null이다
     */
    public record Progress(UUID id, String state, String reason, OffsetDateTime requestedAt, OffsetDateTime completedAt,
                           List<Target> targets) {}

    /** 인스턴스 하나의 결과다. state는 공통 코드 SYNC의 값이다. */
    public record Target(String instance, String state, String reason, String error, OffsetDateTime checkedAt) {}
}

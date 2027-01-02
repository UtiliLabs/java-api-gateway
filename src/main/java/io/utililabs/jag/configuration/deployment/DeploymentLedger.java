package io.utililabs.jag.configuration.deployment;

import java.sql.Types;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import io.utililabs.jag.shared.TimeOrderedId;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 적용 작업과 인스턴스별 결과를 저장한다. 환경을 잠근 트랜잭션에서만 쓴다. 상태를 옮기는 판단은 하지 않는다. */
final class DeploymentLedger {
    private static final String KIND = "SYNC";
    private final JdbcClient db;

    DeploymentLedger(JdbcClient db) {
        this.db = db;
    }

    /** 같은 대상을 두 번 접수하지 않는다. 호출자는 환경 잠금을 보유한다. */
    void requireAvailable(String environment, DeploymentPlan plan) {
        // 롤백은 확인한 세대 전체가 기준이다. 앞선 작업 뒤에 대기시키면 중간 변경을 조용히 누락할 수 있다.
        if (plan.cause()==DeploymentPlan.Cause.ROLLBACK && (running(environment).isPresent() || waiting(environment).isPresent()))
            throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY","진행 중인 적용이 끝나면 다시 확인하세요.");
        boolean busy = db.sql("""
                SELECT EXISTS (SELECT 1 FROM operation_job j
                    CROSS JOIN LATERAL jsonb_array_elements(j.payload->'changes') AS c(item)
                    WHERE j.scope=:env AND j.kind='SYNC' AND j.state IN ('PENDING','RUNNING')
                      AND CAST(c.item->>'object' AS uuid) IN (:objects))
                """).param("env", environment).param("objects", plan.changes().stream()
                        .map(DeploymentPlan.Change::object).toList()).query(Boolean.class).single();
        if (busy) throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY", "이미 적용 중인 설정입니다.");
    }

    /** 승인 기준의 각 참조를 현재 운영 버전과 비교한다. 순환·공통 참조도 UNION으로 한 번만 방문한다. */
    boolean referencesChanged(DeploymentPlan plan, UUID active) {
        return db.sql("""
                WITH RECURSIVE roots AS (
                    SELECT CAST(item->>'object' AS uuid) AS object_id, CAST(item->>'version' AS uuid) AS version_id
                      FROM jsonb_array_elements(CAST(:changes AS jsonb)) AS c(item)
                ), dependencies(object_id, version_id) AS (
                    SELECT object_id,version_id FROM roots
                    UNION
                    SELECT edge.object_id, previous.to_version_id
                      FROM dependencies d JOIN config_reference edge ON edge.from_version_id=d.version_id
                      LEFT JOIN config_reference previous ON previous.snapshot_id=:base
                           AND previous.object_id=edge.object_id
                )
                SELECT EXISTS (SELECT 1 FROM dependencies d
                    LEFT JOIN config_reference previous ON previous.snapshot_id=:base AND previous.object_id=d.object_id
                    LEFT JOIN config_reference current_ref ON current_ref.snapshot_id=:active AND current_ref.object_id=d.object_id
                    WHERE previous.to_version_id IS DISTINCT FROM current_ref.to_version_id)
                """).param("changes", JsonMapper.shared().writeValueAsString(plan.changes()))
                .param("base", plan.base()).param("active", active).query(Boolean.class).single();
    }

    UUID enqueue(String environment, UUID owner, DeploymentPlan plan, UUID parent) {
        UUID id = TimeOrderedId.next();
        db.sql("""
                INSERT INTO operation_job (job_id, kind, state, scope, owner, payload, parent_job_id, idempotency_key)
                VALUES (:id, 'SYNC', 'PENDING', :env, :owner, CAST(:plan AS jsonb), :parent, :key)
                """).param("id", id).param("env", environment).param("owner", owner, Types.OTHER)
                .param("plan", JsonMapper.shared().writeValueAsString(plan)).param("parent", parent, Types.OTHER)
                .param("key", id.toString()).update();
        return id;
    }

    /** 진행 중인 작업이다. 환경마다 하나뿐이다. */
    Optional<Job> running(String environment) {
        return first(environment, JobState.RUNNING);
    }

    /** 먼저 요청한 대기 작업이다. */
    Optional<Job> waiting(String environment) {
        return first(environment, JobState.PENDING);
    }

    private Optional<Job> first(String environment, JobState state) {
        return db.sql("""
                SELECT job_id, payload, expires_at <= clock_timestamp() AS expired FROM operation_job
                 WHERE kind = :kind AND scope = :env AND state = :state ORDER BY created_at, job_id LIMIT 1
                """).param("kind", KIND).param("env", environment).param("state", state.name())
                .query((row, n) -> new Job(row.getObject("job_id", UUID.class),
                        JsonMapper.shared().readValue(row.getString("payload"), DeploymentPlan.class), row.getBoolean("expired")))
                .optional();
    }

    /** 설정을 적재하고 살아 있는 인스턴스다. 기동 중인 인스턴스는 운영 버전을 따라오므로 대상에 넣지 않는다. */
    List<Target> targets(String environment, boolean gatewayOnly) {
        return db.sql("""
                SELECT node_id, boot_id FROM node_instance
                 WHERE environment = :env AND lease_until > clock_timestamp() AND applied_generation IS NOT NULL
                   AND boot_id IS NOT NULL AND (NOT :gatewayOnly OR service_port IS NOT NULL)
                 ORDER BY node_name FOR SHARE
                """).param("env", environment).param("gatewayOnly", gatewayOnly)
                .query((row, n) -> new Target(row.getObject("node_id", UUID.class),
                        row.getObject("boot_id", UUID.class))).list();
    }

    void begin(UUID job, DeploymentPlan plan, byte[] digest, Collection<Target> targets, int seconds) {
        db.sql("""
                UPDATE operation_job SET state = 'RUNNING', payload = CAST(:plan AS jsonb), digest = :digest,
                       attempt_count = attempt_count + 1, expires_at = clock_timestamp() + make_interval(secs => :seconds)
                 WHERE job_id = :id
                """).param("plan", JsonMapper.shared().writeValueAsString(plan)).param("digest", digest)
                .param("seconds", seconds).param("id", job).update();
        for (var target : targets) {
            for (String menu : plan.menus()) {
                db.sql("""
                        INSERT INTO node_deployment_status (job_id, node_id, boot_id, domain_code, attempt_no,
                                                            target_generation, target_digest, status, requested_at)
                        VALUES (:job, :node, :boot, :menu, 1, :generation, :digest, 'PENDING', clock_timestamp())
                        """).param("job", job).param("node", target.node()).param("boot", target.boot()).param("menu", menu)
                        .param("generation", plan.from() + 1).param("digest", digest).update();
            }
        }
    }

    /** 대상별 결과다. 한 인스턴스의 영역들은 함께 바뀌므로 하나로 본다. 하트비트가 끊기거나 다시 기동한 대상은 떠난 것으로 본다. */
    List<Result> results(UUID job) {
        return db.sql("""
                SELECT s.node_id, min(s.status) AS status, min(s.reason_code) AS reason, min(s.safe_error) AS error,
                       bool_or(n.boot_id IS DISTINCT FROM s.boot_id OR n.lease_until IS NULL OR n.lease_until <= clock_timestamp()) AS gone
                  FROM node_deployment_status s LEFT JOIN node_instance n ON n.node_id = s.node_id
                 WHERE s.job_id = :job GROUP BY s.node_id
                """).param("job", job)
                .query((row, n) -> new Result(row.getObject("node_id", UUID.class), NodeResult.valueOf(row.getString("status")),
                        row.getString("reason"), row.getString("error"), row.getBoolean("gone"))).list();
    }

    /** 아직 답하지 않은 대상을 정리한다. 결과를 모르는 것을 실패나 성공으로 적지 않는다. */
    void abandon(UUID job, NodeResult from, NodeResult to, String reason) {
        db.sql("""
                UPDATE node_deployment_status SET status = :to, reason_code = :reason, acked_at = clock_timestamp()
                 WHERE job_id = :job AND status = :from
                """).param("to", to.name()).param("reason", reason).param("job", job).param("from", from.name()).update();
    }

    void extend(UUID job, int seconds) {
        db.sql("UPDATE operation_job SET expires_at = clock_timestamp() + make_interval(secs => :seconds) WHERE job_id = :id")
                .param("seconds", seconds).param("id", job).update();
    }

    void finish(UUID job, JobState state, String error) {
        db.sql("""
                UPDATE operation_job SET state = :state, last_error = :error, expires_at = NULL,
                       completed_at = clock_timestamp() WHERE job_id = :id
                """).param("state", state.name()).param("error", error, Types.VARCHAR).param("id", job).update();
    }

    /** 적용 작업의 상태다. */
    enum JobState {
        /** 앞선 적용이 끝나기를 기다린다. */
        PENDING,
        /** 대상이 준비하거나 전환하고 있다. */
        RUNNING,
        /** 모든 대상이 새 버전을 쓴다. */
        SUCCESS,
        /** 운영 버전은 바뀌었으나 확인되지 않은 대상이 있다. */
        PARTIAL,
        /** 운영 버전을 바꾸지 않았다. */
        FAILED
    }

    record Job(UUID id, DeploymentPlan plan, boolean expired) {}

    record Target(UUID node, UUID boot) {}

    record Result(UUID node, NodeResult state, String reason, String error, boolean gone) {}
}

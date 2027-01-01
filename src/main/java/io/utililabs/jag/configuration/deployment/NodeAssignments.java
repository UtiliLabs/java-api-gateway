package io.utililabs.jag.configuration.deployment;

import java.sql.Types;
import java.util.Collection;
import java.util.UUID;
import io.utililabs.jag.configuration.NodeIdentity;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 이 인스턴스가 써야 할 구성을 읽고 준비·전환 결과를 남긴다. 다른 기동의 기록은 바꾸지 않는다. */
final class NodeAssignments {
    private final JdbcClient db;
    private final String environment;

    NodeAssignments(JdbcClient db, String environment) {
        this.db = db;
        this.environment = environment;
    }

    /** 운영 버전과 이 인스턴스가 준비해야 할 후보를 한 번에 읽는다. */
    Assignment read(NodeIdentity node) {
        return db.sql("""
                SELECT a.snapshot_id, a.generation, j.job_id, CAST(j.payload ->> 'release' AS uuid) AS candidate, s.status,
                       COALESCE(j.expires_at < clock_timestamp(), false) AS expired,
                       COALESCE((SELECT CAST(CAST(safe_value AS text) AS bigint) FROM system_setting
                                  WHERE setting_key = 'recovery.epoch'), 0) AS epoch
                  FROM active_release a
                  LEFT JOIN operation_job j ON j.kind = 'SYNC' AND j.scope = a.environment AND j.state = 'RUNNING'
                  LEFT JOIN LATERAL (SELECT min(status) AS status FROM node_deployment_status
                                      WHERE job_id = j.job_id AND node_id = :node AND boot_id = :boot) s ON true
                 WHERE a.environment = :env
                """).param("node", node.id()).param("boot", node.boot()).param("env", environment)
                .query((row, n) -> new Assignment(row.getObject("snapshot_id", UUID.class), row.getLong("generation"),
                        row.getLong("epoch"), row.getObject("job_id", UUID.class), row.getObject("candidate", UUID.class),
                        row.getString("status") == null ? null : NodeResult.valueOf(row.getString("status")),
                        row.getBoolean("expired"))).single();
    }

    /** 후보를 준비했다. 전환할 때까지 지금 구성을 계속 쓴다. */
    void prepared(NodeIdentity node, UUID job) {
        report(node, job, NodeResult.RUNNING, null, null);
    }

    /** 준비하지 못했다. 설명은 화면에 보이므로 비밀과 내부 주소를 넣지 않는다. */
    void failed(NodeIdentity node, UUID job, String reason, String error) {
        report(node, job, NodeResult.FAILED, reason, error);
    }

    private void report(NodeIdentity node, UUID job, NodeResult state, String reason, String error) {
        db.sql("""
                UPDATE node_deployment_status
                   SET status = :state, reason_code = :reason, safe_error = :error, started_at = clock_timestamp(),
                       acked_at = CASE WHEN :failed THEN clock_timestamp() END
                 WHERE job_id = :job AND node_id = :node AND boot_id = :boot AND status = 'PENDING'
                """).param("state", state.name()).param("reason", reason, Types.VARCHAR).param("error", error, Types.VARCHAR)
                .param("failed", state == NodeResult.FAILED).param("job", job).param("node", node.id())
                .param("boot", node.boot()).update();
    }

    /** 실제로 전환한 뒤에만 부른다. 진행 중인 적용 작업이 이 구성이면 그 결과도 함께 확정한다. */
    void applied(NodeIdentity node, UUID release, long generation, String digest, Collection<String> menus) {
        db.sql("""
                UPDATE node_instance SET applied_snapshot_id = :release, applied_generation = :generation,
                       last_sync_attempt_at = clock_timestamp(), last_sync_success_at = clock_timestamp()
                 WHERE node_id = :node AND boot_id = :boot
                """).param("release", release).param("generation", generation).param("node", node.id())
                .param("boot", node.boot()).update();
        for (String menu : menus) {
            db.sql("""
                    INSERT INTO node_cache_state (node_id, boot_id, domain_code, desired_generation, applied_generation,
                                                  applied_digest, last_attempt_at, last_success_at, status_code)
                    VALUES (:node, :boot, :menu, :generation, :generation, decode(:digest, 'hex'), clock_timestamp(),
                            clock_timestamp(), 'SUCCESS')
                    ON CONFLICT (node_id, domain_code) DO UPDATE
                       SET boot_id = EXCLUDED.boot_id, desired_generation = EXCLUDED.desired_generation,
                           applied_generation = EXCLUDED.applied_generation, applied_digest = EXCLUDED.applied_digest,
                           last_attempt_at = EXCLUDED.last_attempt_at, last_success_at = EXCLUDED.last_success_at,
                           status_code = EXCLUDED.status_code, reason_code = NULL
                    """).param("node", node.id()).param("boot", node.boot()).param("menu", menu)
                    .param("generation", generation).param("digest", digest).update();
        }
        db.sql("""
                UPDATE node_deployment_status s
                   SET status = 'SUCCESS', applied_generation = :generation, applied_digest = decode(:digest, 'hex'),
                       acked_at = clock_timestamp()
                  FROM operation_job j
                 WHERE j.job_id = s.job_id AND j.kind = 'SYNC' AND CAST(j.payload ->> 'release' AS uuid) = :release
                   AND s.node_id = :node AND s.boot_id = :boot AND s.status IN ('RUNNING', 'UNKNOWN')
                """).param("generation", generation).param("digest", digest).param("release", release)
                .param("node", node.id()).param("boot", node.boot()).update();
    }

    /** 운영 버전을 적용하지 못했다. 지금 구성을 계속 쓰고 다음 대조에서 다시 시도한다. */
    void behind(NodeIdentity node, long generation, String reason) {
        db.sql("UPDATE node_instance SET last_sync_attempt_at = clock_timestamp() WHERE node_id = :node AND boot_id = :boot")
                .param("node", node.id()).param("boot", node.boot()).update();
        db.sql("""
                UPDATE node_cache_state SET desired_generation = :generation, last_attempt_at = clock_timestamp(),
                       status_code = 'FAILED', reason_code = :reason
                 WHERE node_id = :node AND boot_id = :boot AND domain_code NOT LIKE 'RBAC:%'
                """).param("generation", generation).param("reason", reason).param("node", node.id())
                .param("boot", node.boot()).update();
    }

    /**
     * 이 인스턴스가 따라야 할 상태다.
     *
     * @param release 운영 구성
     * @param epoch 백업으로 복구할 때마다 커지는 번호. 커졌을 때만 더 낮은 세대를 받아들인다
     * @param job 진행 중인 적용 작업. 없으면 null이다
     * @param candidate 준비할 구성. 진행 중인 작업이 없으면 null이다
     * @param state 그 작업에서 이 인스턴스의 상태. 대상이 아니면 null이다
     * @param expired 작업의 제한 시간이 지났는지
     */
    record Assignment(UUID release, long generation, long epoch, UUID job, UUID candidate, NodeResult state, boolean expired) {}
}

package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.AssignedRelease;
import java.sql.Types;
import java.util.Collection;
import java.util.Objects;
import java.util.UUID;
import io.utililabs.jag.configuration.NodeIdentity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/** 이 인스턴스가 써야 할 구성을 읽고 준비·전환 결과를 남긴다. 다른 기동의 기록은 바꾸지 않는다. */
final class NodeAssignments {
    private final JdbcClient db;
    private final String environment;

    private final TransactionTemplate transaction;

    NodeAssignments(JdbcClient db, String environment, TransactionTemplate transaction) {
        this.transaction = transaction;
        this.db = db;
        this.environment = environment;
    }

    /** 운영 버전과 이 인스턴스가 준비해야 할 후보를 한 번에 읽는다. */
    Assignment read(NodeIdentity node) {
        return db.sql("""
                SELECT assigned.snapshot_id, assigned.generation, j.job_id, CAST(j.payload ->> 'release' AS uuid) AS candidate,
                       CASE WHEN j.node_id IS NULL OR j.node_id=:node THEN s.status END AS status,
                       n.node_id IS NOT NULL AS owner,
                       COALESCE(n.lease_until>statement_timestamp() AND n.state<>'EXCLUDED',false) AS live,
                       j.payload->>'cause'='NODE_RESYNC' AND s.status='RUNNING' AND j.expires_at>clock_timestamp() AS reload,
                       CASE WHEN j.payload->>'cause'='NODE_RESYNC' AND s.status='RUNNING'
                            THEN j.payload->'changes'->0->>'menu' END AS reload_menu,
                       COALESCE(n.applied_generation = assigned.generation AND n.applied_snapshot_id = assigned.snapshot_id, false) AS confirmed,
                       COALESCE(j.expires_at <= clock_timestamp(), false) AS expired,
                       COALESCE((SELECT CAST(CAST(safe_value AS text) AS bigint) FROM system_setting
                                  WHERE setting_key = 'recovery.epoch'), 0) AS epoch
                  FROM active_release a
                  LEFT JOIN node_instance n ON n.environment = a.environment AND n.node_id = :node AND n.boot_id = :boot
                """ + AssignedRelease.JOIN + """
                  LEFT JOIN operation_job j ON j.kind = 'SYNC' AND j.scope = a.environment AND j.state = 'RUNNING'
                  LEFT JOIN LATERAL (SELECT
                """ + NodeResult.STATE + """
                                      AS status FROM node_deployment_status s
                                      WHERE s.job_id = j.job_id AND s.node_id = :node AND s.boot_id = :boot) s ON true
                 WHERE a.environment = :env
                """).param("node", node.id()).param("boot", node.boot()).param("env", environment)
                .query((row, _) -> new Assignment(row.getObject("snapshot_id", UUID.class), row.getLong("generation"),
                        row.getLong("epoch"), row.getObject("job_id", UUID.class), row.getObject("candidate", UUID.class),
                        row.getString("status") == null ? null : NodeResult.valueOf(row.getString("status")),
                        row.getBoolean("expired"), row.getBoolean("owner"), row.getBoolean("live"), row.getBoolean("confirmed"),row.getBoolean("reload"),row.getString("reload_menu"))).single();
    }

    /** 후보를 준비했다. 전환할 때까지 지금 구성을 계속 쓴다. */
    void prepared(NodeIdentity node, UUID job) {
        transaction.executeWithoutResult(_->{
            // 순차 작업의 두 번째 서버부터는 준비 보고 자체가 전환 지시다. 준비 중 다른 서버가 이탈했는지 다시 확인한다.
            var rolling=db.sql("""
                    SELECT j.node_id IS NOT NULL AND j.node_id=:node
                           AND j.payload->>'mode'='ROLLING' AND CAST(j.payload->>'release' AS uuid)=a.snapshot_id
                      FROM active_release a JOIN operation_job j ON j.scope=a.environment
                     WHERE j.job_id=:job AND j.kind='SYNC' AND j.state='RUNNING' AND a.environment=:env
                     FOR SHARE OF a
                    """).param("job",job).param("node",node.id()).param("env",environment)
                    .query((r,_)->r.getBoolean(1)).optional();
            if (rolling.isEmpty()) return;
            if (rolling.get()) {
                var ledger=new DeploymentLedger(db);
                var current=ledger.running(environment).orElseThrow();
                if (!job.equals(current.id())) return;
                if (!ledger.enough(environment,current)) {
                    failed(node,job,"MINIMUM_NOT_READY","최소 정상 업무 서버 수가 부족합니다.");
                    return;
                }
            }
            report(node, job, NodeResult.RUNNING, null, null);
        });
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
                   AND EXISTS (SELECT 1 FROM node_instance WHERE node_id = :node AND boot_id = :boot
                               AND lease_until > clock_timestamp() AND state<>'EXCLUDED')
                   AND EXISTS (SELECT 1 FROM operation_job WHERE job_id = :job AND state = 'RUNNING'
                               AND (node_id IS NULL OR node_id=:node) AND expires_at > clock_timestamp())
                """).param("state", state.name()).param("reason", reason, Types.VARCHAR).param("error", error, Types.VARCHAR)
                .param("failed", state == NodeResult.FAILED).param("job", job).param("node", node.id())
                .param("boot", node.boot()).update();
    }

    /** 실제로 전환한 뒤에만 부른다. 진행 중인 적용 작업이 이 구성이면 그 결과도 함께 확정한다. */
    boolean applied(NodeIdentity node, UUID release, long generation, String digest, Collection<String> menus) {
        return applied(node,release,generation,digest,menus,null);
    }

    /** 재적재 작업은 직접 다시 읽은 작업 번호와 일치할 때만 확인한다. */
    boolean applied(NodeIdentity node,UUID release,long generation,String digest,Collection<String> menus,UUID reload) {
        // 세대 다음 노드를 잠근다. 준비 도중 임대가 끝났으면 하트비트가 돌아올 때까지 적용 확인을 보류한다.
        return Boolean.TRUE.equals(transaction.execute(tx -> {
            boolean active = db.sql("""
                    SELECT true FROM active_release a JOIN node_instance n ON n.environment=a.environment
                          AND n.node_id=:node AND n.boot_id=:boot
                    """ + AssignedRelease.JOIN + """
                      JOIN release_snapshot r ON r.snapshot_id=assigned.snapshot_id
                     WHERE a.environment = :env AND assigned.snapshot_id = :release AND assigned.generation = :generation
                       AND r.manifest_hash = decode(:digest, 'hex') FOR SHARE OF a
                    """).param("env", environment).param("release", release).param("generation", generation)
                    .param("digest", digest).param("node",node.id()).param("boot",node.boot()).query(Boolean.class).optional().filter(Boolean.TRUE::equals).isPresent();
            if (!active) return false;
            int updated = db.sql("""
                    UPDATE node_instance SET applied_snapshot_id = :release, applied_generation = :generation,
                           last_sync_attempt_at = clock_timestamp(), last_sync_success_at = clock_timestamp()
                     WHERE node_id = :node AND boot_id = :boot AND environment = :env
                       AND lease_until>clock_timestamp() AND state<>'EXCLUDED'
                    """).param("release", release).param("generation", generation).param("node", node.id())
                    .param("env", environment).param("boot", node.boot()).update();
            if (updated != 1) return false;
            int acknowledged=confirm(node, release, generation, digest, menus,reload);
            // 만료·교체된 재적재는 노드와 영역의 성공 시각까지 함께 취소한다.
            if (reload!=null && acknowledged!=1) {
                tx.setRollbackOnly();
                return false;
            }
            return true;
        }));
    }

    private int confirm(NodeIdentity node, UUID release, long generation, String digest, Collection<String> menus,UUID reload) {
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
        return db.sql("""
                UPDATE node_deployment_status s
                   SET status = 'SUCCESS', applied_generation = :generation, applied_digest = decode(:digest, 'hex'),
                       acked_at = clock_timestamp()
                  FROM operation_job j
                 WHERE j.job_id = s.job_id AND j.kind = 'SYNC' AND CAST(j.payload ->> 'release' AS uuid) = :release
                   AND j.scope=:env AND ((j.payload->>'cause'<>'NODE_RESYNC' AND CAST(:reload AS uuid) IS NULL)
                        OR (j.payload->>'cause'='NODE_RESYNC' AND j.job_id=:reload))
                   AND s.target_generation = :generation AND s.target_digest = decode(:digest, 'hex')
                   AND s.node_id = :node AND s.boot_id = :boot AND s.status='RUNNING'
                   AND (j.node_id IS NULL OR j.node_id=:node) AND j.state='RUNNING' AND j.expires_at>clock_timestamp()
                """).param("generation", generation).param("digest", digest).param("release", release)
                .param("env",environment).param("reload",reload,Types.OTHER).param("node", node.id()).param("boot", node.boot()).update();
    }

    /** 같은 운영본의 수동 재적재 실패만 따로 기록한다. 기존 운영본의 정상 확인을 지우지 않는다. */
    void reloadFailed(NodeIdentity node,Assignment seen,String reason) {
        db.sql("""
                UPDATE node_deployment_status s SET status='FAILED',reason_code=:reason,
                       safe_error='운영 설정 재적재 실패. 기존 설정을 유지합니다.',acked_at=clock_timestamp()
                  FROM operation_job j JOIN node_instance n ON n.environment=j.scope
                 WHERE s.job_id=j.job_id AND s.node_id=n.node_id AND s.boot_id=n.boot_id
                   AND j.scope=:env AND j.job_id=:job AND j.kind='SYNC' AND j.payload->>'cause'='NODE_RESYNC'
                   AND j.state='RUNNING' AND j.expires_at>clock_timestamp() AND s.status='RUNNING'
                   AND n.node_id=:node AND n.boot_id=:boot AND n.lease_until>clock_timestamp()
                   AND n.state<>'EXCLUDED' AND n.applied_generation=s.target_generation
                   AND n.applied_snapshot_id=:release
                """).param("env",environment).param("job",seen.job()).param("node",node.id())
                .param("boot",node.boot()).param("reason",reason).param("release",seen.release()).update();
    }

    /** 운영 버전을 적용하지 못했다. 지금 구성을 계속 쓰고 다음 대조에서 다시 시도한다. */
    void behind(NodeIdentity node, long generation, String reason) {
        // 유효한 기동의 실패만 캐시에 남긴다. 철거·인수와 경합해도 이전 기동이 상태를 덮지 않는다.
        db.sql("""
                WITH observed AS (
                    UPDATE node_instance SET last_sync_attempt_at=clock_timestamp()
                     WHERE node_id=:node AND boot_id=:boot AND lease_until>clock_timestamp() AND state<>'EXCLUDED'
                       AND environment=:env AND EXISTS (
                           SELECT 1 FROM active_release a JOIN node_instance n ON n.environment=a.environment
                    """ + AssignedRelease.JOIN + """
                            WHERE a.environment=:env AND n.node_id=:node AND assigned.generation=:generation)
                    RETURNING node_id
                )
                UPDATE node_cache_state SET desired_generation = :generation, last_attempt_at = clock_timestamp(),
                       status_code = 'FAILED', reason_code = :reason
                 WHERE node_id = :node AND boot_id = :boot AND domain_code NOT LIKE 'RBAC:%'
                   AND EXISTS (SELECT 1 FROM observed)
                """).param("env",environment).param("generation", generation).param("reason", reason).param("node", node.id())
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
     * @param owner 등록한 기동과 같은지
     * @param live 현재 임대가 유효한 관리 대상인지
     * @param reload 이 기동의 현재 운영본 재적재 명령이 유효한지
     * @param reloadMenu 재적재 명령의 원래 메뉴 키다.
     * @param confirmed 노드가 운영 세대와 구성의 적용을 DB에 확정했는지
     */
    record Assignment(UUID release, long generation, long epoch, UUID job, UUID candidate, NodeResult state, boolean expired,
                      boolean owner, boolean live, boolean confirmed,boolean reload,String reloadMenu) {
        /** 전체 재적재는 인스턴스 자체를 대상으로 하고 기능 재적재는 소유 메뉴만 다시 읽는다. */
        String domain() { return reload && !"instances".equals(reloadMenu) ? reloadMenu : null; }
        /** 일반 전환은 동일 배정이면 충분하다. 같은 세대의 수동 재적재는 명령 번호와 기한까지 같아야 한다. */
        boolean stillAssigned(Assignment latest) {
            return latest.owner && latest.live && epoch == latest.epoch && generation == latest.generation
                    && release.equals(latest.release) && reload == latest.reload
                    && (!reload || (!latest.expired && Objects.equals(job,latest.job) && Objects.equals(reloadMenu,latest.reloadMenu)));
        }
    }
}

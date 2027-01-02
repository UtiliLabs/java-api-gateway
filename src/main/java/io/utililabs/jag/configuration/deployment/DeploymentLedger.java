package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.configuration.DeploymentTarget;
import io.utililabs.jag.configuration.DeploymentPolicy;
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
        if (plan.mode()==DeploymentPolicy.Mode.ROLLING && (running(environment).isPresent() || waiting(environment).isPresent()))
            throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY","순차 적용 전 다른 적용 작업을 마쳐야 합니다.");
        // 다른 저장이 미전환 노드를 건너뛰지 않게 한다. 복구와 미확인 재적용은 별도 경로로 허용한다.
        if (plan.cause()!=DeploymentPlan.Cause.ROLLBACK && RollingDeployment.unfinished(db,environment))
            throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.ROLLING_INCOMPLETE","순차 적용을 마치거나 이전 정상 구성으로 복구하세요.");
        // 같은 적용본의 폐기 요청은 하나만 유지한다. 적용 대기를 취소하면 객체 수정 시각이 전진한다.
        if (plan.cause()==DeploymentPlan.Cause.SAVE && plan.changes().stream().anyMatch(c->c.retiredVersion()!=null)) {
            boolean pending=db.sql("""
                    SELECT EXISTS (
                        SELECT 1 FROM approval_request a
                        LEFT JOIN operation_job j ON j.job_id=CAST(a.requested_payload->>'deploymentId' AS uuid)
                             AND j.kind='SYNC' AND j.scope=a.environment
                        CROSS JOIN LATERAL jsonb_array_elements(a.requested_payload->'changes') AS c(item)
                        JOIN config_object o ON o.object_id=CAST(item->>'object' AS uuid) AND o.environment=a.environment
                        WHERE a.environment=:env AND a.kind='CONFIG' AND a.status='APPROVED'
                          AND a.requested_payload->>'decisionBy'='SYSTEM'
                          AND (a.requested_payload->>'deploymentId' IS NULL OR j.state='FAILED')
                          AND item->>'version' IS NULL AND item->>'retiredVersion'=o.current_version_id::text
                          AND COALESCE(o.updated_at,o.created_at)<=COALESCE(j.completed_at,a.decided_at)
                          AND o.object_id IN (:objects))
                    """).param("env",environment).param("objects",plan.changes().stream()
                            .filter(c->c.retiredVersion()!=null).map(c->c.object()).toList()).query(Boolean.class).single();
            if (pending) throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY","적용 대기에서 기존 삭제 요청을 확인하세요.");
        }
        boolean busy = db.sql("""
                SELECT EXISTS (SELECT 1 FROM operation_job j
                    CROSS JOIN LATERAL jsonb_array_elements(j.payload->'changes') AS c(item)
                    WHERE j.scope=:env AND j.kind='SYNC' AND j.state IN ('PENDING','RUNNING')
                      AND CAST(c.item->>'object' AS uuid) IN (:objects))
                """).param("env", environment).param("objects", plan.changes().stream()
                        .map(value -> value.object()).toList()).query(Boolean.class).single();
        if (busy) throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY", "이미 적용 중인 설정입니다.");
    }

    /** 같은 설정이 포함된 예약은 겹쳐 접수하지 않는다. 환경 잠금이 확인과 INSERT를 직렬화한다. */
    void reserve(UUID job,String environment,java.time.OffsetDateTime execution,String zone,String evidence,
                 DeploymentPlan plan) {
        int count=db.sql("""
                UPDATE operation_job job SET state='SCHEDULED',scheduled_at=:at,
                       payload=payload || jsonb_build_object('zone',CAST(:zone AS text),'evidence',CAST(:evidence AS jsonb)),
                       digest=sha256(convert_to(CAST(jsonb_build_array(job_id,scope,owner,
                           extract(epoch FROM CAST(:at AS timestamptz)),payload ||
                           jsonb_build_object('zone',CAST(:zone AS text),'evidence',CAST(:evidence AS jsonb))) AS text),'UTF8'))
                 WHERE job_id=:job AND state='PENDING' AND :at>clock_timestamp()
                   AND NOT EXISTS (SELECT 1 FROM operation_job old
                         CROSS JOIN LATERAL jsonb_array_elements(old.payload->'changes') c
                        WHERE old.scope=:env AND old.kind='SYNC' AND old.state='SCHEDULED'
                          AND CAST(c->>'object' AS uuid) IN (:objects))
                """).param("at",execution).param("zone",zone).param("evidence",evidence).param("job",job)
                .param("env",environment).param("objects",plan.changes().stream().map(value -> value.object()).toList())
                .update();
        if (count!=1) throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.RESERVATION_CONFLICT",
                "실행 시각이 지났거나 같은 설정에 예약이 있습니다. 적용 이력을 확인하세요.");
    }

    /** 예약 원본과 재검증한 변경 집합이 같아야 한다. 실행과 취소는 같은 예약 상태를 조건으로 경합한다. */
    void claim(UUID job,String environment,UUID owner,DeploymentPlan plan) {
        var count=db.sql("""
                UPDATE operation_job SET state='PENDING',payload=CAST(:plan AS jsonb),digest=NULL
                 WHERE job_id=:job AND scope=:env AND owner=:owner AND kind='SYNC' AND state='SCHEDULED'
                   AND scheduled_at<=clock_timestamp() AND digest=sha256(convert_to(CAST(jsonb_build_array(
                       job_id,scope,owner,extract(epoch FROM scheduled_at),payload) AS text),'UTF8'))
                   AND payload-'zone'-'evidence'=CAST(:plan AS jsonb)
                """).param("job",job).param("env",environment).param("owner",owner)
                .param("plan",JsonMapper.shared().writeValueAsString(plan)).update();
        if (count!=1) throw io.utililabs.jag.shared.SafeFailure.conflict();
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
                , impacted(object_id) AS (
                    SELECT object_id FROM roots
                    UNION
                    SELECT owner.object_id FROM impacted i
                      JOIN config_reference edge ON edge.object_id=i.object_id AND edge.from_version_id IS NOT NULL
                      JOIN config_reference owner ON owner.to_version_id=edge.from_version_id
                        AND owner.snapshot_id IN (:base,:active)
                )
                SELECT EXISTS (SELECT 1 FROM (
                        SELECT object_id FROM dependencies UNION SELECT object_id FROM impacted
                    ) d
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

    /** 확인 후 대상의 신규 참여·만료가 발생한 경우 다른 인스턴스 집합을 그대로 적용하지 않는다. */
    List<DeploymentTarget> requested(UUID job) {
        return db.sql("""
                SELECT DISTINCT n.node_name,s.boot_id FROM node_deployment_status s
                  JOIN node_instance n ON n.node_id=s.node_id WHERE s.job_id=:job ORDER BY n.node_name
                """).param("job",job).query((r,_)->new DeploymentTarget(r.getString(1),
                        r.getObject(2,UUID.class))).list();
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
        return JdbcRows.optional(db.sql("""
                SELECT job_id, payload, node_id, expires_at <= clock_timestamp() AS expired FROM operation_job
                 WHERE kind = :kind AND scope = :env AND state = :state ORDER BY created_at, job_id LIMIT 1
                """).param("kind", KIND).param("env", environment).param("state", state.name())
                .<Job>query((row, _) -> new Job(row.getObject("job_id", UUID.class),
                        JsonMapper.shared().readValue(row.getString("payload"), DeploymentPlan.class), row.getBoolean("expired"),row.getObject("node_id",UUID.class))));
    }

    /** 업무 배포와 관리 전용 설치의 공통 설정 적용 대상을 구분한다. */
    List<Target> targets(String environment,boolean lock) {
        return targets(environment,lock,true);
    }

    List<Target> targets(String environment,boolean lock,boolean needsGateway) {
        var services=live(environment,lock,true);
        return needsGateway || !services.isEmpty() ? services : live(environment,lock,false);
    }

    private List<Target> live(String environment,boolean lock,boolean gateway) {
        return db.sql("""
                SELECT node_id, boot_id, node_name FROM node_instance
                 WHERE environment = :env AND lease_until > clock_timestamp() AND applied_generation IS NOT NULL
                   AND boot_id IS NOT NULL AND CASE WHEN :gateway THEN service_port IS NOT NULL
                       ELSE management_port IS NOT NULL AND service_port IS NULL END AND state<>'EXCLUDED'
                 ORDER BY node_name
                """+(lock ? " FOR SHARE" : "")).param("env", environment).param("gateway",gateway)
                .query((row, _) -> new Target(row.getObject("node_id", UUID.class),
                        row.getObject("boot_id", UUID.class),row.getString("node_name"))).list();
    }

    /** 실제 배정 기동에 한해 확인한다. 재적용은 새 세대를 만들지 않고 이미 전환한 노드도 정상 수에 포함한다. */
    boolean enough(String environment,Job job) {
        if (!job.plan().needsGateway()) return true;
        var status=io.utililabs.jag.configuration.DeploymentAvailability.read(db,environment,
                job.plan().cause()==DeploymentPlan.Cause.RETRY?null:job.id());
        return status.ready()>=Math.max(status.minimum(),java.util.Objects.requireNonNullElse(job.plan().minimum(),0));
    }

    void begin(UUID job, DeploymentPlan plan, byte[] digest, Collection<Target> targets, int seconds) {
        db.sql("""
                UPDATE operation_job SET state = 'RUNNING', payload = CAST(:plan AS jsonb), digest = :digest,
                       attempt_count = attempt_count + 1, expires_at = clock_timestamp() + make_interval(secs => :seconds)
                 WHERE job_id = :id
                """).param("plan", JsonMapper.shared().writeValueAsString(plan)).param("digest", digest)
                .param("seconds", seconds).param("id", job).update();
        boolean rolling=plan.mode()==DeploymentPolicy.Mode.ROLLING;
        if (rolling) db.sql("UPDATE operation_job SET node_id=:node WHERE job_id=:id")
                .param("node",targets.iterator().next().node()).param("id",job).update();
        for (var target : targets) {
            boolean switchOnly=plan.cause()==DeploymentPlan.Cause.NODE_RESYNC || plan.cause()==DeploymentPlan.Cause.RETRY
                    && (!rolling || RollingDeployment.switched(db,job,target.node()));
            for (String menu : plan.menus()) {
                db.sql("""
                        INSERT INTO node_deployment_status (job_id, node_id, boot_id, domain_code, attempt_no,
                                                            target_generation, target_digest, status, requested_at)
                        VALUES (:job, :node, :boot, :menu, 1, :generation, :digest, :initial, clock_timestamp())
                        """).param("job", job).param("node", target.node()).param("boot", target.boot()).param("menu", menu)
                        .param("initial",switchOnly ? "RUNNING" : "PENDING")
                        .param("generation", plan.from() + 1).param("digest", digest).update();
            }
        }
    }

    /** 환경 잠금 다음에 배정 노드만 이름순으로 잠근다. 준비를 기다리는 동안에는 잠그지 않는다. */
    void lockTargets(UUID job) {
        db.sql("""
                SELECT n.node_id FROM node_instance n WHERE EXISTS (
                    SELECT 1 FROM node_deployment_status s WHERE s.node_id=n.node_id AND s.job_id=:job)
                ORDER BY n.node_name FOR SHARE OF n
                """).param("job",job).query(UUID.class).list();
    }

    /** 대상별 결과다. 한 인스턴스의 영역들은 함께 바뀌므로 하나로 본다. 하트비트가 끊기거나 다시 기동한 대상은 떠난 것으로 본다. */
    List<Result> results(UUID job) {
        return db.sql("""
                SELECT s.node_id, bool_and(n.ready AND n.state='READY' AND n.heartbeat_at>=s.acked_at
                            AND n.applied_generation=s.target_generation) IS TRUE AS healthy,
                """ + NodeResult.STATE + """
                       AS status, min(s.reason_code) AS reason, min(s.safe_error) AS error,
                       bool_or(n.state='EXCLUDED' OR n.boot_id IS DISTINCT FROM s.boot_id OR n.lease_until IS NULL OR n.lease_until <= clock_timestamp()) AS gone
                  FROM node_deployment_status s JOIN operation_job j ON j.job_id=s.job_id
                  LEFT JOIN node_instance n ON n.node_id = s.node_id
                 WHERE s.job_id = :job GROUP BY j.job_id,s.node_id,s.boot_id,n.node_name ORDER BY n.node_name
                """).param("job", job)
                .query((row, _) -> new Result(row.getObject("node_id", UUID.class), NodeResult.valueOf(row.getString("status")),
                        row.getString("reason"), row.getString("error"), row.getBoolean("gone"),row.getBoolean("healthy"))).list();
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

    record Job(UUID id, DeploymentPlan plan, boolean expired, UUID current) {}

    record Target(UUID node, UUID boot, String name) {
        Target(UUID node,UUID boot) { this(node,boot,null); }
    }

    record Result(UUID node, NodeResult state, String reason, String error, boolean gone,boolean healthy) {}
}

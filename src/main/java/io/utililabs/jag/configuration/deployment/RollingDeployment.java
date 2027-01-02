package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.deployment.DeploymentLedger.*;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 순차 작업에서 한 번에 한 기동만 준비하고 전환한다. 활성 세대 잠금 안에서만 실행한다.
 * 전환 확인 뒤의 정상 하트비트를 기다리며 대기 중인 노드는 직전 세대를 계속 사용한다.
 */
final class RollingDeployment {
    private final JdbcClient db;
    private final DeploymentLedger ledger;
    private final ReleaseStore releases;

    RollingDeployment(JdbcClient db,DeploymentLedger ledger,ReleaseStore releases) {
        this.db=db;
        this.ledger=ledger;
        this.releases=releases;
    }

    static boolean unfinished(JdbcClient db,String environment) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM operation_job j JOIN active_release a ON a.environment=j.scope
                    JOIN release_snapshot r ON r.snapshot_id=a.snapshot_id
                   WHERE j.scope=:env AND j.kind='SYNC' AND j.payload->>'mode'='ROLLING'
                     AND (j.state='RUNNING' OR (j.state='PARTIAL' AND r.state='PARTIAL'
                          AND CAST(j.payload->>'release' AS uuid)=r.snapshot_id)))
                """).param("env",environment).query(Boolean.class).single();
    }

    /** 전환 지시 뒤 응답만 유실됐다면 재시도 시 직전 세대로 되돌리지 않는다. */
    static boolean switched(JdbcClient db,UUID retry,UUID node) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM operation_job j JOIN node_deployment_status s ON s.job_id=j.parent_job_id
                  WHERE j.job_id=:retry AND s.node_id=:node AND s.status='UNKNOWN'
                    AND s.reason_code IS DISTINCT FROM 'ROLLING_HELD')
                """).param("retry",retry).param("node",node).query(Boolean.class).single();
    }

    /** 첫 인스턴스가 준비되면 운영 포인터를 한 번만 옮긴다. 나머지 배정은 각 인스턴스의 준비 보고로 결정한다. */
    void advance(String environment,Job job,ReleaseStore.Active active,List<Result> results,int prepare,int confirm) {
        boolean moved=active.release().equals(job.plan().release());
        var current=results.stream().filter(r->r.node().equals(job.current())).findFirst().orElse(null);
        boolean confirmed=current!=null && current.state()==NodeResult.SUCCESS && current.healthy();
        if (current==null || current.gone() || current.state()==NodeResult.FAILED || current.state()==NodeResult.UNKNOWN
                || current.state()==NodeResult.TIMEOUT || job.expired() && !confirmed) {
            String reason=current==null || current.gone() ? "NODE_LOST" : job.expired() ? "TIMEOUT" : current.reason();
            fail(job,moved,reason==null?"NOT_CONFIRMED":reason);
            return;
        }
        if (!moved) {
            if (current.state()!=NodeResult.RUNNING) return;
            if (!ledger.enough(environment,job)) {
                fail(job,false,"MINIMUM_NOT_READY");
                return;
            }
            var changes=job.plan().changes().stream().<ReleaseStore.Change>map(c->new ReleaseStore.Change(c.object(),c.version(),c.menu())).toList();
            releases.activate(environment,active,job.plan().release(),changes);
            ledger.extend(job.id(),confirm);
            wake(environment);
            return;
        }
        if (current.state()!=NodeResult.SUCCESS || !current.healthy()) return;
        var next=results.stream().filter(r->r.state()!=NodeResult.SUCCESS).findFirst().orElse(null);
        if (next==null) {
            if (job.plan().cause()!=DeploymentPlan.Cause.RETRY || DeploymentConfirmation.settled(db,job.id()))
                releases.state(job.plan().release(),ReleaseStore.ReleaseState.ACTIVE);
            ledger.finish(job.id(),JobState.SUCCESS,null);
        } else if (!ledger.enough(environment,job)) {
            fail(job,true,"MINIMUM_NOT_READY");
        } else if (next.gone()) {
            fail(job,true,"NEXT_NODE_LOST");
        } else {
            db.sql("UPDATE operation_job SET node_id=:node WHERE job_id=:job")
                    .param("node",next.node()).param("job",job.id()).update();
            ledger.extend(job.id(),prepare+confirm);
        }
        wake(environment);
    }

    private void fail(Job job,boolean moved,String reason) {
        if (!moved) {
            ledger.abandon(job.id(),NodeResult.PENDING,NodeResult.TIMEOUT,"NOT_PREPARED");
            ledger.abandon(job.id(),NodeResult.RUNNING,NodeResult.FAILED,"CANCELLED");
            releases.state(job.plan().release(),ReleaseStore.ReleaseState.FAILED);
            ledger.finish(job.id(),JobState.FAILED,reason);
            return;
        }
        // 확인을 보냈어도 정상 상태가 확인되지 않은 현재 기동은 재확인 대상이다.
        db.sql("""
                UPDATE node_deployment_status SET status='UNKNOWN',reason_code='HEALTH_UNCONFIRMED'
                 WHERE job_id=:job AND node_id=:node AND status='SUCCESS'
                   AND :uncertain
                """).param("job",job.id()).param("node",job.current())
                .param("uncertain",!"MINIMUM_NOT_READY".equals(reason) && !"NEXT_NODE_LOST".equals(reason)).update();
        ledger.abandon(job.id(),NodeResult.PENDING,NodeResult.UNKNOWN,"ROLLING_HELD");
        ledger.abandon(job.id(),NodeResult.RUNNING,NodeResult.UNKNOWN,"NOT_CONFIRMED");
        releases.state(job.plan().release(),ReleaseStore.ReleaseState.PARTIAL);
        ledger.finish(job.id(),JobState.PARTIAL,reason);
    }

    private void wake(String environment) {
        db.sql("SELECT pg_notify(:channel,:env)").param("channel",ActivationCoordinator.CHANNEL)
                .param("env",environment).query((_,_)->true).single();
    }
}

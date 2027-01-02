package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.DeploymentPolicy.Mode;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.ScheduledManagementAccess;
import java.util.UUID;
import java.util.concurrent.*;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** 관리 역할에서만 예약을 확인한다. 노드 조정·업무 실행과 독립된 단일 작업으로 대기열 누적을 막는다. */
public final class PendingScheduleWorker implements SmartLifecycle {
    private final JdbcClient db;
    private final TransactionTemplate tx;
    private final ScheduledManagementAccess access;
    private final PendingDeploymentService service;
    private final String env;
    private volatile ScheduledExecutorService timer;

    /** 설치 환경의 예약만 읽고 승인·적용과 같은 트랜잭션 관리자를 사용한다. */
    public PendingScheduleWorker(JdbcClient db,TransactionTemplate tx,ScheduledManagementAccess access,
                                 PendingDeploymentService service,NodeSettings node) {
        this.db=db;
        this.tx=tx;
        this.access=access;
        this.service=service;
        this.env=node.environment();
    }

    @Override public synchronized void start() {
        if (isRunning()) return;
        timer=Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().daemon().name("jag-reserved-sync").factory());
        // 설정 조정 루프와 같은 최대 조회 빈도로 제한한다. 한 번에 하나만 실행한다.
        timer.scheduleWithFixedDelay(this::poll,0,io.utililabs.jag.configuration.DeploymentPolicy.POLL_MILLIS,TimeUnit.MILLISECONDS);
    }

    private record Due(UUID id,UUID owner,String reason,String mode,String evidence) {}

    private void poll() {
        try {
            db.sql("""
                    SELECT job_id,owner,payload->>'reason',payload->>'mode',payload->>'evidence'
                      FROM operation_job WHERE scope=:env AND kind='SYNC' AND state='SCHEDULED'
                       AND scheduled_at<=statement_timestamp()
                     ORDER BY scheduled_at,job_id LIMIT 1
                    """).param("env",env).query((r,n)->new Due(r.getObject(1,UUID.class),r.getObject(2,UUID.class),
                            r.getString(3),r.getString(4),r.getString(5))).optional().ifPresent(this::dispatch);
        } catch (RuntimeException failure) {
            LoggerFactory.getLogger(getClass()).warn("예약 적용 확인 실패. 다음 주기에 재확인합니다. 유형 {}",failure.getClass().getSimpleName());
        }
    }

    private void dispatch(Due job) {
        try {
            tx.executeWithoutResult(status->{
                db.sql("SET LOCAL lock_timeout='2s'").update();
                var actor=access.resolve(job.owner(),env,job.id());
                PendingDeploymentService.Reservation evidence;
                Mode mode;
                try {
                    evidence=java.util.Objects.requireNonNull(JsonMapper.shared().readValue(job.evidence(),
                            PendingDeploymentService.Reservation.class));
                    java.util.Objects.requireNonNull(evidence.evidence());
                    mode=Mode.valueOf(job.mode());
                } catch (RuntimeException invalid) {
                    throw SafeFailure.conflict();
                }
                service.start(actor,job.id(),evidence,mode,job.reason());
            });
        } catch (SafeFailure failure) {
            // 일시 장애는 다음 주기에 재확인한다. 실행·취소 경합 시 상태 조건으로 먼저 확정된 결과를 유지한다.
            if (failure.kind().status()>=500 || "CONFIG.BUSY".equals(failure.code())) return;
            tx.executeWithoutResult(status->service.reject(env,job.id(),
                    failure.kind().status()==403?"AUTHORITY_CHANGED":"RESERVATION_STALE"));
        }
    }

    @Override public synchronized void stop() {
        if (timer!=null) timer.shutdownNow();
    }

    @Override public boolean isRunning() {
        var current=timer;
        return current!=null && !current.isShutdown();
    }
}

package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.SafeFailure;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 설정 활성화 전용 가용성 기준이다. 이미 처리 중인 업무나 정상 인스턴스에 대한 정지 명령이 아니다. */
public record DeploymentAvailability(int minimum,int ready,int total) {
    /** 업무 대상이 있는 작업에만 설치 기준을 적용한다. 관리용 설정은 관리 전용 설치에서도 적용할 수 있다. */
    public static DeploymentAvailability read(JdbcClient db,String environment,UUID job) {
        // 새로 합류한 노드로 예약 대상의 장애를 덮지 않는다. 순차 작업은 각 서버에 배정된 세대와 대조한다.
        var scope=job==null ? "" : """
                AND EXISTS (SELECT 1 FROM node_deployment_status s
                             WHERE s.job_id=:job AND s.node_id=n.node_id AND s.boot_id=n.boot_id)
                """;
        var query=db.sql("""
                SELECT (SELECT CAST(safe_value AS text) FROM system_setting
                         WHERE setting_key='gateway.minimumReady' AND value_type='NUMBER'
                           AND jsonb_typeof(safe_value)='number') AS minimum,
                       count(*) FILTER (WHERE n.ready AND n.state='READY' AND n.drain_state IS NULL
                          AND n.applied_snapshot_id=assigned.snapshot_id AND n.applied_generation=assigned.generation),
                       count(*)
                  FROM active_release a JOIN node_instance n ON n.environment=a.environment
                """+AssignedRelease.JOIN+"""
                 WHERE a.environment=:env AND n.service_port IS NOT NULL AND n.boot_id IS NOT NULL
                   AND n.lease_until>statement_timestamp() AND n.applied_generation IS NOT NULL
                """+scope).param("env",environment);
        if (job!=null) query=query.param("job",job);
        return query.query((r,_)->{
            int minimum;
            try { minimum=Integer.parseInt(r.getString(1)); }
            catch (NumberFormatException invalid) { minimum=0; }
            if (minimum<1) throw SafeFailure.conflict("CONFIG.MINIMUM_INVALID","승인 최소 정상 노드 수를 확인하세요.");
            return new DeploymentAvailability(minimum,r.getInt(2),r.getInt(3));
        }).single();
    }

    /** 사용자는 설치 기준을 낮출 수 없으며 정상 상태가 확인된 배포 대상까지만 지정할 수 있다. */
    public void require(Integer requested) {
        if (requested==null || requested<minimum || requested>ready)
            throw SafeFailure.invalid("minimum","승인 최소 정상 노드 수와 현재 정상 업무 서버 수를 확인하세요.");
    }
}

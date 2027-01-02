package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.shared.ManagementActor;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 운영 스냅샷을 적재하지 않는 이력 조치에서도 변경 묶음의 현재 소유 그룹 권한을 검사한다. */
public final class DeploymentAccess {
    private DeploymentAccess() {}

    /** 예약 취소·재적용 직전과 상세 버튼 표시 때 같은 관리 트랜잭션에서 확인한다. */
    public static boolean permitted(JdbcClient db,ManagementActor actor,List<DeploymentPlan.Change> changes) {
        if (!DeploymentPlan.permitted(actor,changes)) return false;
        var channels=changes.stream().filter(row->row.kind()==ConfigurationKind.ALERT_CHANNEL).toList();
        if (channels.isEmpty()) return true;
        var menu=channels.getFirst().menu();
        var view=actor.scope(menu+":view");
        var sync=actor.scope(menu+":sync");
        if (view.allows(null) && sync.allows(null)) return true;
        // 이전 기동의 참조나 미승인 후보 대신 운영 중인 수신 그룹을 한 번만 읽는다.
        return db.sql("""
                SELECT DISTINCT p.object_id FROM config_reference r
                  JOIN config_object p ON p.current_version_id=r.from_version_id
                 WHERE p.environment=:env AND p.object_type='ALERT_CHANNEL'
                   AND r.relation_kind='DELIVERY' AND r.object_id IN (:channels)
                """).param("env",actor.environment()).param("channels",channels.stream().map(row->row.object()).toList())
                .query(UUID.class).list().stream().allMatch(id->view.allows(id) && sync.allows(id));
    }
}

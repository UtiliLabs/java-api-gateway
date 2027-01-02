package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 작업 시작 때의 운영 정책이다. 모든 인스턴스가 같은 기한으로 다음 대상을 판단하도록 작업에 저장한다. */
public record DeploymentPolicy(int prepareSeconds,int confirmSeconds,int maxItems) {
    /** 제한 시간과 서버 보호 상한을 벗어나면 접수를 중단한다. */
    public DeploymentPolicy {
        if (prepareSeconds<10 || prepareSeconds>600 || confirmSeconds<15 || confirmSeconds>300
                || maxItems<1 || maxItems>ConfigurationBatch.MAX_OBJECTS)
            throw SafeFailure.conflict("CONFIG.DEPLOYMENT_POLICY","공통 코드의 설정 적용 제한을 확인하세요.");
    }

    /** 관리 작업에서만 운영본을 읽는다. 배포를 시작한 노드의 로컬 설정이나 아직 적용하지 않은 편집본을 쓰지 않는다. */
    public static DeploymentPolicy read(JdbcClient db,String environment) {
        return db.sql("""
                SELECT max(CAST(item->>'name' AS integer)) FILTER (WHERE item->>'code'='PREPARE_SECONDS'),
                       max(CAST(item->>'name' AS integer)) FILTER (WHERE item->>'code'='CONFIRM_SECONDS'),
                       max(CAST(item->>'name' AS integer)) FILTER (WHERE item->>'code'='MAX_ITEMS')
                  FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
                  CROSS JOIN LATERAL jsonb_array_elements(v.document->'codes') c(item)
                 WHERE o.environment=:env AND o.object_type='COMMON_CODE' AND o.object_code='DEPLOYMENT_POLICY'
                   AND item->>'enabled'='true'
                """).param("env",environment)
                .query((row,n)->new DeploymentPolicy(row.getInt(1),row.getInt(2),row.getInt(3))).single();
    }
}

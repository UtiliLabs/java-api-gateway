package io.utililabs.jag.configuration;

/**
 * 운영 세대와 인스턴스별 순차 배정을 해석하는 단일 SQL이다.
 * a는 환경의 운영 포인터, n은 현재 기동이다. 배정은 노드 단위이고 결과 확인은 기동 단위다.
 * 이전 버전을 허용하는 범위는 동일 운영 세대의 순차 작업이 아직 전환하지 않은 노드로 한정한다.
 */
public final class AssignedRelease {
    private AssignedRelease() {}

    /** 작업 j에서 결과 s의 인스턴스만 인계한다. 다른 서버의 재시도는 보류 중인 배정을 바꾸지 않는다. */
    public static final String NOT_DELEGATED = """
            NOT EXISTS (
                SELECT 1 FROM operation_job child JOIN node_deployment_status sent ON sent.job_id=child.job_id
                 WHERE child.parent_job_id=j.job_id AND child.kind='SYNC' AND child.scope=j.scope
                   AND child.payload->>'cause'='RETRY' AND sent.node_id=s.node_id)
            """;

    /** 설정 대조·적용 확인·거래 권한 대조가 같은 배정 결과를 읽어야 한다. */
    public static final String JOIN = """
            CROSS JOIN LATERAL (
                SELECT CASE WHEN assignment.held THEN assignment.base ELSE a.snapshot_id END AS snapshot_id,
                       CASE WHEN assignment.held THEN a.generation-1 ELSE a.generation END AS generation
                  FROM (SELECT 1) anchor
                  LEFT JOIN LATERAL (
                      SELECT CAST(j.payload->>'base' AS uuid) AS base,
                             s.status IN ('PENDING','FAILED') OR s.reason_code='ROLLING_HELD' AS held
                        FROM operation_job j JOIN node_deployment_status s ON s.job_id=j.job_id AND s.node_id=n.node_id
                       WHERE (n.service_port IS NOT NULL OR (n.management_port IS NOT NULL AND NOT EXISTS (
                               SELECT 1 FROM jsonb_array_elements(j.payload->'changes') c WHERE c->>'gateway'='true')))
                         AND j.scope=a.environment AND j.kind='SYNC' AND (j.state='RUNNING'
                            OR (j.state='PARTIAL' AND EXISTS (SELECT 1 FROM release_snapshot r
                                  WHERE r.snapshot_id=a.snapshot_id AND r.state='PARTIAL')
                                AND
            """ + NOT_DELEGATED + """
                                ))
                         AND j.payload->>'mode'='ROLLING' AND CAST(j.payload->>'release' AS uuid)=a.snapshot_id
                         AND s.target_generation=a.generation AND CAST(j.payload->>'from' AS bigint)+1=a.generation
                       ORDER BY j.created_at DESC,j.job_id DESC,s.domain_code LIMIT 1
                  ) assignment ON true
            ) assigned
            """;
}

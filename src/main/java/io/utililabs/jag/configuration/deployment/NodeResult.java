package io.utililabs.jag.configuration.deployment;

/** 적용 작업에서 인스턴스 하나의 상태다. 공통 코드 SYNC와 1:1이다. */
public enum NodeResult {
    /** 준비를 요청했다. */
    PENDING,
    /** 준비를 마치고 전환을 기다린다. */
    RUNNING,
    /** 새 버전으로 전환했다. */
    SUCCESS,
    /** 준비하거나 전환하지 못했다. */
    FAILED,
    /** 정한 시간 안에 답하지 않았다. */
    TIMEOUT,
    /** 결과를 알 수 없다. */
    UNKNOWN;

    /**
     * s는 인스턴스별 결과, j는 적용 작업이다. 모든 영역의 목표·결과가 일치할 때만 준비나 전환을 확정한다.
     * 집계에 행이 없으면 해당 인스턴스는 작업 대상이 아니다.
     */
    static final String STATE = """
            CASE WHEN count(*)=0 THEN NULL
                 WHEN bool_or(s.status='FAILED') THEN 'FAILED'
                 WHEN bool_or(s.status='TIMEOUT') THEN 'TIMEOUT'
                 WHEN count(DISTINCT s.domain_code)<>(
                     SELECT count(DISTINCT item->>'menu') FROM jsonb_array_elements(j.payload->'changes') AS c(item))
                   OR NOT bool_and((s.target_digest=j.digest
                       AND s.target_generation=CAST(j.payload->>'from' AS bigint)+1) IS TRUE) THEN 'UNKNOWN'
                 WHEN bool_and(s.status='SUCCESS' AND s.acked_at IS NOT NULL
                       AND s.applied_generation IS NOT DISTINCT FROM s.target_generation
                       AND s.applied_digest IS NOT DISTINCT FROM s.target_digest) THEN 'SUCCESS'
                 WHEN bool_and(s.status='RUNNING') THEN 'RUNNING'
                 WHEN bool_and(s.status='PENDING') THEN 'PENDING'
                 ELSE 'UNKNOWN' END
            """;

    /**
     * 현재 작업 j의 미확인 노드 중 재시도 이력으로 인계하지 않은 대상이다.
     * 형제 작업의 성공이 미선택·미접속 대상을 가리지 않도록 노드별로 판정한다.
     */
    static final String OUTSTANDING = """
            SELECT s.node_id FROM node_deployment_status s
             WHERE s.job_id=j.job_id AND
            """ + io.utililabs.jag.configuration.AssignedRelease.NOT_DELEGATED + """
             GROUP BY s.node_id,s.boot_id HAVING
            """ + STATE + " IN ('FAILED','TIMEOUT','UNKNOWN')";
}

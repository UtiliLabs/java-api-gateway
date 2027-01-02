-- 인스턴스 상세에서 최근 배정을 한 건만 찾는다. 과거 기동의 결과는 보존하며 현재 상태와 구별한다.
CREATE INDEX node_deployment_recent ON node_deployment_status (node_id, requested_at DESC, job_id DESC);

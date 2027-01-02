-- 동일 기동 안에서 결과와 후속 응답 완료가 소비한 순번을 분리한다.
-- 기존 기록이나 복구 중 결과 불명인 거래에는 실제로 받은 순번만 남긴다.
ALTER TABLE transaction_trace
    ADD COLUMN result_record_seq bigint CHECK (result_record_seq > 0),
    ADD COLUMN response_record_seq bigint CHECK (response_record_seq > 0),
    ADD CONSTRAINT trace_record_distinct CHECK (result_record_seq <> response_record_seq),
    ADD CONSTRAINT trace_response_evidence CHECK (response_record_seq IS NULL OR response_completed_at IS NOT NULL);

CREATE UNIQUE INDEX trace_result_seq ON transaction_trace (node_id, boot_id, result_record_seq)
    WHERE result_record_seq IS NOT NULL;
CREATE UNIQUE INDEX trace_response_seq ON transaction_trace (node_id, boot_id, response_record_seq)
    WHERE response_record_seq IS NOT NULL;
GRANT UPDATE (result_record_seq, response_record_seq) ON transaction_trace TO "${jagRuntimeRole}";

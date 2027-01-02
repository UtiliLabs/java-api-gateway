-- GID는 외부 규격도 그대로 수용한다. 발급처를 유추하지 않고 GID와 TID의 검증을 분리한다.
-- 기존 설치의 원래 식별자·인덱스는 유지하고 새 기록에 길이 제약을 적용한다.
ALTER TABLE transaction_trace
    DROP CONSTRAINT trace_generated_length,
    DROP CONSTRAINT trace_gid_source,
    DROP COLUMN gid_source,
    ADD CONSTRAINT trace_gid_value CHECK (gid IS NULL OR btrim(gid)<>'') NOT VALID,
    ADD CONSTRAINT trace_generated_length CHECK (
        gid IS NULL OR id_source<>'INTERNAL' OR char_length(tid)=30
    ) NOT VALID;

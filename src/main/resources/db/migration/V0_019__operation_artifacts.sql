-- 이관·시험 작업의 임시 산출물만 보관한다. 직접 내려받기와 일반 거래에는 사용하지 않는다.
-- part_no는 작업 안의 파일 번호, chunk_no는 0부터 시작하는 파일 내부 순번이다.
CREATE TABLE operation_artifact_chunk (
    job_id uuid NOT NULL REFERENCES operation_job ON DELETE CASCADE,
    part_no integer NOT NULL CHECK (part_no >= 0),
    chunk_no integer NOT NULL CHECK (chunk_no >= 0),
    cipher bytea NOT NULL CHECK (octet_length(cipher) BETWEEN 1 AND 1048704),
    plain_bytes integer NOT NULL CHECK (plain_bytes BETWEEN 1 AND 1048576),
    digest bytea NOT NULL CHECK (octet_length(digest)=32),
    key_id varchar NOT NULL REFERENCES crypto_key_ref,
    created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
    expires_at timestamptz NOT NULL CHECK (expires_at>created_at AND isfinite(expires_at)),
    PRIMARY KEY(job_id,part_no,chunk_no)
);
CREATE INDEX operation_artifact_expiry ON operation_artifact_chunk(expires_at,job_id);
GRANT SELECT,INSERT,DELETE ON operation_artifact_chunk TO "${jagRuntimeRole}";
-- 보호 키 참조는 이름과 버전만 기록한다. 실행 계정은 기존 키의 목적·상태·참조를 바꾸지 못한다.
GRANT SELECT, INSERT (key_id,purpose,key_version,external_ref,state,activated_at) ON crypto_key_ref TO "${jagRuntimeRole}";

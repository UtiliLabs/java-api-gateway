-- 선택 상세는 수신 일자별로 분리한다. 수집 OFF 또는 미수집 사유만 있는 요청에는 행을 만들지 않는다.
-- 송신 시도는 반드시 같은 거래에 속해야 한다. 로그와 권위 데이터의 연쇄 삭제는 허용하지 않는다.
ALTER TABLE transaction_attempt ADD CONSTRAINT attempt_trace_pair UNIQUE (tx_id,attempt_id);
CREATE TABLE transaction_payload_log (
    received_at timestamptz NOT NULL,
    payload_id uuid NOT NULL,
    PRIMARY KEY(received_at,payload_id),
    tx_id uuid NOT NULL REFERENCES transaction_trace,
    environment varchar NOT NULL,
    api_id uuid REFERENCES config_object,
    policy_version_id uuid NOT NULL REFERENCES config_version,
    leg varchar NOT NULL CHECK (leg IN ('SRC_IN','TGT_OUT','TGT_IN','SRC_OUT')),
    attempt_id uuid,
    FOREIGN KEY(tx_id,attempt_id) REFERENCES transaction_attempt(tx_id,attempt_id),
    CHECK ((leg IN ('TGT_OUT','TGT_IN')) = (attempt_id IS NOT NULL)),
    direction varchar GENERATED ALWAYS AS
        (CASE WHEN leg IN ('SRC_IN','TGT_OUT') THEN 'REQUEST' ELSE 'RESPONSE' END) STORED,
    storage_mode varchar NOT NULL CHECK (storage_mode IN ('PLAIN','ENCRYPTED')),
    capture_state varchar NOT NULL,
    content_type varchar,
    captured_format varchar,
    charset varchar,
    truncated boolean NOT NULL,
    size_bytes bigint NOT NULL CHECK (size_bytes>=0),
    header_text text,
    body_text text,
    extracted_values jsonb,
    payload_enc bytea,
    key_id varchar,
    key_version varchar,
    envelope_version smallint,
    expires_at timestamptz NOT NULL CHECK (expires_at>received_at),
    stored_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((storage_mode='PLAIN' AND num_nonnulls(header_text,body_text,extracted_values)>0
            AND num_nonnulls(payload_enc,key_id,key_version,envelope_version)=0)
        OR (storage_mode='ENCRYPTED' AND num_nonnulls(header_text,body_text,extracted_values)=0
            AND num_nonnulls(payload_enc,key_id,key_version,envelope_version)=4
            AND octet_length(payload_enc)>0 AND btrim(key_id)<>'' AND btrim(key_version)<>''
            AND envelope_version>0))
) PARTITION BY RANGE(received_at);

-- 설치 시점과 인접 월을 준비한다. 경계 밖 지연 적재도 기본 파티션에서 수용한다. 운영 계정에 DDL을 주지 않는다.
DO $partition$
DECLARE
    first_day date;
BEGIN
    FOR n IN -2..2 LOOP
        first_day := (date_trunc('month',CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul') + make_interval(months => n))::date;
        EXECUTE format('CREATE TABLE %I PARTITION OF transaction_payload_log FOR VALUES FROM (%L) TO (%L)',
                       'transaction_payload_log_' || to_char(first_day,'YYYYMM'),
                       first_day::timestamp AT TIME ZONE 'Asia/Seoul',
                       (first_day + interval '1 month') AT TIME ZONE 'Asia/Seoul');
    END LOOP;
END
$partition$;
CREATE TABLE transaction_payload_log_other PARTITION OF transaction_payload_log DEFAULT;
CREATE INDEX payload_trace ON transaction_payload_log(tx_id,leg,attempt_id);
CREATE INDEX payload_expiry ON transaction_payload_log(environment,expires_at);
CREATE INDEX payload_policy ON transaction_payload_log(environment,policy_version_id,received_at);

-- 보존 예외를 우선 적용한다. 만료 시각 미지정은 명시적인 해제 전까지 보류다.
CREATE TABLE retention_hold (
    hold_id uuid PRIMARY KEY,
    scope varchar NOT NULL,
    scope_ref varchar NOT NULL,
    reason text NOT NULL,
    valid_until timestamptz,
    actor_id uuid NOT NULL REFERENCES admin_user
);
CREATE INDEX retention_target ON retention_hold(scope,scope_ref,valid_until);
GRANT SELECT ON retention_hold TO "${jagRuntimeRole}";
GRANT SELECT, INSERT ON transaction_payload_log TO "${jagRuntimeRole}";

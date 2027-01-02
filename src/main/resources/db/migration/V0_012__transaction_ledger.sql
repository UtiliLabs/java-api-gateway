-- 거래 이력의 루트는 상세 로그 수집 여부와 관계없이 보존한다. 내부 키와 표시용 거래 ID는 구분한다.
CREATE TABLE transaction_trace (
    tx_id uuid PRIMARY KEY,
    correlation_id varchar(256) NOT NULL,
    display_tx_id varchar(256) NOT NULL,
    id_source varchar NOT NULL,
    auto_generated boolean NOT NULL,
    external_tx_id varchar(256),
    global_id varchar(256),
    extraction_config_revision bigint,
    environment varchar NOT NULL,
    node_id uuid NOT NULL REFERENCES node_instance,
    boot_id uuid NOT NULL,
    generation bigint NOT NULL,
    snapshot_id uuid NOT NULL REFERENCES release_snapshot,
    parent_tx_id uuid,
    origin_tx_id uuid,
    duplicate_of_tx_id uuid,
    run_id uuid,
    trigger_type varchar NOT NULL,
    actor varchar,
    client_id uuid,
    source_id uuid REFERENCES config_object,
    src_channel_key varchar,
    src_channel_id varchar,
    adapter_id uuid REFERENCES config_object,
    tgt_channel_key varchar,
    tgt_channel_id varchar,
    api_id uuid REFERENCES config_object,
    api_version_id uuid REFERENCES config_version,
    api_code varchar(64),
    api_name varchar(80),
    method varchar,
    inbound_path varchar,
    processing_mode varchar,
    transfer_type varchar,
    request_format varchar,
    request_charset varchar,
    response_format varchar,
    response_charset varchar,
    log_mode_at_capture varchar NOT NULL,
    received_at timestamptz NOT NULL,
    completed_at timestamptz,
    response_completed_at timestamptz,
    elapsed_ms bigint CHECK (elapsed_ms >= 0),
    state varchar NOT NULL,
    target_status int,
    final_status int,
    error_code varchar,
    request_bytes bigint NOT NULL CHECK (request_bytes >= 0),
    response_bytes bigint NOT NULL CHECK (response_bytes >= 0),
    result_loaded_at timestamptz,
    CHECK ((response_completed_at IS NULL) = (elapsed_ms IS NULL))
);
CREATE INDEX trace_received ON transaction_trace (environment, received_at DESC, tx_id);
CREATE INDEX trace_display ON transaction_trace (environment, display_tx_id, received_at DESC);
CREATE INDEX trace_api ON transaction_trace (environment, api_id, received_at DESC);
CREATE INDEX trace_unloaded ON transaction_trace (node_id, boot_id, received_at) WHERE result_loaded_at IS NULL;

-- 송신 확정 한 번에 한 행이다. Endpoint는 해당 Adapter 버전의 문서 안에 존재한다.
CREATE TABLE transaction_attempt (
    attempt_id uuid PRIMARY KEY,
    tx_id uuid NOT NULL REFERENCES transaction_trace,
    attempt_no integer NOT NULL CHECK (attempt_no > 0),
    adapter_version_id uuid NOT NULL REFERENCES config_version,
    channel_key varchar NOT NULL,
    endpoint_id uuid NOT NULL,
    dispatch_state varchar NOT NULL,
    target_status integer,
    final_status integer,
    sent_at timestamptz,
    completed_at timestamptz,
    outcome varchar,
    node_id uuid NOT NULL REFERENCES node_instance,
    boot_id uuid NOT NULL,
    record_seq bigint NOT NULL CHECK (record_seq > 0),
    UNIQUE (tx_id, attempt_no),
    UNIQUE (node_id, boot_id, record_seq)
);

-- 시간 축은 한국 시간 정각이다. 대상·Client가 없는 경우는 등록 ID로 쓸 수 없는 빈 문자열로 구별한다.
CREATE TABLE api_usage_hourly (
    bucket_hour timestamptz NOT NULL,
    node_id text NOT NULL,
    api_id text NOT NULL,
    src_adapter_id text NOT NULL,
    src_channel_key text NOT NULL,
    client_id text NOT NULL,
    tgt_adapter_id text NOT NULL,
    tgt_channel_key text NOT NULL,
    trigger_type text NOT NULL,
    outcome text NOT NULL,
    status_code integer NOT NULL,
    cnt bigint NOT NULL,
    fail_cnt bigint NOT NULL,
    blocked_cnt bigint NOT NULL,
    lat_sum_ms bigint NOT NULL,
    lat_max_ms bigint NOT NULL,
    lat_hist integer[] NOT NULL CHECK (cardinality(lat_hist) = 12),
    req_bytes bigint NOT NULL,
    res_bytes bigint NOT NULL,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (bucket_hour, node_id, api_id, src_adapter_id, src_channel_key, client_id,
                 tgt_adapter_id, tgt_channel_key, trigger_type, outcome, status_code)
) PARTITION BY RANGE (bucket_hour);

-- 설치 시 앞뒤 월을 준비한다. 설치 이후 월 경계와 오래 지연된 수신 건도 유실하지 않는다.
DO $partition$
DECLARE
    first_day date;
    last_day date;
BEGIN
    FOR n IN -2..2 LOOP
        first_day := (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul') + make_interval(months => n))::date;
        last_day := (first_day + interval '1 month')::date;
        EXECUTE format('CREATE TABLE %I PARTITION OF api_usage_hourly FOR VALUES FROM (%L) TO (%L)',
                       'api_usage_hourly_' || to_char(first_day, 'YYYYMM'),
                       first_day::timestamp AT TIME ZONE 'Asia/Seoul', last_day::timestamp AT TIME ZONE 'Asia/Seoul');
    END LOOP;
END
$partition$;
CREATE TABLE api_usage_hourly_other PARTITION OF api_usage_hourly DEFAULT;

GRANT SELECT, INSERT ON transaction_trace, transaction_attempt, api_usage_hourly TO "${jagRuntimeRole}";
GRANT UPDATE (completed_at, response_completed_at, elapsed_ms, state, target_status, final_status,
              error_code, request_bytes, response_bytes, result_loaded_at) ON transaction_trace TO "${jagRuntimeRole}";
GRANT UPDATE (dispatch_state, target_status, final_status, sent_at, completed_at, outcome)
    ON transaction_attempt TO "${jagRuntimeRole}";
GRANT UPDATE (cnt, fail_cnt, blocked_cnt, lat_sum_ms, lat_max_ms, lat_hist, req_bytes, res_bytes, updated_at)
    ON api_usage_hourly TO "${jagRuntimeRole}";

-- 영속 작업, 인스턴스 등록, 설정 적용 확인을 기록한다. 작업의 업무 규칙과 payload 형식은 종류(kind)를 소유한 모듈이 정한다.
-- scope는 설치 환경 코드, owner는 요청한 관리자다. 시스템이 스스로 시작한 작업은 owner가 없다.
CREATE TABLE operation_job (
    job_id uuid PRIMARY KEY,
    kind varchar NOT NULL,
    state varchar NOT NULL,
    scope varchar NOT NULL,
    owner uuid REFERENCES admin_user,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
    protected_ref varchar,
    digest bytea,
    scheduled_at timestamptz,
    expires_at timestamptz,
    lease_owner uuid,
    lease_until timestamptz,
    fence bigint NOT NULL DEFAULT 0 CHECK (fence >= 0),
    approval_id uuid,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at timestamptz,
    next_run_at timestamptz,
    attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    idempotency_key varchar,
    last_error varchar,
    recurrence_kind varchar,
    node_id uuid,
    parent_job_id uuid REFERENCES operation_job,
    recovery_epoch bigint,
    UNIQUE (kind, idempotency_key),
    CHECK ((lease_owner IS NULL) = (lease_until IS NULL))
);
CREATE INDEX operation_job_due ON operation_job (kind, state, next_run_at);
CREATE INDEX operation_job_history ON operation_job (scope, kind, created_at DESC, job_id DESC);
-- 운영 버전을 바꾸는 작업은 환경마다 한 번에 하나만 진행한다. 응용 프로그램의 잠금이 빠져도 DB가 막는다.
CREATE UNIQUE INDEX operation_job_sync ON operation_job (scope) WHERE kind = 'SYNC' AND state = 'RUNNING';

-- 인스턴스는 기동할 때마다 boot_id가 바뀐다. 이전 기동이 보낸 적용 확인과 상태 보고는 boot_id로 걸러낸다.
CREATE TABLE node_instance (
    node_id uuid PRIMARY KEY,
    node_name varchar(32) NOT NULL,
    environment varchar NOT NULL,
    cluster_id varchar,
    software_version varchar NOT NULL,
    boot_id uuid,
    boot_generation smallint NOT NULL DEFAULT 0 CHECK (boot_generation >= 0),
    txid_hwm bigint[] NOT NULL DEFAULT '{0,0,0,0,0,0,0,0,0,0}' CHECK (cardinality(txid_hwm) = 10),
    state varchar NOT NULL,
    ready boolean NOT NULL DEFAULT false,
    drain_state varchar,
    heartbeat_at timestamptz,
    lease_until timestamptz,
    applied_snapshot_id uuid REFERENCES release_snapshot,
    applied_generation bigint,
    recovery_epoch bigint NOT NULL DEFAULT 0,
    key_manifest_digest bytea,
    reserved_db_connections integer NOT NULL DEFAULT 0 CHECK (reserved_db_connections >= 0),
    advertised_ip inet,
    service_port integer CHECK (service_port BETWEEN 1 AND 65535),
    management_port integer CHECK (management_port BETWEEN 1 AND 65535),
    context_path varchar NOT NULL DEFAULT '',
    business_connectors jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(business_connectors) = 'array'),
    last_error varchar,
    first_seen_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_sync_attempt_at timestamptz,
    last_sync_success_at timestamptz,
    CHECK ((applied_snapshot_id IS NULL) = (applied_generation IS NULL)),
    CHECK (NOT ready OR applied_generation IS NOT NULL)
);
CREATE UNIQUE INDEX node_instance_name ON node_instance (environment, lower(node_name COLLATE "C"));

-- 적용 작업 하나의 인스턴스·영역·시도별 결과다. 이전 시도는 덮어쓰지 않는다.
CREATE TABLE node_deployment_status (
    job_id uuid NOT NULL REFERENCES operation_job,
    node_id uuid NOT NULL REFERENCES node_instance,
    boot_id uuid NOT NULL,
    domain_code varchar NOT NULL,
    attempt_no integer NOT NULL CHECK (attempt_no >= 1),
    target_generation bigint,
    target_digest bytea NOT NULL,
    applied_generation bigint,
    applied_digest bytea,
    status varchar NOT NULL,
    requested_at timestamptz NOT NULL,
    started_at timestamptz,
    acked_at timestamptz,
    reason_code varchar,
    safe_error text,
    stored_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (job_id, node_id, domain_code, attempt_no)
);
CREATE INDEX node_deployment_open ON node_deployment_status (node_id) WHERE status IN ('PENDING', 'RUNNING');

-- 인스턴스가 지금 쓰고 있는 영역별 세대다. 화면의 현재 적용 상태는 이 표를 기준으로 한다.
CREATE TABLE node_cache_state (
    node_id uuid NOT NULL REFERENCES node_instance,
    boot_id uuid NOT NULL,
    domain_code varchar NOT NULL,
    desired_generation bigint NOT NULL,
    applied_generation bigint,
    applied_digest bytea,
    last_attempt_at timestamptz NOT NULL,
    last_success_at timestamptz,
    status_code varchar NOT NULL,
    last_job_id uuid REFERENCES operation_job,
    reason_code varchar,
    PRIMARY KEY (node_id, domain_code)
);

-- 운영 버전이 바뀌면 이전 구성의 상태를 바꿔야 한다. 구성 항목 자체는 바꾸지 않는다.
GRANT UPDATE (state) ON release_snapshot TO "${jagRuntimeRole}";
GRANT SELECT, INSERT, UPDATE ON operation_job, node_instance, node_deployment_status, node_cache_state
    TO "${jagRuntimeRole}";

-- 환경·유형별로 업무 ID를 대소문자와 무관하게 보호한다. version의 소속은 복합 외래 키로 보장한다.
CREATE TABLE config_object (
    object_id uuid PRIMARY KEY,
    object_type varchar NOT NULL,
    object_code varchar(97) NOT NULL,
    environment varchar NOT NULL,
    current_version_id uuid,
    state varchar NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    UNIQUE (environment, object_id)
);
CREATE UNIQUE INDEX config_object_code ON config_object
    (environment, object_type, lower(object_code COLLATE "C"));

CREATE TABLE config_version (
    version_id uuid PRIMARY KEY,
    object_id uuid NOT NULL REFERENCES config_object,
    revision bigint NOT NULL CHECK (revision >= 1),
    kind varchar NOT NULL,
    schema_version integer NOT NULL CHECK (schema_version >= 1),
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    secret_cipher bytea,
    digest bytea NOT NULL,
    state varchar NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    UNIQUE (object_id, revision),
    UNIQUE (object_id, version_id)
);
ALTER TABLE config_object ADD CONSTRAINT config_current_version
    FOREIGN KEY (object_id, current_version_id) REFERENCES config_version (object_id, version_id);

CREATE TABLE release_snapshot (
    snapshot_id uuid PRIMARY KEY,
    environment varchar NOT NULL,
    snapshot_no bigint NOT NULL,
    manifest_hash bytea NOT NULL,
    state varchar NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (environment, snapshot_no),
    UNIQUE (environment, snapshot_id)
);

-- 버전 간 의존과 적용 집합의 항목은 같은 물리 테이블을 공유하되 두 용도를 섞지 않는다.
CREATE TABLE config_reference (
    from_version_id uuid REFERENCES config_version,
    to_version_id uuid NOT NULL,
    relation_kind varchar NOT NULL,
    slot varchar NOT NULL,
    snapshot_id uuid REFERENCES release_snapshot,
    object_id uuid NOT NULL,
    detail_key varchar,
    CHECK ((from_version_id IS NULL) <> (snapshot_id IS NULL)),
    CHECK (from_version_id IS DISTINCT FROM to_version_id),
    FOREIGN KEY (object_id, to_version_id) REFERENCES config_version (object_id, version_id)
);
CREATE UNIQUE INDEX config_snapshot_item ON config_reference (snapshot_id, object_id)
    WHERE snapshot_id IS NOT NULL;
CREATE UNIQUE INDEX config_reference_slot ON config_reference (from_version_id, relation_kind, slot)
    WHERE from_version_id IS NOT NULL;
CREATE INDEX config_reverse_reference ON config_reference (object_id, detail_key);

CREATE TABLE active_release (
    environment varchar PRIMARY KEY,
    snapshot_id uuid NOT NULL,
    generation bigint NOT NULL CHECK (generation >= 1),
    updated_at timestamptz NOT NULL,
    FOREIGN KEY (environment, snapshot_id) REFERENCES release_snapshot (environment, snapshot_id)
);

CREATE TABLE config_change (
    environment varchar NOT NULL,
    generation bigint NOT NULL,
    object_id uuid NOT NULL,
    old_version_id uuid,
    new_version_id uuid,
    domain_code varchar NOT NULL,
    operation_code varchar NOT NULL,
    digest bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (environment, generation, object_id),
    FOREIGN KEY (environment, object_id) REFERENCES config_object (environment, object_id),
    FOREIGN KEY (object_id, old_version_id) REFERENCES config_version (object_id, version_id),
    FOREIGN KEY (object_id, new_version_id) REFERENCES config_version (object_id, version_id),
    CHECK ((operation_code = 'UPSERT' AND new_version_id IS NOT NULL)
        OR (operation_code = 'RETIRE' AND old_version_id IS NOT NULL AND new_version_id IS NULL))
);

CREATE TABLE system_setting (
    setting_key varchar PRIMARY KEY,
    value_type varchar NOT NULL,
    safe_value jsonb,
    secret_value_enc bytea,
    version bigint NOT NULL CHECK (version >= 1),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    CHECK ((safe_value IS NULL) <> (secret_value_enc IS NULL))
);

CREATE TABLE crypto_key_ref (
    key_id varchar PRIMARY KEY,
    purpose varchar NOT NULL,
    key_version integer NOT NULL,
    external_ref varchar NOT NULL,
    state varchar NOT NULL,
    activated_at timestamptz,
    retired_at timestamptz,
    CHECK (retired_at IS NULL OR activated_at <= retired_at)
);

-- 행위자와 대상의 수명과 독립적으로 남기는 감사 원장. 상세 보호 모드가 바뀌어도 과거 행을 덮어쓰지 않는다.
CREATE TABLE audit_event (
    audit_id uuid PRIMARY KEY,
    actor_id uuid,
    actor_kind varchar NOT NULL,
    action varchar NOT NULL,
    environment varchar NOT NULL,
    object_type varchar NOT NULL,
    object_id uuid,
    approval_id uuid,
    operation_job_id uuid,
    deployment_id uuid,
    correlation_id varchar NOT NULL,
    trace_id uuid,
    outcome varchar NOT NULL,
    error_code varchar,
    change_digest bytea,
    occurred_at timestamptz NOT NULL,
    stored_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    detail_storage_mode varchar NOT NULL,
    log_protection_revision bigint,
    safe_diff jsonb,
    reason text,
    detail_enc bytea,
    key_id varchar REFERENCES crypto_key_ref,
    envelope jsonb,
    CHECK ((actor_kind = 'USER' AND actor_id IS NOT NULL)
        OR (actor_kind = 'SYSTEM' AND actor_id IS NULL)),
    CHECK ((detail_storage_mode = 'PLAIN' AND detail_enc IS NULL AND key_id IS NULL AND envelope IS NULL)
        OR (detail_storage_mode = 'ENCRYPTED' AND safe_diff IS NULL AND reason IS NULL
            AND detail_enc IS NOT NULL AND key_id IS NOT NULL AND envelope IS NOT NULL))
);
CREATE INDEX audit_event_time ON audit_event (environment, occurred_at DESC, audit_id DESC);
CREATE INDEX audit_event_stored ON audit_event (environment, stored_at DESC, audit_id DESC);
CREATE INDEX audit_event_actor ON audit_event (environment, actor_id, occurred_at DESC);
CREATE INDEX audit_event_target ON audit_event (environment, object_type, object_id, occurred_at DESC);
CREATE INDEX audit_event_correlation ON audit_event (environment, correlation_id);

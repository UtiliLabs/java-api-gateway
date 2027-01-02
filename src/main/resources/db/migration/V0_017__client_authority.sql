-- 호출자와 거래의 사용 권한을 분리한다. 환경·업무 코드는 config_object가 소유한다.
CREATE TABLE oauth_client (
    client_id uuid PRIMARY KEY,
    object_id uuid NOT NULL UNIQUE REFERENCES config_object,
    client_identifier varchar(64) NOT NULL,
    caller_system_code varchar(64) NOT NULL CHECK (btrim(caller_system_code)<>''),
    client_type varchar NOT NULL CHECK (client_type IN ('PUBLIC','CONFIDENTIAL')),
    grants jsonb NOT NULL DEFAULT '[]',
    redirect_uris jsonb NOT NULL DEFAULT '[]',
    scopes jsonb NOT NULL DEFAULT '[]',
    audience jsonb NOT NULL DEFAULT '[]',
    ttl_config jsonb NOT NULL DEFAULT '{}',
    allowed_channels jsonb NOT NULL CHECK (jsonb_typeof(allowed_channels)='array'),
    allowed_cidrs jsonb NOT NULL CHECK (jsonb_typeof(allowed_cidrs)='array'),
    server_policy_version_id uuid REFERENCES config_version,
    access_policy_version_id uuid REFERENCES config_version,
    refresh_policy_version_id uuid REFERENCES config_version,
    auth_epoch bigint NOT NULL DEFAULT 1 CHECK (auth_epoch>0),
    state varchar NOT NULL
);

-- 인증서 매핑과 폐기 목록은 승인 버전에서 참조한다. 공개 검증 자산에는 개인키가 없다.
CREATE TABLE certificate_profile (
    cert_id uuid PRIMARY KEY REFERENCES config_object,
    purpose varchar NOT NULL,
    public_cert bytea,
    public_key bytea,
    private_key_enc bytea,
    external_key_ref varchar,
    kid varchar,
    not_after timestamptz,
    state varchar NOT NULL,
    CHECK (num_nonnulls(private_key_enc, external_key_ref)<=1),
    CHECK (purpose NOT IN ('INBOUND_CLIENT_CA','INBOUND_CLIENT_CERT') OR
           (public_cert IS NOT NULL AND octet_length(public_cert) BETWEEN 1 AND 65536
            AND not_after IS NOT NULL AND num_nonnulls(private_key_enc,external_key_ref,kid,public_key)=0))
);

-- 승인 원문과 결정 사유를 별도로 보존한다. 요청자의 자체 승인 여부는 업무별 권한과 운영 선택으로 판단한다.
CREATE TABLE approval_request (
    approval_id uuid PRIMARY KEY,
    kind varchar NOT NULL CHECK (kind IN ('CONFIG','ACCESS','REPROCESS','OPERATION')),
    environment varchar NOT NULL,
    actor uuid NOT NULL REFERENCES admin_user,
    target_ref varchar NOT NULL,
    target_version_id uuid REFERENCES config_version,
    requested_payload jsonb NOT NULL,
    digest bytea NOT NULL,
    validation_digest bytea,
    validated_at timestamptz,
    status varchar NOT NULL,
    approver uuid REFERENCES admin_user,
    request_reason varchar NOT NULL,
    decision_reason varchar,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    submitted_at timestamptz,
    decided_at timestamptz,
    CHECK (status NOT IN ('APPROVED','APPLIED') OR
           (approver IS NOT NULL AND decided_at IS NOT NULL AND submitted_at IS NOT NULL))
);
CREATE INDEX approval_queue ON approval_request(environment,kind,status,created_at);

CREATE TABLE api_access_grant (
    grant_id uuid PRIMARY KEY,
    caller_system_code varchar(64) NOT NULL,
    api_id uuid NOT NULL REFERENCES config_object,
    client_id uuid NOT NULL REFERENCES oauth_client,
    scopes jsonb NOT NULL DEFAULT '[]',
    conditions jsonb NOT NULL CHECK (jsonb_typeof(conditions)='array'),
    valid_from timestamptz NOT NULL,
    valid_to timestamptz NOT NULL CHECK (valid_to>valid_from),
    state varchar NOT NULL,
    approval_id uuid REFERENCES approval_request,
    quota_version_id uuid REFERENCES config_version,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    CHECK (state<>'ACTIVE' OR approval_id IS NOT NULL)
);
CREATE INDEX grant_lookup ON api_access_grant(client_id,api_id,valid_to) WHERE state='ACTIVE';

-- 거래 인가용 읽기만 부여한다. 관리 쓰기는 각 업무의 권위 경계에서 분리한다.
GRANT SELECT ON oauth_client, approval_request, api_access_grant TO "${jagRuntimeRole}";
GRANT SELECT (cert_id,purpose,public_cert,not_after,state) ON certificate_profile TO "${jagRuntimeRole}";

-- 설치별 기존 코드와 스냅샷을 보존하고 Client 유형만 추가한다.
WITH seed AS (
    SELECT o.object_id, v.version_id AS previous, v.revision + 1 AS revision, o.object_code AS code,
           jsonb_set(v.document, '{codes}', (v.document->'codes') ||
             '[{"code":"CLIENT","name":"Client","description":null,"enabled":true}]'::jsonb) AS document
      FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
     WHERE o.environment='${jagEnvironment}' AND o.object_type='COMMON_CODE' AND o.object_code='OBJECT_KIND'
),
items AS MATERIALIZED (
    SELECT *, gen_random_uuid() AS version_id, 'common-codes' AS menu,
           sha256(convert_to(concat_ws(':', 'COMMON_CODE', 1, CAST(document AS text)), 'UTF8')) AS digest
      FROM seed
),
objects AS (
    INSERT INTO config_object (object_id, object_type, object_code, environment, current_version_id, state)
    SELECT object_id, 'COMMON_CODE', code, '${jagEnvironment}', version_id, 'ACTIVE' FROM items WHERE previous IS NULL
),
revised AS (
    UPDATE config_object o SET current_version_id=i.version_id, updated_at=clock_timestamp()
      FROM items i WHERE o.object_id=i.object_id AND i.previous IS NOT NULL
),
versions AS (
    INSERT INTO config_version (version_id, object_id, revision, kind, schema_version, document, digest, state)
    SELECT version_id, object_id, revision, 'COMMON_CODE', 1, document, digest, 'APPROVED' FROM items
),
base AS (
    SELECT snapshot_id, generation + 1 AS next_generation
      FROM active_release WHERE environment = '${jagEnvironment}' FOR UPDATE
),
combined AS (
    SELECT r.object_id, r.to_version_id AS version_id, v.digest
      FROM base b JOIN config_reference r ON r.snapshot_id = b.snapshot_id
      JOIN config_version v ON v.version_id = r.to_version_id
     WHERE NOT EXISTS (SELECT 1 FROM items updated WHERE updated.object_id=r.object_id)
    UNION ALL SELECT object_id, version_id, digest FROM items
),
opened AS (
    INSERT INTO release_snapshot (snapshot_id, environment, snapshot_no, manifest_hash, state)
    SELECT gen_random_uuid(), '${jagEnvironment}',
           (SELECT MAX(snapshot_no) + 1 FROM release_snapshot WHERE environment = '${jagEnvironment}'),
           sha256(convert_to(string_agg(CAST(object_id AS text) || encode(digest, 'hex'), '' ORDER BY object_id), 'UTF8')),
           'ACTIVE'
      FROM combined
    RETURNING snapshot_id
),
members AS (
    INSERT INTO config_reference (snapshot_id, object_id, to_version_id, relation_kind, slot)
    SELECT o.snapshot_id, i.object_id, i.version_id, 'ITEM', '' FROM combined i CROSS JOIN opened o
),
changes AS (
    INSERT INTO config_change (environment, generation, object_id, old_version_id, new_version_id, domain_code, operation_code, digest)
    SELECT '${jagEnvironment}', b.next_generation, i.object_id, i.previous, i.version_id, i.menu, 'UPSERT', i.digest
      FROM items i CROSS JOIN base b
),
retired AS (
    UPDATE release_snapshot SET state = 'RETIRED' WHERE snapshot_id = (SELECT snapshot_id FROM base)
)
UPDATE active_release SET snapshot_id = o.snapshot_id, generation = b.next_generation, updated_at = CURRENT_TIMESTAMP
  FROM opened o CROSS JOIN base b WHERE active_release.snapshot_id = b.snapshot_id;

-- 변경이 없는 주기에는 권한·인증서 전체를 읽지 않는다. 알림 유실 시에도 같은 트랜잭션의 버전으로 대조한다.
INSERT INTO system_setting(setting_key,value_type,safe_value,version)
VALUES ('authority.clients','JSON','{}',1);

CREATE FUNCTION notify_client_authority() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE system_setting SET version=version+1, updated_at=clock_timestamp()
     WHERE setting_key='authority.clients';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Client authority revision missing';
    END IF;
    PERFORM pg_notify('jag_configuration','CLIENT');
    RETURN NULL;
END;
$$;
CREATE TRIGGER client_change AFTER INSERT OR UPDATE OR DELETE ON oauth_client
    FOR EACH STATEMENT EXECUTE FUNCTION notify_client_authority();
CREATE TRIGGER grant_change AFTER INSERT OR UPDATE OR DELETE ON api_access_grant
    FOR EACH STATEMENT EXECUTE FUNCTION notify_client_authority();
CREATE TRIGGER asset_change AFTER INSERT OR UPDATE OR DELETE ON certificate_profile
    FOR EACH STATEMENT EXECUTE FUNCTION notify_client_authority();
CREATE TRIGGER access_decision AFTER UPDATE OR DELETE ON approval_request
    FOR EACH ROW WHEN (OLD.kind = 'ACCESS') EXECUTE FUNCTION notify_client_authority();

-- 신규 등록 시에만 쓰는 인증 정책 기본값이다. 기존 정책·토큰에는 소급하지 않는다.
-- 공통 코드의 이름 값으로 조정하며 단위·범위는 각 설명에 표시한다. 키 누락과 범위 위반은 적용 전 거절한다.
WITH seed AS (
    SELECT gen_random_uuid() AS object_id, NULL::uuid AS previous, 1 AS revision,
           'OAUTH_POLICY_DEFAULT' AS code, '{
  "name": "인증 정책 등록 기본값",
  "locked": false,
  "codes": [
    {
      "code": "WINDOW",
      "name": "300",
      "enabled": true,
      "description": "첫 실패부터 집계할 시간(초) · 60~3600"
    },
    {
      "code": "ATTEMPTS",
      "name": "10",
      "enabled": true,
      "description": "허용 실패 상한(회) · 3~100"
    },
    {
      "code": "LOCK",
      "name": "300",
      "enabled": true,
      "description": "잠금 시간(초) · 60~3600"
    },
    {
      "code": "ACCESS",
      "name": "900",
      "enabled": true,
      "description": "Access 유효 시간(초) · 60~86400"
    },
    {
      "code": "SKEW",
      "name": "30",
      "enabled": true,
      "description": "허용 시계 오차(초) · 0~120"
    },
    {
      "code": "ABSOLUTE",
      "name": "2592000",
      "enabled": true,
      "description": "Refresh 절대 시간(초) · 3600~7776000"
    },
    {
      "code": "IDLE",
      "name": "604800",
      "enabled": true,
      "description": "Refresh 유휴 시간(초) · 600~절대 시간"
    }
  ]
}'::jsonb AS document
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

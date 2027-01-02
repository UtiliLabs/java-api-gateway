-- 보호 코드의 기존 버전을 유지하면서 거래 재처리와 긴급 차단 상태를 새 세대로 반영한다.
-- 기존 신청 유형의 표시 이름과 개별 설정을 보존하고 새 코드만 더한다.
WITH seed AS (
    SELECT o.object_id, v.version_id AS previous, v.revision + 1 AS revision, o.object_code AS code,
           jsonb_set(v.document, '{codes}', (v.document->'codes') ||
             '[{"code":"REPROCESS","name":"재처리","description":null,"enabled":true}]'::jsonb) AS document
      FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
     WHERE o.environment='${jagEnvironment}' AND o.object_type='COMMON_CODE' AND o.object_code='REQUEST_TYPE'
    UNION ALL
    SELECT gen_random_uuid(), NULL, 1, 'CLIENT_BLOCK',
           '{"name":"긴급 차단","locked":true,"codes":[{"code":"OPEN","name":"미차단","description":null,"enabled":true},{"code":"BLOCKED","name":"차단","description":null,"enabled":true}]}'::jsonb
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

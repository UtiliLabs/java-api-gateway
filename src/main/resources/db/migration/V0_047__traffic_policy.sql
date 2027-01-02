-- TRAFFIC_PERIOD는 계약상 초·분 단위의 고정 코드이며 표시명만 변경한다. 저장 단위는 ms다.
-- 시험 동시 요청 수는 한 번에 가정할 수 있는 상한이다. 1~2147483647 안에서 조정한다.
-- 새 정책의 요청 비용을 설정한다. 기존 정책과 엄격한 송신 시도 건수에는 영향을 주지 않는다.
WITH seed AS (
    SELECT gen_random_uuid() AS object_id, NULL::uuid AS previous, 1 AS revision,
           'TRAFFIC_POLICY' AS code,
           '{"name":"호출량 설정","locked":false,"codes":[{"code":"DEFAULT_COST","name":"1","description":"신규 요청 기본 비용 (1~2147483647 단위)","enabled":true},{"code":"SAMPLE_CALLS","name":"1000","description":"모의 시험 동시 요청 수 상한 (건)","enabled":true}]}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid(), NULL::uuid, 1, 'TRAFFIC_PERIOD',
           '{"name":"호출량 기준 기간","locked":true,"codes":[{"code":"SECOND","name":"1초","description":"1000ms","enabled":true},{"code":"MINUTE","name":"1분","description":"60000ms","enabled":true}]}'::jsonb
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

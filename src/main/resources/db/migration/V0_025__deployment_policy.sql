-- 적용 작업을 시작할 때 사용 중인 값을 작업에 고정한다. 실행 중 정책을 바꿔도 이전 확인 기한은 유지한다.
-- PREPARE_SECONDS는 노드의 구성·자원 준비 시간이다. 초기 60초, 준비 비용이 크면 10~600초에서 늘린다.
-- CONFIRM_SECONDS는 교체 후 확인 시간이다. 초기 30초, 순차 전환은 정상 하트비트를 포함하여 15~300초로 조정한다.
-- MAX_ITEMS는 여러 묶음을 한 번에 처리할 때의 설정 수 한도다. 단일 묶음은 분리하지 않는다. 초기 100건, 관리 DB 부하를 줄일 때 1~100건에서 낮춘다.
WITH seed AS (
    SELECT gen_random_uuid() AS object_id, NULL::uuid AS previous, 1 AS revision,
           'DEPLOYMENT_POLICY' AS code, '{"name":"설정 적용 제한","locked":false,"codes":[
               {"code":"PREPARE_SECONDS","name":"60","enabled":true,"description":"준비 제한 시간(초, 10~600)"},
               {"code":"CONFIRM_SECONDS","name":"30","enabled":true,"description":"전환·상태 확인 제한 시간(초, 15~300)"},
               {"code":"MAX_ITEMS","name":"100","enabled":true,"description":"여러 묶음 일괄 적용 시 설정 수(1~100)"}
           ]}'::jsonb AS document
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

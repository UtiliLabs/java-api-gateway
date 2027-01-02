-- 연결 상태·타임아웃·비동기 유형은 유지하고 승인 가능한 차단 및 재시도 유형을 추가한다.
-- 비동기 기본값은 신규 등록에만 사용한다. 결과 보존은 업무 종료부터 계산하며 모든 시간 단위는 ms다.
WITH seed AS (
    SELECT o.object_id,v.version_id AS previous,v.revision+1 AS revision,o.object_code AS code,
           jsonb_set(v.document,'{codes}',(v.document->'codes') || '[
             {"code":"CB","name":"자동 차단","description":"실패와 느린 호출 관측","enabled":true},
             {"code":"RETRY","name":"재시도","description":"미송신 확인 후에만 적용","enabled":true}
           ]'::jsonb) AS document
      FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
     WHERE o.environment='${jagEnvironment}' AND o.object_type='COMMON_CODE' AND o.object_code='COMM_POLICY_TYPE'
    UNION ALL
    SELECT gen_random_uuid(),NULL::uuid,1,'ASYNC_DEFAULTS',
           '{"name":"비동기 신규 설정","locked":false,"codes":[
             {"code":"JOB_TTL_MS","name":"900000","description":"작업 기한 1000~86400000ms","enabled":true},
             {"code":"RESULT_TTL_MS","name":"86400000","description":"결과 보존 60000~2592000000ms","enabled":true},
             {"code":"RETRIES","name":"0","description":"미송신이 확인된 실패 재시도 0~5회","enabled":true},
             {"code":"BACKOFF_MS","name":"1000","description":"재시도 사용 시 최초 대기 100~60000ms","enabled":true}
           ]}'::jsonb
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

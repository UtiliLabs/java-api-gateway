-- 알림 규칙 등록 기본값은 운영자가 변경한다. 보호 선택지는 표시 이름만 변경한다.
WITH seed AS (
    SELECT gen_random_uuid() AS object_id,NULL::uuid AS previous,1 AS revision,'ALERT_SCOPE' AS code,'{"name":"알림 감시 범위","locked":true,"codes":[{"code":"ALL","name":"전체","description":null,"enabled":true},{"code":"API","name":"거래","description":null,"enabled":true},{"code":"CHANNEL","name":"통신 설정","description":null,"enabled":true}]}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid() AS object_id,NULL::uuid AS previous,1 AS revision,'ALERT_METRIC' AS code,'{"name":"알림 자원 지표","locked":true,"codes":[{"code":"CPU","name":"CPU","description":null,"enabled":true},{"code":"HEAP","name":"JVM Heap","description":null,"enabled":true},{"code":"MEMORY","name":"시스템 메모리","description":null,"enabled":true},{"code":"DISK","name":"디스크","description":null,"enabled":true}]}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid() AS object_id,NULL::uuid AS previous,1 AS revision,'ALERT_PROBE' AS code,'{"name":"알림 검사 결과","locked":true,"codes":[{"code":"SUCCESS","name":"성공","description":null,"enabled":true},{"code":"FAILURE","name":"실패","description":null,"enabled":true},{"code":"MISSING","name":"미관측","description":null,"enabled":true},{"code":"DISABLED","name":"검사 미사용","description":null,"enabled":true}]}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid() AS object_id,NULL::uuid AS previous,1 AS revision,'ALERT_SIGNAL' AS code,'{"name":"알림 사건 전이","locked":true,"codes":[{"code":"OPEN","name":"장애 발생","description":null,"enabled":true},{"code":"CLEAR","name":"정상 복구","description":null,"enabled":true},{"code":"MISSING","name":"미관측","description":null,"enabled":true}]}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid() AS object_id,NULL::uuid AS previous,1 AS revision,'ALERT_DEFAULTS' AS code,'{"name":"알림 규칙 기본값","locked":false,"codes":[{"code":"REPEAT","name":"N","description":null,"enabled":true},{"code":"REPEAT_SECONDS","name":"900","description":null,"enabled":true},{"code":"RECOVERY","name":"Y","description":null,"enabled":true},{"code":"SUPPRESS_MINUTES","name":"30","description":null,"enabled":true},{"code":"WINDOW_MINUTES","name":"5","description":null,"enabled":true},{"code":"SEVERITY","name":"WARN","description":null,"enabled":true}]}'::jsonb AS document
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

-- 환경 공통 정책은 유형마다 한 건만 생성한다. 운용 값은 로그 설정 관리에서 조정한다.
-- DB 최소 이력 365일, 상세 30일, 방향별 수집 승인 전에는 Header·Body를 저장하지 않는다.
-- 저널은 5초·1000건 단위다. 지연은 초, 디스크 경보와 위험은 사용률(%)이다.
-- 파일 로그는 INFO, 30일·20GB·1000개 상한과 압축을 사용한다. 일자 롤링과 정리 시각은 독립이다.
WITH seed AS (
    SELECT gen_random_uuid() AS object_id, NULL::uuid AS previous, 1 AS revision,
           'LOG-DEFAULT' AS code,
           '{"kind":"DB","scope":"ENV","target":null,"enabled":true,"capture":{"requestMode":"PLAIN","responseMode":"PLAIN","requestCapture":"NONE","responseCapture":"NONE"},"database":{"mode":"PLAIN","requiredMode":"PLAIN","historyRetentionDays":365,"retentionDays":30,"maxBytes":65536,"cleanupTime":"03:00","timezone":"Asia/Seoul","loadIntervalSec":5,"loadBatchRows":1000,"loadDelayWarnSec":60,"journalWarnPct":70,"journalCriticalPct":85},"override":null,"level":null,"file":null}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid(), NULL::uuid, 1, 'FLOG-DEFAULT',
           '{"kind":"FILE","scope":"ENV","target":null,"enabled":true,"capture":null,"database":null,"override":null,"level":"INFO","file":{"retentionDays":30,"maxTotalBytes":20000000000,"maxFiles":1000,"compressed":true,"cleanupTime":"03:00","timezone":"Asia/Seoul"}}'::jsonb
),
items AS MATERIALIZED (
    SELECT *, gen_random_uuid() AS version_id, 'log-settings' AS menu,
           sha256(convert_to(concat_ws(':', 'LOG', 1, CAST(document AS text)), 'UTF8')) AS digest
      FROM seed
),
objects AS (
    INSERT INTO config_object (object_id, object_type, object_code, environment, current_version_id, state)
    SELECT object_id, 'LOG', code, '${jagEnvironment}', version_id, 'ACTIVE' FROM items WHERE previous IS NULL
),
versions AS (
    INSERT INTO config_version (version_id, object_id, revision, kind, schema_version, document, digest, state)
    SELECT version_id, object_id, revision, 'LOG', 1, document, digest, 'APPROVED' FROM items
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

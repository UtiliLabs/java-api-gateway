-- 거래의 신청 결과를 운영 사용 여부와 분리한다. 기존 표시명과 설정 이력을 유지한다.
-- 운영 세대의 공통 코드가 일치할 때만 두 결과를 더한 새 버전을 배정한다.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM config_object o JOIN active_release a ON a.environment=o.environment
        JOIN config_reference r ON r.snapshot_id=a.snapshot_id AND r.object_id=o.object_id
        WHERE o.environment='${jagEnvironment}' AND o.object_type='COMMON_CODE' AND o.object_code='CANDIDATE_STAGE'
          AND r.to_version_id=o.current_version_id
    ) THEN RAISE EXCEPTION 'CANDIDATE_STAGE 활성 버전을 확인하세요'; END IF;
END $$;
WITH seed AS (
    SELECT o.object_id, v.version_id AS previous, (SELECT max(x.revision)+1 FROM config_version x WHERE x.object_id=o.object_id) AS revision, o.object_code AS code,
           jsonb_set(v.document, '{codes}', (v.document->'codes') ||
             '[{"code":"REJECTED","name":"반려","description":null,"enabled":true},{"code":"WITHDRAWN","name":"신청 취소","description":null,"enabled":true}]'::jsonb) AS document
      FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
     WHERE o.environment='${jagEnvironment}' AND o.object_type='COMMON_CODE' AND o.object_code='CANDIDATE_STAGE'
),
items AS MATERIALIZED (
    SELECT *, gen_random_uuid() AS version_id, 'common-codes' AS menu,
           sha256(convert_to(concat_ws(':', 'COMMON_CODE', 1, CAST(document AS text)), 'UTF8')) AS digest
      FROM seed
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

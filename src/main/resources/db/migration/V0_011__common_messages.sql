-- 설치·업그레이드 시 공통 메시지를 새 세대로 추가한다. 기존 설정과 과거 구성은 그대로 둔다.
WITH seed(kind, code, menu, document) AS (
    VALUES
    ('COMMON_MESSAGE', 'ACCOUNT.DELIVERY', 'common-messages', CAST('{"name":"DELIVERY","text":"설정 링크를 보낼 수 없습니다. 관리 노드의 콘솔 주소와 메일 중계 설정을 확인하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'ACCOUNT.POLICY', 'common-messages', CAST('{"name":"POLICY","text":"계정 등록 화면을 다시 열고 전달 방법을 확인하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'ACCOUNT.POLICY_UNAVAILABLE', 'common-messages', CAST('{"name":"POLICY_UNAVAILABLE","text":"설치 인증 정책을 확인하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'CONFIG.DUPLICATE', 'common-messages', CAST('{"name":"DUPLICATE","text":"한 요청에서 같은 설정을 두 번 변경할 수 없습니다.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'CONFIG.ID_TAKEN', 'common-messages', CAST('{"name":"ID_TAKEN","text":"이미 등록되었거나 폐기된 ID입니다.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'ROLE.COPY_LOCKED', 'common-messages', CAST('{"name":"COPY_LOCKED","text":"시스템 관리자 그룹은 복사할 수 없습니다.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'UI.RESULT_UNKNOWN', 'common-messages', CAST('{"name":"RESULT_UNKNOWN","text":"처리 결과를 확인하지 못했습니다. 다시 조회해 결과를 확인하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'UI.SERVER_UNREACHABLE', 'common-messages', CAST('{"name":"SERVER_UNREACHABLE","text":"서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'UI.SESSION_CHANGED', 'common-messages', CAST('{"name":"SESSION_CHANGED","text":"이 브라우저에서 다른 계정으로 로그인했습니다. 다시 로그인하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb)),
    ('COMMON_MESSAGE', 'UI.SESSION_ENDED', 'common-messages', CAST('{"name":"SESSION_ENDED","text":"로그인이 끝났습니다. 다시 로그인하세요.","enabled":true,"locked":true,"variables":[]}' AS jsonb))
),
items AS MATERIALIZED (
    SELECT gen_random_uuid() AS object_id, gen_random_uuid() AS version_id, kind, code, menu, document,
           sha256(convert_to(concat_ws(':', kind, 1, CAST(document AS text)), 'UTF8')) AS digest
      FROM seed
),
objects AS (
    INSERT INTO config_object (object_id, object_type, object_code, environment, current_version_id, state)
    SELECT object_id, kind, code, '${jagEnvironment}', version_id, 'ACTIVE' FROM items
),
versions AS (
    INSERT INTO config_version (version_id, object_id, revision, kind, schema_version, document, digest, state)
    SELECT version_id, object_id, 1, kind, 1, document, digest, 'APPROVED' FROM items
),
base AS (
    SELECT snapshot_id, generation + 1 AS next_generation
      FROM active_release WHERE environment = '${jagEnvironment}' FOR UPDATE
),
combined AS (
    SELECT r.object_id, r.to_version_id AS version_id, v.digest
      FROM base b JOIN config_reference r ON r.snapshot_id = b.snapshot_id
      JOIN config_version v ON v.version_id = r.to_version_id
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
    INSERT INTO config_change (environment, generation, object_id, new_version_id, domain_code, operation_code, digest)
    SELECT '${jagEnvironment}', b.next_generation, i.object_id, i.version_id, i.menu, 'UPSERT', i.digest
      FROM items i CROSS JOIN base b
),
retired AS (
    UPDATE release_snapshot SET state = 'RETIRED' WHERE snapshot_id = (SELECT snapshot_id FROM base)
)
UPDATE active_release SET snapshot_id = o.snapshot_id, generation = b.next_generation, updated_at = CURRENT_TIMESTAMP
  FROM opened o CROSS JOIN base b WHERE active_release.snapshot_id = b.snapshot_id;

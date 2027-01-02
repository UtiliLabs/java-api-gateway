-- 운영 관측 기간을 서버와 관리 화면의 보호 코드로 공유한다. M 뒤 숫자는 분 단위다.
WITH seed AS (
    SELECT gen_random_uuid() AS object_id, NULL::uuid AS previous, 1 AS revision,
           'DASHBOARD_WINDOW' AS code, '{"name":"대시보드 관측 기간","locked":true,"codes":[{"code":"M5","name":"최근 5분","description":null,"enabled":true},{"code":"M10","name":"최근 10분","description":null,"enabled":true},{"code":"M30","name":"최근 30분","description":null,"enabled":true},{"code":"M60","name":"최근 1시간","description":null,"enabled":true}]}'::jsonb AS document
    UNION ALL
    SELECT gen_random_uuid(), NULL::uuid, 1, 'DASHBOARD_POLICY', '{"name":"대시보드 관측 정책","locked":false,"codes":[{"code":"EXPORT_MULTI_MINUTES","name":"60","enabled":true,"description":"여러 Adapter 또는 자원만 내려받을 때 최대 분"},{"code":"EXPORT_SINGLE_MINUTES","name":"1440","enabled":true,"description":"단일 Adapter 내려받기 최대 분"},{"code":"EXPORT_CELLS","name":"500000","enabled":true,"description":"이력 데이터 시트 최대 셀 수"},{"code":"STEP_5","name":"5","enabled":true,"description":"5분 이하 표시 간격(초)"},{"code":"STEP_10","name":"5","enabled":true,"description":"10분 이하 표시 간격(초)"},{"code":"STEP_30","name":"30","enabled":true,"description":"30분 이하 표시 간격(초)"},{"code":"STEP_60","name":"60","enabled":true,"description":"1시간 이하 표시 간격(초)"},{"code":"STEP_HISTORY","name":"300","enabled":true,"description":"1시간 초과 이력 표시 간격(초)"},{"code":"DEFAULT_MINUTES","name":"5","enabled":true,"description":"기본 조회 기간(분)"},{"code":"MAX_MINUTES","name":"60","enabled":true,"description":"실시간 상한(최대 60분)"},{"code":"HISTORY_MINUTES","name":"1440","enabled":true,"description":"이력 상한(실시간 상한 이상, 최대 1440분)"},{"code":"RETENTION_MONTHS","name":"3","enabled":true,"description":"보존 개월 · 0은 새 적재 중지"},{"code":"AUTO_CHART","name":"1","enabled":true,"description":"실시간 차트 자동 갱신(1 켜짐, 0 꺼짐)"},{"code":"AUTO_STATUS","name":"1","enabled":true,"description":"Adapter 상태 자동 갱신(1 켜짐, 0 꺼짐)"},{"code":"REFRESH_SECONDS","name":"5","enabled":true,"description":"차트 갱신 주기(초)"},{"code":"STATUS_SECONDS","name":"30","enabled":true,"description":"상태 갱신 주기(초)"},{"code":"NEW_CHANNEL","name":"1","enabled":true,"description":"신규 통신 설정의 대시보드 기본 표시(1 켜짐, 0 꺼짐)"},{"code":"LEGEND_COUNT","name":"3","enabled":true,"description":"차트에 바로 보일 범례 이름 수(1~6, 전체 선은 유지)"}]}'::jsonb
    UNION ALL
    SELECT gen_random_uuid(), NULL::uuid, 1, 'LIST_PAGE_POLICY', '{"name":"목록 표시 설정","locked":false,"codes":[{"code":"SEARCH_LIMIT","name":"5","enabled":true,"description":"기본 검색 조건 최대 개수(1~5)"},{"code":"BELL_SECONDS","name":"60","enabled":true,"description":"상단 알림 조회 간격(10~3600초)"},{"code":"BLOCK","name":"10","enabled":true,"description":"한 번에 표시할 페이지 번호 수"},{"code":"TRADE_EXTRA","name":"3","enabled":true,"description":"거래별 통계의 추가 건수 선택지"}]}'::jsonb
    UNION ALL
    SELECT gen_random_uuid(), NULL::uuid, 1, 'STAT_POLICY', '{"name":"거래 통계 조회 설정","locked":false,"codes":[{"code":"HOUR","name":"h0","enabled":true,"description":"시간별 기본 빠른 기간"},{"code":"DAY","name":"d14","enabled":true,"description":"일별 기본 빠른 기간"},{"code":"MONTH","name":"m12","enabled":true,"description":"월별 기본 빠른 기간"},{"code":"YEAR","name":"y3","enabled":true,"description":"연별 기본 빠른 기간"},{"code":"HOUR_DAYS","name":"7","enabled":true,"description":"시간별 조회 상한(일)"},{"code":"DAY_DAYS","name":"93","enabled":true,"description":"일별 조회 상한(일)"},{"code":"MONTH_MONTHS","name":"36","enabled":true,"description":"월별 조회 상한(개월)"},{"code":"YEAR_YEARS","name":"10","enabled":true,"description":"연별 조회 상한(년)"},{"code":"VIEW_ROWS","name":"100","enabled":true,"description":"구분별 목록 상위 표시 건수. 엑셀은 전체 검색 결과"},{"code":"HOURLY_RETENTION","name":"35","enabled":true,"description":"시간 집계 보존 일수"}]}'::jsonb
    UNION ALL
    SELECT gen_random_uuid(), NULL::uuid, 1, 'STAT_PRESET', '{"name":"거래 통계 빠른 기간","locked":false,"codes":[{"code":"H0","name":"오늘","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"HY","name":"어제","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"H3","name":"최근 3일","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"H7","name":"최근 7일","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"D7","name":"최근 7일","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"D10","name":"최근 10일","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"D14","name":"최근 14일","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"DM1","name":"최근 1개월","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"M1","name":"최근 1개월","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"M2","name":"최근 2개월","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"M3","name":"최근 3개월","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"M6","name":"최근 6개월","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"M12","name":"최근 12개월","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"Y1","name":"최근 1년","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"Y2","name":"최근 2년","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"Y3","name":"최근 3년","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"Y5","name":"최근 5년","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"},{"code":"Y10","name":"최근 10년","enabled":true,"description":"H 시간별 · D 일별 · M 월별 · Y 연별"}]}'::jsonb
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

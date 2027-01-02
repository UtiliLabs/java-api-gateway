-- 기본 그룹의 삭제 보호는 그룹명과 분리한다. 기존 운영자가 만든 동명 그룹의 권한과 속성은 유지한다.
ALTER TABLE admin_role ADD COLUMN built_in boolean NOT NULL DEFAULT false;
UPDATE admin_role SET built_in=true
 WHERE role_code IN ('ADMIN','OPS','DEV') AND environment='${jagEnvironment}' AND created_by IS NULL;

INSERT INTO admin_role(role_id,role_code,environment,name,enabled,state,built_in,description)
VALUES (gen_random_uuid(),'VIEWER','${jagEnvironment}','모니터링 뷰어',true,'ACTIVE',true,
        '대시보드·마스킹된 거래 로그 조회')
ON CONFLICT(environment,role_code) DO NOTHING;

-- 새 행위는 설치된 메뉴에서 찾는다. 접근 권한과 결재 경로는 독립적으로 변경한다.
INSERT INTO admin_menu_action(menu_code,action_code)
SELECT m.menu_code,t.action_code FROM (VALUES
    ('adapters','adapters:request'), ('adapters','adapters:approve'),
    ('calendars','calendars:import'), ('calendars','calendars:sync')
) t(route,action_code) JOIN admin_menu m ON m.route_key=t.route;

UPDATE admin_menu_action SET approval_required=false,instant_allowed=false
 WHERE action_code='adapters:edit';

-- 보호 관리자에는 신규 행위도 포함한다. 사용자 정의 그룹과 기존 운영자에게 자동으로 위임하지 않는다.
INSERT INTO admin_role_permission(role_id,menu_code,action_code,effect,scope_kind)
SELECT r.role_id,a.menu_code,a.action_code,'ALLOW','ALL'
  FROM admin_role r CROSS JOIN admin_menu_action a
 WHERE r.environment='${jagEnvironment}' AND r.built_in AND r.role_code='ADMIN'
   AND a.action_code IN ('adapters:request','adapters:approve','calendars:import','calendars:sync');

-- 최초 계정이 생기기 전인 신규 설치에서만 기존 설치 시드의 OPS·DEV 목록을 교체한다.
DELETE FROM admin_role_permission p USING admin_role r
 WHERE p.role_id=r.role_id AND r.environment='${jagEnvironment}' AND r.built_in AND r.role_code IN ('OPS','DEV')
   AND r.updated_at IS NULL AND NOT EXISTS (SELECT 1 FROM admin_user);

-- 각 행은 메뉴, 운영자, 개발자, 모니터링 뷰어 순이다. 빈 값은 미부여, !는 명시 거부다.
-- 검토 화면도 이 초기값을 읽는다. 설치 후에는 콘솔에서 변경하고 다시 기동해도 덮어쓰지 않는다.
WITH templates(menu,ops,dev,viewer) AS (VALUES
    ('dashboard', 'view', 'view', 'view'),
    ('transaction-logs', 'view operate export request approve recovery', 'view !sensitive', 'view'),
    ('statistics', 'view export', 'view', ''),
    ('adapters', 'view edit status delete sync operate export import request approve', '', ''),
    ('apis', 'view edit status delete request approve sync execute export import delete-draft test-real', 'view edit request delete-draft', ''),
    ('api-requests', 'view edit approve export', 'view edit', ''),
    ('schedules', 'view edit status delete sync operate execute export', '', ''),
    ('executions', 'view operate execute export', 'view', ''),
    ('traffic-control', 'view edit status delete sync export import', '', ''),
    ('value-extraction', 'view edit status delete request approve sync export import', 'view', ''),
    ('value-validation', 'view edit status delete request approve sync export import', 'view', ''),
    ('value-assignment', 'view edit status delete request approve sync export import', 'view', ''),
    ('communication-policies', 'view edit status delete sync operate export import', '', ''),
    ('response-mapping', 'view edit status delete request approve sync export import', 'view', ''),
    ('keys-certificates', 'view edit status operate export', '', ''),
    ('auth-policies', 'view edit status delete sync export import', '', ''),
    ('scopes', 'view edit status delete sync export import', '', ''),
    ('clients', 'view edit status delete sync operate export import', '', ''),
    ('tokens', 'view operate export', '', ''),
    ('auth-history', 'view export', '', ''),
    ('instances', 'view export resync', '', ''),
    ('service-controls', 'view edit operate export import delete-draft', '', ''),
    ('notifications', 'view edit status delete operate export import', '', ''),
    ('log-settings', 'view edit status delete sync export import', '', ''),
    ('approvals', 'view', '', ''),
    ('sync-management', 'view', '', ''),
    ('config-transfer', 'view edit', '', ''),
    ('admin-accounts', 'view', '', ''),
    ('role-groups', 'view', '', ''),
    ('menu-management', 'view edit export', '', ''),
    ('admin-audit', 'view', '', ''),
    ('common-codes', 'view edit status delete sync export import', '', ''),
    ('common-messages', 'view edit status delete sync export import', '', ''),
    ('calendars', 'view edit export sync import', '', ''),
    ('deployment-history', 'view sync export', '', '')
), rights AS (
    SELECT role.code, t.menu || ':' || ltrim(token.key,'!') AS action_code,
           CASE WHEN left(token.key,1)='!' THEN 'DENY' ELSE 'ALLOW' END AS effect
      FROM templates t CROSS JOIN LATERAL (VALUES ('OPS',t.ops),('DEV',t.dev),('VIEWER',t.viewer)) role(code,actions)
      CROSS JOIN LATERAL unnest(string_to_array(role.actions,' ')) token(key)
)
INSERT INTO admin_role_permission(role_id,menu_code,action_code,effect,scope_kind)
SELECT r.role_id,a.menu_code,a.action_code,d.effect,'ALL'
  FROM rights d JOIN admin_menu_action a ON a.action_code=d.action_code
  JOIN admin_role r ON r.role_code=d.code AND r.environment='${jagEnvironment}'
 WHERE r.built_in AND r.updated_at IS NULL
   AND (r.role_code='VIEWER' OR NOT EXISTS (SELECT 1 FROM admin_user));

-- 관리 설정은 기본 결재 생략이다. 각 그룹은 편집과 상태에 별도 결재를 요청할 수 있다.
UPDATE admin_menu_action SET approval_required=false,instant_allowed=false
 WHERE split_part(action_code,':',1) IN ('notifications')
   AND split_part(action_code,':',2) IN ('edit','status') AND approval_required IS NULL;

-- 설치된 메뉴에만 신청·승인·적용 행위를 연결한다. 기존 운영자 그룹과 위임 범위를 임의로 확장하지 않는다.
WITH added AS (
    INSERT INTO admin_menu_action(menu_code,action_code)
    SELECT m.menu_code,m.route_key || ':' || a.verb FROM admin_menu m
     CROSS JOIN (VALUES ('request'),('approve'),('sync')) a(verb)
     WHERE m.route_key IN ('notifications')
    ON CONFLICT DO NOTHING RETURNING menu_code,action_code
)
INSERT INTO admin_role_permission(role_id,menu_code,action_code,effect,scope_kind)
SELECT r.role_id,a.menu_code,a.action_code,'ALLOW','ALL'
  FROM added a CROSS JOIN admin_role r
 WHERE r.environment='${jagEnvironment}' AND r.built_in
   AND (r.role_code='ADMIN' OR (r.role_code='OPS' AND r.updated_at IS NULL AND NOT EXISTS (SELECT 1 FROM admin_user)));

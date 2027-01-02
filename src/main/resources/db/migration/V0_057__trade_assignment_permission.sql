-- 값 설정의 관리 화면과 거래별 연결 변경을 분리한다. 거래 작성 시 통신 설정을 고르는 권한은 그대로 둔다.
INSERT INTO admin_menu_action(menu_code,action_code)
SELECT menu_code,'apis:assign' FROM admin_menu_action WHERE action_code='apis:edit';

-- 보호 관리자 외에는 신규 설치의 운영자에게만 초기 부여한다. 기존 그룹은 콘솔에서 위임한다.
INSERT INTO admin_role_permission(role_id,menu_code,action_code,effect,scope_kind)
SELECT r.role_id,a.menu_code,a.action_code,'ALLOW','ALL'
  FROM admin_role r JOIN admin_menu_action a ON a.action_code='apis:assign'
 WHERE r.environment='${jagEnvironment}' AND r.built_in
   AND (r.role_code='ADMIN' OR (r.role_code='OPS' AND r.updated_at IS NULL AND NOT EXISTS (SELECT 1 FROM admin_user)));

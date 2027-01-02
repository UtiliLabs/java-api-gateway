-- 이름·설명 수정, 행위 부여, 대상 범위 변경, 사용자 그룹 배정을 각각 독립적으로 위임한다.
-- 사용자 정의 그룹과 운영자·개발자의 기존 권한을 새 전용 권한으로 확대하지 않는다.
INSERT INTO admin_menu_action (menu_code, action_code) VALUES
    ('M05-03-02', 'role-groups:grant'),
    ('M05-03-02', 'role-groups:scope'),
    ('M05-03-01', 'admin-accounts:grant');

INSERT INTO admin_role_permission (role_id, menu_code, action_code, effect, scope_kind)
SELECT r.role_id, a.menu_code, a.action_code, 'ALLOW', 'ALL'
  FROM admin_role r CROSS JOIN admin_menu_action a
 WHERE r.environment = '${jagEnvironment}' AND r.role_code = 'ADMIN'
   AND a.action_code IN ('role-groups:grant', 'role-groups:scope', 'admin-accounts:grant');

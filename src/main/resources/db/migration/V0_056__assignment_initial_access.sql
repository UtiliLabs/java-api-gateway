-- 일반 업무 고정값을 관리하는 화면은 신규 설치의 관리자·운영자에게만 연다.
-- 기존 설치와 운영자가 조정한 권한은 유지한다. 명시 거부 대신 미부여로 두어 다른 그룹에서 위임할 수 있다.
DELETE FROM admin_role_permission p USING admin_role r
 WHERE p.role_id=r.role_id AND r.environment='${jagEnvironment}' AND r.built_in
   AND r.role_code='DEV' AND r.updated_at IS NULL AND NOT EXISTS (SELECT 1 FROM admin_user)
   AND p.action_code='value-assignment:view' AND p.effect='ALLOW' AND p.scope_kind='ALL';

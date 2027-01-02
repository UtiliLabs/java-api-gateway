-- 환경별 운영 선택은 설치 시 한 번만 만든다. 권한 회수와 정책 변경은 독립적으로 적용한다.
-- 실호출·자기 재처리 승인은 기본 차단, 공용 포트는 영향 확인 후 재구동 가능하다.
-- 보안 상태를 확인할 수 없으면 해당 경로만 차단한다. 전체 차단 선택도 관리 연결에는 영향을 주지 않는다.
INSERT INTO system_setting(setting_key, value_type, safe_value, version)
VALUES ('operations.choices', 'JSON', '{"realTest":false,"immediateApproval":false,"sharedRestart":true,"blockNode":false}', 1)
ON CONFLICT (setting_key) DO NOTHING;

-- 권한 그룹의 기존 행은 바꾸지 않는다. 미사용 초안 삭제는 거래 편집 권한을 따로 요구한다.
INSERT INTO admin_menu_action(menu_code, action_code) VALUES
    ('M02', 'transaction-logs:request'),
    ('M02', 'transaction-logs:approve'),
    ('M02', 'transaction-logs:recovery'),
    ('M04-02-01', 'apis:delete-draft'),
    ('M04-02-01', 'apis:test-real'),
    ('M04-05-04', 'clients:unblock'),
    ('M05-01-02', 'service-controls:delete-draft');

-- ADMIN·OPS만 운영 조치 후보이며 실제 시험은 환경 허용과 대상 범위도 필요하다.
-- 긴급 차단 해제는 ADMIN에서 시작해 위임한다. DEV는 본인 거래 초안만 삭제한다.
INSERT INTO admin_role_permission(role_id, menu_code, action_code, effect, scope_kind)
SELECT r.role_id, a.menu_code, a.action_code, 'ALLOW', 'ALL'
  FROM admin_role r CROSS JOIN admin_menu_action a
 WHERE r.environment='${jagEnvironment}'
   AND a.action_code IN ('transaction-logs:request','transaction-logs:approve','transaction-logs:recovery',
                         'apis:delete-draft','apis:test-real','clients:unblock','service-controls:delete-draft')
   AND (r.role_code='ADMIN' OR (r.role_code='OPS' AND a.action_code<>'clients:unblock')
        OR (r.role_code='DEV' AND a.action_code='apis:delete-draft'));

-- 선택 설치에서도 이미 등록한 인증 수단을 초기화하면 다음 접속에서 재등록을 마쳐야 한다.
ALTER TABLE admin_user ADD COLUMN mfa_reenroll boolean NOT NULL DEFAULT false;
ALTER TABLE admin_user ADD CONSTRAINT admin_user_enrollment CHECK (NOT (mfa_enabled AND mfa_reenroll));

-- 제한 세션과 비밀번호 단독 인증을 분리한다. 설치 정책을 바꾸어도 기존 제한 세션이 승격되지 않는다.
ALTER TABLE admin_session ADD COLUMN password_only boolean NOT NULL DEFAULT false;
ALTER TABLE admin_session ADD COLUMN device_label varchar(64);
ALTER TABLE admin_session ADD CONSTRAINT admin_session_proof CHECK (
    (NOT password_only OR (kind = 'SESSION' AND NOT mfa_verified))
    AND (kind = 'SESSION' OR device_label IS NULL)
);

-- 기존 설치는 인증을 완화하지 않는다. 빈 설치의 정책은 최초 관리자와 같은 트랜잭션에서 만든다.
INSERT INTO system_setting (setting_key, value_type, safe_value, version)
SELECT 'admin.authentication', 'JSON', '{"mfa":"REQUIRED","setupLink":"EMAIL"}'::jsonb, 1
WHERE EXISTS (SELECT 1 FROM admin_user)
ON CONFLICT (setting_key) DO NOTHING;

-- 실행 계정에는 설치 정책 조회만 허용한다. 그 외 운영 설정에는 기존 저장 권한을 유지한다.
ALTER TABLE system_setting ENABLE ROW LEVEL SECURITY;
CREATE POLICY settings_read ON system_setting FOR SELECT TO "${jagRuntimeRole}" USING (true);
CREATE POLICY settings_insert ON system_setting FOR INSERT TO "${jagRuntimeRole}"
    WITH CHECK (setting_key <> 'admin.authentication');
CREATE POLICY settings_update ON system_setting FOR UPDATE TO "${jagRuntimeRole}"
    USING (setting_key <> 'admin.authentication') WITH CHECK (setting_key <> 'admin.authentication');

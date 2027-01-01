-- 실행 역할은 DBA가 준비한다. 설치 시 확인한 전용 역할에만 기존 테이블의 필요한 권한을 부여한다.
-- 스키마 CREATE, 전체 테이블 권한, 향후 객체에 대한 자동 권한을 부여하지 않는다.
GRANT SELECT ON flyway_schema_history, admin_menu_action TO "${jagRuntimeRole}";
GRANT SELECT, INSERT ON audit_event, release_snapshot, config_change TO "${jagRuntimeRole}";
GRANT SELECT, INSERT, UPDATE ON admin_user, config_object, config_version,
    active_release, system_setting, crypto_key_ref TO "${jagRuntimeRole}";
GRANT SELECT, INSERT, UPDATE, DELETE ON admin_ui_preference, admin_role,
    admin_role_permission, admin_user_role, admin_session, admin_menu, config_reference TO "${jagRuntimeRole}";

-- 기존 버전의 본문·요약·생성자와 참조는 확정 후 덮어쓰지 않는다.
-- 승인·회수는 상태와 처리자·시각만 바꾸고, 변경과 롤백은 새 구성을 추가한다.
REVOKE UPDATE, DELETE ON config_version, config_reference FROM "${jagRuntimeRole}";
GRANT UPDATE (state, updated_at, updated_by) ON config_version TO "${jagRuntimeRole}";

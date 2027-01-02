-- 초기 메뉴만 현재 제품 표시명으로 맞춘다. 직접 편집한 이름과 메뉴 위치·권한은 유지한다.
UPDATE admin_menu
   SET display_name = '사용자 관리', revision = revision + 1
 WHERE route_key = 'admin-accounts' AND display_name = '관리자 계정 관리'
   AND revision = 1 AND updated_by IS NULL;

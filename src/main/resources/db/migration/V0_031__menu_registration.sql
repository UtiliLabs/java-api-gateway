-- 제품 화면의 배치·보호·사용 대상은 제품이 제공하는 카탈로그에서 설정한다.
-- 새 화면은 기본적으로 미배치·관리용이다. 조회 권한은 아래 표시 속성과 별개로 부여한다.
ALTER TABLE admin_menu
    ADD COLUMN root_screen boolean NOT NULL DEFAULT false,
    ADD COLUMN protected_menu boolean NOT NULL DEFAULT false,
    ADD COLUMN audience varchar(16) NOT NULL DEFAULT 'ADMIN' CHECK (audience IN ('USER','ADMIN')),
    ADD CONSTRAINT menu_screen_root CHECK (NOT root_screen OR (parent_code IS NULL AND route_key IS NOT NULL));

-- 기존 설치의 루트 화면과 관리 복구 경로를 보존한다. 표시 이름과 메뉴 위치에는 의존하지 않는다.
UPDATE admin_menu SET root_screen=true WHERE route_key IN ('dashboard','transaction-logs','statistics');
UPDATE admin_menu SET protected_menu=true
 WHERE (parent_code IS NULL AND route_key IS NULL AND created_by IS NULL)
    OR route_key IN ('dashboard','transaction-logs','admin-accounts','role-groups','menu-management');
UPDATE admin_menu SET audience='USER' WHERE route_key IN
    ('dashboard','transaction-logs','statistics','apis','api-requests','executions',
     'value-extraction','value-validation','value-assignment','response-mapping');

-- 미배치 기능은 최상위 메뉴의 이름·순서 공간에 참여하지 않는다. 배치하는 순간부터 형제 중복을 막는다.
ALTER TABLE admin_menu
    ADD COLUMN placement_scope varchar(64) GENERATED ALWAYS AS
        (CASE WHEN parent_code IS NULL AND route_key IS NOT NULL AND NOT root_screen THEN menu_code END) STORED;
ALTER TABLE admin_menu
    DROP CONSTRAINT admin_menu_parent_code_display_name_key,
    DROP CONSTRAINT admin_menu_parent_code_sort_order_key,
    ADD CONSTRAINT menu_sibling_name UNIQUE NULLS NOT DISTINCT (parent_code,placement_scope,display_name)
        DEFERRABLE INITIALLY DEFERRED,
    ADD CONSTRAINT menu_sibling_order UNIQUE NULLS NOT DISTINCT (parent_code,placement_scope,sort_order)
        DEFERRABLE INITIALLY DEFERRED;

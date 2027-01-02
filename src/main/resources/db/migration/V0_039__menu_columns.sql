-- 화면이 제공하는 열에 한정한 표시 순서와 표시 여부다. 빈 배열은 제품 기본 상속, 개인 설정과 권한은 별도로 유지한다.
ALTER TABLE admin_menu ADD COLUMN column_defaults jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD CONSTRAINT menu_column_defaults CHECK (jsonb_typeof(column_defaults)='array'
        AND jsonb_array_length(column_defaults)<=256 AND (route_key IS NOT NULL OR column_defaults='[]'::jsonb));

-- 개별 서버 재적재와 Drain·복귀·관리 대상 조치를 독립적으로 위임한다.
-- 제품 메뉴의 배치 ID는 바뀔 수 있다. 설치된 행위에서 현재 메뉴 ID를 구한다.
INSERT INTO admin_menu_action(menu_code,action_code)
SELECT menu_code,'instances:resync' FROM admin_menu_action WHERE action_code='instances:operate';

-- 업그레이드 시 대상별 거부와 허용을 그대로 승계한다. 이후 권한 그룹에서 독립적으로 조정한다.
INSERT INTO admin_role_permission(role_id,menu_code,action_code,effect,scope_kind,scope_ref)
SELECT role_id,menu_code,'instances:resync',effect,scope_kind,scope_ref
  FROM admin_role_permission WHERE action_code='instances:operate';

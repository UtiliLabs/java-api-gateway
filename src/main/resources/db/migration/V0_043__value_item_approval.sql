-- 값 추출 항목의 내용과 사용 상태를 별도로 결재한다. 그룹별 재정의와 기존 권한은 유지한다.
UPDATE admin_menu_action SET approval_required=true, instant_allowed=true
 WHERE action_code IN ('value-extraction:edit','value-extraction:status') AND approval_required IS NULL;

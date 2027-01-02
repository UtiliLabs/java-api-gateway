-- 기존 설치의 결재 요건을 유지한 채 전체 중지·재개 정책을 편집 정책에서 분리한다.
-- 신규 설치는 두 행위 모두 결재 생략이며, 권한 그룹에서 각각 조정할 수 있다.
UPDATE admin_menu_action AS target
   SET approval_required=source.approval_required, instant_allowed=source.instant_allowed
  FROM admin_menu_action AS source
 WHERE source.menu_code=target.menu_code AND source.action_code='adapters:edit'
   AND target.action_code='adapters:status' AND target.approval_required IS NULL;

-- 그룹별 기존 예외도 승계한다. 상태 권한 자체를 새로 부여하지 않는다.
INSERT INTO admin_approval_policy(role_id,menu_code,action_code,required,allow_instant)
SELECT role_id,menu_code,'adapters:status',required,allow_instant
  FROM admin_approval_policy WHERE action_code='adapters:edit'
ON CONFLICT DO NOTHING;

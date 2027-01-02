-- 거래 로그의 기본 표시명만 줄인다. 운영자가 수정한 메뉴와 같은 그룹에서 이미 사용하는 이름은 보존한다.
-- 메뉴 코드·경로·순번 및 기존 행위 권한은 유지한다.
UPDATE admin_menu AS target
   SET display_name='거래 로그', revision=target.revision+1
 WHERE target.route_key='transaction-logs' AND target.display_name='거래 로그 조회'
   AND target.revision=1 AND target.updated_by IS NULL
   AND NOT EXISTS (
       SELECT 1 FROM admin_menu sibling
        WHERE sibling.parent_code IS NOT DISTINCT FROM target.parent_code
          AND sibling.display_name='거래 로그'
   );

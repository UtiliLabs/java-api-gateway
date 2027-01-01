/**
 * 권한 그룹의 메뉴·버튼 권한(04 U52 · AP03) 포트와 화면 모델.
 * 권한 키(`메뉴 ID:행위`)마다 허용(ALLOW)·거부(DENY)·미부여를 그룹 단위로 읽고 저장한다(03 admin_role_permission).
 * 계정은 여러 그룹에 속할 수 있고, 실효 권한 = 속한 그룹 허용의 합 − 어느 그룹이든 거부한 키(거부 우선, 기본 거부)이며 서버가 계산한다.
 * 회수는 즉시, 확대는 승인 정책에 따라 DB 권위 저장 후 보안 세대(epoch)를 올려 모든 인스턴스 세션 검사에 반영된다(재시작 없음).
 */
import type {PermissionMenu, PermAction} from '../../../shared/auth/permission-actions';
export {type RoleGrants, type RoleGrantPort} from '../../../shared/api/contracts/role-grants';

/** 저장 전 검사: 없는 키·조회 없이 다른 행위만 준 메뉴를 막는다(보이지 않는 메뉴의 버튼 권한은 의미가 없다). */
export function grantProblems(menus: readonly PermissionMenu[], keys: readonly string[], denies: readonly string[] = []): string[] {
  const valid = new Set(menus.flatMap(m => m.actions.map(a => m.id + ':' + a)));
  const set = new Set(keys);
  const out: string[] = [];
  for (const k of [...keys, ...denies]) if (!valid.has(k)) out.push(`알 수 없는 권한: ${k}`);
  for (const k of denies) if (set.has(k)) out.push(`같은 권한을 허용과 거부로 함께 둘 수 없습니다: ${k}`);
  for (const m of menus) {
    const other = m.actions.filter(a => a !== 'view' && set.has(m.id + ':' + a));
    if (other.length && !set.has(m.id + ':view')) out.push(`${m.title}: 조회 없이 다른 권한만 줄 수 없습니다.`);
  }
  return out;
}

/** 메뉴 하나에서 이 그룹이 가진 행위. */
export const grantedActions = (keys: ReadonlySet<string>, menu: PermissionMenu): PermAction[] =>
  menu.actions.filter(a => keys.has(menu.id + ':' + a));

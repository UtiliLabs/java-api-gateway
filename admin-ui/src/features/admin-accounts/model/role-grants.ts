/**
 * 권한 그룹의 메뉴·버튼 권한(04 U52 · AP03) 포트와 화면 모델.
 * 권한 키(`메뉴 ID:행위`)마다 허용(ALLOW)·거부(DENY)·미부여를 그룹 단위로 읽고 저장한다(03 admin_role_permission).
 * 계정은 여러 그룹에 속할 수 있고, 실효 권한 = 속한 그룹 허용의 합 − 어느 그룹이든 거부한 키(거부 우선, 기본 거부)이며 서버가 계산한다.
 * 회수는 즉시, 확대는 승인 정책에 따라 DB 권위 저장 후 보안 세대(epoch)를 올려 모든 인스턴스 세션 검사에 반영된다(재시작 없음).
 */
import {allPermissionKeys, menuActions, PermAction, permissionMenus} from '../../../app/router/permissions';

/** 권한 그룹 하나의 권한 현황. */
export interface RoleGrants {
  /** 그룹 ID(ADMIN·OPS 등). */
  readonly group: string;
  readonly name: string;
  /** 시스템 관리자 그룹: 항상 전체 권한이며 바꿀 수 없다(마지막 관리자 보호). */
  readonly locked: boolean;
  /** 허용(ALLOW)한 권한 키 목록. */
  readonly keys: readonly string[];
  /** 명시 거부(DENY)한 권한 키 목록. 다른 그룹이 허용해도 거부가 우선한다. */
  readonly denies: readonly string[];
  /** 이 그룹을 쓰는 계정 수(바꾸면 영향 받는 사람 수). */
  readonly accounts: number;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

/** 권한 저장소 포트. 실제 서버와 검토 대역이 같은 계약을 구현한다. */
export interface RoleGrantPort {
  /** 모든 그룹의 권한(비교 보기에도 쓴다). */
  list(): Promise<readonly RoleGrants[]>;
  /**
   * 그룹 권한을 통째로 저장한다. 사유는 관리자 작업 이력에 남는다.
   * @throws Error 잠긴 그룹·없는 키·권한 없음(서버 판단)
   */
  save(group: string, keys: readonly string[], denies: readonly string[], reason: string): Promise<RoleGrants>;
}

/** 저장 전 검사: 없는 키·조회 없이 다른 행위만 준 메뉴를 막는다(보이지 않는 메뉴의 버튼 권한은 의미가 없다). */
export function grantProblems(keys: readonly string[], denies: readonly string[] = []): string[] {
  const valid = new Set(allPermissionKeys());
  const set = new Set(keys);
  const out: string[] = [];
  for (const k of [...keys, ...denies]) if (!valid.has(k)) out.push(`알 수 없는 권한: ${k}`);
  for (const k of denies) if (set.has(k)) out.push(`같은 권한을 허용과 거부로 함께 둘 수 없습니다: ${k}`);
  for (const m of permissionMenus()) {
    const other = m.actions.filter(a => a !== 'view' && set.has(m.id + ':' + a));
    if (other.length && !set.has(m.id + ':view')) out.push(`${m.title}: 조회 없이 다른 권한만 줄 수 없습니다.`);
  }
  return out;
}

/** 메뉴 하나에서 이 그룹이 가진 행위. */
export const grantedActions = (keys: ReadonlySet<string>, menuId: string): PermAction[] =>
  menuActions(menuId).filter(a => keys.has(menuId + ':' + a));

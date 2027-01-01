import type {SearchField} from '../../../shared/ui/search/search-conditions';
import type {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
import {menuAudience} from '../../../app/router/catalog';
/** 메뉴 표시 계약. 제품 route/action 및 서버 인가와 별개의 읽기·변경 모델이다. */
export interface MenuNode {
  id: string;
  name: string;
  kind: 'screen' | 'group';
  parent: string | null;
  order: number;
  visible: boolean;
  route: string | null;
  root: boolean;
  user: boolean;
  protected: boolean;
  references: number;
  revision: number;
  createdByName?: string;
  updatedByName?: string;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}
/** 메뉴 노드의 등록·수정 정보를 공통 감사 4열 형식으로 변환한다. 수정 이력이 없으면 '—'로 표시되도록 null을 준다. */
export function menuAudit(n: MenuNode): RecordAuditMetadata {
  return {
    // 표시 이름이 없는 기존 노드는 로그인 ID로 표시한다(값을 추정해 만들지 않음).
    updatedByName: n.updatedByName || n.updatedBy || null,
    createdByName: n.createdByName || n.createdBy,
    updatedBy: n.updatedBy || null,
    updatedAt: n.updatedAt || null,
    createdBy: n.createdBy,
    createdAt: n.createdAt
  };
}
export interface MenuSnapshot {
  version: number;
  nodes: MenuNode[];
  permissions: readonly string[];
}
export interface MenuFields {
  id: string;
  name: string;
  parent: string;
  order: number;
  visible: boolean;
}
export type MenuCommand =
  | {kind: 'create' | 'place' | 'edit'; fields: MenuFields; version: number}
  | {kind: 'visibility'; id: string; visible: boolean; version: number}
  | {kind: 'delete'; id: string; version: number};
export interface MenuPort {
  navigation(): Promise<readonly MenuNode[]>;
  read(): Promise<MenuSnapshot>;
  validate(command: MenuCommand): Promise<MenuSnapshot>;
  apply(command: MenuCommand): Promise<void>;
}
export class MenuError extends Error {
  constructor(
    readonly status: 403 | 409 | 422,
    message: string
  ) {
    super(message);
    this.name = 'MenuError';
  }
}
/** 검토/실제 연결의 공통 표시 변환. 미배치 업무는 탐색 트리에 나타나지 않는다. */
export function childrenOf(nodes: readonly MenuNode[], parent: string | null) {
  return nodes
    .filter(n => n.parent === parent && (parent !== null || n.root))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
export function visibleTree(nodes: readonly MenuNode[]): MenuNode[] {
  const out: MenuNode[] = [];
  const walk = (parent: string | null) => {
    for (const n of childrenOf(nodes, parent))
      if (n.visible) {
        out.push(n);
        if (n.kind === 'group') walk(n.id);
      }
  };
  walk(null);
  return out;
}
/** 목록은 숨김 항목도 포함하며 실제 탐색 순서를 따른다. 상위 그룹 이름은 전체 권위 트리에서 찾는다. */
export const menuRows = (nodes: readonly MenuNode[]) => {
  const ordered: MenuNode[] = [];
  const walk = (parent: string | null) => {
    for (const n of childrenOf(nodes, parent)) {
      ordered.push(n);
      if (n.kind === 'group') walk(n.id);
    }
  };
  walk(null);
  ordered.push(...nodes.filter(n => !ordered.some(o => o.id === n.id)));
  return ordered.map(n => [
    n.id,
    n.name,
    n.kind === 'group' ? '탐색 그룹' : '업무 화면',
    n.root ? '최상위' : nodes.find(p => p.id === n.parent)?.name || '미배치',
    String(depthOf(nodes, n)) + '단계',
    n.visible ? (n.protected ? '표시 (보호)' : '표시') : '숨김',
    // 사용 대상(04 U102): 업무 메뉴 = 일반 개발자·사용자, 관리 메뉴 = 관리자·운영자. 탐색 그룹은 대상이 없다.
    n.route ? menuAudience(n.route) : '—'
  ]);
};
export const menuColumns = ['메뉴 ID', '메뉴 이름', '유형', '상위 메뉴', '단계', '표시 여부', '사용 대상'];
/** 메뉴 관리 검색 항목. 기본 3개는 02 표 424(메뉴 ID/이름 · 상위 메뉴 · 표시 여부). */
export const menuSearchFields: readonly SearchField[] = [
  {key: 'menu', label: '메뉴 ID/이름', kind: 'text', primary: true, values: row => [row[0], row[1]]},
  {column: 3, label: '상위 메뉴', kind: 'reference', primary: true},
  {column: 5, label: '표시 여부', kind: 'select', codeGroup: 'MENU_VISIBILITY', primary: true},
  {column: 2, label: '유형', kind: 'select', codeGroup: 'MENU_KIND'},
  {column: 4, label: '단계', kind: 'select', codeGroup: 'MENU_LEVEL'},
  {column: 6, label: '사용 대상', kind: 'select', codeGroup: 'MENU_AUDIENCE'}
];
export const can = (s: MenuSnapshot | null, permission: string) =>
  !!s && s.permissions.includes('menu.read') && s.permissions.includes(permission);
/** 실제 서버의 미연결 기본 거부. 검토 대역을 참조하지 않는다. */
export const unavailableMenu: MenuPort = {
  async navigation() {
    throw new Error('탐색 메뉴 API 미연결');
  },
  async read() {
    throw new Error('메뉴 조회 API 미연결');
  },
  async validate() {
    throw new Error('메뉴 검증 API 미연결');
  },
  async apply() {
    throw new Error('메뉴 변경 API 미연결');
  }
};

/**
 * 계층형 메뉴 ID(02 §3.7 · 04 U32). 1단계 M01, 2단계 M01-02, 3단계 M01-02-03처럼 상위 메뉴 ID에 2자리 순번을 붙인다.
 * ID만 보고 위치(상위 메뉴·단계)를 알 수 있다. 서버가 부여하며 사용자는 입력하지 않는다.
 * 다른 상위 메뉴로 옮기면 새 위치 기준으로 다시 부여된다(업무 권한은 메뉴 ID가 아닌 제품 기능 route로 판단).
 */
export const menuIdPattern = /^M\d{2}(-\d{2}){0,2}$/;
export function nextMenuId(nodes: readonly MenuNode[], parent: string | null, except?: string): string {
  const prefix = parent === null ? 'M' : parent + '-';
  const re = new RegExp('^' + prefix.replace(/[-]/g, '\\-') + '(\\d{2})$');
  const max = nodes.reduce((m, n) => (n.id !== except && n.parent === parent && re.test(n.id) ? Math.max(m, Number(re.exec(n.id)![1])) : m), 0);
  return prefix + String(max + 1).padStart(2, '0');
}
/** 루트부터의 단계(1~3). */
export function depthOf(nodes: readonly MenuNode[], n: MenuNode): number {
  let d = 1,
    p = n;
  while (p.parent && d < 5) {
    const next = nodes.find(x => x.id === p.parent);
    if (!next) break;
    p = next;
    d++;
  }
  return d;
}
/** 선택 목록용 경로 표시(예: 시스템 관리 › 권한 관리). */
export function menuPath(nodes: readonly MenuNode[], id: string): string {
  const names: string[] = [];
  let p = nodes.find(n => n.id === id);
  for (let i = 0; p && i < 5; i++) {
    names.unshift(p.name);
    p = p.parent ? nodes.find(n => n.id === p!.parent) : undefined;
  }
  return names.join(' › ');
}

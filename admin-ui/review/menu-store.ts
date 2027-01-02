import {userMenus, menu, screen} from '../src/app/router/catalog';
import {
  MenuCommand,
  MenuError,
  MenuNode,
  MenuPort,
  MenuSnapshot,
  childrenOf,
  nextMenuId,
  visibleTree
} from '../src/features/menu-management/model/menu-contract';
/** 정본 02 §4.33의 탐색 구조를 위한 검토 전용 데이터. 비즈니스 route와 로컬 ID를 분리한다. */
export function initialMenus(): MenuNode[] {
  const base = (
    id: string,
    name: string,
    parent: string | null,
    order: number,
    route: string | null,
    root = false,
    protect?: boolean
  ): MenuNode => ({
    id,
    name,
    parent,
    order,
    route,
    audience: route && userMenus.has(route) ? 'USER' : 'ADMIN',
    kind: route ? 'screen' : 'group',
    root,
    user: false,
    // 최상위는 기본 보호. 보호하지 않을 최상위 화면은 protect=false를 명시한다.
    protected: protect ?? root,
    visible: true,
    references: 0,
    revision: 1,
    // 설치 시 시스템이 기본 메뉴를 등록한다. 수정 이력이 없으면 수정자·수정일시는 등록 값과 같다.
    createdBy: 'SYSTEM',
    createdAt: '2026-12-01 09:00:00',
    updatedBy: 'SYSTEM',
    updatedAt: '2026-12-01 09:00:00'
  });
  const nodes = [
    base('DASHBOARD', '대시보드', null, 10, 'dashboard', true),
    // 매일 보는 거래 로그를 대시보드 바로 아래에 둔다(04 U33).
    base('TRANSACTION-LOGS', '거래 로그', null, 20, 'transaction-logs', true),
    // 거래 통계(04 U55)는 보호 메뉴가 아니다: 수집을 끄거나 쓰지 않으면 메뉴 관리에서 숨길 수 있다.
    base('STATISTICS', '거래 통계', null, 25, 'statistics', true, false),
    base('API', '거래 연계 관리', null, 30, null, true),
    base('SYSTEM', '시스템 관리', null, 40, null, true)
  ];
  // 04 U79: [Adapter 관리]는 탐색 그룹이 아니라 '거래 연계 관리' 바로 아래 업무 화면이다(section 없음).
  const groupIds: Record<string, string> = {
    '거래 관리': 'TRX-GROUP',
    // 04 U69 파일·DB·스케줄 처리 단계 거래 실행. 실행 모듈이 꺼진 설치에서는 메뉴가 보이지 않는다(04 U71 기능 모듈).
    '거래 실행 관리': 'JOB-GROUP',
    '인증·보안 관리': 'OAUTH-GROUP',
    '운영 관리': 'OPS-GROUP',
    '거래 정책 관리': 'POLICY-GROUP',
    '권한 관리': 'ADMIN-GROUP',
    '승인·적용 관리': 'CHANGE-GROUP',
    '공통 설정 관리': 'CATALOG-GROUP'
  };
  const screenIds: Record<string, string> = {
    'admin-accounts': 'ADM',
    'role-groups': 'RBAC',
    'menu-management': 'MENU',
    'admin-audit': 'AUDIT'
  };
  // 검토 데이터는 설정 신청과 거래 신청이 별도 목록이다.
  for (const s of menu.flatMap(item => item.id === 'approvals' ? [item, screen('change-approvals')] : [item])) {
    if (s.id === 'dashboard' || s.id === 'transaction-logs' || s.id === 'statistics') continue;
    const root = s.group === '거래 연계 관리' ? 'API' : 'SYSTEM',
      // section이 없는 화면은 최상위 그룹 바로 아래 업무 화면(2단계)으로 둔다.
      parent = s.section ? groupIds[s.section] : root;
    if (s.section && !nodes.some(n => n.id === parent))
      nodes.push(
        base(
          parent,
          s.section,
          root,
          (nodes.filter(n => n.parent === root).length + 1) * 10,
          null,
          false,
          parent === 'ADMIN-GROUP'
        )
      );
    const id = screenIds[s.id] || s.id.toUpperCase();
    nodes.push(
      base(
        id,
        s.title,
        parent,
        (nodes.filter(n => n.parent === parent).length + 1) * 10,
        s.id,
        false,
        ['ADM', 'RBAC', 'MENU'].includes(id)
      )
    );
  }
  // 그룹·화면 순서는 catalog의 menu 순서(04 U33 원칙)를 그대로 따른다.
  return withHierarchyIds(nodes);
}
/** 설치 기본 메뉴에 계층형 ID(M01 · M01-02 · M01-02-03)를 표시 순서대로 부여한다. */
function withHierarchyIds(nodes: MenuNode[]): MenuNode[] {
  const map = new Map<string, string>();
  const walk = (parent: string | null, prefix: string) => {
    childrenOf(nodes, parent).forEach((n, i) => {
      const code = prefix + String(i + 1).padStart(2, '0');
      map.set(n.id, code);
      if (n.kind === 'group') walk(n.id, code + '-');
    });
  };
  walk(null, 'M');
  return nodes.map(n => ({...n, id: map.get(n.id) || n.id, parent: n.parent === null ? null : map.get(n.parent) || n.parent}));
}
/** 노드(와 하위 메뉴)를 새 상위 메뉴 기준 ID로 다시 부여한다. 이동 시에만 사용한다. */
function recode(nodes: MenuNode[], node: MenuNode, newId: string) {
  const old = node.id;
  for (const c of nodes.filter(n => n.parent === old)) recode(nodes, c, newId + c.id.slice(old.length));
  for (const c of nodes) if (c.parent === old) c.parent = newId;
  node.id = newId;
}
const clone = (s: MenuSnapshot): MenuSnapshot => ({
  version: s.version,
  nodes: s.nodes.map(n => ({...n})),
  permissions: [...s.permissions]
});
/** 전건 후보 검증: 서버 구현을 대체하지 않으며 외부 호출/운영 적용 없음. */
export function candidate(s: MenuSnapshot, c: MenuCommand): MenuSnapshot {
  function fail(status: 403 | 409 | 422, msg: string): never {
    throw new MenuError(status, msg);
  }
  if (!c || !['create', 'place', 'edit', 'columns', 'visibility', 'delete'].includes(c.kind))
    fail(422, '허용되지 않은 메뉴 명령입니다.');
  if (c.kind === 'visibility' && typeof c.visible !== 'boolean') fail(422, '메뉴 표시 여부 형식 오류');
  if (
    (c.kind === 'create' || c.kind === 'place' || c.kind === 'edit') &&
    (!c.fields ||
      typeof c.fields.id !== 'string' ||
      typeof c.fields.name !== 'string' ||
      typeof c.fields.parent !== 'string')
  )
    fail(422, '메뉴 입력 형식 오류');
  const permission =
    c.kind === 'create' || c.kind === 'place' ? 'menu.create' : c.kind === 'delete' ? 'menu.delete' : 'menu.edit';
  if (!s.permissions.includes('menu.read') || !s.permissions.includes(permission))
    fail(403, '메뉴 변경 권한이 없습니다.');
  if (c.version !== s.version) fail(409, '메뉴가 변경되었습니다. 최신 메뉴를 조회하세요.');
  const next = clone(s),
    nodes = next.nodes;
  const id = 'fields' in c ? c.fields.id : c.id;
  const old = nodes.find(n => n.id === id);
  const touch = (n: MenuNode) => {
    n.revision++;
    n.updatedBy = 'admin';
    n.updatedAt = new Date().toISOString();
  };
  if (c.kind === 'delete') {
    if (
      !old ||
      old.root ||
      old.protected ||
      old.kind !== 'group' ||
      !old.user ||
      old.references ||
      nodes.some(n => n.parent === id)
    )
      fail(422, '자식·권한 참조가 없는 사용자 탐색 그룹만 삭제할 수 있습니다.');
    next.nodes = nodes.filter(n => n.id !== id);
  } else if (c.kind === 'columns') {
    if (!old || old.kind !== 'screen') fail(422,'업무 화면을 선택하세요.');
    old.columnDefaults=[...c.defaults];
    touch(old);
  } else if (c.kind === 'visibility') {
    // 보호되지 않은 최상위 화면(거래 통계)은 숨김·표시만 허용한다. 최상위 그룹·보호 메뉴는 거절한다.
    if (!old || old.protected || (old.root && old.kind !== 'screen')) fail(422, '보호 메뉴의 표시 상태는 변경할 수 없습니다.');
    old.visible = c.visible;
    touch(old);
  } else {
    const f = c.fields;
    // 신규 등록·미배치 화면 등록은 서버가 상위 메뉴 기준 계층형 ID를 부여한다(입력값은 미리보기일 뿐).
    if (c.kind === 'create') f.id = nextMenuId(nodes, f.parent || null);
    if (
      !/^[A-Z0-9_-]{1,64}$/.test(f.id) ||
      !f.name.trim() ||
      f.name.trim().length > 80 ||
      /[\x00-\x1f\x7f]/.test(f.name) ||
      !Number.isSafeInteger(f.order) ||
      f.order < 0 ||
      typeof f.visible !== 'boolean'
    )
      fail(422, '메뉴 ID·이름·표시 순서를 확인하세요.');
    // 상위 메뉴 '' = 최상위(1단계). 탐색 그룹만 최상위에 둘 수 있다(업무 화면은 그룹 아래).
    const top = f.parent === '';
    const parent = top ? null : nodes.find(n => n.id === f.parent && n.kind === 'group');
    if (!top && !parent) fail(422, '상위 탐색 그룹을 선택하세요.');
    if (top && (c.kind === 'place' || (old && old.kind !== 'group'))) fail(422, '업무 화면은 탐색 그룹 아래에 두세요.');
    if (top && nodes.some(n => n.root && n.id !== f.id && (n.name === f.name.trim() || n.order === f.order)))
      fail(422, '최상위 메뉴의 이름 또는 순서가 중복됩니다.');
    if (c.kind === 'create') {
      if (old) fail(422, '동일 메뉴 ID가 이미 존재합니다.');
      nodes.push({
        id: f.id,
        name: f.name.trim(),
        parent: top ? null : f.parent,
        order: f.order,
        visible: f.visible,
        kind: 'group',
        route: null,
        root: top,
        user: true,
        protected: false,
        references: 0,
        revision: 1,
        createdBy: 'admin',
        createdAt: new Date().toISOString(),
        updatedBy: 'admin',
        updatedAt: new Date().toISOString()
      });
    } else {
      // 설치 시 기본 최상위 메뉴는 바꿀 수 없고, 사용자가 만든 최상위 그룹은 이름·순서·표시·위치를 바꿀 수 있다.
      if (
        !old ||
        (old.root && !old.user) ||
        (c.kind === 'place' && (old.kind !== 'screen' || old.parent !== null)) ||
        (c.kind === 'edit' && old.parent === null && !old.root)
      )
        fail(422, '변경할 수 없는 메뉴입니다.');
      if (old.protected && (old.parent !== f.parent || old.order !== f.order || old.visible !== f.visible))
        fail(422, '보호 메뉴의 이동·숨김은 허용하지 않습니다.');
      const moved = (old.parent ?? '') !== f.parent;
      Object.assign(old, {name: f.name.trim(), parent: top ? null : f.parent, order: f.order, visible: f.visible, root: top});
      // 다른 상위 메뉴로 옮기거나 미배치 화면을 배치하면 새 위치 기준 ID를 다시 부여한다(하위 메뉴 포함).
      if (moved) recode(nodes, old, nextMenuId(nodes, top ? null : f.parent, old.id));
      touch(old);
    }
  }
  const all = next.nodes;
  // 루트에서 각 후보의 깊이, 부모 유형, 순환, 형제 이름·순서 중복을 검사한다.
  for (const n of all) {
    if (n.root) continue;
    if (n.parent === null && n.kind === 'screen') continue;
    let p: MenuNode | undefined = n;
    let depth = 1;
    const seen = new Set<string>();
    while (p && !p.root) {
      if (seen.has(p.id)) fail(422, '메뉴 순환은 허용하지 않습니다.');
      seen.add(p.id);
      const parentId: string | null = p.parent;
      p = all.find(x => x.id === parentId && x.kind === 'group');
      if (!p) fail(422, '존재하지 않는 상위 그룹입니다.');
      depth++;
    }
    if (depth > (n.kind === 'group' ? 2 : 3)) fail(422, '탐색 그룹은 2Depth, 업무 화면은 3Depth까지만 허용합니다.');
    if (all.some(x => x.id !== n.id && x.parent === n.parent && (x.name === n.name || x.order === n.order)))
      fail(422, '같은 상위 그룹의 이름 또는 순서가 중복됩니다.');
  }
  const visible = new Set(visibleTree(all).map(n => n.id));
  if (all.some(n => n.protected && !visible.has(n.id))) fail(422, '보호 메뉴와 상위 경로는 표시되어야 합니다.');
  next.version++;
  return next;
}
/** 읽기/검증/저장 시 각각 권한을 다시 확인한다. 후보 검증은 원본을 수정하지 않는다. */
export function createMenuStore(
  assertSession: () => void,
  permissions: () => readonly string[] = () => ['menu.read', 'menu.create', 'menu.edit', 'menu.delete'],
  initial = initialMenus(),
  routeAllowed: (route: string) => boolean = () => true
): MenuPort & {reset(): void} {
  let state: MenuSnapshot = {version: 1, nodes: initial.map(n => ({...n})), permissions: []};
  const read = () => {
    assertSession();
    const p = permissions();
    if (!p.includes('menu.read')) throw new MenuError(403, '메뉴 조회 권한이 없습니다.');
    return clone({...state, permissions: p});
  };
  return {
    async navigation() {
      assertSession();
      return visibleTree(state.nodes)
        .filter(n => !n.route || routeAllowed(n.route))
        .map(n => ({...n}));
    },
    async read() {
      return read();
    },
    async validate(c) {
      return candidate(read(), c);
    },
    async apply(c) {
      state = candidate(read(), c);
    },
    reset() {
      state = {version: 1, nodes: initial.map(n => ({...n})), permissions: []};
    }
  };
}

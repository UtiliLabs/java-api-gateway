/**
 * 제품 라우터에서 최초 설치용 메뉴·행위를 추출한다. 검토 대역이나 계정 자료는 로드하지 않는다.
 * 기존 migration을 덮어쓰지 않는다. 설치 후의 변경은 별도 버전 SQL로 배포한다.
 */
import {runnerImport} from 'vite';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const options = {root, configFile: false, envFile: false};
const {module: {menu, userMenus, navOwner}} = await runnerImport(root + 'src/app/router/catalog.ts', options);
const {module: {permissionMenus}} = await runnerImport(root + 'src/app/router/permissions.ts', options);
const menus = [];
const byRoute = new Map();

/** 계층 ID는 탐색에만 사용한다. 권한 키는 배포된 화면 ID와 행위에 종속한다. */
function add(parent, title, route) {
  const order = menus.filter(m => m.parent === parent).length + 1;
  const id = (parent ? parent + '-' : 'M') + String(order).padStart(2, '0');
  if (id.length > 9 || order > 99 || !title || (route && byRoute.has(route))) {
    throw new Error('메뉴 계층 또는 경로가 유효하지 않습니다.');
  }
  menus.push({id, parent, title, route, order});
  if (route) byRoute.set(route, id);
  return id;
}

const top = ['dashboard', 'transaction-logs', 'statistics'];
for (const route of top) add(null, menu.find(m => m.id === route).title, route);
const roots = new Map(['거래 연계 관리', '시스템 관리'].map(name => [name, add(null, name, null)]));
for (const screen of menu) {
  if (top.includes(screen.id)) continue;
  let parent = roots.get(screen.group);
  if (!parent) throw new Error('등록되지 않은 메뉴 그룹 ' + screen.group);
  if (screen.section) {
    parent = menus.find(m => m.parent === parent && !m.route && m.title === screen.section)?.id
      ?? add(parent, screen.section, null);
  }
  add(parent, screen.title, screen.id);
}

/** 기본 권한은 설치 시에만 부여한다. 운영 권한은 서버가 DB의 변경·유효기간·거부를 합산한다. */
const edit = new Set(['apis', 'api-requests', 'value-extraction', 'value-validation', 'value-assignment', 'response-mapping']);
const grants = [];
for (const screen of permissionMenus()) {
  const owner = byRoute.get(navOwner(screen.id));
  if (!owner) throw new Error('권한 소유 화면 누락 ' + screen.id);
  for (const action of screen.actions) {
    const read = ['view', 'export'].includes(action);
    const ops = read || (!['instances', 'role-groups'].includes(screen.id) && !['grant', 'scope'].includes(action));
    const dev = userMenus.has(screen.id)
      && (read || (edit.has(screen.id) && ['edit', 'status', 'request', 'import'].includes(action)));
    const deny = screen.id === 'transaction-logs' && action === 'sensitive';
    grants.push({owner, key: screen.id + ':' + action, ops, dev, deny});
  }
}

const quote = x => x === null ? 'NULL' : "'" + x.replaceAll("'", "''") + "'";
const values = rows => rows.map(row => '    (' + row.join(', ') + ')').join(',\n');
const keys = grants.map(g => g.key);
if (!keys.length || new Set(keys).size !== keys.length) throw new Error('행위 목록 누락 또는 중복');
const target = new URL('../../src/main/resources/db/migration/V0_003__menu_actions.sql', import.meta.url);
const sql = `-- 설치 원천은 admin-ui의 catalog.ts와 permissions.ts다. 배포한 버전은 수정하지 않는다.
INSERT INTO admin_menu (menu_code, parent_code, display_name, sort_order, enabled, route_key, revision)
VALUES
${values(menus.map(m => [quote(m.id), quote(m.parent), quote(m.title), m.order * 10, true, quote(m.route), 1]))};

INSERT INTO admin_menu_action (menu_code, action_code)
VALUES
${values(grants.map(g => [quote(g.owner), quote(g.key)]))};

-- 환경은 설치 CLI가 DEV·TEST·PROD만 허용하고 주입한다.
INSERT INTO admin_role (role_id, role_code, environment, name, enabled, state)
SELECT gen_random_uuid(), code, '\${jagEnvironment}', title, true, 'ACTIVE'
FROM (VALUES ('ADMIN', '시스템 관리자'), ('OPS', '운영자'), ('DEV', '개발자')) AS seed(code, title);

WITH defaults(action_code, ops, dev, deny) AS (
    VALUES
${values(grants.map(g => [quote(g.key), g.ops, g.dev, g.deny]))}
)
INSERT INTO admin_role_permission (role_id, menu_code, action_code, effect, scope_kind)
SELECT r.role_id, a.menu_code, a.action_code,
       CASE WHEN r.role_code = 'DEV' AND d.deny THEN 'DENY' ELSE 'ALLOW' END, 'ALL'
FROM admin_role r
CROSS JOIN admin_menu_action a
JOIN defaults d ON d.action_code = a.action_code
WHERE r.environment = '\${jagEnvironment}' AND
      (r.role_code = 'ADMIN' OR (r.role_code = 'OPS' AND d.ops)
       OR (r.role_code = 'DEV' AND (d.dev OR d.deny)));
`;
if (process.argv.includes('--print-keys')) {
  process.stdout.write(JSON.stringify(keys.sort()));
} else {
  await writeFile(target, sql, {encoding: 'utf8', flag: 'wx'});
  console.info('설치 목록 생성', menus.length, '개 메뉴 노드,', grants.length, '개 권한');
}

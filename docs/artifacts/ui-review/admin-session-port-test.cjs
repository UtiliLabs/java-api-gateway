/** 최종 통합 시 실행하는 관리 전송부 계약 시험이다. HTTP 응답은 대역이며 실제 서버·브라우저 시험과 구분한다. */
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ui = createRequire(path.resolve(__dirname, '../../../admin-ui/package.json'));
const ts = ui('typescript');
for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (m, filename) => m._compile(ts.transpileModule(
    require('node:fs').readFileSync(filename, 'utf8'),
    {fileName: filename, compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React
    }}
  ).outputText, filename);
}
const {AdminHttp} = ui('./src/shared/api/http/admin-http.ts');
const {sessionApi} = ui('./src/features/session/api/session-api.ts');
const {menuApi} = ui('./src/features/menu-management/api/menu-api.ts');
const {catalogApi} = ui('./src/features/catalog-management/api/catalog-api.ts');
const {roleGroupApi} = ui('./src/features/admin-accounts/api/role-group-api.ts');
const root = new URL('https://example.invalid/admin/api/v1/');
const json = value => Response.json(value);
const cookie = () => '__Secure-jag-csrf=' + crypto.randomUUID();

test('로그인 → 탐색 → 권한 변경과 재조회 → 공통 자료의 단일 세대 읽기', async t => {
  global.document = {cookie: cookie()};
  t.after(() => { delete global.document; });
  const http = new AdminHttp(root);
  const user = {login: 'operator', group: 'OPS', permissions: ['role-groups:view'], modules: []};
  const calls = [];
  t.mock.method(global, 'fetch', async (url, request) => {
    const key = url.href.slice(root.href.length);
    calls.push(key);
    switch (key) {
      case 'session': return json({brand: {}, session: null});
      case 'login': return json({stage: 'AUTHENTICATED', session: user});
      case 'navigation': return json([{route: 'role-groups', locked: true}]);
      case 'role-groups/OPS/grants':
        if (request.method === 'GET') return json({group: 'OPS', revision: 3, updatedAt: null});
        assert.equal(request.method, 'PUT');
        assert.equal(request.headers['If-Match'], '2');
        assert.deepEqual(JSON.parse(request.body).keys, user.permissions);
        return new Response(null, {status: 204});
      case 'active-catalog': return json({generation: 2, messages: {'UI.RESULT_UNKNOWN': '확인 필요'}, codes: {}});
      default: throw new Error('정의하지 않은 요청');
    }
  });
  const login = await sessionApi(http).start(user.login, crypto.randomUUID());
  assert.equal(login.session.name, user.login);
  http.bindSession(true);
  const allowed = key => user.permissions.includes(key);
  assert.equal((await menuApi(http, allowed).navigation())[0].protected, true);
  const grants = roleGroupApi(http, () => 'TEST').roleGrants;
  assert.equal((await grants.save('OPS', user.permissions, [], '그룹 설정', 2)).revision, 3);
  const catalog = catalogApi(http, allowed);
  await Promise.all([catalog.activeCodes(), catalog.activeMessages()]);
  assert.equal(http.text('UI.RESULT_UNKNOWN'), '확인 필요');
  assert.deepEqual(calls, ['session', 'login', 'navigation', 'role-groups/OPS/grants', 'role-groups/OPS/grants', 'active-catalog']);
});

test('유실 응답의 결과 확인 전에 계정이 바뀌면 재전송과 타인 이력 조회를 모두 중단한다', async t => {
  global.document = {cookie: cookie()};
  t.after(() => { delete global.document; });
  const http = new AdminHttp(root);
  http.bindSession(true);
  let ended = false;
  http.onSessionEnd = () => { ended = true; };
  const fetch = t.mock.method(global, 'fetch', async () => {
    document.cookie = cookie();
    http.bindSession(true);
    throw new TypeError('응답 유실');
  });
  await assert.rejects(http.send('PUT', 'menus'), {code: 'UI.SESSION_CHANGED'});
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(ended, false);
});

test('중간 장비의 HTML은 저장 성공이나 로그인 성공으로 해석하지 않는다', async t => {
  global.document = {cookie: cookie()};
  t.after(() => { delete global.document; });
  const http = new AdminHttp(root);
  t.mock.method(global, 'fetch', async () => new Response('<html></html>'));
  await assert.rejects(http.send('POST', 'login', {}, {recorded: false}), {code: 'UI.RESULT_UNKNOWN'});
  await assert.rejects(http.get('session'), {code: 'UI.SERVER_UNREACHABLE'});
});

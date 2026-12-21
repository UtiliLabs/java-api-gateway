import {auditFor} from './audit-fixture';
import {createTablePreferenceStore} from './table-preference-store';
import {deploymentExamples} from './deployment-fixture';
import type {DeploymentEvidence} from '../src/features/deployment-history/model/deployment-display';
import {screen as screenOf} from '../src/app/router/catalog';
import {reviewEvents} from './review-events';
import {dashboardTrend, dashboardStatus} from './dashboard-fixture';
import {protectionFixture} from './protection-fixture';
import {createCatalogStore} from './catalog-store';
import {messageText, DraftError} from '../src/shared/messages/catalog';
import {createDbExceptionStore} from './db-exception-store';
import {createDbLogStore} from './db-log-store';
import {recipientRows} from './notification-recipients';
import {historyContext} from './history-periods';
import {createMenuStore} from './menu-store';
import {UiPort, Row} from '../src/shared/api/ui-port';
import {
  AccountError,
  AccountSession,
  ProfileChange,
  validateProfile,
  validatePassword,
  validateReason
} from '../src/features/my-account/model/account';
import {fixtures} from './fixtures';
import {createApprovalStore} from './approval-store';
import {createWorkStore} from './work-store';
import {createDetailReader} from './detail-store';
import {createAccountAdminStore} from './account-admin-store';
import {createPermissionStore} from './permission-store';
import {apiReferenceTables} from './api-references';
import {bindAppliedStatus, createRecordStore} from './record-store';
import {createExcelStore} from './excel-store';
import {createStatsStore} from './stats-store';
/** 외부 호출, 실인증, 영속화가 없는 메모리 대역. 실제 배포 entry에서는 참조 금지. */
/** 이력 화면은 발생 시각을 별도 기간 원천(history-periods)으로 표시하므로 원본 표본 문자열을 그대로 둔다. */
const historyScreens = new Set(['auth-history', 'transaction-logs', 'admin-audit', 'deployment-history']);
/**
 * 02 표본의 축약 시각(MM-dd HH:mm, HH:mm:ss)을 서버 응답 형식인 전체 일시(yyyy-MM-dd HH:mm:ss)로 보정한다.
 * 표본 기준일(2026-12-13)은 이력 기간 원천과 같다. 실제 서버는 전체 일시를 제공해야 하며 화면이 날짜를 추정하지 않는다.
 */
function fullTimestamp(screen: string, value: string): string {
  if (historyScreens.has(screen)) return value;
  const short = /^(\d{2})-(\d{2}) (\d{2}:\d{2})(:\d{2})?$/.exec(value);
  if (short) return `2026-${short[1]}-${short[2]} ${short[3]}${short[4] || ':00'}`;
  if (screen === 'tokens' && /^\d{2}:\d{2}:\d{2}$/.test(value)) return `2026-12-13 ${value}`;
  return value;
}
export function createReviewPort(): UiPort {
  const fresh = (): Record<string, string[][]> =>
    Object.fromEntries(
      Object.entries(fixtures).map(([id, items]) => [id, items.map(r => r.map(v => fullTimestamp(id, v)))])
    );
  let rows = fresh();
  let authenticated = false;
  // 검토용 계정 상태만 메모리에 둔다. 새로고침 시 원본으로 복원한다.
  let password = '!1q2w3e4r',
    name = '관리자',
    email: string | null = 'admin@example.invalid',
    phone: string | null = '010-0000-0000';
  let changed = '2026-12-16T00:00:00.000Z',
    lastLogin = '';
  const other: AccountSession = {
    id: 'sample-other',
    device: '다른 브라우저',
    connectedAt: '2026-12-16T00:00:00.000Z',
    lastActive: '2026-12-16T00:00:00.000Z',
    current: false
  };
  let sessions: AccountSession[] = [other];
  const maskName = (v: string) =>
    Array.from(v).length < 2 ? '*' : Array.from(v)[0] + '*'.repeat(Math.min(6, Array.from(v).length - 1));
  const maskEmail = (v: string | null) => (v ? v.slice(0, 1) + '***@' + v.split('@').pop() : '');
  const maskPhone = (v: string | null) => (v ? '***-****-' + v.replace(/\D/g, '').slice(-4) : '');
  const profile = () => ({
    id: current || 'admin',
    displayName: maskName(name),
    employeeNo: 'ADM-***',
    organization: '시스템 운영',
    email: maskEmail(email),
    phone: maskPhone(phone),
    role: (rows['role-groups'] || []).find(g => g[0] === groupOf(current))?.[1] || '시스템 관리자',
    status: '사용',
    lastLogin,
    passwordChanged: changed,
    passwordExpires: new Date(Date.parse(changed) + 90 * 86400000).toISOString(),
    mfaEnabled: false,
    activeSessions: sessions.length
  });
  const assertAccount = () => {
    if (!authenticated) throw new AccountError('AUTH');
  };
  const reauth = (value: string) => {
    assertAccount();
    if (value !== password) throw new AccountError('REAUTH', {current: '현재 비밀번호를 확인하세요.'});
  };
  const validate = (fields: ReturnType<typeof validateProfile>) => {
    if (Object.keys(fields).length) throw new AccountError('VALIDATION', fields);
  };
  const assertSession = () => {
    if (!authenticated) throw new Error('세션이 종료되었습니다. 다시 로그인하세요.');
  };
  // 로그인한 검토 계정(admin·ops01·dev01 등 사용 상태 계정). 권한은 그 계정의 권한 그룹 설정에서 매번 계산한다(04 U52).
  let current = '';
  const who = () => (authenticated ? current : '');
  const perms = createPermissionStore(() => rows, who);
  const groupOf = (id: string) => (rows['admin-accounts'] || []).find(r => r[0] === id)?.[2] || '';
  // 계정의 그룹 목록(대역 데이터는 계정당 1개). 실효 권한은 그룹 허용의 합 − 거부.
  const keys = () => (authenticated ? perms.keysOf([groupOf(current)]) : []);
  const has = (k: string) => keys().includes(k);
  const menus = createMenuStore(assertSession, () => [
    'menu.read',
    ...(has('menu-management:edit') ? ['menu.create', 'menu.edit', 'menu.delete'] : [])
  ]);
  // 관리자 계정 조치의 본인 확인은 로그인한 검토 관리자 비밀번호로 한다(메모리 대역).
  const records = createRecordStore(
    () => rows,
    who,
    p => p === password,
    has,
    g => perms.grants(g),
    () => authenticated && groupOf(current) === 'ADMIN',
    () => catalog.activeCodes()
  );
  bindAppliedStatus(() => rows);
  // 동기화 1회 = 설정 적용 이력 1건(새 설정 버전). 인스턴스별 결과·시각을 남기고, 적용된 게이트웨이 인스턴스의 설정 버전을 맞춘다.
  const liveDeployments: DeploymentEvidence[] = [];
  reviewEvents.deployed = e => {
    const actor = rows['admin-accounts'].find(r => r[0] === who())?.[1] || '시스템 관리자';
    const history = rows['deployment-history'];
    const version = Math.max(...history.map(r => Number(r[1]) || 0)) + 1;
    const id = `DEP-${String(Math.max(...history.map(r => Number(r[0].slice(4)) || 0)) + 1).padStart(3, '0')}`;
    const now = Date.now() + 9 * 3600_000;
    const stamp = (sec: number) => new Date(now + sec * 1000).toISOString().slice(0, 19);
    const applied = e.nodes.filter(n => n.applied).length;
    const label = (c: (typeof e.changes)[number]) => `${screenOf(c.route).title} ${c.id} ${c.kind}`;
    const changes = e.changes.length > 2 ? `${label(e.changes[0])} 외 ${e.changes.length - 1}건 (${e.scope})` : `${e.changes.map(label).join(', ')} (${e.scope})`;
    history.unshift([id, String(version), actor, stamp(0).slice(5).replace('T', ' '), `${applied}/${e.nodes.length}`, applied === e.nodes.length ? '완료' : '일부 실패']);
    liveDeployments.unshift({
      id,
      environment: '개발',
      version: String(version),
      changes,
      requestedBy: actor,
      requestedAt: stamp(0) + '+09:00',
      targets: e.nodes.map(n => ({id: n.id, boot: String(n.boot)})),
      results: e.nodes.map((n, i) => ({
        id: n.id,
        boot: String(n.boot),
        targetVersion: String(version),
        actualVersion: n.applied ? String(version) : undefined,
        appliedAt: n.applied ? stamp(i + 1) + '+09:00' : undefined,
        state: n.applied ? 'APPLIED' : 'PENDING',
        verified: n.applied,
        reason: n.applied ? undefined : '인스턴스 Drain·점검 중 · 복귀 시 자동 적재'
      })),
      sample: true
    });
    for (const r of rows.instances)
      if (r[6] !== '관리 전용' && e.nodes.some(n => n.id === r[0] && n.applied)) {
        r[3] = String(version);
        r[4] = '일치';
      }
    return id;
  };
  const accounts = createAccountAdminStore(
    () => rows,
    who,
    p => p === password,
    () =>
      [
        has('admin-accounts:view') && 'admin.read',
        has('admin-accounts:edit') && 'admin.create',
        has('admin-accounts:edit') && 'admin.edit',
        has('admin-accounts:edit') && 'admin.role.assign',
        has('admin-accounts:operate') && 'admin.unlock',
        has('admin-accounts:operate') && 'admin.password.reset',
        has('admin-accounts:operate') && 'admin.mfa',
        has('admin-accounts:operate') && 'admin.session',
        has('admin-accounts:status') && 'admin.stop',
        has('admin-accounts:delete') && 'admin.retire',
        has('admin-accounts:sensitive') && 'sensitive.read'
      ].filter((x): x is string => !!x),
    group => {
      const g = perms.grants(group),
        own = new Set(keys());
      return g.keys.every(k => own.has(k) || g.denies.includes(k));
    }
  );
  const catalog = createCatalogStore(assertSession, () => ({
    read: true,
    write: has('common-codes:edit') || has('common-messages:edit'),
    apply: has('common-codes:sync') || has('common-messages:sync')
  }));
  const dbLog = createDbLogStore(assertSession, () => ['proc.read', ...(has('log-settings:edit') ? ['proc.edit'] : []), ...(has('log-settings:request') ? ['proc.validate'] : [])]);
  const dbException = createDbExceptionStore(assertSession, dbLog, () => [
    ...rows.adapters.map(r => ({kind: 'Adapter' as const, id: r[0], label: r[0]})),
    ...rows['adapters-tgt'].map(r => ({kind: 'Adapter' as const, id: r[0], label: r[0]})),
    ...rows.apis.map(r => ({kind: 'API' as const, id: r[0], label: r[0]}))
    ], () => ['proc.read', ...(has('log-settings:edit') ? ['proc.create', 'proc.edit'] : []), ...(has('log-settings:request') ? ['proc.validate'] : [])]);
  return {
    review: true,
    // 검토 전용: ?purpose=MCI 로 서버 설정값 주입을 대신해 용도 표기를 확인한다.
    purpose: new URLSearchParams(window.location.search).get('purpose') ?? undefined,
    signInPrefill: {id: 'admin', password},
    catalog,
    menus,
    dbLog,
    dbException,
    readDetail: createDetailReader(() => rows, id => accounts.security(id)),
    adminAccounts: accounts,
    records,
    excel: createExcelStore(() => ({...rows, 'notification-recipients': recipientRows}), who),
    approvals: createApprovalStore(() => rows, who, has, () => authenticated && groupOf(current) === 'ADMIN'),
    work: createWorkStore(() => rows, who, has, () => keys().some(k => k.endsWith(':sync')), () => authenticated && groupOf(current) === 'ADMIN', () => [...liveDeployments, ...deploymentExamples()]),
    roleGrants: perms,
    statistics: createStatsStore(() => rows, true, a => has('statistics:' + a)),
    tablePreferences: createTablePreferenceStore(),
    async signIn(id, input) {
      const account = (rows['admin-accounts'] || []).find(r => r[0] === id.trim());
      if (!account || input !== password) throw new Error(messageText({}, 'UI.LOGIN_FAILED'));
      if (account[3] !== '사용') throw new Error(`${account[3]} 상태의 계정입니다. 시스템 관리자에게 문의하세요.`);
      const group = (rows['role-groups'] || []).find(g => g[0] === account[2]);
      if (!group || group[3] !== '사용' || !perms.keysOf([account[2]]).length) throw new Error('사용할 수 있는 권한 그룹이 없습니다. 시스템 관리자에게 문의하세요.');
      authenticated = true;
      current = account[0];
      lastLogin = new Date().toISOString();
      sessions = [
        ...sessions.filter(s => !s.current),
        {id: 'sample-current', device: '현재 브라우저', connectedAt: lastLogin, lastActive: lastLogin, current: true}
      ];
      return {
        name: account[0],
        role: group[1],
        group: account[2],
        environment: '개발',
        displayName: maskName(account[0] === 'admin' ? name : account[1]),
        permissions: keys(),
        // 시스템 관리자 자격(AP01). 대역은 보호 그룹 ADMIN 소속으로 판단한다(실제는 서버의 관리자 자격 값).
        selfApproval: account[2] === 'ADMIN'
      };
    },
    async signOut() {
      // 로그아웃은 세션만 끝낸다. 저장한 설정(DB 역할)은 그대로 남아 다른 역할 계정으로 이어서 처리할 수 있다(역할별 시뮬레이션).
      authenticated = false;
      current = '';
      sessions = sessions.filter(s => !s.current);
    },
    async getProfile() {
      assertAccount();
      return profile();
    },
    async updateProfile(change: ProfileChange, currentPassword: string) {
      reauth(currentPassword);
      validate(validateProfile(change));
      if (Object.keys(change).some(k => !['name', 'email', 'phone'].includes(k))) throw new AccountError('FORBIDDEN');
      name = change.name.trim();
      if (change.email !== undefined) email = change.email;
      if (change.phone !== undefined) phone = change.phone;
      return profile();
    },
    async changePassword(change) {
      reauth(change.current);
      validate(validatePassword(change));
      password = change.next;
      changed = new Date().toISOString();
      sessions = [];
      authenticated = false;
      rows = fresh();
      accounts.reset();
      menus.reset();
      dbLog.reset();
      dbException.reset();
      catalog.reset();
    },
    async listSessions() {
      assertAccount();
      return sessions.map(s => ({...s}));
    },
    async revokeSession(id, reason, currentPassword) {
      reauth(currentPassword);
      validate(validateReason(reason));
      const target = sessions.find(s => s.id === id);
      if (!target) throw new AccountError('CONFLICT');
      if (target.current) throw new AccountError('FORBIDDEN');
      sessions = sessions.filter(s => s.id !== id);
    },
    /** 동일 API ID로 두 정본 표를 연결한다. 신규 후보에는 가짜 참조를 생성하지 않는다. */
    async listApiReferences() {
      assertSession();
      const policies = new Map(apiReferenceTables[1].slice(1).map(r => [r[0], r[1]]));
      return apiReferenceTables[0]
        .slice(1)
        .map(r => ({
          apiId: r[0],
          client: r[1],
          scope: r[2],
          extraction: r[3],
          format: r[4],
          policies: policies.get(r[0])!
        }));
    },
    async readDashboardDefaults() {
      assertSession();
      return ['TAH-ORD-001', 'TAH-ERP-001', 'TAH-PAY-001'];
    },
    async readDashboardTrend(window, ids) {
      assertSession();
      if (
        ![1, 3, 5].includes(window) ||
        ids.length > 6 ||
        new Set(ids).size !== ids.length ||
        ids.some(id => !fixtures['adapters-tgt'].some(r => r[0] === id))
      )
        throw Error('조회 범위 오류');
      return dashboardTrend(window, ids);
    },
    async readDashboardStatus() {
      assertSession();
      return dashboardStatus();
    },
    async readProtection() {
      assertSession();
      return protectionFixture('개발');
    },
    async historyContext(screen) {
      assertSession();
      return historyContext(screen);
    },
    async readDeploymentEvidence() {
      assertSession();
      return {environment: '개발', records: [...liveDeployments, ...deploymentExamples()]};
    },
    async listWithAudit(screen) {
      // 검토 전용 감사 메타데이터. 실제 서버의 등록·수정 권위 값이 아니다.
      const list: readonly Row[] = await this.list(screen);
      return list.map(row => ({row, audit: auditFor(screen, row[0])}));
    },
    async list(screen) {
      assertSession();
      if (screen === 'log-settings') return [...rows[screen].map(r => [...r]), ...(await dbException.listRows())];
      if (screen === 'notification-recipients') return recipientRows.map(r => [...r]);
      if (!Object.prototype.hasOwnProperty.call(rows, screen)) throw new Error('정의되지 않은 화면입니다.');
      return rows[screen].map(r => [...r]);
    },
    async saveDraft(screen, previousId, values: Row) {
      assertSession();
      if (!['adapters', 'adapters-tgt', 'apis'].includes(screen)) throw new DraftError('UI.DRAFT_UNAVAILABLE');
      const existing = rows[screen];
      if (!existing) throw new DraftError('UI.DRAFT_UNAVAILABLE');
      if (values.length !== existing[0]?.length || values.some(v => !v.trim())) throw new DraftError('UI.REQUIRED');
      if (previousId !== null && values[0] !== previousId) throw new DraftError('UI.IMMUTABLE_ID');
      if (existing.some(r => r[0] === values[0] && r[0] !== previousId)) throw new DraftError('UI.DUPLICATE_ID');
      if (previousId === null) {
        existing.push([...values]);
        return;
      }
      const index = existing.findIndex(r => r[0] === previousId);
      if (index < 0) throw new DraftError('UI.DRAFT_CONFLICT');
      existing[index] = [...values];
    }
  };
}

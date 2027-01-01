import {auditFor} from './audit-fixture';
import {createTablePreferenceStore} from './table-preference-store';
import {deploymentExamples, deploymentMeta} from './deployment-fixture';
import {latestAppliedVersion, retryBlocked} from '../src/features/deployment-history/model/deployment-display';
import type {DeploymentEvidence} from '../src/features/deployment-history/model/deployment-display';
import {rollbackRequests} from './rollback-store';
import {allModules} from '../src/shared/config/feature-modules';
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
import {candidatesReady} from './design-model';
import {createApprovalStore} from './approval-store';
import {createWorkStore} from './work-store';
import {createDetailReader} from './detail-store';
import {createAccountAdminStore} from './account-admin-store';
import {createPermissionStore} from './permission-store';
import {apiReferenceTables} from './api-references';
import {bindAppliedStatus, createRecordStore} from './record-store';
import {createExcelStore} from './excel-store';
import {createSettingsWorkbookStore} from './settings-workbook-store';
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
/** 행위자 열 위치(화면별). */
const actorColumns: Readonly<Record<string, number>> = {'admin-audit': 2, approvals: 6, 'deployment-history': 2};
/** 계정 ID 또는 이름 → '이름 (로그인 ID)'. 시스템 자동 작업은 '시스템 자동 (SYSTEM)'. 이미 표시형이면 그대로. */
function personLabel(v: string): string {
  if (!v || /\(.+\)$/.test(v)) return v;
  if (v === 'SYSTEM') return '시스템 자동 (SYSTEM)';
  const a = fixtures['admin-accounts'].find(x => x[0] === v || x[1] === v);
  return a ? `${a[1]} (${a[0]})` : v;
}
export function createReviewPort(): UiPort {
  const fresh = (): Record<string, string[][]> =>
    Object.fromEntries(
      Object.entries(fixtures).map(([id, items]) => [id, items.map(r => r.map(v => fullTimestamp(id, v)))])
    );
  let rows = fresh();
  reviewEvents.listRows = screen => rows[screen] ?? [];
  reviewEvents.virtualNodes = (enabled, acknowledged) => {
    for (const row of rows.instances) {
      if (row[6] === '관리 전용') continue;
      row[8] = enabled && row[7] !== '운영' && acknowledged.includes(row[0]) ? '허용' : '차단';
    }
  };
  // 변경 처리 흐름 띠(04 U85): 설정 후보 단계 + 거래 신청 승인 대기 + 최근 적용 실패를 한 원천에서 센다.
  reviewEvents.flowCounts = () => {
    const cands = Object.values(reviewEvents.workbookItems?.() || {}).map(i => i.candidate).filter(Boolean);
    const history = rows['deployment-history'];
    return {
      save: cands.filter(c => c!.stage === '저장').length,
      approve: cands.filter(c => c!.stage === '승인 대기').length + rows.approvals.filter(r => r[8] === '승인 대기').length + rollbackRequests.filter(r => r.stage === '승인 대기').length,
      apply: cands.filter(c => candidatesReady(c)).length + rollbackRequests.filter(r => r.stage === '승인 완료').length,
      // 조치가 필요한 실패만 센다: 현재 운영 버전에서 재적용할 수 있는 적용(지난 버전 실패는 최신 적용이 대체했다).
      failed: history.filter(r => !retryBlocked(r, history)).length
    };
  };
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
  reviewEvents.verifyControl = value => has('instances:operate') && !!value && value === password;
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
    () => catalog.activeCodes()
  );
  bindAppliedStatus(() => rows);
  // 동기화 1회 = 설정 적용 이력 1건(새 설정 버전). 인스턴스별 결과·시각을 남기고, 적용된 게이트웨이 인스턴스의 설정 버전을 맞춘다.
  const liveDeployments: DeploymentEvidence[] = [];
  // 이번 검토 중 [적용]으로 만든 기록은 실제 인스턴스 결과(liveDeployments)를, 나머지 행은 표본 결과를 쓴다(같은 ID 중복 없음).
  const allEvidence = (): DeploymentEvidence[] => {
    const live = new Set(liveDeployments.map(e => e.id));
    return [...liveDeployments, ...deploymentExamples(rows['deployment-history'].filter(r => !live.has(r[0])))];
  };
  reviewEvents.deployed = e => {
    const actor = rows['admin-accounts'].find(r => r[0] === who())?.[1] || '시스템 관리자';
    const history = rows['deployment-history'];
    const fromVersion = String(latestAppliedVersion(history));
    const version = Math.max(...history.map(r => Number(r[1]) || 0)) + 1;
    const id = `DEP-${String(Math.max(...history.map(r => Number(r[0].slice(4)) || 0)) + 1).padStart(3, '0')}`;
    const now = Date.now() + 9 * 3600_000;
    const stamp = (sec: number) => new Date(now + sec * 1000).toISOString().slice(0, 19);
    const applied = e.nodes.filter(n => n.applied).length;
    const failed = e.nodes.some(n => !n.applied && (n.stopped || /실패/.test(n.reason || '')));
    const label = (c: (typeof e.changes)[number]) => `${screenOf(c.route).title} ${c.id} ${c.kind}`;
    const changes = e.rollback
      ? `롤백(${e.rollback.request}): 설정 버전 ${e.rollback.to}의 내용으로 새 버전 ${version} 적용`
      : e.changes.length > 2
        ? `${label(e.changes[0])} 외 ${e.changes.length - 1}건 (${e.scope})`
        : `${e.changes.map(label).join(', ')} (${e.scope})`;
    // 예약보다 새 적용이 먼저 실행되면 예약은 자동 취소한다(지난 내용으로 최신 설정을 덮어쓰지 않게, 04 U85).
    for (const r of history)
      if (r[5] === '예약') {
        r[5] = '예약 취소';
        deploymentMeta.set(r[0], {...(deploymentMeta.get(r[0]) || {}), cancelled: true});
      }
    // 순차 적용이 중간에 멈추면 '부분 적용'(실패 인스턴스만 재적용 또는 롤백), 롤백이 모두 적용되면 '롤백 완료'.
    const status =
      applied === e.nodes.length ? (e.rollback ? '롤백 완료' : '전체 적용 완료') : failed ? (applied ? '부분 적용' : '적용 실패') : '적용 진행 중';
    history.unshift([id, String(version), actor, stamp(0).slice(5).replace('T', ' '), `${applied}/${e.nodes.length}`, status]);
    const nodeState = (n: (typeof e.nodes)[number]) => (n.applied ? 'APPLIED' : n.stopped || /실패/.test(n.reason || '') ? 'FAILED' : 'PENDING') as 'APPLIED' | 'FAILED' | 'PENDING';
    const nodeReason = (n: (typeof e.nodes)[number]) =>
      n.applied ? undefined : n.reason || (n.stopped ? '앞 인스턴스 실패로 순차 적용 중단 · 이전 버전 유지' : '인스턴스 Drain·점검 중 · 복귀 시 자동 적재');
    deploymentMeta.set(id, {
      kind: e.rollback ? 'ROLLBACK' : undefined,
      rollbackTo: e.rollback?.to,
      mode: e.mode,
      fromVersion,
      changes,
      nodes: e.nodes.map(n => ({id: n.id, state: nodeState(n), reason: nodeReason(n), order: n.order, durationMs: n.applied ? n.durationMs : undefined}))
    });
    liveDeployments.unshift({
      id,
      kind: e.rollback ? 'ROLLBACK' : undefined,
      rollbackTo: e.rollback?.to,
      mode: e.mode,
      fromVersion,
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
        actualVersion: n.applied ? String(version) : nodeState(n) === 'FAILED' ? fromVersion : undefined,
        appliedAt: n.applied ? stamp(i + 1) + '+09:00' : undefined,
        state: nodeState(n),
        verified: n.applied || nodeState(n) === 'FAILED',
        reason: nodeReason(n),
        order: n.order,
        durationMs: n.applied ? n.durationMs : undefined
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
  const dbLog = createDbLogStore(assertSession, () => ['proc.read', ...(has('log-settings:edit') ? ['proc.edit'] : []), ...(has('log-settings:edit') ? ['proc.validate'] : [])]);
  const dbException = createDbExceptionStore(assertSession, dbLog, () => [
    ...rows.adapters.map(r => ({kind: 'ADAPTER' as const, id: r[0], label: r[0]})),
    ...rows.apis.map(r => ({kind: 'API' as const, id: r[0], label: r[0]}))
    ], () => ['proc.read', ...(has('log-settings:edit') ? ['proc.create', 'proc.edit'] : []), ...(has('log-settings:edit') ? ['proc.validate'] : [])]);
  return {
    review: true,
    // 검토 전용: ?purpose=MCI 로 서버 설정값 주입을 대신해 용도 표기를 확인한다.
    purpose: new URLSearchParams(window.location.search).get('purpose') ?? undefined,
    signInPrefill: {id: 'admin', password},
    catalog,
    menus,
    dbLog,
    dbException,
    readDetail: createDetailReader(
      () => rows,
      (screen, id) => records.current(screen, id),
      id => accounts.security(id),
      group => perms.grants(group)
    ),
    adminAccounts: accounts,
    records,
    excel: createExcelStore(() => ({...rows, 'notification-recipients': recipientRows}), who),
    workbook: createSettingsWorkbookStore({rows: () => rows, user: who, can: has, records, catalog, dbException, codes: () => catalog.activeCodes()}),
    approvals: createApprovalStore(() => rows, who, has),
    work: createWorkStore(() => rows, who, has, () => keys().some(k => k.endsWith(':sync')), () => allEvidence()),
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
        // 기능 모듈(04 U71). 대역은 전체 모듈을 켜고, 주소에 ?modules=GATEWAY,TCP 처럼 주면 그 설치를 흉내 낸다.
        modules: reviewModules()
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
    /** 동일 거래 코드로 두 정본 표를 연결한다. 신규 후보에는 가짜 참조를 생성하지 않는다. */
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
      return ['ADH-0010 · 운영 서버군', 'ADH-0011 · 운영 서버군', 'ADH-0012 · 운영 서버군'];
    },
    async readDashboardTrend(window, ids) {
      assertSession();
      if (
        ![1, 3, 5].includes(window) ||
        ids.length > 6 ||
        new Set(ids).size !== ids.length ||
        ids.some(id => !(fixtures['adapter-channels'] || []).some(r => r[0] === id && r[5] === '송신'))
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
      return historyContext(screen, rows);
    },
    async changeFlow() {
      assertSession();
      return reviewEvents.flowCounts?.() || {};
    },
    async readDeploymentEvidence() {
      assertSession();
      // 목록의 요청자 표시('이름 (ID)')와 같은 값으로 맞춰야 적용 증거가 같은 행으로 이어진다.
      return {environment: '개발', records: allEvidence().map(e => ({...e, requestedBy: personLabel(e.requestedBy)}))};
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
      // 행위자·신청자·요청자 열(공통): 계정 ID나 이름만 보이지 않게 '이름 (로그인 ID)'로 보인다. ID·이름 어느 쪽으로 검색해도 찾는다.
      const actorColumn = actorColumns[screen];
      if (actorColumn !== undefined && Object.prototype.hasOwnProperty.call(rows, screen))
        return rows[screen].map(r => r.map((c, i) => (i === actorColumn ? personLabel(c) : c)));
      // 권한 그룹은 저장값이 그룹 ID다. 목록에는 사람이 읽는 이름을 앞에, ID를 괄호로 함께 보인다(ID로 검색해도 찾음).
      if (screen === 'admin-accounts')
        return rows[screen].map(r => {
          const g = rows['role-groups'].find(x => x[0] === r[2]);
          return r.map((c, i) => (i === 2 && g ? `${g[1]} (${g[0]})` : c));
        });
      if (!Object.prototype.hasOwnProperty.call(rows, screen)) throw new Error('정의되지 않은 화면입니다.');
      return rows[screen].map(r => [...r]);
    },
    async saveDraft(screen, previousId, values: Row) {
      assertSession();
      if (!['adapters', 'apis'].includes(screen)) throw new DraftError('UI.DRAFT_UNAVAILABLE');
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

/** 검토 대역의 기능 모듈 목록. `?modules=` 값이 있으면 그 목록, 없으면 전체 모듈(Quick Start와 같음). 서버처럼 항상 목록을 명시해 내려준다. */
export function reviewModules(): string[] {
  const raw = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('modules');
  return raw ? raw.split(',').map(v => v.trim().toUpperCase()).filter(Boolean) : [...allModules];
}

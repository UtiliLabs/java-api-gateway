import {manualRun} from '../src/app/router/menus/execution/manual-run';
import {codeName, builtInCodes} from '../src/shared/codes/built-in-codes';
import {excelLimits} from './excel-limits';
import {executionAct, executionRow, executionValues, importCalendar} from './execution-store';
import {readWorkbook} from './xlsx-reader';
import type {Row} from '../src/shared/api/ui-port';
import {RecordPortError, type RecordPort, type RecordResult} from '../src/shared/api/record-port';
import {recordSpecs, targetSource} from '../src/app/router/record-specs';
import {idError, idTaken} from '../src/shared/config/id-standards';
import {Lists, Values, applyDerived, optionsOf, reasonMessage, validateValues, visibleFields} from '../src/shared/ui/forms/record-spec';
import {recipientRows} from './notification-recipients';
import {deploymentMeta, incompleteRelease, unappliedNodes} from './deployment-fixture';
import {latestAppliedVersion, retryBlocked, rollbackBlocked} from '../src/features/deployment-history/model/deployment-display';
import {reviewEvents} from './review-events';
import {applyVirtualGrant, stageVirtualGrant, virtualClientAllowed} from './virtual-response-model';
import type {CodeBook} from '../src/shared/codes/code-book';
import {clientScopes, tradeScope, tradesWhere} from './api-references';

/**
 * 명세 기반 등록·조치 검토 대역(운영 번들 제외). 목록 원천(fixtures 행)을 그대로 고치고, 목록 열에 없는 입력값은
 * 화면별 보조 저장소에 둔다. 승인 대상 메뉴의 수정은 적용 전까지 목록·상세의 현재 값을 바꾸지 않는다(변경 후보로 따로 보관).
 * 실제 권한·승인·암호화·외부 송신은 하지 않는다.
 */
import {actionPermission, PermAction, permActions, permKey, permLabel} from '../src/app/router/permissions';
import {approvalTarget, navOwner, screen as screenOf} from '../src/app/router/catalog';
const screenTitle = (id: string) => screenOf(id).title;
/** 명세 기반 메뉴의 표본 진행 중 변경 [메뉴, ID, 바뀌는 값]. design-model seedChanges의 변경 내용과 같아야 한다. */
export const pendingSeeds: readonly (readonly [string, string, Values])[] = [
  ['clients', 'CLI-SHOP-001', {ips: '10.10.30.21\n10.10.30.22'}],
  ['communication-policies', 'TMO-COM-001', {timeout: '20'}]
];
export function createRecordStore(
  rows: () => Record<string, string[][]>,
  user: () => string,
  verify: (password: string) => boolean,
  /** 실효 권한 판정(04 U52). 서버처럼 저장·조치 직전에 다시 확인한다(화면 비활성은 안내일 뿐). */
  can: (key: string) => boolean = () => true,
  /** 권한 그룹의 허용·거부 키(권한 미리보기용). */
  grantsOf: (group: string) => {keys: readonly string[]; denies: readonly string[]} = () => ({keys: [], denies: []}),
  /** 활성 공통 코드(04 U61). 서버도 화면과 같은 코드 그룹으로 입력 값을 다시 검증한다. */
  activeCodes: () => Promise<CodeBook> = async () => ({}),
  /** 권한 그룹 복사등록은 권한표와 예외를 같은 검토 저장소에 넘긴다. */
  copyGroup?: (source: string, group: string) => void
): RecordPort & {
  /** 현재 운영 값(상세 화면용). 수정 화면이 쓰는 read와 달리 적용 전 변경을 섞지 않는다. */
  current: (screen: string, id: string) => Values | null;
} {
  const forbid = (screen: string, a: PermAction) => {
    if (!can(permKey(screen, a))) throw new RecordPortError(403, `권한이 없습니다(${permLabel(a)}). [권한 그룹 관리]에서 부여받으세요.`);
  };
  const extra = new Map<string, Values>();
  const revision = new Map<string, number>();
  // 검토 환경 한 곳에서만 사용하는 개인 기본값이다. 거래 편집·엑셀·예약 저장소에는 넣지 않는다.
  const defaults = new WeakMap<Row, Map<string, {version: number; values: Values}>>();
  const appliedTrade = (screen: string, id: string) =>
    Object.values(reviewEvents.workbookItems?.() || {}).find(i => i.route === screen && i.id === id);
  /** 적용 전 변경(변경 후보). 수정 양식은 이 값에서 이어 쓰고, 적용하면 목록 행을 바꾸고, 변경 취소하면 버린다. */
  const pending = new Map<string, {row: string[]; values: Values}>();
  /** 등록했지만 아직 적용하지 않은 항목. 현재 값이 없으므로 목록 행 자체가 후보다. */
  const created = new Set<string>();
  const k = (screen: string, id: string) => screen + '|' + id;
  // 고정 표본은 모두 첫 기동이다. 운영 화면은 서버의 현재 기동 ID를 직접 사용한다.
  const deploymentTargets=()=>(rows().instances??[]).filter(r=>r[6]!=='관리 전용' && r[2]!=='장애');
  const lists = (): Lists => ({...rows(), 'deployment-targets':deploymentTargets().map(r=>[r[0],'1']), 'reprocess-policy': reviewEvents.choices?.().immediateApproval ? [['allowed']] : [], 'notification-recipients': recipientRows, 'management-environment': [['개발']]});
  /** 상세와 실행 직전에 같은 적용본·실행 가능 사유·입력 설명을 읽는다. */
  const actionLists = (screen?: string): Lists => {
    if (screen === 'schedules') {
      //  예약 대상과 수동 입력을 분리하고 미적용 신규 등록 행은 선택지에서도 제외한다.
      const source = lists();
      const applied = new Set(Object.values(reviewEvents.workbookItems?.() || {})
        .filter(i => (i.route === 'apis' || i.route === 'jobs') && i.rev > 0 && i.enabled && !i.retired && !created.has(k(i.route, i.id)))
        .map(i => k(i.route, i.id)));
      const available = (route: string) => (source[route] || []).filter(row => applied.has(k(route, row[0])));
      return {...source, apis: available('apis'), jobs: available('jobs')};
    }
    if (screen !== 'apis' && screen !== 'jobs') return lists();
    const trades = Object.values(reviewEvents.workbookItems?.() || {}).filter(i => i.route === screen);
    const values = trades.map(i => {
      const row = rowOf(screen, i.id);
      const reason = !i.rev || created.has(k(screen, i.id)) ? '거래를 먼저 적용하세요.'
        : !i.enabled || i.retired ? '사용 중지된 거래입니다.' : '';
      const schema = screen === 'jobs' && row ? valuesOf(screen, row).params : '';
      return [i.id, String(i.rev), reason, schema ? '입력 항목 · ' + schema : ''];
    });
    return {...lists(), 'manual-trades': values};
  };
  const table = (screen: string) => {
    const t = screen === 'notification-recipients' ? recipientRows : rows()[screen];
    if (!t) throw new RecordPortError(503, '이 메뉴는 등록·조치 API가 정의되지 않았습니다.');
    return t;
  };
  const session = () => {
    if (!user()) throw new RecordPortError(403, '로그인이 필요합니다.');
  };
  const spec = (screen: string) => {
    const s = recordSpecs[screen];
    if (!s) throw new RecordPortError(503, '이 메뉴는 등록·조치 API가 정의되지 않았습니다.');
    return s;
  };
  /** 목록 행에서 양식 값을 만든다(열 위치가 정해진 필드 + 행에서 유추한 값 + 보조 저장값). */
  const seedCodes: CodeBook = Object.fromEntries(Object.entries(builtInCodes).map(([key, rows]) =>
    [key, rows.map(([code, name]) => ({code, name}))]));
  const valuesOf = (screen: string, r: Row): Values => {
    const v: Values = {};
    const l = lists();
    for (const f of spec(screen).form || []) {
      if (f.column !== undefined) v[f.key] = r[f.column] || '';
      else if (f.initialFromCodes) v[f.key] = f.initialFromCodes(seedCodes);
      else if (f.initial !== undefined) v[f.key] = typeof f.initial === 'function' ? f.initial(l) : f.initial;
    }
    const enabled = r.find(c => c === '사용' || c === '미사용');
    if (enabled) v.enabled = enabled;
    if (screen === 'clients') {
      v.virtualUse = virtualClientAllowed(r) ? '허용' : '사용 안 함';
      // 목록의 '제한 없음 (PUBLIC)' 같은 요약 문구는 IP 값이 아니다(수정 화면·엑셀 왕복에서 형식 오류가 나지 않게 비움).
      v.ips = r[4].split(/,\s*/).filter(x => /^[\d.:a-fA-F/]+$/.test(x)).join('\n');
      // 목록 '제한 없음 (PUBLIC)' = 브라우저·모바일 앱 Client(IP 제한 없음, Secret 없음).
      // PUBLIC Client 표본은 등록 규칙(사용자 로그인 Grant·인증 방식 none·Redirect URI·업무 IdP)을 모두 만족해야 수정 화면·엑셀 왕복이 통과한다.
      if (/PUBLIC/.test(r[4]) || /PUBLIC/.test(r[1]))
        Object.assign(v, {
          clientType: 'PUBLIC (브라우저·모바일 앱)',
          grant: 'authorization_code, refresh_token',
          authMethod: 'none (PUBLIC · PKCE 필수)',
          redirectUris: 'https://shop.jag.example/callback',
          idp: (l['auth-policies'] || []).map(x => x[0]).find(x => x.startsWith('IDP-')) || 'IDP-COM-001'
        });
      // Scope는 이 Client에 허용된 거래에서 읽는다(거래별 허용 Client 표가 원천). 거래가 없으면 시스템 코드로 고른다.
      const granted = clientScopes(r[0]);
      const prefix = r[2].toLowerCase().slice(0, 3);
      const owned = granted.length ? granted : (l.scopes || []).map(x => x[0]).filter(x => x.startsWith(prefix));
      v.scopes = (owned.length ? owned : ['ord.read']).join(', ');
      // [키·인증서 관리]의 호출자 인증서 사용처와 같은 관계다.
      if (r[0] === 'CLI-ERP-001') Object.assign(v, {authMethod: 'tls_client_auth', clientCert: 'CRT-ERP-002'});
    }
    if (screen === 'keys-certificates') {
      // 접속 계정·SMTP 서버는 목록 열에 없다. 표본도 수정 양식의 필수 항목을 채우되, 그 용도에서 보이는 항목만 채운다
      // (숨은 항목 값이 엑셀 내려받기·상세에 섞이지 않게).
      const usage = v.usage || r[2];
      if (['DB 접속 계정', '파일 서버 계정', '브로커 접속 계정', 'SMTP 계정', 'SSH 키'].includes(usage))
        v.login ||= 'jag_' + r[0].split('-')[1].toLowerCase();
      if (usage === 'SMTP 계정') v.smtpHost ||= 'smtp.corp.local';
    }
    if (screen === 'communication-policies') {
      const n = (r[3].match(/\d+/) || [''])[0];
      if (r[2] === '타임아웃') v.timeout = n;
      if (r[2] === 'Health') v.interval = n;
    }
    if (screen === 'auth-policies' && r[2] === '인증 서버') {
      v.signKey = (r[3].match(/KEY-[A-Z]+-\d+/) || ['KEY-JWT-001'])[0];
      v.issuer ||= 'https://auth.jag.corp.local';
      v.defaultPolicy ||= 'TKN-COM-001';
      v.window ||= codeName('OAUTH_POLICY_DEFAULT', 'WINDOW');
      v.attempts ||= codeName('OAUTH_POLICY_DEFAULT', 'ATTEMPTS');
      v.lock ||= codeName('OAUTH_POLICY_DEFAULT', 'LOCK');
    }
    if (screen === 'auth-policies' && r[2] === '토큰 정책' && v.refresh === '사용') {
      v.renewals ||= '30';
    }
    if (screen === 'auth-policies' && r[2] === '업무 IdP') {
      // 목록 요약 'issuer · 사용자 식별 claim'에서 issuer를 읽는다. 표본은 수정 화면·엑셀 왕복이 그대로 통과해야 한다.
      v.idpIssuer ||= r[3].split(' · ')[0];
      v.idpClientId ||= 'jag-gateway';
    }
    if (screen === 'scopes') {
      v.description = r[6] ?? '';
      v.apis = tradesWhere(t => tradeScope(t) === r[0]).join(', ');
    }
    if (screen === 'notifications') v.group = r[3];
    if (screen === 'log-settings-file' && r[1] === '환경 공통') {
      // 파일 보존·정리 기본값(FL04 기존 30일 후보). 저장하면 extra 값이 우선한다.
      v.retentionDays ||= '30';
      v.totalGb ||= '20';
      v.compress ||= '사용';
      v.cleanupTime ||= '03:00';
    }
    if (screen === 'notification-recipients') {
      v.members = r[3].split(' · ').join(', ');
      v.channels = r[4].split(' · ').filter(x => !/개$/.test(x)).join(', ');
      if (v.channels.includes('Email')) {
        v.emails ||= 'batch@corp.local';
        v.smtpKey ||= 'SEC-MAIL-001';
      }
      if (v.channels.includes('Webhook')) v.webhookKey ||= 'SEC-HOOK-001';
    }
    if (screen === 'role-groups') {
      v.envs = r[0] === 'DEV' ? '개발, 검증' : '개발, 검증, 운영';
    }
    if (screen==='service-controls' && r[5]==='편집 저장') {
      v.target=r[1].startsWith('TRX-')?r[1].split(' · ')[0]:r[1];
      v.start=r[3].replace(' ','T').slice(0,16);
      v.end=r[4].replace(' ','T').slice(0,16);
      v.reason='대상 시스템 정기 점검';
    }
    const merged = {...v, ...(executionValues(screen, r) || {}), ...(extra.get(k(screen, r[0])) || {})};
    // 사용 여부는 목록 행이 최신이다(사용 중지·재개가 동기화되면 행만 바뀐다).
    if (enabled) merged.enabled = enabled;
    return merged;
  };
  const find = (screen: string, id: string) => {
    const r = table(screen).find(x => x[0] === id);
    if (!r) throw new RecordPortError(409, '대상을 찾을 수 없습니다. 다른 관리자가 삭제했을 수 있습니다. 목록을 새로 고치세요.');
    return r;
  };
  /** 목록 맨 끝 '적용 상태' 열을 고친다(적용 상태 열이 없는 메뉴는 그대로 둔다). */
  const mark = (screen: string, r: string[] | undefined, state: '변경 저장' | '적용 완료') => {
    if (r && statusScreens.has(screen)) r[screenOf(screen).columns.indexOf('적용 상태')] = state;
  };
  const rowOf = (screen: string, id: string) => (screen === 'notification-recipients' ? recipientRows : rows()[screen])?.find(x => x[0] === id);
  // 적용: 보관한 변경을 현재 값으로 옮긴다. 사용 여부·적용 상태 열은 이어서 bindAppliedStatus가 맞춘다.
  reviewEvents.applied.add((screen, id) => {
    const at = k(screen, id),
      p = pending.get(at);
    created.delete(at);
    if (!p) return;
    pending.delete(at);
    const t = table(screen),
      n = t.findIndex(r => r[0] === id);
    if (n >= 0) t[n] = p.row;
    extra.set(at, {...(extra.get(at) || {}), ...p.values});
  });
  reviewEvents.mark = (screen, id) => mark(screen, rowOf(screen, id), '변경 저장');
  reviewEvents.discard = (screen, id, neverApplied) => {
    const at = k(screen, id);
    pending.delete(at);
    const row = rowOf(screen, id);
    if (!created.delete(at) && !neverApplied) return mark(screen, row, '적용 완료');
    // 적용한 적 없는 신규 항목은 목록에서도 지운다.
    extra.delete(at);
    const t = table(screen);
    if (row) t.splice(t.indexOf(row), 1);
  };
  /** 양식 값을 목록 행으로 옮긴다(열 위치 필드 + 메뉴별 요약 열). */
  const toRow = (screen: string, v: Values, before?: string[]): string[] => {
    const s = spec(screen);
    const r = before ? [...before] : new Array(table(screen)[0]?.length || 6).fill('');
    for (const f of s.form || []) if (f.column !== undefined && v[f.key] !== undefined) r[f.column] = v[f.key];
    if (screen === 'clients') {
      r[6] = before?.[6] || '미차단';
      r[7] = '변경 저장';
      stageVirtualGrant(r, before, v.virtualUse === '허용');
    }
    if (screen === 'clients') r[4] = (v.ips ?? '').split('\n').map(x => x.trim()).filter(Boolean).join(', ');
    if (screen === 'scopes') {
      r[6] = v.description || '';
      r[3] = String(v.apis ? v.apis.split(', ').length : 0);
      r[4] = v.enabled;
    }
    if (screen === 'auth-policies') {
      r[3] = v.type === '인증 서버' ? `${v.signKey ? 'RS256 / ' + v.signKey : ''}` : `Access ${v.ttl}초`;
      r[4] = v.enabled;
    }
    if (screen === 'communication-policies') {
      r[3] = v.type === '타임아웃' ? `${v.timeout}초` : v.type === 'Health' ? `주기 ${v.interval}초` :
        v.type === '자동 차단' ? `실패 ${v.failurePercent}% · 차단 ${v.openMs}ms` :
        v.type === '재시도' ? `최대 ${v.retry}회 · 기한 ${v.timeout}초` : `대기 ${v.queue}건 · 동시 ${v.concurrency}`;
      r[4] = v.enabled;
    }
    if (screen === 'notifications') r[4] = v.enabled;
    if (screen === 'notification-recipients') {
      r[3] = v.members.split(', ').join(' · ');
      r[4] = v.channels.split(', ').join(' · ');
      r[5] = v.enabled;
    }
    if (screen === 'log-settings-file') {
      // 검토 대역에서 설정과 적용 레벨을 함께 표시한다.
      r[3] = v.level;
      // 출처 = 실효 수준을 정한 곳(공통 코드 LOG_SOURCE).
      r[4] = v.kind;
      r[5] = '적용 완료';
    }
    if (screen === 'keys-certificates') {
      r[4] = r[4] || '2027-12-18';
      r[5] = r[5] || '유효';
    }
    if (screen === 'service-controls') {
      const target = v.target;
      // 대상은 거래 코드 또는 송신 통신 설정 참조('Adapter ID · 설정명')다. 설정 참조는 그대로가 표시 이름이다.
      const label = (rows().apis || []).find(x => x[0] === target)?.[1] || (rows()['adapter-channels'] || []).find(x => x[0] === target)?.[2];
      r[1] = label ? `${target} · ${label}` : target;
      r[2] = v.type;
      const now = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
      r[3] = v.type === '긴급 차단' ? now : (v.start || '').slice(5).replace('T', ' ');
      r[4] = v.type === '긴급 차단' ? '해제 시까지' : (v.end || '').slice(5).replace('T', ' ');
      r[5] = v.type === '긴급 차단' ? '진행 중' : '예약';
    }
    if (screen === 'config-transfer') {
      r[1] = v.direction === '내보내기' ? v.from : '파일 (' + (v.file || '') + ')';
      r[2] = v.to;
      r[3] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
      r[4] = '검증 완료';
      r[5] = r[0];
    }
    if (screen === 'role-groups') {
      // 계정 매핑은 복사하지 않는다(RBAC-COPY). 권한 그룹은 저장 즉시 권위 반영되므로 적용 상태는 곧바로 '적용 완료'.
      if (!before) r[2] = '0';
      r[4] = '적용 완료';
    }
    executionRow(screen, v, r, rows());
    mark(screen, r, '변경 저장');
    return r;
  };
  /** U89의 거래 코드는 처리 단계·요청 거래와 미적용 후보 전체에서 하나만 허용한다. */
  const tradeIds = () => new Set([
    ...table('apis').map(r => r[0]), ...table('jobs').map(r => r[0]),
    ...Object.values(reviewEvents.workbookItems?.() || {}).filter(i => i.route === 'apis' || i.route === 'jobs').map(i => i.id)
  ]);
  const nextAuto = (screen: string, prefix: string) => {
    const nums = table(screen)
      .map(r => Number((r[0].match(new RegExp('^' + prefix + '-(\\d+)$')) || [])[1]))
      .filter(Number.isFinite);
    return `${prefix}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  };
  const secret = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 57]).join('');

  // 표본 진행 중 변경(design-model의 seedChanges와 같은 항목·값). 상세 '변경 중인 내용'·[수정] 양식·적용 결과가 같은 값을 쓴다.
  for (const [screen, id, patch] of pendingSeeds) {
    const row = rowOf(screen, id);
    if (!row) continue;
    const values = {...valuesOf(screen, row), ...patch};
    pending.set(k(screen, id), {row: toRow(screen, values, row), values});
  }
  return {
    approvalFor(screen) {
      const policy = reviewEvents.approvalFor?.(navOwner(screen));
      const separateApply = approvalTarget(screen);
      return {required: policy?.required ?? separateApply, instant: policy?.instant ?? false, separateApply};
    },
    actionDefaults(screen, id, action) {
      if (action !== 'run-manual' || !can('apis:view') || !can('apis:execute')) return {};
      const row = rowOf(screen, id);
      const saved = row && defaults.get(row)?.get(user());
      return saved && saved.version === appliedTrade(screen, id)?.rev ? {...saved.values} : {};
    },
    async lists(screen) {
      session();
      return actionLists(screen);
    },
    async ids(screen) {
      session();
      // 거래 코드는 거래 정의 하나에서 발급한다(04 U89): 처리 단계 거래의 중복·다음 번호는 요청을 받는 거래 코드와 함께 본다.
      return screen === 'jobs' ? [...tradeIds()] : table(screen).map(r => r[0]);
    },
    async read(screen, id) {
      session();
      // 수정 기준은 적용 전 변경이 있으면 그 내용이다(04 U83).
      const row = find(screen, id);
      return {values: pending.get(k(screen, id))?.values ?? valuesOf(screen, row), revision: revision.get(k(screen, id)) || 1};
    },
    current(screen, id) {
      const row = recordSpecs[screen] && rowOf(screen, id);
      // 자동으로 정해지는 칸(처리 단계 유형·대상 SRC 종류 등)까지 계산해야 그 값에 딸린 항목이 상세에 보인다.
      return row ? applyDerived(spec(screen).form || [], valuesOf(screen, row), lists()) : null;
    },
    async save(screen, previous, values, rev, followUp, copyFrom): Promise<RecordResult> {
      session();
      forbid(screen, 'edit');
      // 이어 처리 권한은 저장 전에 확인한다(저장만 되고 승인이 거절되는 반쪽 처리를 막음).
      if (followUp === 'request') forbid(screen, 'request');
      // 즉시 승인은 승인 대상 메뉴에서 그 메뉴의 승인 권한이 있는 사람(관리자·운영자)만 쓴다(04 U102).
      if (followUp === 'instant') forbid(screen, 'approve');
      const rule = reviewEvents.approvalFor?.(navOwner(screen));
      if (followUp === 'instant' && !rule?.instant) throw new RecordPortError(403,'즉시 승인할 수 없습니다.');
      if (!(rule?.required ?? approvalTarget(screen))) followUp = spec(screen).approval ? 'request' : undefined;
      const s = spec(screen);
      const creating = previous === null;
      const previousValues: Values = {};
      // 화면이 보낸 derive 값은 믿지 않고 서버가 다시 계산한다(04 U89).
      values = applyDerived(s.form || [], values, lists());
      const errors = validateValues(screen, s.form || [], values, creating);
      const first = Object.values(errors)[0];
      if (first) throw new RecordPortError(422, first);
      // 선택지 밖의 값(조작된 요청)은 서버가 거부한다.
      const codes = await activeCodes();
      const l = actionLists(screen);
      for (const f of s.form || [])
        if ((f.kind === 'select' || f.kind === 'multi') && values[f.key]) {
          const allowed = optionsOf(f, l, codes, values);
          if (values[f.key].split(', ').some(x => !allowed.includes(x))) throw new RecordPortError(422, `${f.label}: 허용되지 않은 값입니다.`);
        }
      if (screen === 'notification-recipients')
        for (const [ch, key] of [['Slack', 'slack'], ['Mattermost', 'mattermost'], ['Webhook', 'webhook']] as const)
          if (values.channels.includes(ch) && !values[key] && !(extra.get(k(screen, previous || ''))?.[key + 'Set']))
            throw new RecordPortError(422, `${ch} Webhook URL을 입력하세요.`);
          else if (values[key] && !/^https:\/\/[^\s]+$/.test(values[key])) throw new RecordPortError(422, `${ch} Webhook URL은 https:// 주소여야 합니다.`);
      if (screen === 'notification-recipients' && values.channels.includes('Email')) {
        const mails = (values.emails || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
        if (mails.length > 20) throw new RecordPortError(422, '수신 메일 주소는 20개까지 등록할 수 있습니다.');
        const bad = mails.find(x => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
        if (bad) throw new RecordPortError(422, `수신 메일 주소 형식이 아닙니다: ${bad}`);
      }
      const t = table(screen);
      let id = values.id;
      if (creating) {
        if (!id) id = screen === 'service-controls' ? nextAuto(screen, 'CTL') : screen === 'config-transfer' ? nextAuto(screen, 'PKG') : '';
        if (s.form?.some(f => f.kind === 'id')) {
          // 서버는 강제 최소 규칙(허용 문자·길이)만 다시 검증한다. 추천 형식과 다른 ID도 저장한다(04 U98).
          const idSpec = s.form.find(f => f.kind === 'id');
          const err = idError(screen, id);
          if (err) throw new RecordPortError(422, err);
        }
        if (idTaken(id, screen === 'jobs' ? [...tradeIds()] : t.map(r => r[0]))) throw new RecordPortError(409, `${id}는 이미 사용 중인 ID입니다.`);
        const row = toRow(screen, {...values, id});
        row[0] = id;
        if (screen === 'role-groups' && copyFrom) {
          if (!copyGroup) throw new RecordPortError(422, '권한 그룹 복사를 사용할 수 없습니다.');
          copyGroup(copyFrom, id);
        }
        t.unshift(row);
        if (s.approval) created.add(k(screen, id));
      } else {
        const before = find(screen, previous!);
        // 바꾸기 전 값(차이 계산용). 행을 교체하기 전에 읽는다.
        Object.assign(previousValues, valuesOf(screen, before));
        if ((revision.get(k(screen, previous!)) || 1) !== rev)
          throw new RecordPortError(409, '다른 관리자가 먼저 변경했습니다. 최신 내용을 다시 불러온 뒤 수정하세요.');
        id = previous!;
        const after = toRow(screen, {...values, id}, before);
        if (s.approval && !created.has(k(screen, id))) {
          // 이미 운영 중인 항목: 목록·상세는 현재 값을 그대로 두고 변경만 보관한다.
          pending.set(k(screen, id), {row: after, values: {}});
          mark(screen, before, '변경 저장');
        } else t[t.indexOf(before)] = after;
      }
      // 비밀값(Webhook·Secret·파일 비밀번호)은 저장·재표시하지 않는다. 등록 여부만 남긴다.
      // 신청 당시 현재 값과 후보 값의 차이(의견서 UI-13): 승인 화면이 사유와 별개로 실제 바뀌는 값을 보인다. 비밀값은 '변경됨'으로만 남긴다.
      const changes = creating
        ? []
        : visibleFields(s.form || [], values)
            .filter(f => f.kind !== 'id' && f.kind !== 'readonly' && (values[f.key] ?? '') !== (previousValues[f.key] ?? '') && (f.kind !== 'secret' || !!values[f.key]))
            .map(f => [f.label, f.kind === 'secret' ? '등록됨' : previousValues[f.key] || '—', f.kind === 'secret' ? '변경됨' : values[f.key] || '—'] as [string, string, string]);
      const kept: Values = {...values, id};
      for (const f of s.form || [])
        if (f.kind === 'secret') {
          if (kept[f.key]) kept[f.key + 'Set'] = 'Y';
          kept[f.key] = '';
        }
      const held = pending.get(k(screen, id));
      if (held) held.values = {...previousValues, ...kept};
      else extra.set(k(screen, id), {...(extra.get(k(screen, id)) || {}), ...kept});
      revision.set(k(screen, id), (revision.get(k(screen, id)) || 1) + (creating ? 0 : 1));
      if (s.approval) {
        const follow = followUp ? {mode: followUp, user: user()} : undefined;
        // 승인 대상 메뉴인데 이어 처리 권한이 없으면(승인 신청도 못 하면) 저장만 하고 '변경 중인 내용'에 남긴다.
        // 등록 뒤 아직 적용하지 않은 항목을 고친 것도 '신규 등록'이다(비교할 운영 값이 없다).
        const fresh = created.has(k(screen, id));
        const next = reviewEvents.stage?.(screen, id, values.name || id, fresh, follow, values.enabled === undefined ? undefined : values.enabled === '사용', fresh ? undefined : changes);
        if (follow && next) return {message: approvalTarget(screen) ? `${id} 저장 · ${next}` : `${id}을(를) ${next}`};
        return {
          message: `${id} 변경을 저장했습니다. 운영 설정은 아직 바뀌지 않았습니다. 상세 맨 위 '변경 중인 내용'에서 이어서 처리하세요.`
        };
      }
      if (screen === 'service-controls')
        return {
          message:
            values.type === '긴급 차단'
              ? `${id} 긴급 차단을 모든 인스턴스에 적용했습니다. 해제는 상세 [해제·복구]로 합니다.`
              : `${id} 점검을 예약했습니다. 시작 시각에 자동 적용되고 종료 시각에 자동 해제됩니다.`,
          tone: values.type === '긴급 차단' ? 'warning' : 'success'
        };
      if (screen === 'log-settings-file')
        return {message: `${id} 파일 로그를 저장했습니다. 적용 상태를 확인하세요.`};
      if (screen === 'config-transfer')
        return {message: `${id} 패키지를 만들고 검증했습니다. 상세에서 [충돌 비교] 후 [변경 저장]으로 대상 환경에 저장합니다.`};
      return {message: `${id}을(를) 저장했습니다.`};
    },
    async act(screen, id, action, input, reason, password, files): Promise<RecordResult> {
      session();
      const s = screen === 'apis' ? {actions: []} : spec(screen);
      const a = screen === 'apis' && action === 'run-manual' ? manualRun(false) : s.actions?.find(x => x.id === action);
      if (!a) throw new RecordPortError(403, '허용되지 않은 조치입니다.');
      forbid(screen, 'view');
      forbid(screen, actionPermission(screen, a));
      if (action === 'year-upload') forbid(screen, 'edit');
      if (screen === 'api-requests' && action === 'delete-draft') {
        forbid('apis', 'edit');
        forbid('apis', 'delete-draft');
      }
      const r = find(screen, id);
      if (a.appliesTo && !a.appliesTo(r, valuesOf(screen, r))) throw new RecordPortError(422, '이 대상에는 해당하지 않는 조치입니다.');
      if (action === 'run-manual') {
        const trade = appliedTrade(screen, id);
        if (!trade?.rev || !trade.enabled || trade.retired || created.has(k(screen, id)))
          throw new RecordPortError(409, '등록·적용된 사용 거래만 실행할 수 있습니다.');
        const source = targetSource(lists(), id);
        if (input.appliedVersion !== String(trade.rev) || source !== input.targetSource)
          throw new RecordPortError(409, '거래 적용본이 바뀌었습니다. 상세를 다시 여세요.');
        if (input.saveParams === 'Y' && source !== 'PROCESS' && source !== 'HTTP')
          throw new RecordPortError(422, '이 거래에는 저장 가능한 파라미터가 없습니다.');
      }
      const available = actionLists(screen);
      if (screen === 'schedules' && (action === 'run-now' || action === 'test-run')) {
        const source = targetSource(available, r[2]);
        const target = source === 'PROCESS' ? rowOf('jobs', r[2]) : undefined;
        if (!source || created.has(k(screen, id))) throw new RecordPortError(409, '사용 중인 등록 거래와 적용된 예약을 확인하세요.');
        if (target && valuesOf('jobs', target).approvalRun === 'Y')
          throw new RecordPortError(409, '수동 실행 전 승인이 필요한 거래입니다. 실행하지 않았습니다.');
      }
      const blocked = a.blockedBy?.(r, available);
      if (blocked) throw new RecordPortError(409, blocked);
      if (a.reason !== false) {
        const m = reasonMessage(reason);
        if (m) throw new RecordPortError(422, m);
      }
      if (a.reauth && !verify(password)) throw new RecordPortError(403, '본인 확인 비밀번호가 맞지 않습니다.');
      const errors = validateValues(screen, a.fields || [], input, true);
      const first = Object.values(errors)[0];
      if (first) throw new RecordPortError(422, first);
      const last = r.length - 1;
      switch (screen + ':' + action) {
        case 'clients:issue-secret':
          return {
            message: `${id} 새 Client Secret을 발급했습니다. 기존 Secret은 ${input.grace.replace('T', ' ')}까지 함께 사용할 수 있습니다.`,
            oneTime: {label: '새 Client Secret', value: secret()},
            tone: 'warning'
          };
        case 'clients:auth-test':
          return {
            message: '인증 시험 통과 · 실제 토큰은 발급하지 않았습니다.',
            result: [
              ['Grant', 'client_credentials'],
              ['요청 Scope', input.scope],
              ['실효 Scope', input.scope],
              ['Access 유효 시간', '900초 (TKN-COM-001 상속)'],
              ['허용 IP 일치', r[4].split(', ')[0] + ' 포함']
            ]
          };
        case 'clients:block':
        case 'clients:unblock': {
          const block = action === 'block';
          r[6] = block ? '차단' : '미차단';
          const candidate = pending.get(k(screen, id));
          if (candidate) candidate.row[6] = r[6];
          revision.set(k(screen, id), (revision.get(k(screen, id)) || 1) + 1);
          return {message: block ? `${id}를 검토용 목록에서 차단했습니다. 실제 토큰은 변경되지 않습니다.`
            : `${id}의 검토용 차단을 해제했습니다. 폐기된 토큰은 복원되지 않습니다.`, tone: 'warning'};
        }
        case 'auth-policies:jwks':
        case 'keys-certificates:jwks':
          return {
            message: '공개 JWKS를 확인했습니다.',
            result: [
              ['kid', screen === 'keys-certificates' ? id : 'KEY-JWT-001'],
              ['알고리즘', 'RS256'],
              ['공개 여부', '공개 중'],
              ['만료일', screen === 'keys-certificates' ? r[4] : '2027-12-01']
            ]
          };
        case 'auth-policies:idp-test':
          return {
            message: 'IdP 연결 시험 결과입니다(사용자 로그인 없음 · 검토 표본 값).',
            result: [
              ['issuer', r[3].split(' · ')[0]],
              ['Discovery', '읽음 · authorization_endpoint·token_endpoint·jwks_uri 확인'],
              ['서명 키', 'kid sso-2026 · RS256'],
              ['TLS', '호스트명·신뢰 체인 검증 통과']
            ]
          };
        case 'auth-policies:token-test':
          return {
            message: '토큰 정책 시험 결과입니다(실제 발급 없음).',
            result: [
              ['iss', 'https://auth.jag.corp.local'],
              ['sub', input.client],
              ['aud', 'jag-api'],
              ['exp', '발급 후 900초'],
              ['서명', 'RS256 · KEY-JWT-001']
            ]
          };
        case 'keys-certificates:verify':
          return {
            message: r[5] === '유효' ? '검증 통과' : `검증 결과: ${r[5]}`,
            tone: r[5] === '유효' ? 'success' : 'warning',
            result: [
              ['체인', '루트 CA까지 확인'],
              ['키 쌍 일치', '일치'],
              ['만료일', r[4]],
              ['남은 기간', r[5] === '유효' ? '1년 이상' : r[5]]
            ]
          };
        case 'keys-certificates:rotate':
          r[5] = '교체 예약';
          return {message: `${id} 키 교체를 ${input.switchAt.replace('T', ' ')}에 예약했습니다. 그때까지 기존 키도 검증에 사용됩니다.`};
        case 'keys-certificates:revoke':
          r[5] = '폐기';
          return {message: `${id}를 폐기했습니다. 공개 JWKS에서 제거됩니다.`, tone: 'warning'};
        case 'tokens:revoke':
          r[last] = '폐기';
          return {message: `${id} 토큰을 폐기했습니다. 모든 인스턴스에서 즉시 거부됩니다.`, tone: 'warning'};
        case 'tokens:revoke-family': {
          // 같은 로그인(Family)에서 회전된 Refresh·Access를 함께 폐기한다(표본: 같은 Client의 유효 토큰).
          const fam = table(screen).filter(x => x[1] === r[1] && x[last] !== '폐기');
          fam.forEach(x => (x[last] = '폐기'));
          return {message: `${id}의 Family 토큰 ${fam.length}건을 폐기했습니다. 사용자는 다시 로그인해야 합니다.`, tone: 'warning'};
        }
        case 'tokens:revoke-client': {
          const all = table(screen).filter(x => x[1] === r[1] && x[last] !== '폐기');
          all.forEach(x => (x[last] = '폐기'));
          return {message: `${r[1]}의 유효 토큰 ${all.length}건을 폐기했습니다.`, tone: 'warning'};
        }
        case 'tokens:verify':
          return {
            message: '검증 결과입니다. 입력한 토큰은 저장하지 않았습니다.',
            result: [
              ['서명', input.token.split('.').length === 3 ? '유효' : '형식 오류 (JWT 아님)'],
              ['issuer', input.issuer],
              ['만료', r[4]],
              ['Scope', 'ord.read']
            ],
            tone: input.token.split('.').length === 3 ? 'success' : 'warning'
          };
        case 'communication-policies:callback-test':
          return {message: 'Callback 모의 전송 성공', result: [['응답', '200 OK'], ['처리시간', '84ms'], ['전달 ID', 'CB-TEST-' + Date.now().toString(36).toUpperCase()]]};
        case 'communication-policies:validate':
          return {message: '정책 검증 통과', result: [['참조 거래', '3건'], ['상한 충돌', '없음'], ['재시도와 결과 불명', '재시도 0회 · 안전']]};
        case 'notifications:condition-test': {
          const rule = valuesOf(screen, r);
          const field = spec(screen).form?.find(f => f.key === 'threshold');
          const numeric = field?.when?.(rule);
          const actual = Number(input.sample);
          const threshold = Number(rule.threshold);
          const hit = rule.enabled === '사용' && (numeric
            ? rule.event === '인증서 만료 임박' ? actual <= threshold : actual >= threshold
            : actual > 0);
          return {message: hit ? '조건 충족 · 발송 대상입니다(실제 발송 없음).' : '조건 미충족 · 발송하지 않습니다.', tone: hit ? 'warning' : 'success'};
        }
        case 'notifications:send-test':
        case 'notification-recipients:send-test':
          return {message: '검토 화면에서는 실제 발송하지 않습니다.', tone: 'warning'};
        case 'notification-recipients:retire': {
          const used = table('notifications').filter(x => x[3] === r[1]).map(x => x[0]);
          if (used.length) throw new RecordPortError(409, `발송 규칙 ${used.join(', ')}이(가) 이 그룹을 참조합니다. 규칙의 수신 그룹을 먼저 바꾸세요.`);
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 수신 그룹을 폐기했습니다.`, tone: 'warning', removed: true};
        }
        case 'log-settings-file:revert':
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 직접 지정을 없앴습니다. 동기화 후 상위 설정을 따릅니다.`, removed: true};
        case 'notifications:resend':
          return {message: '최근 실패 0건 · 재발송할 알림이 없습니다.'};
        case 'service-controls:release':
          r[last] = '종료';
          r[4] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
          return {message: `${id} 통제를 해제했습니다. 모든 인스턴스가 정상 호출을 다시 받습니다.`};
        case 'service-controls:reschedule':
          r[3] = input.start.slice(5).replace('T', ' ');
          r[4] = input.end.slice(5).replace('T', ' ');
          return {message: `${id} 예약을 ${r[3]} ~ ${r[4]}로 바꿨습니다.`};
        case 'service-controls:cancel':
          r[last] = '취소';
          return {message: `${id} 예약을 취소했습니다.`};
        case 'transaction-logs:reveal':
          return {
            message: `원문을 이 화면에서만 일시 표시합니다. 조회 기록(${input.purpose})이 감사 이력에 남습니다.`,
            tone: 'warning',
            result: [
              ['Authorization', 'Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IktFWS0wMSJ9.…(원문 일부)'],
              ['고객명', '김민준'],
              ['휴대폰', '010-4821-7730'],
              ['배송지', '서울특별시 송파구 올림픽로 300']
            ]
          };
        case 'transaction-logs:confirm-unknown':
          return {message: `확인 결과(${input.result})와 근거를 거래에 기록했습니다. 원 거래 상태는 그대로 보존합니다.`};
        case 'transaction-logs:reprocess':
        case 'transaction-logs:reprocess-approve': {
          forbid(screen, 'view');
          forbid(screen, 'request');
          const immediate = action === 'reprocess-approve';
          if (immediate && !reviewEvents.choices?.().immediateApproval)
            throw new RecordPortError(403, '운영 선택에서 즉시 승인을 허용하지 않았습니다.');
          const approvals = table('approvals');
          if (approvals.some(row => row[5] === '재처리' && row[4] === id && row[8] !== '반려'))
            throw new RecordPortError(409, '이미 신청했거나 승인한 거래입니다. 승인 관리에서 확인하세요.');
          const api = table('apis').find(item => item[0] === r[1]);
          if (!api) throw new RecordPortError(409, '원거래의 설정을 확인할 수 없습니다.');
          const request = nextAuto('approvals', 'REQ');
          const at = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
          approvals.unshift([request, r[1], api[1], api[2], id, '재처리', user(), at, immediate ? '승인 완료' : '승인 대기']);
          (rows().reprocessEvidence ??= []).push([request, reason, input.evidence, input.idempotency]);
          return {message: `${request} 재처리 ${immediate ? '신청과 승인을 기록했습니다.' : '신청을 승인 관리로 보냈습니다.'} 검토 화면에서 실제 거래는 실행하지 않습니다.`};
        }
        case 'transaction-logs:resend-callback':
          return {message: 'Callback을 1회 재전송했습니다(같은 전달 ID 사용 · 중복 수신 방지).'};
        case 'instances:resync': {
          const target = String(latestAppliedVersion(rows()['deployment-history']));
          r[3] = target;
          r[4] = '일치';
          return {message: `${id}에 운영 설정 버전 ${target}을 다시 적재했습니다. 재시작 없이 적용됐고 다른 인스턴스에는 영향이 없습니다.`};
        }
        case 'instances:drain': {
          // 관리 전용 인스턴스는 업무 거래를 받지 않으므로 최소 정상 수(업무 처리 가능 대수) 계산에서 뺀다.
          const normal = table(screen).filter(x => x[2] === '정상' && x[6] !== '관리 전용').length;
          if (normal - 1 < 2) throw new RecordPortError(409, `정상 인스턴스를 최소 2대 유지해야 합니다(현재 정상 ${normal}대). 다른 인스턴스를 먼저 복귀시키세요.`);
          r[2] = 'Drain';
          return {message: `${id}가 새 거래 접수를 멈췄습니다. 처리 중 거래는 ${input.wait}초 안에 마칩니다.`, tone: 'warning'};
        }
        case 'instances:rejoin':
          r[2] = '정상';
          return {message: `${id}가 준비 상태 확인 후 거래 처리에 다시 합류했습니다.`};
        case 'instances:log-files':
          if (input.from > input.to) throw new RecordPortError(422, '종료 일자는 시작 일자 이후여야 합니다.');
          return {
            message: `${id}의 서버 로그 파일을 묶었습니다(경로 입력 없음 · 비밀 제거된 파일 로그만).`,
            result: [['로그 종류', input.kinds], ['기간', `${input.from} ~ ${input.to}`], ['파일', `${id}-logs.zip · 7개 · 18.6 MB (상한 100 MB)`], ['보관', '1시간 후 자동 삭제']]
          };
        case 'instances:diagnose':
          if (input.from >= input.to) throw new RecordPortError(422, '수집 종료는 시작보다 뒤여야 합니다.');
          return {message: `진단 번들 ${id}-diag.zip을 만들었습니다(업무 원문·토큰·비밀 제외).`, result: [['수집 항목', input.items], ['기간', `${input.from.replace('T', ' ')} ~ ${input.to.replace('T', ' ')}`], ['크기', '2.4 MB']]};
        case 'api-requests:withdraw': {
          // 신청 취소는 신청자 본인만(서버 권위 확인). 승인 권한자는 [승인 관리]에서 반려한다.
          const me = (rows()['admin-accounts'] || []).find(x => x[0] === user())?.[1];
          if (r[6] && me !== r[6]) throw new RecordPortError(403, `본인 신청만 취소할 수 있습니다(신청자 ${r[6]}). 승인 권한이 있으면 [승인 관리]에서 반려하세요.`);
          for (const t of [table('api-requests'), rows().approvals || []]) {
            const x = t.find(y => y[0] === id);
            if (x) x[8] = '철회';
          }
          return {message: `${id} 신청을 취소했습니다. 신청 기록은 보존되고 변경은 '저장' 상태로 돌아갔습니다. 운영 설정은 바뀌지 않았습니다.`, tone: 'warning'};
        }
        case 'api-requests:resubmit': {
          const next = nextAuto('api-requests', 'REQ');
          const copy = [...r];
          copy[0] = next;
          copy[7] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
          copy[8] = '승인 대기';
          table('api-requests').unshift(copy);
          rows().approvals?.unshift([...copy]);
          return {message: `${next}로 다시 신청했습니다. 반려된 ${id} 기록은 그대로 남습니다. [승인 관리]에서 승인되면 설정 적용으로 반영됩니다.`};
        }
        case 'api-requests:delete-draft':
          if (r[6] !== user() || rows().approvals?.some(item => item[0] === id))
            throw new RecordPortError(409, '본인이 신청하거나 사용한 적이 없는 초안만 삭제할 수 있습니다.');
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 초안을 삭제했습니다.`, tone: 'warning', removed: true};
        case 'deployment-history:retry-failed': {
          // 서버도 같은 판정으로 다시 거절한다(화면 상태를 믿지 않음). 409: 그 사이 새 버전이 적용됐거나 이미 재적용됨.
          const t = table(screen);
          const blocked = retryBlocked(r, t);
          if (blocked) throw new RecordPortError(409, blocked);
          // 대상은 원래 적용 ID의 인스턴스별 결과에서 적용되지 않은 인스턴스뿐이다(성공 인스턴스·무관한 구버전 인스턴스는 건드리지 않음).
          forbid('instances','view');
          const allowed = unappliedNodes(r,t).filter(name=>deploymentTargets().some(node=>node[0]===name));
          const targets = allowed.filter(name=>input['retry:'+name]==='1');
          if (targets.length!==Object.keys(input).filter(key=>key.startsWith('retry:')).length)
            throw new RecordPortError(409,'선택한 인스턴스 상태가 바뀌었습니다. 다시 확인하세요.');
          if (!targets.length) throw new RecordPortError(409, `${id}에는 다시 적용할 실패·미확인 인스턴스가 없습니다.`);
          const nextNo = Math.max(...t.map(x => Number(x[0].slice(4)) || 0)) + 1;
          const nid = `DEP-${String(nextNo).padStart(3, '0')}`;
          const actor = rows()['admin-accounts']?.find(a => a[0] === user())?.[1] || '시스템 관리자';
          const stamp = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 19).replace('T', ' ');
          t.unshift([nid, r[1], actor, stamp, `${targets.length}/${targets.length}`, '전체 적용 완료']);
          deploymentMeta.set(nid, {
            kind: 'RETRY',
            retryOf: id,
            mode: deploymentMeta.get(id)?.mode,
            fromVersion: r[1],
            changes: `재적용: ${id}의 실패·미확인 인스턴스 ${targets.join(', ')}에 설정 버전 ${r[1]} 다시 적용`,
            nodes: targets.map((n, i) => ({id: n, state: 'APPLIED', durationMs: 1200 + i * 300}))
          });
          // 다시 적용한 인스턴스의 설정 버전만 맞춘다(인스턴스 관리 화면과 같은 값).
          for (const n of rows().instances || [])
            if (targets.includes(n[0])) {
              n[3] = r[1];
              n[4] = '일치';
            }
          return {
            message: `${nid}로 ${id}의 실패·미확인 인스턴스 ${targets.join(', ')}에만 설정 버전 ${r[1]}을 다시 적용했습니다. 이미 적용된 인스턴스는 건드리지 않았습니다.`,
            result: [
              ['새 적용 ID', nid],
              ['다시 적용한 대상', `${targets.join(', ')} (${id}에서 실패·미확인)`],
              ['결과', `대상 ${targets.length}대 적용 완료`]
            ]
          };
        }
        case 'deployment-history:rollback': {
          if (incompleteRelease(r,table(screen))) throw new RecordPortError(409,'모든 서버의 적용을 확인하세요.');
          const blocked = rollbackBlocked(r, table(screen));
          if (blocked) throw new RecordPortError(409, blocked);
          const latest = latestAppliedVersion(table(screen));
          // 다른 사용자가 새 설정을 적용하면 처음 확인한 영향 범위가 달라진다.
          if (input.expectedVersion !== String(latest) || input.targetVersion !== r[1])
            throw new RecordPortError(409, '설정 버전이 변경되었습니다. 적용 이력을 다시 조회하고 롤백 범위를 확인하세요.');
          // 확인·사유·재인증 뒤 바로 실행한다(04 U103). 이전 버전의 내용으로 새 버전을 만들어 전체 동시 적용하고 기존 이력은 그대로 둔다.
          const targets=deploymentTargets();
          if (input.expectedTargets!==JSON.stringify(targets.map(r=>[r[0],'1'])))
            throw new RecordPortError(409,'대상 서버 또는 기동이 달라졌습니다. 롤백 영향을 다시 확인하세요.');
          const nodes = targets
            .map((x, i) => ({
              id: x[0],
              boot: 1,
              applied: x[2] === '정상' || x[2] === '점검',
              durationMs: 1200 + i * 280,
              reason: x[2] === '장애' ? '적용 실패: 인스턴스 응답 없음' : undefined
            }));
          if (!nodes.length || !reviewEvents.deployed) throw new RecordPortError(409, '대상 인스턴스를 확인하지 못해 롤백하지 않았습니다. 운영 설정은 그대로입니다.');
          const nid = reviewEvents.deployed({
            scope: '롤백',
            changes: [{route: 'deployment-history', id, kind: '롤백'}],
            nodes,
            mode: 'ALL',
            rollback: {to: r[1], reason}
          });
          const done = nodes.filter(n => n.applied).length;
          return {
            message: done === nodes.length
              ? `버전 ${r[1]}의 설정으로 되돌렸습니다. 적용 ID ${nid}로 인스턴스 ${done}/${nodes.length}대에 반영했습니다. 기존 이력은 바뀌지 않습니다.`
              : `롤백 적용 ID ${nid} · ${done}/${nodes.length}대 반영. 전체 반영이 완료되지 않았습니다. 적용 이력에서 미반영 인스턴스와 사유를 확인하세요.`,
            tone: done === nodes.length ? undefined : 'warning',
            result: [
              ['적용 ID', String(nid)],
              ['되돌린 기준', `버전 ${r[1]} (${id})`],
              ['되돌리기 전 운영 버전', String(latest)],
              ['복원 대상 범위', `버전 ${Number(r[1]) + 1}~${latest}`],
              ['사유', reason]
            ]
          };
        }
        case 'deployment-history:cancel':
          if (r[last] !== '예약') throw new RecordPortError(409, `실행 전 예약 상태인 적용만 취소할 수 있습니다(현재 ${r[last]}).`);
          r[last] = '예약 취소';
          deploymentMeta.set(id, {...(deploymentMeta.get(id) || {}), cancelled: true});
          return {message: `${id} 예약 적용을 취소했습니다.`};
        case 'role-groups:preview': {
          // 이 그룹 하나만 받았을 때의 실효 권한을 행위별로 요약한다(계정이 여러 그룹이면 서버가 합친 뒤 거부를 뺀다).
          const g = grantsOf(r[0]);
          const deny = new Set(g.denies);
          const keys = g.keys.filter(x => !deny.has(x));
          return {
            message: `${r[1]} 그룹의 실효 권한입니다(거부 우선). 칸별 내용은 아래 [메뉴·버튼 권한] 표에서 봅니다.`,
            result: permActions.map(x => {
              const menus = keys.filter(k => k.endsWith(':' + x.id)).map(k => screenTitle(k.split(':')[0]));
              return [x.label, menus.length ? `${menus.length}개 메뉴 · ${menus.slice(0, 4).join(', ')}${menus.length > 4 ? ' 외' : ''}` : '없음'] as [string, string];
            })
          };
        }
        case 'role-groups:apply-status':
          return {
            message: '마지막 권한 변경이 모든 인스턴스에 반영됐습니다.',
            result: [
              ['권한 세대', '41'],
              ['JAG-01 · JAG-02 · JAG-03', '반영 완료 (다음 요청부터 새 권한 확인)'],
              ['JAG-ADM-01', '반영 완료 · 관리 세션 즉시 재확인']
            ]
          };
        case 'role-groups:disable':
          r[3] = '미사용';
          return {message: `${id} 그룹을 사용 중지했습니다. 모든 인스턴스에서 즉시 권한을 회수했습니다.`, tone: 'warning'};
        case 'role-groups:enable':
          r[3] = '사용';
          return {message: `${id} 그룹을 다시 사용합니다.`};
        case 'role-groups:delete':
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 그룹을 삭제했습니다. 과거 작업 이력은 그대로 남습니다.`, tone: 'warning', removed: true};
        case 'config-transfer:revalidate':
          r[last] = '검증 완료';
          return {message: '다시 검증했습니다. 충돌 0건.'};
        case 'config-transfer:diff':
          return {message: '충돌 비교 결과', result: [['추가', '3건'], ['변경', '5건'], ['충돌', r[last] === '검증 실패' ? '2건 (TRX-ORD-0003 경로 중복 등)' : '0건'], ['비밀값', '포함 안 됨 · 대상 환경에서 등록 필요']]};
        case 'config-transfer:stage':
          r[last] = '변경 저장';
          return {message: `${id} 패키지를 ${r[2]} 환경의 변경으로 저장했습니다. 승인·적용 후 반영됩니다.`};
      }
      if (screen + ':' + action === 'calendars:year-upload') {
        // 파일은 서버가 다시 검사한다: XLSX만, 수식·매크로·외부 링크 거절, 달력 시트 행 검증(04 U101).
        const file = files?.file;
        if (!file || !/\.xlsx$/i.test(file.name)) throw new RecordPortError(422, 'XLSX 파일만 올릴 수 있습니다.');
        const wb = await readWorkbook(file, excelLimits(await activeCodes())).catch((e: unknown) => {
          if (e instanceof Error) throw new RecordPortError(422, e.message);
          throw new RecordPortError(422, 'XLSX를 읽을 수 없습니다. 엑셀에서 다시 저장(.xlsx)하세요.');
        });
        if (wb.macro || wb.externalLinks || wb.formulas.length) throw new RecordPortError(422, '수식·매크로·외부 링크가 있는 파일은 올릴 수 없습니다. 값만 남겨 저장하세요.');
        const sheet = wb.sheets['달력'] ?? Object.values(wb.sheets)[0];
        if (!sheet) throw new RecordPortError(422, '달력 시트가 없습니다.');
        return importCalendar(rows(), r, sheet, row => valuesOf('schedules', row));
      }
      // 거래 실행 관리(04 U69) 조치는 전용 처리기에 모은다(공통 저장소의 메뉴별 분기를 늘리지 않음).
      const saveManual = () => {
        const trade = appliedTrade(screen, id);
        if (!trade || String(trade.rev) !== input.appliedVersion) throw new RecordPortError(409, '적용 거래가 변경되었습니다.');
        const byActor = defaults.get(r) ?? new Map();
        const key = screen === 'jobs' ? 'params' : 'reqParams';
        byActor.set(user(), {version: trade.rev, values: {[key]: input[key] || ''}});
        defaults.set(r, byActor);
      };
      const executed = executionAct(screen, action, r, input, rows(), user(),
        () => screen === 'apis' ? {} : valuesOf(screen, r), row => valuesOf('schedules', row), saveManual);
      if (executed) return executed;
      throw new RecordPortError(503, '이 조치는 아직 연결되지 않았습니다.');
    }
  };
}
/** 목록 맨 끝 열이 '적용 상태'인 승인 대상 메뉴(그 열이 없는 메뉴는 상세의 '변경 중인 내용'으로만 보인다). */
const statusScreens = new Set(['clients', 'scopes', 'auth-policies', 'communication-policies', 'notifications', 'notification-recipients', 'value-assignment', 'jobs', 'schedules', 'calendars']);
/** 적용 완료 이벤트를 목록에 반영한다: 바뀐 값, 사용 여부 열, 적용 상태 열. 삭제한 항목은 목록에서 뺀다. */
export function bindAppliedStatus(rows: () => Record<string, string[][]>) {
  const handler = (route: string, id: string, enabled: boolean, next?: readonly string[], removed = false) => {
    const t = route === 'notification-recipients' ? recipientRows : rows()[route];
    if (!t) return;
    const at = t.findIndex(r => r[0] === id);
    // 거래 목록 원천은 '사용 중인 거래'만 갖는다(스케줄·Scope의 선택 후보). 사용 중지한 거래는 여기서 빠지고 재개하면 다시 들어온다.
    if (route === 'apis' && !enabled) removed = true;
    if (removed) {
      if (at >= 0) t.splice(at, 1);
      return;
    }
    // 거래·정책은 적용한 설정으로 만든 새 목록 행을 받는다. 있던 자리를 지켜 목록 순서가 바뀌지 않게 한다.
    if (next) {
      if (at >= 0) t[at] = [...next];
      else t.unshift([...next]);
    }
    const row = t.find(r => r[0] === id);
    if (!row) return;
    if (route === 'clients') applyVirtualGrant(row);
    const use = screenOf(route).columns.indexOf('사용 여부');
    if (use > 0) row[use] = enabled ? '사용' : '미사용';
    if (statusScreens.has(route)) row[screenOf(route).columns.indexOf('적용 상태')] = '적용 완료';
  };
  reviewEvents.applied.add(handler);
  // 새 정책은 적용 전에도 목록에 보인다. 다시 저장하면 같은 행을 바꾼다.
  reviewEvents.policyDraft = (route, row) => {
    const t = rows()[route];
    if (!t) return;
    const at = t.findIndex(r => r[0] === row[0]);
    if (at >= 0) t[at] = [...row];
    else t.unshift([...row]);
  };
  return () => reviewEvents.applied.delete(handler);
}

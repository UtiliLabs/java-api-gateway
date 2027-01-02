import type {TablePreferenceContextValue} from '../src/shared/ui/tables/table-preferences';
import {ApiSecurityFields} from './TlsPolicyFields';
import {validateApiSecurity} from './tls-policy';
import {VirtualResponseEditor} from './VirtualResponseEditor';
import {runtimeMode, VirtualAuthority, validateVirtual} from './virtual-response-model';
import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {CodeBookContext} from '../src/shared/codes/code-book';
import {
  Protocol, isProtocol, isAdapterProtocol, type AdapterProtocol, ApiRouteDraft, validateRoute, routeConflict, topicNames,
  validateCombination
} from './messaging-model';
import {reviewEvents} from './review-events';
import {FormField, FormSection} from '../src/shared/ui/forms/FormParts';
import {IdField} from '../src/shared/ui/forms/IdField';
import {RequiredNote} from '../src/shared/ui/forms/RequiredNote';
import {adapterTypeCode, idError, idTaken} from '../src/shared/config/id-standards';
import {AdapterChannelEditor, fromDraft, toDraft, type ChannelDraft} from './AdapterChannelEditor';
import {channelCommand, commandLabel, connectionTest, noCommandReason, testable, type ConnectionTestResult} from './connection-test';
import {functionLabel} from '../src/shared/config/adapter-channels';
import {ApiReasonField, ApiRouteReview, RouteOption} from './ApiRouteReview';
import {fixtures} from './fixtures';
import {RecordsTable, type TableViewState} from '../src/shared/ui/tables/RecordsTable';
import {Permissions, permissionMenus, type PermAction} from '../src/app/router/permissions';
import {ExcelToolbar} from '../src/shared/ui/ExcelToolbar';
import {ConfigurationList} from '../src/features/configuration-management/components/ConfigurationList';
import type {SettingsWorkbookPort, WorkbookKind} from '../src/shared/api/settings-workbook-port';
import type {ExcelPort} from '../src/shared/api/excel-port';
import {excelMode} from '../src/shared/config/excel-policy';
import {configurationHidden,stateColumns,isConfigurationRoute} from '../src/features/configuration-management/model/configuration-list';
import {virtualClientAllowed} from './virtual-response-model';
import {candidateStage, projectConfiguration} from './configuration-projection';
import {DetailSections} from '../src/shared/ui/pages/DetailSections';
import {DetailFields, StatusChip, type FieldValue} from '../src/shared/ui/pages/DetailFields';
import {DetailTable} from '../src/shared/ui/pages/DetailTable';
import {ActionRow, ActionTable} from '../src/shared/ui/pages/ActionTable';
import {HeaderActions, RecordFrame} from '../src/shared/ui/pages/RecordFrame';
import {Section} from '../src/shared/ui/pages/Section';
import type {DetailField, DetailSection, DetailView, RouteTo} from '../src/shared/ui/pages/detail-view';
import {auditColumns, auditValues} from '../src/shared/ui/tables/audit-columns';
import {managedAudit} from './audit-fixture';
import {adapterView, apiView, channelState, serverStates, viewDiff} from './protocol-detail';
import {SettingsWorkbook} from '../src/features/configuration-management/components/SettingsWorkbook';
import {PolicyReviewEditor} from './PolicyReviewEditor';
import {isPolicy, newPolicy, PolicyDraft, PolicyRoute, labels} from './policy-review-model';
import {policyRow, policySections, samplePolicy} from './policy-detail';
import {ScreenTabs} from '../src/shared/ui/pages/ScreenTabs';
import {navOwner, approvalTarget, openCreateWith, screens, screenTabs} from '../src/app/router/catalog';
import {ApplyMode, applyImpactNotes, rollingBlockers, type ApplyChange} from '../src/features/deployment-history/model/apply-plan';
import {latestAppliedVersion} from '../src/features/deployment-history/model/deployment-display';
import {processSources} from '../src/app/router/record-specs';
import type {Lists} from '../src/shared/ui/forms/record-spec';
import {batchTradeRows} from './batch-trade-rows';
import {effectiveModules, menuEnabled} from '../src/shared/config/feature-modules';
import {reviewModules} from './mock-port';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../src/shared/ui/dialogs/ConfirmDialog';
import {ReadDialog} from '../src/shared/ui/dialogs/ReadDialog';
import {
  type AdapterConfig, ack, adapterFamily, affectedApis, type Candidate, applyItems, candidatesReady, capacity, createItems,
  deleteReasons, effectiveMode, key, normalNodes, policyKey, legacyRouteConflict, requireLegacyClosure, releaseRoutes,
  referenceCount, referrers, syncState, syncScope, Env, Item, Mode, NodeSample, adapterSeed, apiSeed, decisionText, apiSourceRefs,
  bindConflictWith, channelOf, channelPairError, channelUsers, orderChannels, channelIdFor, isInbound, validateChannels, issuedSeq
} from './design-model';
/**
 * 같은 메뉴 안의 하위 유형(의견서 UI-17). 승인 정책·승인 목록이 같은 메뉴 이름을 두 번 보이거나 내부 키를 드러내지 않게
 * [메뉴 이름, 하위 유형]으로 나눠 보인다. 정책 키(route)는 그대로다.
 */
const subTypes: Readonly<Record<string, readonly [string, string]>> = {
  apis: ['거래 등록 관리', '요청·메시지 거래'],
  jobs: ['거래 등록 관리', '처리 단계 거래'],
  notifications: ['알림 설정 관리', '발송 규칙'],
  'notification-recipients': ['알림 설정 관리', '수신 대상'],
  'log-settings': ['로그 설정 관리', 'DB 로그 · 파일 로그']
};
const label = (id: string) => screens.find(s => s.id === id)?.title || subTypes[id]?.[0] || id;
const subLabel = (id: string) => subTypes[id]?.[1] || '전체';
const support = new Set<string>([
  ...releaseRoutes,
  'instances',
  'sync-management',
  'change-approvals'
]);
const policyOptions = [
  {id: 'TRF-ORD-001', local: 60, global: 100},
  {id: 'TRF-PAY-001', local: 40, global: 80},
  {id: 'TRF-COM-001', local: 80, global: 160}
];
const valid = (v: string) => /^\d+$/.test(v) && Number(v) > 0 && Number(v) <= 1000000;
interface Props {
  /** 로그인 세션 실효 권한(04 U52). 버튼 활성·비활성과 이유를 정한다. 서버 인가가 최종 권위다. */
  permissions?: Permissions;
  /** 로그인 ID(신청자·처리자 기록). 승인 권한이 있으면 본인 변경도 승인한다(04 U102). */
  user?: string;
  preferences?: TablePreferenceContextValue;
  navigationRevision?: number;
  id: string;
  active: boolean;
  selectedRow?: readonly string[];
  /** 다른 화면의 ID 링크로 넘어왔을 때 바로 열 항목 ID. 이 화면에 없는 ID면 목록을 그대로 둔다. */
  openId?: string;
  /** 다른 화면에서 넘어온 검색 조건(목록 열 이름 기준). 이 화면에 없는 조건은 버린다. */
  initialConditions?: readonly {label: string; value: string}[];
  route: RouteTo;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /**
   * 공통 상세 화면 안의 한 부분으로만 렌더링한다(목록·머리말 없음).
   * - change: 맨 위 '변경 중인 내용'(진행 중인 변경이 있을 때만). 바뀌는 값과 다음 단계 버튼 하나.
   * - rows: '업무 조치' 표의 '사용 중지 · 삭제' 줄.
   * - actions: rows에 섹션 틀과 머리말 버튼([복사등록]·[수정])까지 붙인 것(명세 조치가 없는 정책 메뉴).
   */
  embedded?: 'change' | 'rows' | 'actions';
  /** 통합 목록(거래·Adapter)의 버튼 줄에 더할 조회 버튼(자동 통제 현황). 상세에는 보이지 않는다. */
  listAction?: React.ReactNode;
  /** 진입 즉시 열 입력 화면(목록 '신규 등록', 상세 '수정'·'복사등록'). */
  intent?: 'create' | 'edit' | 'copy';
  onEdit?: (intent: 'edit' | 'copy') => void;
  /** 입력 화면 취소·저장 후 원래 목록/상세로 복귀한다. */
  onExit?: () => void;
  /** 변경 취소·적용처럼 목록 행이 바뀌는 처리가 끝났을 때. 항목이 목록에서 사라졌으면 안내 문구를 함께 준다. */
  onChanged?: (removedNotice?: string) => void;
  /** 설정 전체 엑셀 포트(04 U83). 없으면 [엑셀 다운로드 ▾]에 설정 전체 항목을 두지 않는다. */
  workbook?: SettingsWorkbookPort;
  /** 목록 엑셀 포트. 보이는 열 그대로 현재 조회 결과를 내려받는다. */
  excel?: ExcelPort;
}
/**
 * 검토 세션 공유 상태. 상세에 포함된 처리 영역과 전용 입력 화면이 같은 후보·승인·적용 상태를 보도록
 * 업무 권위 데이터만 인스턴스 사이에서 동기화한다(화면 입력·선택 상태는 공유하지 않는다).
 */
const sharedKeys = ['items', 'nodes', 'modes', 'history', 'env', 'observed', 'portStates',
  'virtualGroup', 'virtualGroupRevision', 'virtualGroupAcks'] as const;
type SharedState = Partial<Record<(typeof sharedKeys)[number], unknown>>;
let sharedSession: SharedState | null = null;
/** notice: '업무 조치'에서 시작한 변경의 처리 결과. 버튼이 있던 자리가 사라지므로 '변경 중인 내용' 자리에서 보인다. */
const sharedListeners = new Set<(s: SharedState, notice?: string) => void>();
/** 입력 화면에서 저장하고 상세로 돌아갈 때 '변경 중인 내용' 위에 한 번 보일 안내. */
let savedNotice: {at: string; text: string} | null = null;
/** 원인 변경을 취소하거나 다시 저장하면, 함께 만들어진 거래 재승인 후보도 지운다. */
const dropBundle = (items: Record<string, Item>, id: string): Record<string, Item> =>
  Object.fromEntries(Object.entries(items).map(([k, x]) => [k, x.route === 'apis' && x.candidate?.reapprovalOf === id ? {...x, candidate: undefined} : x]));
/** 행위자 표시 '이름 (ID)'. 계정을 찾지 못하면 ID만 보인다. */
const person = (id?: string) => {
  if (!id) return '';
  const name = (reviewEvents.listRows?.('admin-accounts') || []).find(a => a[0] === id)?.[1];
  return name ? `${name} (${id})` : id;
};
/**
 * 진행 중인 변경 때문에 [수정]을 쓸 수 없는 이유. 빈 문자열이면 수정할 수 있다.
 * 내용이 있는 변경(등록·수정)은 이어서 고칠 수 있고 저장하면 승인부터 다시 받는다. 사용 중지·재개·삭제 변경은 고칠 내용이 없으므로 먼저 취소한다.
 */
const editBlockedReason = (i: Item): string => {
  const c = i.candidate;
  if (i.protected) return '시스템이 관리하는 보호 항목이라 수정할 수 없습니다.';
  if (c?.reapprovalOf) return `${c.reapprovalOf} 변경과 함께 재승인 중입니다. 그 변경이 적용된 뒤 수정하세요.`;
  if (c && i.rev > 0 && (c.retire || !(c.adapter || c.api || c.policy || c.changes))) return `${changeKind(i)} 변경이 진행 중입니다. 먼저 [변경 취소]한 뒤 수정하세요.`;
  return '';
};
/**
 * 관리 메뉴 변경의 즉시 반영(04 U102): 승인 없이 시스템 승인으로 기록하고 곧바로 모든 인스턴스에 적용한다.
 * 실서버는 DB 권위 저장 commit 후 설정 동기화로 반영한다. 인스턴스를 확인하지 못하면 적용 대기로 남기고 그 이유를 돌려준다.
 * 적용 이력·목록 행 갱신 같은 부수 효과는 effects로 돌려주어 상태를 바꾼 뒤에 실행한다.
 */
function applySystem(
  s: {items: Record<string, Item>; nodes?: NodeSample[]; observed?: boolean; history?: State['history']},
  ids: string[],
  user: string
): {items: Record<string, Item>; history: State['history']; message: string; effects: () => void} | {error: string} {
  const nodes = s.nodes || [];
  if (!s.observed || !nodes.length) return {error: '대상 인스턴스를 확인하지 못해 적용 대기로 두었습니다. 인스턴스가 연결되면 [설정 적용 관리]에서 적용하세요.'};
  let next: Record<string, Item>;
  try {
    next = applyItems(s.items, ids, nodes);
  } catch (e) {
    return {error: String(e).replace(/^(Type)?Error:\s*/, '') + ' [설정 적용 관리]에서 확인하세요.'};
  }
  const at = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
  const changes = ids.map(k => {
    const c = s.items[k].candidate!;
    const kind: '삭제' | '신규 등록' | '사용 재개' | '사용 중지' | '수정' = c.retire ? '삭제' : !s.items[k].rev ? '신규 등록' : c.target !== s.items[k].enabled ? (c.target ? '사용 재개' : '사용 중지') : '수정';
    return {route: next[k].route, id: next[k].id, kind};
  });
  let deployment = '';
  const history = [
    ...(s.history || []),
    ...ids.map(k => ({target: next[k].id, decision: decisionText(s.items[k].candidate!), revision: next[k].rev, result: syncState(next[k], nodes), at, deployment: ''}))
  ];
  const effects = () => {
    deployment =
      reviewEvents.deployed?.({
        scope: '선택 항목',
        changes,
        nodes: nodes.map(n => ({id: n.id, boot: n.boot, durationMs: 1200, applied: n.state === '정상' || n.state === '점검', reason: n.state === '장애' ? '적용 실패: 인스턴스 응답 없음' : undefined})),
        mode: 'ALL'
      }) || '';
    for (const h of history.slice(-ids.length)) h.deployment = deployment;
    for (const k of ids) {
      const item = next[k];
      const row = isPolicy(item.route) ? item.policy && policyRow(item.route, item.policy) : undefined;
      for (const f of reviewEvents.applied) f(item.route, item.id, item.enabled && !item.retired, row, item.retired);
    }
  };
  const all = ids.every(k => syncState(next[k], nodes) === '적용 완료');
  void user;
  return {items: next, history, effects, message: all ? '저장했습니다. 모든 인스턴스에 바로 반영했습니다.' : '저장했습니다. 일부 인스턴스에 적용하지 못했습니다. [설정 적용 관리 › 적용 이력]에서 확인하세요.'};
}
/**
 * 저장된 변경 후보를 다음 단계로 진행한다(04 U54). 화면 버튼·명세 기반 저장(reviewEvents.stage)이 같은 규칙을 쓴다.
 * - 관리 메뉴(승인 대상 아님, 04 U102): 시스템 승인 기록 후 바로 모든 인스턴스에 적용.
 * - 승인 대상 메뉴 + instant: 그 메뉴 승인 권한자(관리자·운영자)의 즉시 승인(이력 '즉시 승인', 신청자=승인자 기록).
 * - 승인 대상 메뉴 + 신청: 승인 대기(일반 개발자는 항상 이 경로).
 * 공통 설정이 영향을 주는 거래는 같은 결정으로 함께 재승인한다. 동기화 권한이 있으면 승인 건만 반영한다.
 */
function advanceCandidate(
  s: {items: Record<string, Item>; env: Env; modes: Record<string, Mode>; nodes?: NodeSample[]; observed?: boolean; history?: State['history']},
  k: string,
  instant: boolean,
  user: string
): {items: Record<string, Item>; message: string; history?: State['history']; effects?: () => void} | {error: string} {
  const i = s.items[k],
    c = i?.candidate;
  if (!i || !c || c.stage !== '저장') return {error: '저장된 변경이 없습니다. 목록을 다시 조회하세요.'};
  if (i.route === 'apis' && !apiSeed(i, s.items) && !c.api) return {error: '전체 거래 경로·정책 참조가 확인되지 않아 승인할 수 없습니다.'};
  if (c.adapter?.autoProtection === 'AUTO') return {error: '승인된 자동 장애 통제 임계·복구 프로파일이 확인되지 않아 승인할 수 없습니다.'};
  let impacted: string[] = [];
  if (i.route !== 'apis')
    try {
      impacted = affectedApis(s.items, s.items, [k]);
    } catch {
      impacted = [];
    }
  const bundle = impacted.filter(x => !s.items[x]?.candidate);
  // 그룹의 결재 생략은 운영 적용을 대신하지 않는다.
  const policy = reviewEvents.approvalFor?.(navOwner(i.route));
  const required = policy?.required ?? approvalTarget(i.route);
  if (instant && policy && !policy.instant) return {error:'즉시 승인 설정이 변경되었습니다. 다시 확인하세요.'};
  const approved = required && instant;
  const own: Candidate['stage'] = !required ? (c.retire ? '폐기 시스템 승인' : '시스템 승인') : approved ? (c.retire ? '폐기 승인 완료' : '승인 완료') : '승인 대기';
  const other: Candidate['stage'] = !required ? '시스템 승인' : approved ? '승인 완료' : '승인 대기';
  const mark = approved ? {instant: true, approvedBy: user} : {};
  const items: Record<string, Item> = {...s.items, [k]: {...i, candidate: {...c, stage: own, withdrawn: false, rejectedBy: undefined, rejectReason: undefined, requestedBy: user, ...mark}}};
  for (const x of bundle) {
    const a = s.items[x];
    if (a) items[x] = {...a, candidate: {target: a.enabled, stage: other, reapprovalOf: i.id, changeReason: `${i.id} 변경 영향 재승인`, requestedBy: user, ...mark}};
  }
  const busy = impacted.filter(x => s.items[x]?.candidate).map(x => s.items[x]?.id || x);
  const tail =
    (bundle.length ? ` 영향 거래 ${bundle.length}건도 함께 ${!required || approved ? '승인했습니다' : '신청했습니다'}.` : '') +
    (required && busy.length ? ` 영향 거래 ${busy.join(', ')}에는 진행 중인 변경이 있어 그 변경을 먼저 적용하거나 취소해야 이 변경을 적용할 수 있습니다.` : '');
  if ((!required || approved) && ![k,...bundle].every(id=>reviewEvents.canSync?.(navOwner(items[id].route),items[id].id))) {
    return {items, message: '승인 처리했습니다. 동기화 권한자가 적용할 수 있습니다.'};
  }
  if (!required || approved) {
    // 관리 메뉴: 저장하면 바로 모든 인스턴스에 반영한다(적용 이력·목록 행도 [적용]과 같은 경로로 남긴다).
    // 진행 중인 거래 변경이 있어도 막지 않는다(04 U103 R3): 그 거래는 지금 운영 중인 내용으로 함께 반영하고, 진행 중인 변경은 그대로 남긴다.
    const held = impacted.filter(x => s.items[x]?.candidate);
    const run = {...items};
    for (const x of held) run[x] = {...s.items[x], candidate: {target: s.items[x].enabled, stage: '시스템 승인', reapprovalOf: i.id, changeReason: `${i.id} 변경 영향 재승인`, requestedBy: user}};
    const note = held.length ? ` 거래 ${held.map(x => s.items[x].id).join(', ')}의 진행 중인 변경은 그대로 두었습니다. 적용할 때 바뀐 설정으로 다시 확인합니다.` : '';
    const done = applySystem({...s, items: run}, [k, ...bundle, ...held], user);
    if ('error' in done) return {items, message: `저장했습니다. ${done.error}` + tail};
    const kept = {...done.items};
    for (const x of held) kept[x] = {...kept[x], candidate: s.items[x].candidate};
    return {items: kept, history: done.history, effects: done.effects, message: done.message + tail + note};
  }
  return {
    items,
    message: '승인을 신청했습니다. 승인 후 권한에 따라 자동 동기화합니다.' + tail
  };
}
/**
 * 명세 기반 등록(record-store)의 변경 후보 저장을 이 시안의 후보·승인·적용 상태에 등록한다.
 * 다시 저장하면 이전 승인은 무효가 되어 '저장' 단계부터 다시 승인받는다(승인된 내용과 적용 내용 일치 보장).
 */
reviewEvents.stage = (route, id, name, created, follow, enabled, changes) => {
  const fresh = init();
  const base: NonNullable<typeof sharedSession> = sharedSession || Object.fromEntries(sharedKeys.map(k => [k, fresh[k]]));
  // 진행 중인 변경을 다시 저장하면 그 변경 때문에 만든 거래 재승인도 처음부터 다시 정한다.
  const items = dropBundle(base.items as Record<string, Item>, id);
  const k = key(route, id);
  const current: Item = items[k] || {
    route,
    id,
    name,
    enabled: false,
    rev: 0,
    hold: 0,
    protected: false,
    retired: false,
    acks: {}
  };
  items[k] = {...current, candidate: {target: enabled ?? (created || current.enabled), stage: '저장', name, changeReason: created ? '신규 등록' : '수정', changes}};
  let message = '';
  let next = items;
  let history: State['history'] | undefined;
  let effects: (() => void) | undefined;
  if (follow) {
    // 저장과 승인 신청/즉시 승인을 한 요청으로 처리한다(04 U54). 권한 확인은 record-store가 먼저 한다.
    const r = advanceCandidate(
      {items, env: base.env as Env, modes: base.modes as Record<string, Mode>, nodes: base.nodes as NodeSample[], observed: base.observed as boolean, history: base.history as State['history']},
      k,
      follow.mode === 'instant',
      follow.user
    );
    if ('error' in r) message = '저장했지만 다음 단계는 처리하지 못했습니다: ' + r.error;
    else {
      next = r.items;
      message = r.message;
      if (r.history) history = r.history;
      effects = r.effects;
    }
  }
  sharedSession = {...base, items: next, ...(history ? {history} : {})};
  for (const l of sharedListeners) l(sharedSession);
  effects?.();
  return message;
};
/** 설정 전체 엑셀(04 U83)이 읽는 현재 항목. 화면을 아직 열지 않았으면 초기 시안을 만든다(검토 대역의 서버 현재값). */
reviewEvents.workbookItems = () => ((sharedSession?.items as Record<string, Item> | undefined) || init().items);
/**
 * 설정 전체 엑셀 저장: 항목마다 단건 저장과 같은 변경 후보('저장' 단계)를 만든다. 승인·적용은 기존 흐름을 그대로 탄다.
 * 한 번에 모두 반영해 일부만 후보가 되는 상태를 만들지 않는다(검증은 저장소가 먼저 끝낸다).
 */
reviewEvents.workbookStage = (route, entries) => {
  const fresh = init();
  const base: NonNullable<typeof sharedSession> = sharedSession || Object.fromEntries(sharedKeys.map(k => [k, fresh[k]]));
  let items = {...(base.items as Record<string, Item>)};
  for (const e of entries) {
    items = dropBundle(items, e.id);
    const k = key(route, e.id);
    const current: Item = items[k] || {route, id: e.id, name: e.name, enabled: false, rev: 0, hold: 0, protected: false, retired: false, acks: {}};
    items[k] = {
      ...current,
      candidate: {
        target: e.enabled,
        stage: '저장',
        name: e.name,
        changeReason: (e.created ? '신규 등록(엑셀)' : '수정(엑셀)') + (e.reason ? ' · ' + e.reason : ''),
        ...(e.policy ? {policy: e.policy} : {}),
        ...(e.adapter ? {adapter: e.adapter} : {}),
        ...(e.api ? {api: e.api} : {})
      }
    };
  }
  sharedSession = {...base, items};
  for (const l of sharedListeners) l(sharedSession);
  return `${entries.length}건을 저장했습니다. 승인 후 권한에 따라 동기화합니다.`;
};
/** Adapter 입력 양식(04 U79): 공통 정보 + 통신 설정 카드 목록. 프로토콜별 값은 카드(ChannelDraft) 안에 있다. */
interface AdapterForm {
  autoProtection: 'INHERIT' | 'MONITOR' | 'AUTO';
  protocol: AdapterProtocol;
  id: string;
  name: string;
  description: string;
  channels: ChannelDraft[];
  /** 방향별 발급 최대 순번(지운 번호 포함, 04 U83). 복사등록은 새 Adapter라 비운다. */
  issued?: {in: number; out: number};
  inherit: boolean;
  limit: string;
  policy: string;
  level: string;
  mode: '등록' | '수정' | '복사등록';
}
interface PolicyEdit {
  kind: PolicyRoute;
  draft: PolicyDraft;
  mode: '등록' | '수정' | '복사등록';
  revision: number;
}
interface State {
  virtualGroup?: boolean;
  virtualGroupRevision?: number;
  virtualGroupAcks?: Record<string, string>;
  apiEdit: ApiRouteDraft | null;
  excelOpen: boolean;
  /** 목록 [엑셀 업로드]에서 고른 파일(작업창이 이어받는다, 한 번만 고름). */
  excelFile?: File | null;
  /** [엑셀 다운로드 ▾]에서 고른 설정 전체 양식(EDIT=현재 설정, NEW=신규 등록). 작업창이 바로 내려받는다. */
  workbookKind?: WorkbookKind | null;
  /** 설정 전체 엑셀 대상 ID(현재 조회 결과). */
  workbookIds?: string[];
  /** 목록 내려받기 결과 안내. */
  exportNote?: string;
  policyEdit: PolicyEdit | null;
  env: Env;
  history: {target: string; decision: string; revision: number; result: string; at?: string; deployment?: string}[];
  nodes: NodeSample[];
  observed: boolean;
  items: Record<string, Item>;
  modes: Record<string, Mode>;
  form: AdapterForm | null;
  /** 용량 검토용 가정(저장하지 않음): 예정 서버 수·목표 동시 처리. */
  planned: string;
  goal: string;
  sel: string[];
  focus: string;
  planOpen?: boolean;
  scope: 'OBJECT' | 'DOMAIN' | 'ALL';
  /** 설정 동기화 관리의 메뉴 단위 범위. 일반 설정 메뉴에서는 현재 메뉴를 사용한다. */
  syncRoute: string;
  /** 마지막 적용의 적용 ID(적용 이력 상세로 바로 이동). */
  lastDeployment?: string;
  /** 설정 변경 승인 탭의 선택·반려 사유. */
  approvalSel?: string[];
  rejectReason?: string;
  /** 적용 방식(04 U86). 기본은 전체 동시 적용. */
  applyMode?: ApplyMode;
  message: string;
  error: string;
  /** 확인창. details를 함수로 주면 입력에 따라 다시 그리고, blocked가 참이면 확인 버튼을 잠근다(사유 입력 등). */
  confirm: null | {
    title: string;
    message: string;
    run: () => void;
    label: string;
    details?: React.ReactNode | (() => React.ReactNode);
    blocked?: () => boolean;
    trigger: HTMLElement | null;
  };
  /** 인스턴스 [운영 조치]: 관리 연결 대상·작업 사유·명령 결과. */
  portNode: string;
  reason: string;
  portStates: Record<string, string>;
  /** 통신 설정 운영 명령(재접속·재구동) 입력: 대상 인스턴스('' = 전체)와 사유. */
  opsNode: string;
  opsReason: string;
  /** 재접속·재구동 입력을 연 통신 설정의 내부 키(없으면 닫힘). */
  opsKey: string;
  /** 마지막 접속 테스트 결과(이 화면에서만 보이며 저장하지 않는다). */
  opsTest: {name: string; result: ConnectionTestResult} | null;
}
const init = (env: Env = '개발'): State => {
  const mode = runtimeMode(env);
  const nodes = normalNodes().map(n => ({...n, registeredMode: mode, runtimeMode: mode, modeTrusted: true}));
  return {
    virtualGroup: false,
    virtualGroupRevision: 1,
    virtualGroupAcks: Object.fromEntries(nodes.map(n => [n.id, ack(n, 1)])),
    apiEdit: null,
    excelOpen: false,
    policyEdit: null,
    env,
    history: [],
    nodes,
    observed: true,
    items: createItems(nodes),
    modes: {},
    form: null,
    planned: '2',
    goal: '90',
    sel: [],
    focus: '',
    scope: 'OBJECT',
    syncRoute: 'adapters',
    message: '',
    error: '',
    confirm: null,
    portNode: '',
    reason: '',
    portStates: {},
    opsNode: '',
    opsReason: '',
    opsKey: '',
    opsTest: null
  };
};
/** 상세 하단 '등록 및 수정 정보'(배치·일반 설정 상세와 같은 공통 4열). 적용 이력이 있는 설정만 값이 있다. */
function auditSection(i: Item): DetailSection {
  const v = auditValues(managedAudit(i.route, i.id));
  return {title: '등록 및 수정 정보', fields: [...auditColumns.map((c, n) => [c, v[n]] as DetailField), ['변경 버전', String(i.rev)]]};
}
/** 입력 화면 맨 위 안내: 언제 반영되는지, 진행 중인 변경을 이어서 고치는지. */
const editNote = (i?: Item, copy = false, route = i?.route || '') => {
  const c = copy ? undefined : i?.candidate,
    after = approvalTarget(route) ? '저장한 뒤 승인·적용해야 운영에 반영됩니다.' : '저장 후 권한에 따라 적용을 요청하거나 적용 대기로 남깁니다.';
  if (!c) return after;
  return c.stage === '저장' ? `저장해 둔 변경을 이어서 고칩니다. ${after}` : `'${stageLabel(c)}'인 변경을 이어서 고칩니다. 저장하면 승인부터 다시 받습니다.`;
};
/** 진행 중인 변경의 단계 이름(사람이 읽는 말). 다음에 할 일을 바로 알 수 있게 단계 끝난 결과가 아니라 '지금 기다리는 것'으로 보인다. */
const stageLabel = (c: NonNullable<Item['candidate']>) =>
  c.stage === '저장' ? (c.rejectedBy || c.withdrawn ? candidateStage(c) : '승인 신청 전') : c.stage === '승인 대기' ? '승인 대기' : '적용 대기';
/** 변경 구분. */
const changeKind = (i: Item) =>
  i.candidate?.reapprovalOf ? '재승인' : i.candidate?.retire ? '삭제' : !i.rev ? '신규 등록' : i.candidate?.target !== i.enabled ? (i.candidate?.target ? '사용 재개' : '사용 중지') : '수정';
/** 후보가 실제로 바꾸는 값 요약(설정 변경 승인 '변경 내용' 열·적용 확인창 공통, 의견서 UI-13·P1). */
function changeText(i: Item, max = 2): string {
  const c = i.candidate!;
  const list = c.changes || [];
  if (list.length) return list.slice(0, max).map(([f, a, b]) => `${f}: ${a} → ${b}`).join(' · ') + (list.length > max ? ` 외 ${list.length - max}건` : '');
  if (c.retire) return '설정 삭제';
  if (!i.rev) return '신규 설정';
  if (c.target !== i.enabled) return c.target ? '사용 재개' : '사용 중지';
  if (c.reapprovalOf) return `${c.reapprovalOf} 변경에 따른 재승인`;
  return c.changes ? '바뀌는 값 없음' : '상세에서 확인';
}
export class DesignWorkspace extends React.Component<Props, State> {
  // 켜진 기능 모듈로 거른 공통 코드(처리 단계 SRC 후보를 모듈에 맞게 거른다, 04 U71·U89).
  static contextType = CodeBookContext;
  declare context: React.ContextType<typeof CodeBookContext>;
  // 상세에 포함된 처리 영역은 처음 그릴 때부터 선택한 레코드를 대상으로 한다(첫 행으로 대체 금지).
  state = {
    ...init(),
    ...((sharedSession || {}) as Partial<State>),
    focus: this.props.selectedRow ? key(this.props.id, this.props.selectedRow[0]) : this.linkedFocus()
  } as State;
  /** ID 링크의 openId를 이 화면 항목 키로 바꾼다(없는 ID는 무시). */
  private linkedFocus(): string {
    const id = this.props.openId;
    if (!id) return '';
    const k = key(this.props.id, id);
    return (this.state?.items || init().items)[k] ? k : '';
  }
  private fromShared = false;
  private onShared = (next: SharedState, notice?: string) => {
    this.fromShared = true;
    // '업무 조치' 줄에서 시작한 변경의 결과는 맨 위 '변경 중인 내용' 자리에서만 보인다(같은 문구를 두 번 보이지 않게).
    const patch = notice && this.props.embedded === 'change' && this.props.active ? {...next, message: notice, error: ''} : next;
    this.setState(patch as Pick<State, keyof State>);
  };
  componentDidMount() {
    sharedListeners.add(this.onShared);
    // 거래 코드 하나로 모든 거래를 찾는다(04 U89): 처리 단계 거래 코드로 들어오면 같은 메뉴의 그 거래 상세를 연다.
    this.openJobLink();
    if (this.props.active && this.props.intent) this.applyIntent();
    if (this.props.embedded === 'change' && savedNotice && savedNotice.at === this.state.focus) {
      this.notice(savedNotice.text);
      savedNotice = null;
    }
  }
  componentWillUnmount() {
    sharedListeners.delete(this.onShared);
  }
  /** 공유 대상 상태가 바뀌면 다른 인스턴스에 전달한다(전달받은 변경은 다시 전파하지 않는다). */
  private broadcast(previous: State) {
    if (this.fromShared) {
      this.fromShared = false;
      return;
    }
    if (!sharedKeys.some(k => previous[k] !== this.state[k])) return;
    sharedSession = Object.fromEntries(sharedKeys.map(k => [k, this.state[k]]));
    const fromActions = this.props.embedded === 'rows' || this.props.embedded === 'actions';
    const notice = fromActions && this.state.message !== previous.message ? this.state.message : undefined;
    for (const l of sharedListeners) if (l !== this.onShared) l(sharedSession, notice);
  }
  /** 목록 '신규 등록'·상세 '수정/복사등록'에서 들어온 경우 해당 입력 화면을 바로 연다. */
  private applyIntent() {
    const intent = this.props.intent;
    if (!intent || !isPolicy(this.props.id)) return;
    const item = this.props.selectedRow ? this.state.items[key(this.props.id, this.props.selectedRow[0])] : undefined;
    if (intent === 'create') this.openPolicy();
    else if (item) this.openPolicy(item, intent === 'copy');
  }
  private listViews: Record<string, TableViewState> = {};
  /**
   * 거래 코드 하나로 모든 거래를 찾는다(04 U89): 처리 단계 거래 코드로 들어오면 같은 메뉴의 그 거래 상세(jobs)를 연다.
   * 이 화면은 메뉴를 옮겨도 다시 만들어지지 않으므로 마운트와 이동(id·openId·이동 회차 변경) 때 모두 확인한다.
   * 처리 단계 거래 목록을 아직 연 적이 없어도 찾도록 관리 항목(처리 단계 거래도 같은 승인·적용 대상)에서 확인한다.
   */
  private openJobLink() {
    const id = this.props.openId;
    if (this.props.id !== 'apis' || !id || this.linkedFocus()) return;
    const items = this.state?.items || init().items;
    if (items[key('jobs', id)] || (reviewEvents.listRows?.('jobs') ?? []).some(r => r[0] === id)) this.props.route('jobs', undefined, id);
  }
  componentDidUpdate(prev: Props, previousState: State) {
    this.broadcast(previousState);
    if (prev.id !== this.props.id || prev.openId !== this.props.openId || prev.navigationRevision !== this.props.navigationRevision) this.openJobLink();
    if (
      prev.id === this.props.id &&
      prev.navigationRevision === this.props.navigationRevision &&
      previousState.focus &&
      !this.state.focus &&
      !this.state.form &&
      !this.state.apiEdit &&
      !this.state.policyEdit
    ) {
      const id = previousState.focus.split('|').slice(1).join('|');
      requestAnimationFrame(() => {
        if (!this.state.focus && !this.state.confirm && this.props.active) {
          Array.from(document.querySelectorAll<HTMLElement>('.product-config .identity-cell button'))
            .find(b => b.textContent === id)
            ?.focus();
        }
      });
    }
    if (
      prev.id !== this.props.id ||
      prev.navigationRevision !== this.props.navigationRevision ||
      prev.active !== this.props.active ||
      prev.selectedRow !== this.props.selectedRow
    ) {
      this.guard(false, false);
      this.setState({
        apiEdit: null,
        excelOpen: false,
        form: null,
        policyEdit: null,
        sel: [],
        focus: this.props.active && this.props.selectedRow ? key(this.props.id, this.props.selectedRow[0]) : this.props.active ? this.linkedFocus() : '',
        message: '',
        error: '',
        confirm: null
      }, () => {
        if (this.props.active && this.props.intent) this.applyIntent();
      });
    }
  }
  private reasons = (i: Item) => deleteReasons(i, this.state.nodes, this.state.items);
  private update = (patch: Partial<State>) => this.setState(patch as Pick<State, keyof State>);
  private notice = (message: string) => this.update({message, error: ''});
  // 예외 객체를 문자열로 바꾼 'Error: ' 접두는 운영자에게 의미가 없어 뗀다.
  private fail = (error: string) => this.update({error: error.replace(/^(Type)?Error:\s*/, ''), message: ''});
  private confirm = (title: string, message: string, run: () => void, label = '확인', details?: NonNullable<State['confirm']>['details'], blocked?: () => boolean) => {
    if (this.state.confirm) return;
    this.update({
      confirm: {
        title,
        message,
        run,
        label,
        details,
        blocked,
        trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null
      }
    });
  };
  /** 상태 변경·폐기처럼 내용 입력이 없는 변경은 역할에 맞는 다음 단계까지 한 번에 진행한다(04 U54). */
  private defaultFollow = (route: string): 'save' | 'request' | 'instant' =>
    !this.approvalRequired(route) ? 'request' : !this.instantDeny(route) ? 'instant' : !this.deny('request', route) ? 'request' : 'save';
  /** 확인 버튼 이름: 누르면 어디까지 진행되는지(즉시 승인·승인 신청·검증) 바로 알게 한다(04 U54). */
  private followLabel = (route: string, verb: string) => {
    const m = this.defaultFollow(route);
    return !this.approvalRequired(route) ? verb : m === 'instant' ? `${verb} 즉시 승인` : m === 'request' ? `${verb} 승인 신청` : `${verb} 저장`;
  };
  private stageAndFollow = (i: Item, target: boolean, retire = false) => {
    if (!this.stage(i, target, retire)) return;
    this.followUp(key(i.route, i.id), this.defaultFollow(i.route));
    // 목록의 적용 상태도 '변경 후보'로 바꾸고, 결과가 보이는 상세 맨 위로 돌아간다.
    reviewEvents.mark?.(i.route, i.id);
    if (this.props.embedded) requestAnimationFrame(() => {
      const head = document.querySelector<HTMLElement>('main .record-page .record-head h2');
      head?.scrollIntoView({block: 'nearest'});
      head?.focus();
    });
  };
  /** 확인창의 '언제 반영되나' 문구: 승인 대상 메뉴는 승인·적용 뒤, 관리 메뉴는 바로(04 U102). */
  private whenText = (route: string) => (this.approvalRequired(route) ? '승인·적용한 뒤' : '동기화가 끝난 뒤');
  private statusReason = '';
  private confirmStage = (i: Item) => {
    this.statusReason = '';
    const owners = i.route==='adapters' ? referrers(this.state.items,i) : [];
    const visible = owners.filter(x=>this.can('view',x.route) && menuEnabled(x.route,effectiveModules(reviewModules())));
    this.confirm(
      i.enabled ? '사용 중지' : '사용 재개',
      i.route === 'adapters'
        ? i.enabled
          ? i.id+' 중지 적용 후 이 Adapter를 통한 새 수신·송신만 차단합니다. 진행 중인 거래는 마무리하며 거래 설정은 유지합니다.'
          : i.id+' 재개 적용 후 사용 중인 통신 설정만 다시 처리합니다.'
        : i.enabled
        ? `${i.id}의 사용을 중지합니다. ${this.whenText(i.route)} 새 거래를 받지 않고, 처리 중인 거래는 끝까지 처리합니다.`
        : `${i.id}을(를) 다시 사용합니다. ${this.whenText(i.route)} 새 거래부터 받습니다.`,
      () => this.stageAndFollow(i, !i.enabled),
      this.followLabel(i.route, i.enabled ? '사용 중지' : '사용 재개'),
      i.route==='adapters' ? ()=><>
        {visible.length>0 && <p>영향 거래 {visible.slice(0,5).map(x=>x.id).join(', ')}{visible.length>5?' 외 '+(visible.length-5)+'건':''}</p>}
        {owners.length>visible.length && <p>조회 권한이 필요한 사용처도 있습니다.</p>}
        <div className="form-grid"><label className="wide">변경 사유<input required aria-required maxLength={500}
          value={this.statusReason} onChange={e=>{this.statusReason=e.target.value;this.forceUpdate();}}/></label></div>
      </> : undefined,
      i.route==='adapters' ? ()=>!this.statusReason.trim() : undefined
    );
  };
  private confirmRetire = (i: Item) =>
    this.confirm(
      '삭제',
      `${i.id}을(를) 삭제합니다. ${this.whenText(i.route)} 목록에서 사라지고, 지난 이력은 남습니다.`,
      () => this.stageAndFollow(i, false, true),
      this.followLabel(i.route, '삭제')
    );
  /**
   * 공통 설정 변경이 영향을 주는 거래(참조 closure). 정책·Adapter 변경은 영향 거래 전체를 같은 묶음으로 재승인해야 한다
   * (operational-ui-contract: 모든 거래 변경 재승인 · 영향 거래 건수/목록 및 일괄 신청·승인 제공).
   */
  /**
   * 영향 거래 중 따로 진행 중인 변경이 있는 거래(이 변경의 묶음에 넣을 수 없다).
   * 원인 변경과 영향 거래는 같은 적용에 함께 들어가야 하므로(적용 직전 재검사와 같은 조건), 이 거래들의 변경을 먼저 정리해야 한다.
   */
  private busyImpacts = (i: Item) =>
    this.impactedApis(i).filter(k => {
      const c = this.state.items[k]?.candidate;
      return !!c && c.reapprovalOf !== i.id;
    });
  /** [적용]을 지금 쓸 수 없는 이유(없으면 빈 문자열). 버튼은 비활성으로 보이고 이유는 마우스를 올리면 보인다. */
  private applyBlocked = (i: Item) => {
    const busy = this.busyImpacts(i).map(k => this.state.items[k]?.id || k);
    return busy.length
      ? `영향 거래 ${busy.join(', ')}에 진행 중인 변경이 있습니다. 그 변경을 먼저 적용하거나 취소해야 함께 적용할 수 있습니다.`
      : '';
  };
  private impactedApis = (i: Item) => {
    if (i.route === 'apis') return [] as string[];
    try {
      return affectedApis(this.state.items, this.state.items, [key(i.route, i.id)]);
    } catch {
      return [] as string[];
    }
  };
  /** 승인 대상: 원인 메뉴가 승인 대상 메뉴일 때만 사람 승인을 거친다. 관리 메뉴 변경의 영향 거래는 함께 바로 반영한다(04 U102). */
  private bundleRequired = (i: Item, apis: string[]) =>
    this.approvalRequired(i.route);
  private confirmSubmit = (i: Item, instant = false) => {
    const apis = this.impactedApis(i).map(k => this.state.items[k]?.id || k);
    const verb = instant ? '즉시 승인' : this.bundleRequired(i, apis) ? '승인 신청' : '검증';
    const together = apis.length ? ` 영향을 받는 거래 ${apis.length}건(${apis.slice(0, 5).join(', ')}${apis.length > 5 ? ` 외 ${apis.length - 5}건` : ''})도 함께 처리합니다.` : '';
    this.confirm(
      verb,
      (verb === '즉시 승인'
        ? `${i.id} 변경을 바로 승인합니다. 이력에 즉시 승인으로 남습니다.`
        : verb === '승인 신청'
          ? `${i.id} 변경의 승인을 신청합니다. 승인 후 권한에 따라 자동 동기화합니다.`
          : `${i.id} 변경을 검증합니다. 이 메뉴는 승인 없이 [적용]할 수 있습니다.`) + together,
      () => this.submit(i, instant),
      verb
    );
  };
  private route = (id: string) => this.props.route(id);
  /** 상세의 ID 링크 이동(메뉴 · 검색 조건 · 바로 열 항목). */
  private current = () => Object.entries(this.state.items).filter(([, i]) => i.route === this.props.id && !i.retired);
  private scopePreview = () => {
    try {
      const route = this.props.id === 'sync-management' ? this.state.syncRoute : this.props.id;
      return {...syncScope(this.state.items, this.state.scope, route, this.state.sel), error: ''};
    } catch (e) {
      return {
        ids: [] as string[],
        excluded: [] as string[],
        error: e instanceof Error ? e.message : '적용 대상 확인 실패'
      };
    }
  };
  private selectedIds = () => this.scopePreview().ids;
  private changeItem = (i: Item, patch: Partial<Item>) =>
    this.setState(s => ({items: {...s.items, [key(i.route, i.id)]: {...i, ...patch}}}));
  /** 전체 설정·참조를 확인할 수 없는 항목은 상태를 바꿀 수 없다(버튼은 비활성 + 이유, 누른 뒤 실패하는 가짜 활성 금지). */
  private unknownConfig = (i: Item) =>
    isConfigurationRoute(i.route) && !(i.route === 'apis' ? apiSeed(i, this.state.items) || i.candidate?.api : i.adapter || i.candidate?.adapter)
      ? '전체 설정·참조를 확인할 수 없어 변경할 수 없습니다. 목록을 다시 조회하세요.'
      : '';
  /** [수정]을 쓸 수 없는 이유(진행 중인 변경·보호 항목·설정 미확인). 빈 문자열이면 수정할 수 있다. */
  private editBlocked = (i: Item) => editBlockedReason(i) || this.unknownConfig(i);
  private stage = (i: Item, target: boolean, retire = false): boolean => {
    if (this.unknownConfig(i)) {
      this.fail('전체 설정·참조를 확인할 수 없어 변경할 수 없습니다.');
      return false;
    }
    if (
      i.protected ||
      i.candidate ||
      i.retired ||
      (!target && (retire || i.route !== 'adapters') && referenceCount(this.state.items, i)) ||
      (retire && (!this.state.observed || this.reasons(i).length))
    ) {
      this.fail('보호 설정이거나 사용하는 곳 또는 진행 중인 변경이 있습니다. 다시 확인하세요.');
      return false;
    }
    this.notice('저장했습니다. 운영 중인 설정은 아직 바뀌지 않았습니다.');
    // 상세에 끼워 넣은 '업무 조치' 줄에서 시작했으면 상세 전체(맨 위 '변경 중인 내용'·[수정] 가능 여부)를 다시 그리게 알린다.
    this.setState(
      s => ({items: {...s.items, [key(i.route, i.id)]: {...i, candidate: {target, stage: '저장', retire, changeReason:i.route==='adapters' && !retire ? this.statusReason.trim() : undefined}}}}),
      () => {
        if (this.props.embedded) this.props.onChanged?.();
      }
    );
    return true;
  };
  /** 저장된 후보를 승인 신청하거나(instant=false) 시스템 관리자가 즉시 승인한다(04 U54). */
  private submit = (i: Item, instant = false) => this.advance(key(i.route, i.id), instant);
  private advance = (k: string, instant: boolean) => {
    // 관리 메뉴의 즉시 반영은 적용 이력·목록 행 갱신을 상태 반영 뒤에 실행한다.
    let effects: (() => void) | undefined;
    this.setState(
      s => {
        const r = advanceCandidate(s, k, instant, this.props.user || '');
        if ('error' in r) return {...s, error: r.error, message: ''};
        effects = r.effects;
        return {...s, items: r.items, ...(r.history ? {history: r.history} : {}), message: r.message, error: ''};
      },
      () => {
        effects?.();
        effects = undefined;
      }
    );
  };
  /**
   * 즉시 승인 가능 여부(04 U54 · U102): 그 메뉴의 승인 권한이 있으면(관리자·운영자) 본인 변경도 바로 승인한다. 빈 문자열이면 가능.
   * 일반 사용자에게는 버튼을 보이지 않고 [저장 후 승인 신청]을 준다(쓸 수 없는 버튼을 늘어놓지 않음).
   */
  private instantDeny = (route: string) => reviewEvents.approvalFor?.(navOwner(route))?.instant === false
    ? '이 그룹은 즉시 승인을 사용할 수 없습니다.' : this.deny('approve', route);
  /** 그룹의 결재 설정이 없을 때만 메뉴 초기값을 사용한다. */
  private approvalRequired = (route: string) => reviewEvents.approvalFor?.(navOwner(route))?.required ?? approvalTarget(route);
  /** 지금 연 입력 화면에서 값을 고쳤는가. 모든 입력이 화면 상태를 함께 바꾸므로 따로 다시 그리지 않는다. */
  private edited = false;
  /** 이탈 확인과 저장 버튼이 같은 '고쳤는가' 값을 쓴다. */
  private guard = (dirty: boolean, saving: boolean) => {
    this.edited = dirty;
    this.props.onGuard(dirty, saving);
  };
  /** 결재 정책에 따른 단일 저장 동작. 수정 화면은 바꾼 값이 있어야 저장한다(모든 메뉴 공통, 04 U124). */
  private saveActions = (route: string, run: (mode: 'save' | 'request' | 'instant') => void, editing: boolean) => {
    const required = this.approvalRequired(route);
    const idle = editing && !this.edited;
    const idleWhy = idle ? '변경한 내용이 없습니다.' : undefined;
    // 결재 필수 설정은 저장만 하는 우회 경로를 열지 않는다.
    // 관리 메뉴는 [저장] 하나다: 누르면 바로 반영된다(승인·검증 단계 없음, 04 U102).
    if (!required)
      return (
        <button className="primary" disabled={idle} title={idleWhy || (this.can('sync',route) ? '저장 후 동기화를 요청합니다.' : '저장 후 적용 대기에 남습니다.')} onClick={() => run('request')}>
          저장
        </button>
      );
    const next: {mode: 'request' | 'instant'; label: string} | null = this.can('request',route) && !this.instantDeny(route)
        ? {mode: 'instant', label: '저장 후 즉시 승인'}
        : this.can('request', route)
          ? {mode: 'request', label: '저장 후 승인 신청'}
          : null;
    return (
      <>
        {next && (
          <button className="primary" disabled={idle} title={idleWhy || (next.mode === 'instant' ? '저장과 동시에 승인합니다. 이력에 즉시 승인으로 남습니다.' : undefined)} onClick={() => run(next.mode)}>
            {next.label}
          </button>
        )}
      </>
    );
  };
  /** 저장 버튼·확인창이 같은 이름을 쓴다. */
  private saveLabel = (route: string, mode: 'save' | 'request' | 'instant') =>
    mode === 'instant' ? '저장 후 즉시 승인' : mode === 'request' && this.approvalRequired(route) ? '저장 후 승인 신청' : '저장';
  /** 저장 직후 이어서 처리(같은 setState 순서로 실행되어 방금 저장한 후보를 본다). */
  private followUp = (k: string, mode: 'save' | 'request' | 'instant') => {
    if (mode !== 'save') this.advance(k, mode === 'instant');
  };
  /** 원인 설정과 함께 움직이는 재승인 거래 후보 키 목록. */
  private bundleOf = (i: Item, items = this.state.items) =>
    Object.entries(items)
      .filter(([, x]) => x.route === 'apis' && x.candidate?.reapprovalOf === i.id)
      .map(([k]) => k);
  private withdraw = (i: Item) => {
    const expected = i.candidate;
    if (expected?.stage !== '승인 대기') return;
    this.confirm(
      '신청 취소',
      `${i.id} 변경의 승인 신청을 취소합니다. 바꾼 내용은 남아 있어 고친 뒤 다시 신청할 수 있습니다.`,
      () => {
        const current = this.state.items[key(i.route, i.id)];
        if (current?.candidate !== expected) {
          this.fail('그 사이 변경 상태가 바뀌었습니다. 다시 조회하세요.');
          return;
        }
        const bundle = this.bundleOf(current);
        this.setState(s => {
          const items: Record<string, Item> = {...s.items, [key(current.route, current.id)]: {...current, candidate: {...expected, stage: '저장' as const, withdrawn: true, rejectedBy: undefined, rejectReason: undefined}}};
          // 자동으로 만든 영향 거래 재승인 후보는 신청 취소와 함께 제거한다.
          for (const k of bundle) items[k] = {...s.items[k], candidate: undefined};
          return {items};
        });
        this.notice('승인 신청을 취소했습니다.' + (bundle.length ? ` 함께 신청한 거래 ${bundle.length}건도 취소했습니다.` : ''));
      },
      '신청 취소'
    );
  };
  /**
   * 행위 권한이 없을 때의 이유(04 U52). 빈 문자열이면 허용.
   * 화면에서는 can()으로 버튼을 그릴지 정하고(권한이 없으면 숨김, 04 U88), deny()는 실행 직전 재확인·오류 문구에만 쓴다.
   */
  private deny = (a: PermAction, route: string = this.props.id) =>
    this.props.permissions ? this.props.permissions.why(route, a) : '';
  /** 행위 권한이 있는가. 없으면 그 버튼은 보이지 않는다(04 U88). */
  private can = (a: PermAction, route: string = this.props.id) => !this.deny(a, route);
  /** 승인 불가 이유: 승인 권한과 처리할 변경 확인. 화면은 승인 권한이 있을 때만 버튼을 그리고 상태 사유(approveBlocked)를 보인다. */
  private approveDeny = (i: Item) => this.deny('approve', i.route) || this.approveBlocked(i);
  /** 승인 권한은 있으나 지금 승인할 수 없는 이유(빈 후보). 빈 문자열이면 승인할 수 있다. */
  private approveBlocked = (i: Item) =>
    (i.candidate?.requestedBy === this.props.user && this.instantDeny(i.route)) ||
    // 바뀌는 값이 전혀 없는 수정 후보는 승인하지 않는다(무엇을 승인하는지 알 수 없음, 의견서 UI-13). 신청자가 다시 확인한다.
    (i.rev && i.candidate && !i.candidate.retire && i.candidate.target === i.enabled && i.candidate.changes && !i.candidate.changes.length
      ? '바뀌는 값이 없는 변경입니다. 신청자에게 변경 내용을 다시 확인하도록 반려하세요.'
      : '');
  private approve = (i: Item) => {
    if (i.candidate?.stage !== '승인 대기') return;
    const bundle = this.bundleOf(i).filter(k => this.state.items[k].candidate?.stage === '승인 대기');
    const s=this.state;
    const first=key(i.route,i.id);
    const ids=[...new Set([first,...bundle])];
    const items={...s.items};
    for (const id of ids) {
      const item=items[id], candidate=item.candidate!;
      items[id]={...item,candidate:{...candidate,stage:candidate.retire?'폐기 승인 완료':'승인 완료',approvedBy:this.props.user}};
    }
    if (!ids.every(id=>this.can('sync',items[id].route))) {
      this.setState({items});
      this.notice('승인했습니다. 동기화 권한자가 적용할 수 있습니다.');
      return;
    }
    if (!this.props.user) {this.notice('로그인 상태를 확인하세요.');return;}
    const done=applySystem({...s,items},ids,this.props.user);
    if ('error' in done) {
      this.setState({items});
      this.notice('승인했습니다. '+done.error);
      return;
    }
    this.setState({items:done.items,history:done.history},done.effects);
    this.notice(done.message);
  };
  /** 적용 후보 → 변경 구분(적용 이력·순차 가능 판정·영향 안내에 같은 값을 쓴다). */
  private applyChanges = (ids: readonly string[]) =>
    ids.map(k => {
      const i = this.state.items[k];
      const c = i.candidate!;
      const kind = c.retire ? '삭제' : !i.rev ? '신규 등록' : c.target !== i.enabled ? (c.target ? '사용 재개' : '사용 중지') : '수정';
      return {route: i.route, id: i.id, kind} as {route: string; id: string; kind: '신규 등록' | '수정' | '사용 중지' | '사용 재개' | '삭제'};
    });
  /** 현재 운영 설정 버전(마지막 적용 완료)과 이번 적용의 목표 버전. 서버 적용 이력과 같은 값을 쓴다. */
  private versions = () => {
    const history = reviewEvents.listRows?.('deployment-history') || [];
    return {current: latestAppliedVersion(history), target: Math.max(0, ...history.map(r => Number(r[1]) || 0)) + 1};
  };
  /**
   * 인스턴스별 적용 진행(검토 대역 모의). 전체 동시: 정상·점검 인스턴스가 함께 전환하고 Drain·적용 대기는 복귀 시 적재.
   * 순차: 순서대로 한 대씩 적용·확인하고, 장애 인스턴스에서 실패하면 그 뒤 인스턴스는 적용하지 않는다(이전 버전 유지).
   */
  private applyRun = (mode: ApplyMode, nodes: State['nodes']) => {
    let stopped = false;
    return nodes.map((n, i) => {
      const ok = n.state === '정상' || n.state === '점검';
      const base = {id: n.id, boot: n.boot, order: mode === 'ROLLING' ? i + 1 : undefined, durationMs: 1200 + i * 280};
      if (mode !== 'ROLLING') return {...base, applied: ok, reason: ok ? undefined : n.state === '장애' ? '적용 실패: 인스턴스 응답 없음' : undefined};
      if (stopped) return {...base, applied: false, stopped: true};
      if (ok) return {...base, applied: true};
      if (n.state === '장애') {
        stopped = true;
        return {...base, applied: false, reason: '적용 실패: 인스턴스 응답 없음 · 다음 인스턴스 적용 중단'};
      }
      return {...base, applied: false};
    });
  };
  /**
   * 적용 확인창 상세(의견서 P1): 적용 방식·버전·대상, 무엇이 어떻게 바뀌는지(변경 전 → 후), 수신 중단 가능성, 실패했을 때의 복구 기준.
   */
  private applyDetails(ids: readonly string[], changes: readonly ApplyChange[], mode: ApplyMode, facts: readonly (readonly [string, FieldValue])[]): React.ReactNode {
    const s = this.state,
      shown = ids.slice(0, 8);
    const stops = [
      ...changes.filter(c => c.kind === '삭제' || c.kind === '사용 중지').map(c => `${c.id}: ${c.kind} 후 새 요청을 거절합니다(처리 중인 거래는 끝까지 처리).`),
      ...ids
        .filter(
          k =>
            s.items[k].route === 'adapters' &&
            // 수신이 끊길 수 있는 것은 TCP Server Bind 포트뿐이다(HTTP Server는 업무 Connector를 함께 써서 유지, 04 U87 BE-05).
            (s.items[k].candidate?.adapter || s.items[k].adapter)?.protocol === 'TCP' &&
            (s.items[k].candidate?.changes || []).some(([f]) => /수신|포트|연결 주소/.test(f))
        )
        .map(k => `${s.items[k].id}: TCP 수신 포트가 바뀌어 새 연결이 잠시 거절될 수 있습니다.`)
    ];
    return (
      <div className="apply-confirm">
        <DetailFields
          fields={[
            ...facts,
            ['수신 중단', stops.length ? stops.join(' ') : '없음 · 새 거래부터 바뀐 설정을 씁니다.'],
            [
              '실패하면',
              mode === 'ALL'
                ? '어느 인스턴스도 바꾸지 않고 지금 설정으로 계속 처리합니다.'
                : '다음 인스턴스 적용을 멈춥니다. [적용 이력]에서 다시 적용하거나 롤백합니다.'
            ]
          ]}
        />
        <DetailTable
          label="적용할 변경"
          columns={['설정 ID', '변경 구분', '변경 내용']}
          rows={shown.map(k => [s.items[k].id, changes.find(x => x.id === s.items[k].id)?.kind || '수정', changeText(s.items[k], 3)])}
        />
        {ids.length > shown.length && <p className="section-note">외 {ids.length - shown.length}건은 [적용 대기] 목록에서 확인합니다.</p>}
      </div>
    );
  }
  private sync = () => {
    const {ids, excluded, error} = this.scopePreview(),
      s = this.state;
    if (error) {
      this.fail(error);
      return;
    }
    if (!ids.length || ids.some(id => !candidatesReady(s.items[id]?.candidate))) {
      this.fail('적용할 변경을 고르세요. 승인되지 않은 변경은 함께 적용할 수 없습니다.');
      return;
    }
    if (!s.observed) {
      this.fail('대상 인스턴스를 확인하지 못했습니다. 잠시 후 다시 시도하세요.');
      return;
    }
    if (
      ids.some(
        id =>
          s.items[id].candidate?.stage.includes('시스템') &&
          this.approvalRequired(s.items[id].route)
      )
    ) {
      this.fail('승인 대상 변경이 시스템 승인으로 기록되어 있습니다. 다시 승인을 받으세요.');
      return;
    }
    // 검토용 immutable 모델에서 확인 전 준비 검증. 확인은 동일 대상/세대/노드/정책에만 유효하다.
    let impacts: string[];
    try {
      requireLegacyClosure(s.items, ids);
      const projected = applyItems(s.items, ids, s.nodes, this.virtualContext());
      impacts = affectedApis(s.items, projected, ids).map(k => projected[k].id);
    } catch (e) {
      this.fail(String(e));
      return;
    }
    // 04 U86: 순차 적용은 버전이 섞여도 되는 변경에만 허용한다(서버도 같은 판정으로 다시 거절).
    const mode: ApplyMode = s.applyMode || 'ALL';
    const changes = this.applyChanges(ids);
    const blockers = mode === 'ROLLING' ? rollingBlockers(changes) : [];
    if (blockers.length) {
      this.fail('순차 적용을 할 수 없는 변경이 있습니다. 전체 동시 적용을 쓰세요. ' + blockers.join(' '));
      return;
    }
    const versions = this.versions();
    const plan = JSON.stringify([ids, s.items, s.nodes, s.env, s.modes, s.observed, s.scope, mode]);
    const some = (list: readonly string[]) => list.slice(0, 4).join(', ') + (list.length > 4 ? ` 외 ${list.length - 4}건` : '');
    const facts: [string, FieldValue][] = [
      ['적용 방식', mode === 'ROLLING' ? '순차 적용 (한 대씩 확인하고 다음으로)' : '전체 동시 적용 (모두 준비되면 한 번에 전환)'],
      ['적용 범위', s.scope === 'ALL' ? '시스템 전체' : s.scope === 'DOMAIN' ? '메뉴 전체' : '선택한 항목'],
      ['운영 설정 버전', `${versions.current} → ${versions.target}`],
      ['대상 인스턴스', `${s.nodes.length}대 (${some(s.nodes.map(n => n.id))}) · ${s.env} 환경`],
      ['영향 거래', impacts.length ? `${impacts.length}건 (${some(impacts)})` : '없음'],
      ...(excluded.length ? ([['함께 적용하지 않는 변경', `${excluded.length}건 (${some(excluded.map(k => s.items[k].id))}) · 아직 승인되지 않음`]] as [string, FieldValue][]) : [])
    ];
    this.confirm(
      '설정 적용 확인',
      `변경 ${ids.length}건을 운영에 적용합니다.`,
      () => {
        const now = this.state;
        if (
          plan !==
          JSON.stringify([
            this.selectedIds(),
            now.items,
            now.nodes,
            now.env,
            now.modes,
            now.observed,
            now.scope,
            now.applyMode || 'ALL'
          ])
        ) {
          this.fail('확인하는 동안 대상·설정·인스턴스가 바뀌었습니다. 다시 확인하세요.');
          return;
        }
        try {
          requireLegacyClosure(now.items, ids);
          const next = applyItems(now.items, ids, now.nodes, this.virtualContext());
          // 적용 결과를 설정 적용 이력(새 적용 ID)·인스턴스 설정 버전에 남겨 운영자가 언제·어떻게 적용됐는지 확인하게 한다.
          const at = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
          const deployment = reviewEvents.deployed?.({
            scope: now.scope === 'ALL' ? '시스템 전체' : now.scope === 'DOMAIN' ? '메뉴 단위' : '선택 항목',
            changes: ids.map(k => {
              const c = now.items[k].candidate!;
              return {
                route: next[k].route,
                id: next[k].id,
                kind: c.retire ? '삭제' : !now.items[k].rev ? '신규 등록' : c.target !== now.items[k].enabled ? (c.target ? '사용 재개' : '사용 중지') : '수정'
              };
            }),
            nodes: this.applyRun(mode, now.nodes),
            mode
          });
          this.update({
            items: next,
            lastDeployment: deployment || undefined,
            history: [
              ...now.history,
              ...ids.map(k => ({
                target: next[k].id,
                decision: decisionText(now.items[k].candidate!),
                revision: next[k].rev,
                result: syncState(next[k], now.nodes),
                at,
                deployment
              }))
            ],
            sel: [],
            message:
              (now.nodes.length === 0
                ? '저장했습니다. 대상 인스턴스가 없어 연결되면 적용됩니다.'
                : ids.every(k => syncState(next[k], now.nodes) === '적용 완료')
                  ? `적용했습니다. 적용 ID ${deployment || ''}`
                  : `일부 인스턴스에 적용하지 못했습니다. [적용 이력]에서 적용 ID ${deployment || ''}를 확인하세요.`) +
              (excluded.length ? ` 승인되지 않은 변경 ${excluded.length}건은 그대로 두었습니다.` : ''),
            error: ''
          });
          // 적용된 값으로 각 메뉴의 목록 행을 바꾼다(삭제는 목록에서 뺀다). 스케줄 등 다른 메뉴도 적용된 거래의 SRC·통신 설정을 본다.
          for (const k of ids) {
            const item = next[k];
            for (const f of reviewEvents.applied) f(item.route, item.id, item.enabled && !item.retired, this.appliedRow(item, next), item.retired);
          }
          this.props.onChanged?.(ids.length === 1 && next[ids[0]].retired ? `${next[ids[0]].id}을(를) 삭제했습니다.` : undefined);
        } catch (e) {
          this.fail(String(e));
        }
      },
      '적용',
      this.applyDetails(ids, changes, mode, facts)
    );
  };
  /** 적용된 설정의 목록 행. 거래는 화면 열 순서로, 정책은 정책별 목록 요약으로 만들고 그 밖의 메뉴는 저장소가 보관한 새 값을 쓴다. */
  private appliedRow = (item: Item, items: Record<string, Item>): readonly string[] | undefined => {
    if (isPolicy(item.route)) return item.policy && policyRow(item.route, item.policy);
    if (item.route !== 'apis') return undefined;
    const fields = projectConfiguration(item, 'apis', this.state.nodes, this.state.observed, items).activeFields;
    // TGT 칸은 'TGT참조 경로'다. 경로가 없는 TCP·메시징 대상에는 도착지 설명을 붙이지 않는다(다른 메뉴가 참조로 읽는다).
    return [item.id, item.name, fields[1], fields[3]?.startsWith('/') ? `${fields[2]} ${fields[3]}` : fields[2], fields[0], fields[4]];
  };
  private capacityView = (f: AdapterForm) => {
    const s = this.state,
      options = Object.values(s.items)
        .filter(i => i.route === 'traffic-control' && i.enabled && !i.retired && i.rev > 0)
        .flatMap(i =>
          i.policy
            ? [{id: i.id, local: Number(i.policy.fields.local), global: Number(i.policy.fields.global)}]
            : policyOptions.filter(x => x.id === i.id)
        ),
      p = options.find(x => x.id === f.policy) || {id: f.policy, local: 0, global: 0};
    const limit = f.inherit ? 80 : Number(f.limit);
    const c = capacity(s.nodes, p.local, p.global);
    // 메시징 소비 자원은 사용 중인 Consumer 설정들의 합(설정별 독립 자원, 04 U79).
    const consumers = f.protocol === 'KAFKA' || f.protocol === 'RABBITMQ' ? f.channels.filter(x => x.enabled && x.fn === 'CONSUMER') : [];
    const consumerSlots = consumers.reduce((n, x) => n + (valid(x.messaging.workers) ? Number(x.messaging.workers) : 0), 0);
    const plan = valid(s.planned) && Number(s.planned) <= 20 ? Number(s.planned) : 0;
    const goal = valid(s.goal) ? Number(s.goal) : 0;
    const planned = (n: number) => Math.min(Math.max(0, n) * p.local, p.global);
    return (
      <FormSection title="연결 및 처리 한도" caption="통신 설정마다 따로 적용하는 인스턴스 한 대 기준 값입니다.">
        <label>
          연결 상한
          <select aria-label="연결 한도 방식" value={f.inherit ? 'inherit' : 'direct'} onChange={e => this.formChange({inherit: e.target.value === 'inherit'})}>
            <option value="inherit">환경 기본값 상속 (80개)</option>
            <option value="direct">직접 설정</option>
          </select>
        </label>
        {!f.inherit && (
          <label>
            연결 상한 (개)
            <input aria-label="연결 상한" aria-required="true" type="number" min="1" max="1000000" value={f.limit} onChange={e => this.formChange({limit: e.target.value})} />
          </label>
        )}
        <label>
          호출량 정책
          <select aria-label="호출량 정책" aria-required="true" value={f.policy} onChange={e => this.formChange({policy: e.target.value})}>
            {!options.some(x => x.id === f.policy) && <option value={f.policy}>{f.policy} (쓸 수 없는 정책)</option>}
            {options.map(x => (
              <option key={x.id}>{x.id}</option>
            ))}
          </select>
          <span className="id-hint">{p.local ? `한 대 ${p.local}건 · 전체 ${p.global}건까지 동시에 처리합니다.` : '쓸 수 있는 정책을 고르세요.'}</span>
        </label>
        <label>
          자동 장애 통제
          <select aria-label="자동 장애 통제" value={f.autoProtection} onChange={e => this.formChange({autoProtection: e.target.value as AdapterForm['autoProtection']})}>
            <CodeOptions group="PROTECT_MODE" />
          </select>
          {f.autoProtection === 'AUTO' && <span className="field-error">승인된 임계값·복구 조건이 없어 지금은 적용할 수 없습니다.</span>}
        </label>
        <FormField name="전체 동시 처리">{p.local ? `정상 ${c.normal}건 · 1대 장애 시 ${c.worst}건` : '호출량 정책을 고르면 계산합니다.'}</FormField>
        <FormField name="연결 합계">{Number.isInteger(limit) && limit > 0 ? `${s.nodes.length * limit}개 (인스턴스 ${s.nodes.length}대 × ${limit}개)` : '연결 상한을 입력하면 계산합니다.'}</FormField>
        {consumerSlots > 0 && <FormField name="Consumer 합계">{`${s.nodes.length * consumerSlots}개 (인스턴스 ${s.nodes.length}대 × ${consumerSlots}개)`}</FormField>}
        <details className="wide form-fold">
          <summary>장애·증설 가정 및 목표 검토</summary>
          <div className="form-grid">
            <label>
              예정 서버 수 (대)
              <input type="number" min="1" max="20" value={s.planned} onChange={e => this.update({planned: e.target.value})} />
            </label>
            <label>
              목표 동시 처리 (건)
              <input type="number" min="1" value={s.goal} onChange={e => this.update({goal: e.target.value})} />
            </label>
            <FormField name="예상 결과" wide>
              {plan && goal && p.local
                ? `정상 ${planned(plan)}건 · 1대 장애 시 ${planned(plan - 1)}건 · 목표 ${planned(plan - 1) >= goal ? '충족' : '부족'} (저장하지 않는 검토용 계산입니다.)`
                : '예정 서버 수(1~20대)와 목표를 입력하면 계산합니다.'}
            </FormField>
          </div>
        </details>
      </FormSection>
    );
  };
  /** 등록·수정 화면 틀(Adapter·거래 공통): 제목 | 취소, 본문, 아래 [취소] … [저장]·[저장 후 …]. 저장 오류는 버튼 바로 위에 보인다. */
  private formFrame = (title: string, close: () => void, save: React.ReactNode, note: string, body: React.ReactNode) => {
    const cancel = (
      <button
        onClick={() =>
          this.props.requestLeave(() => {
            close();
            this.guard(false, false);
          })
        }
      >
        취소
      </button>
    );
    return (
      <RecordFrame
        title={title}
        label={title}
        footer={
          <>
            {cancel}
            <div className="grow" />
            {save}
          </>
        }
      >
        <RequiredNote text={note} />
        {body}
        {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
      </RecordFrame>
    );
  };
  /** 저장 확인창(모든 입력 화면 공통): 대상과 반영 시점, 이미 받은 승인이 취소되는지를 알린다. */
  /**
   * 저장 확인창. 승인 대상 메뉴는 '운영 반영은 승인·적용 후'를, 관리 메뉴는 저장이 곧 반영이므로(04 U102)
   * 예전 [적용] 확인창의 영향 정보(반영 범위·수신 중단·실패 시 처리)를 여기서 보인다.
   * stops: 이번 저장으로 수신이 잠시 끊길 수 있는 사유(예: TCP 수신 포트 변경). 없으면 '없음'.
   */
  private confirmSave = (route: string, id: string, name: string, title: string, mode: 'save' | 'request' | 'instant', run: () => void, extra = '', stops: readonly string[] = []) => {
    const c = this.state.items[key(route, id)]?.candidate;
    const direct = !this.approvalRequired(route);
    const nodes = this.state.nodes.filter(n => n.state !== '장애').length;
    this.confirm(
      `${title} 확인`,
      `${id} · ${name}을(를) 저장합니다.${extra ? ' ' + extra : ''}${c && c.stage !== '저장' ? ' 진행 중인 승인은 취소되고 처음부터 다시 받습니다.' : ''}${direct ? ' 저장 후 권한에 따라 적용을 요청하거나 적용 대기로 남깁니다.' : ' 운영 반영은 승인·적용 후입니다.'}`,
      run,
      this.saveLabel(route, mode),
      direct ? (
        <div className="apply-confirm">
          <DetailFields
            fields={[
              ['반영 범위', `모든 인스턴스 ${nodes}대 · 재시작 없음`],
              ['수신 중단', stops.length ? stops.join(' ') : '없음 · 새 거래부터 바뀐 설정을 씁니다.'],
              ['실패하면', '어느 인스턴스도 바꾸지 않고 지금 설정으로 계속 처리합니다. 결과는 [설정 적용 관리 › 적용 이력]에 남습니다.']
            ]}
          />
        </div>
      ) : undefined
    );
  };
  private formChange = (patch: Partial<AdapterForm>) => {
    if (this.state.form) {
      this.update({form: {...this.state.form, ...patch}, error: ''});
      this.guard(true, false);
    }
  };
  private openForm = (i?: Item, copy = false) => {
    if (i?.adapter && !isAdapterProtocol(i.adapter.protocol)) {
      this.fail('업무 프로토콜을 확인할 수 없습니다.');
      return;
    }
    if (i && !copy && this.editBlocked(i)) {
      this.fail(this.editBlocked(i));
      return;
    }
    // 진행 중인 변경이 있으면 그 내용부터 이어서 고친다. 복사등록은 운영 중인 값을 복사한다(아직 적용 전인 항목은 저장해 둔 값).
    const old = i ? (copy ? i.adapter || i.candidate?.adapter : i.candidate?.adapter || adapterSeed(i)) : undefined;
    if (i && !old) {
      this.fail('전체 연결 설정을 조회할 수 없어 수정·복사등록할 수 없습니다.');
      return;
    }
    this.update({
      error: '',
      message: '',
      form: {
        autoProtection: copy ? 'INHERIT' : old?.autoProtection || 'INHERIT',
        protocol: old?.protocol || 'HTTP',
        id: copy ? '' : i?.id || '',
        name: (copy ? undefined : i?.candidate?.name) || i?.name || '',
        description: old?.description || '',
        // 복사 등록은 설정 구조만 복사하고 내부 키는 새로 만든다(원본 설정과 참조가 섞이지 않게). 비밀 참조는 비운다.
        channels: orderChannels(old?.channels || []).map(c => (copy ? {...toDraft(c, true), key: 'ch-' + Math.random().toString(36).slice(2, 10)} : toDraft(c))),
        issued: copy || !old ? undefined : issuedSeq(old.channels, old.issued),
        inherit: old?.inherit ?? true,
        limit: old?.limit || '80',
        policy: old?.policy || 'TRF-COM-001',
        level: old?.level || '상속',
        mode: copy ? '복사등록' : i ? '수정' : '등록'
      }
    });
    // 양식을 연 것만으로는 변경이 아니다: 이탈 확인은 실제 입력(formChange·onChange)부터 건다.
    this.guard(false, false);
  };
  private saveForm = (mode: 'save' | 'request' | 'instant' = 'save') => {
    const f = this.state.form!;
    if (!f.id.trim() || f.id.length > 64 || /\s|[\x00-\x1f\x7f]/.test(f.id) || !f.name.trim() || (!f.inherit && !valid(f.limit))) {
      this.fail('Adapter ID·이름과 연결 상한을 확인하세요.');
      return;
    }
    if (f.mode !== '수정' && !adapterTypeCode(f.protocol)) {
      this.fail(`${f.protocol} 프로토콜은 지원 범위가 아니라 Adapter ID를 발급하지 않습니다.`);
      return;
    }
    if (f.mode !== '수정' && idError(this.props.id, f.id)) {
      this.fail(idError(this.props.id, f.id));
      return;
    }
    if (!['INHERIT', 'MONITOR', 'AUTO'].includes(f.autoProtection)) {
      this.fail('자동 통제 정책을 확인하세요.');
      return;
    }
    const channels = f.channels.map(c => fromDraft(f.protocol, c));
    // 사용(활성화) 대상이면 사용 중인 유효 설정이 1개 이상 있어야 한다. 관리 메뉴의 [저장]은 곧 활성화다(04 U102).
    const target = this.state.items[key(this.props.id, f.id.trim())];
    const activating = target ? target.enabled : mode !== 'save';
    const msgError =
      validateChannels(f.protocol, channels, activating) || bindConflictWith(this.state.items, {id: f.id.trim(), protocol: f.protocol, channels});
    if (msgError) {
      this.fail(msgError);
      return;
    }
    const data: AdapterConfig = {
      autoProtection: f.autoProtection,
      protocol: f.protocol,
      id: f.id.trim(),
      name: f.name.trim(),
      description: f.description.trim(),
      channels,
      // 지운 설정의 번호도 다시 쓰지 않도록 발급 최대값을 함께 보관한다.
      issued: issuedSeq(channels, f.issued),
      inherit: f.inherit,
      limit: f.limit,
      policy: f.policy,
      level: f.level,
      mode: f.mode
    };
    const policy = this.state.items[key('traffic-control', f.policy)];
    if (!policy || !policy.enabled || policy.retired || !policy.rev) {
      this.fail('현재 사용 가능한 호출량 정책을 선택하세요.');
      return;
    }
    const k = key(this.props.id, f.id.trim()),
      i = this.state.items[k];
    if (i?.retired || (f.mode !== '수정' && idTaken(f.id, Object.values(this.state.items).filter(x => x.route === this.props.id).map(x => x.id)))) {
      this.fail('동일 ID가 존재합니다.');
      return;
    }
    if (i && this.editBlocked(i)) {
      this.fail(this.editBlocked(i));
      return;
    }
    const next: Item = i
      ? {...i, name: i.rev ? i.name : f.name.trim(), candidate: {target: i.rev ? i.enabled : true, stage: '저장', name: f.name.trim(), adapter: data}}
      : {
          route: this.props.id,
          id: f.id.trim(),
          name: f.name.trim(),
          enabled: false,
          rev: 0,
          hold: 0,
          protected: false,
          retired: false,
          candidate: {target: true, stage: '저장', adapter: data},
          acks: {}
        };
    // 통신 설정 수를 확인창에 보인다. Adapter 관리는 관리 메뉴라 저장이 곧 반영이므로 0개는 위 검증에서 이미 거절된다(04 U102).
    const count = `통신 설정 ${channels.length}개`;
    // 수신이 끊길 수 있는 것은 TCP Server 수신 포트 변경뿐이다(HTTP Server는 업무 Connector를 함께 써서 유지, 04 U87 BE-05).
    const oldIn = new Map((i?.adapter?.channels || []).filter(c => isInbound(c)).map(c => [c.key, c.endpoint]));
    const stops =
      f.protocol === 'TCP' && channels.some(c => isInbound(c) && oldIn.has(c.key) && oldIn.get(c.key) !== c.endpoint)
        ? [`${f.id.trim()}: TCP 수신 포트가 바뀌어 새 연결이 잠시 거절될 수 있습니다.`]
        : [];
    this.confirmSave(this.props.id, f.id.trim(), f.name.trim(), `Adapter ${f.mode}`, mode, () => {
      this.setState(s => ({
        items: {...dropBundle(s.items, f.id.trim()), [k]: next},
        form: null,
        focus: k,
        message: '저장했습니다. 운영 중인 설정은 아직 바뀌지 않았습니다.',
        error: ''
      }));
      this.followUp(k, mode);
      this.guard(false, false);
    }, count, stops);
  };
  private adapterForm = () => {
    const f = this.state.form!;
    const current = this.state.items[key(this.props.id, f.id.trim())];
    return this.formFrame(
      `Adapter ${f.mode}${f.mode === '수정' ? ` · ${f.id}` : ''}`,
      () => this.update({form: null, error: '', message: ''}),
      this.saveActions(this.props.id, m => this.saveForm(m), f.mode === '수정'),
      editNote(current, f.mode === '복사등록', 'adapters'),
      <>
        <FormSection title="기본 정보" note={f.mode === '수정' ? undefined : '프로토콜을 바꾸면 통신 설정을 다시 입력합니다.'}>
          <IdField
            screen={this.props.id}
            label="Adapter ID"
            typeCode={adapterTypeCode(f.protocol)}
            value={f.id}
            disabled={f.mode === '수정'}
            existing={Object.values(this.state.items)
              .filter(x => x.route === this.props.id)
              .map(x => x.id)}
            showError={!!this.state.error}
            onChange={v => this.formChange({id: v})}
          />
          <label>
            Adapter 이름
            <input aria-label="Adapter 이름" aria-required="true" value={f.name} onChange={e => this.formChange({name: e.target.value})} />
          </label>
          <label>
            프로토콜
            <select
              aria-label="프로토콜"
              aria-required={f.mode !== '수정'}
              value={f.protocol}
              disabled={f.mode === '수정'}
              title={f.mode === '수정' ? '등록 후에는 프로토콜을 바꿀 수 없습니다. 새 Adapter로 등록하세요.' : undefined}
              onChange={e => this.formChange({protocol: e.target.value as AdapterProtocol, channels: []})}
            >
              <CodeOptions group="ADAPTER_PROTOCOL" />
            </select>
          </label>
          <label>
            로그 레벨
            <select aria-label="어댑터 로그 레벨" title={`파일 ${f.id || 'Adapter ID'}_yyyyMMdd.log에 기록할 수준입니다.`} value={f.level} onChange={e => this.formChange({level: e.target.value})}>
              <option value="상속">환경 기본값 상속 (INFO)</option>
              <CodeOptions group="LOG_LEVEL" only={['DEBUG', 'INFO', 'WARN', 'ERROR']} />
            </select>
          </label>
          <label className="wide">
            설명
            <input aria-label="Adapter 설명" maxLength={200} value={f.description} placeholder="연계 대상·용도 (선택)" onChange={e => this.formChange({description: e.target.value})} />
          </label>
        </FormSection>
        <AdapterChannelEditor
          adapterId={f.id.trim()}
          protocol={f.protocol}
          channels={f.channels}
          issued={f.issued}
          onIssued={issued => this.formChange({issued: issuedSeq([], {in: Math.max(issued.in, f.issued?.in || 0), out: Math.max(issued.out, f.issued?.out || 0)})})}
          onChange={channels => this.formChange({channels})}
          usersOf={k => (current ? channelUsers(this.state.items, current.id, k) : [])}
          canTest={this.can('edit', 'adapters')}
          certificates={(fixtures['keys-certificates'] || []).filter(r => r[0].startsWith('CRT-')).map(r => r[0])}
          // 용도별 인증서(키·인증서 관리의 '용도' 열). 실제 제품은 서버가 용도·유효 상태로 거른 목록을 준다.
          certificatesFor={use => {
            const kinds = {server: ['TLS 서버'], client: ['TLS Client'], callerCa: ['호출자 신뢰 CA'], targetCa: ['대상 신뢰 CA']}[use];
            return (fixtures['keys-certificates'] || []).filter(r => kinds.includes(r[2])).map(r => r[0]);
          }}
          sendSecrets={(fixtures['keys-certificates'] || []).filter(r => r[2] === '송신 인증 비밀').map(r => r[0])}
          brokerCredentials={(fixtures['keys-certificates'] || []).filter(r => r[2] === '브로커 접속 계정').map(r => r[0])}
          extractions={(fixtures['value-extraction'] || []).map(r => r[0])}
          credentials={(fixtures['keys-certificates'] || [])
            .filter(r => (f.protocol === 'JDBC' ? r[2] === 'DB 접속 계정' : ['SSH 키', '파일 서버 계정'].includes(r[2])))
            .map(r => r[0])}
          drivers={dbKind => (fixtures['jdbc-drivers'] || []).filter(r => r[2] === dbKind).map(r => r[0])}
          showError={!!this.state.error}
        />
        {this.capacityView(f)}
      </>
    );
  };
  private virtualAuthority = (): VirtualAuthority => {
    const s = this.state,
      m = runtimeMode(s.env);
    const observed = s.observed && s.nodes.length > 0;
    const matched =
      observed && !!m && s.nodes.every(n => n.registeredMode === m && n.runtimeMode === m && n.modeTrusted === true);
    return {
      registered: m,
      runtime: matched ? m : undefined,
      trusted: matched,
      groupAllowed: m !== 'PROD' && s.virtualGroup === true,
      allNodesMatch: matched && s.nodes.every(n => n.state === '정상'),
      generationValid:
        observed &&
        s.nodes.every(n => n.state === '정상' && s.virtualGroupAcks?.[n.id] === ack(n, s.virtualGroupRevision || 0))
    };
  };
  // Offline fixtures only. Production grants must be obtained from the authenticated Client authority.
  private virtualClients = (): string[] =>
    this.state.env === '운영' ? [] : (reviewEvents.listRows?.('clients') || [])
      .filter(row => row[5] === '사용' && row[6] !== '차단' && virtualClientAllowed(row)).map(row => row[0]);
  private virtualContext = () => ({authority: this.virtualAuthority(), clients: this.virtualClients()});
  private groupVirtualView = () => {
    const s = this.state,
      a = this.virtualAuthority(),
      mode = a.registered,
      blocked = mode === 'PROD' || !a.trusted || !a.allNodesMatch || !a.generationValid;
    // 04 U102: 인스턴스 관리는 관리 메뉴다. 확인 한 번으로 바로 서버군에 반영한다(저장·검증·승인·적용 단계 없음).
    const unmet = '실행 모드와 인스턴스 적용 상태를 확인하세요.';
    const allowWhy = mode === 'PROD' ? '운영 서버에서는 허용할 수 없습니다.' : a.groupAllowed ? '이미 허용되어 있습니다.' : blocked ? unmet : '';
    const denyWhy = mode === 'PROD' ? '운영 서버는 항상 차단되어 있습니다.' : !s.virtualGroup ? '이미 차단되어 있습니다.' : '';
    /** 확인하는 동안 인스턴스나 실행 모드가 바뀌면 적용하지 않는다. */
    const snapshot = (x: State) => JSON.stringify([x.env, x.nodes, x.observed, x.virtualGroup]);
    const apply = (target: boolean) => {
      const before = snapshot(s);
      this.confirm(
        target ? '가상 응답 허용' : '가상 응답 차단',
        target
          ? `게이트웨이 ${s.nodes.length}대에서 가상 응답을 허용합니다. 누르면 모든 인스턴스에 바로 반영됩니다.`
          : `게이트웨이 ${s.nodes.length}대에서 가상 응답을 차단합니다. 가상 응답을 쓰던 거래는 실제 TGT로 바뀌지 않고 거절됩니다.`,
        () => {
          const n = this.state,
            auth = this.virtualAuthority();
          // 허용은 확인 직전에 한 번 더 판정한다: 운영 모드·미신뢰·인스턴스 불일치면 켜지 않는다(안전 우선).
          if (before !== snapshot(n) || (target && (!auth.trusted || !auth.allNodesMatch || !auth.generationValid || auth.runtime === 'PROD')))
            return this.fail('확인하는 동안 실행 모드 또는 적용 상태가 바뀌었습니다. 다시 확인하세요.');
          const rev = (n.virtualGroupRevision || 0) + 1;
          reviewEvents.virtualNodes?.(target, n.nodes.filter(x => x.state === '정상').map(x => x.id));
          this.update({
            virtualGroup: target,
            virtualGroupRevision: rev,
            virtualGroupAcks: Object.fromEntries(n.nodes.filter(x => x.state === '정상').map(x => [x.id, ack(x, rev)])),
            message: `가상 응답을 ${target ? '허용' : '차단'}했습니다. 모든 인스턴스에 바로 반영했습니다.`,
            error: ''
          });
        },
        target ? '허용' : '차단'
      );
    };
    return (
      <Section title="가상 응답 허용" caption="서버군 전체에 적용합니다. 운영 서버에서는 켤 수 없습니다.">
        <DetailFields
          fields={[
            ['실행 모드', mode === a.runtime ? mode || '미확인' : `등록 ${mode || '미확인'} · 실행 ${a.runtime || '미확인'}`],
            ['현재 상태', {status: a.groupAllowed && !blocked ? '허용' : '차단', tone: a.groupAllowed && !blocked ? 'good' : undefined}],
          ]}
        />
        {this.can('operate', 'instances') && (
          <ActionTable>
            <ActionRow name="허용 변경" blocked={[['가상 응답 허용', allowWhy], ['가상 응답 차단', denyWhy]]}>
              <button disabled={!!allowWhy} title={allowWhy || undefined} onClick={() => apply(true)}>
                가상 응답 허용
              </button>
              <button disabled={!!denyWhy} title={denyWhy || undefined} onClick={() => apply(false)}>
                가상 응답 차단
              </button>
            </ActionRow>
          </ActionTable>
        )}
      </Section>
    );
  };
  /**
   * 거래 SRC/TGT 선택지(04 U79): 사용 중인 실시간 프로토콜 Adapter의 사용 중인 통신 설정 중 방향이 맞는 것만.
   * SRC=수신 계열(Server·Consumer), TGT=송신 계열(Client·Producer). 같은 Adapter가 양쪽에 모두 나올 수 있다.
   */
  private apiOptions = (direction: 'IN' | 'OUT'): RouteOption[] =>
    Object.values(this.state.items)
      .filter(i => i.route === 'adapters' && i.enabled && !i.retired && i.rev > 0 && isProtocol(adapterFamily(i)))
      .flatMap(i =>
        (i.adapter?.channels || [])
          .filter(c => c.enabled && isInbound(c) === (direction === 'IN'))
          .map(c => ({
            id: i.id,
            name: i.name,
            channel: c.key,
            channelName: c.name,
            fnLabel: functionLabel(c.fn),
            protocol: adapterFamily(i) as Protocol,
            destination: c.messaging?.destination,
            routingKey: c.messaging?.routingKey,
            ackHex: c.tcp?.ackHex
          }))
      );
  private asyncOptions = () =>
    Object.values(this.state.items)
      .filter(
        i =>
          i.route === 'communication-policies' &&
          i.enabled &&
          !i.retired &&
          i.rev > 0 &&
          fixtures['communication-policies']?.some(r => r[0] === i.id && r[2] === '비동기')
      )
      .map(i => ({id: i.id, name: i.name}));
  /** 처리 단계 거래 기능 모듈(JOB)이 켜져 있고 조회 권한이 있는가. */
  private batchOn = () =>
    menuEnabled('jobs', effectiveModules(reviewModules())) && (!this.props.permissions || this.props.permissions.can('jobs', 'view'));
  /** 처리 단계 거래 등록을 쓸 수 없는 이유(권한). */
  private batchDenied = () =>
    this.props.permissions && !this.props.permissions.can('jobs', 'edit') ? this.props.permissions.why('jobs', 'edit') : '';
  /** 처리 단계 SRC 후보(04 U89): 배치 기능 모듈이 켜져 있고 처리 단계 거래 등록 권한이 있을 때만. */
  private processOptions = (): {ref: string; label: string}[] => {
    if (!this.batchOn() || this.batchDenied()) return [];
    const l = {'adapter-channels': reviewEvents.listRows?.('adapter-channels') ?? []} as Lists;
    return processSources(l, this.context).map(ref => {
      const row = l['adapter-channels'].find(x => x[0] === ref)!;
      return {ref, label: `${ref} · ${row[6]}${row[5] === '송신' && row[6] === 'TCP' ? ' Polling' : ''}`};
    });
  };
  private openApi = (i?: Item, copy = false) => {
    if (i && !copy && this.editBlocked(i)) {
      this.fail(this.editBlocked(i));
      return;
    }
    const now = apiSeed(i, this.state.items);
    const d = copy ? now || i?.candidate?.api : i?.candidate?.api || now;
    if (i && !d) {
      this.fail('전체 거래 경로를 확인할 수 없어 수정·복사등록할 수 없습니다. 목록을 다시 조회하세요.');
      return;
    }
    this.update({
      apiEdit: d
        ? {
            ...d,
            id: copy ? '' : d.id,
            name: copy ? d.name + ' (복사)' : d.name,
            description: copy ? '' : d.description,
            virtualResponse: copy ? undefined : d.virtualResponse,
            security: d.security,
            mode: copy ? '복사등록' : '수정'
          }
        : {
            id: '',
            name: '',
            transferType: 'GENERAL',
            processingMode: 'SYNC',
            asyncPolicyRef: '',
            sourceId: '',
            targetId: '',
            method: 'POST',
            sourcePath: '',
            targetPath: '',
            principalRef: '',
            description: '',
            mode: '등록'
          },
      message: '',
      error: ''
    });
    // 양식을 연 것만으로는 변경이 아니다: 이탈 확인은 실제 입력(formChange·onChange)부터 건다.
    this.guard(false, false);
  };
  private saveApi = (mode: 'save' | 'request' | 'instant' = 'save') => {
    const d = this.state.apiEdit;
    if (!d) return;
    const srcA = this.apiOptions('IN').find(x => x.id === d.sourceId),
      tgtA = this.apiOptions('OUT').find(x => x.id === d.targetId);
    if (!srcA || !tgtA) {
      this.fail('사용 중인 SRC·TGT Adapter를 선택하세요.');
      return;
    }
    // 통신 설정 명시 선택·방향·자기 호출 검증(첫 설정 자동 사용 없음).
    const pair = channelPairError(this.state.items, d.sourceId, d.sourceChannel, d.targetId, d.targetChannel);
    if (pair) {
      this.fail(pair);
      return;
    }
    const src = this.apiOptions('IN').find(x => x.id === d.sourceId && x.channel === d.sourceChannel)!,
      tgt = this.apiOptions('OUT').find(x => x.id === d.targetId && x.channel === d.targetChannel)!;
    // 추가 SRC: HTTP 계열 Server 설정만, 대표·서로 중복 금지(04 P15). 메시징은 원천별 거래로 분리한다.
    const extras = d.extraSources || [];
    const refs = apiSourceRefs(d).map(x => x.id + '#' + x.channel);
    if (extras.length && src.protocol !== 'HTTP') {
      this.fail('추가 SRC 통신 설정은 HTTP·HTTPS 거래에서만 사용할 수 있습니다.');
      return;
    }
    if (extras.some(x => !x.id || !x.channel) || new Set(refs).size !== refs.length) {
      this.fail('추가 SRC 통신 설정을 고르고 중복을 제거하세요.');
      return;
    }
    if (extras.some(x => this.apiOptions('IN').find(o => o.id === x.id && o.channel === x.channel)?.protocol !== 'HTTP')) {
      this.fail('추가 SRC는 사용 중인 HTTP·HTTPS Server 설정만 고를 수 있습니다.');
      return;
    }
    for (const x of extras) {
      const e = channelPairError(this.state.items, x.id, x.channel, d.targetId, d.targetChannel);
      if (e) {
        this.fail(e);
        return;
      }
    }
    const srcChannel = channelOf(this.state.items[key('adapters', d.sourceId)]?.adapter, d.sourceChannel);
    const error =
      validateRoute(d, src.protocol, tgt.protocol) ||
      validateApiSecurity(d.security, srcChannel?.tls, src.protocol) ||
      validateVirtual(
        d.virtualResponse,
        this.virtualAuthority(),
        src.protocol,
        d.transferType || 'GENERAL',
        d.processingMode || 'SYNC',
        d.method,
        this.virtualClients()
      );
    if (error) {
      this.fail(error);
      return;
    }
    if (d.processingMode === 'ASYNC' && !this.asyncOptions().some(x => x.id === d.asyncPolicyRef)) {
      this.fail('현재 활성 비동기 정책을 선택하세요.');
      return;
    }
    if (d.mode !== '수정' && idError('apis', d.id)) {
      this.fail(idError('apis', d.id));
      return;
    }
    const k = key('apis', d.id),
      i = this.state.items[k];
    if (i?.retired || (d.mode !== '수정' && idTaken(d.id, [
      ...Object.values(this.state.items).filter(x => x.route === 'apis').map(x => x.id),
      ...(reviewEvents.listRows?.('jobs') || []).map(row => row[0])
    ]))) {
      this.fail('이미 사용 중인 거래 코드입니다.');
      return;
    }
    if (i && this.editBlocked(i)) {
      this.fail(this.editBlocked(i));
      return;
    }
    const combo = validateCombination(src.protocol, tgt.protocol, src.ackHex);
    if (combo) {
      this.fail(combo);
      return;
    }
    if (
      (src.protocol === 'KAFKA' || src.protocol === 'RABBITMQ') &&
      !(src.protocol === 'KAFKA' ? topicNames(src.destination || '') : [src.destination]).includes(d.sourcePath)
    ) {
      this.fail('등록된 원천 Topic/Queue를 선택하세요.');
      return;
    }
    if (legacyRouteConflict(this.state.items, d, src.protocol)) {
      this.fail('등록된 거래의 SRC Endpoint와 충돌합니다.');
      return;
    }
    // 같은 수신 Adapter에서 같은 Method·수신 URI를 쓰는 거래가 있으면 어떤 거래와 충돌하는지 알려 준다.
    const clash = Object.values(this.state.items).find(
      v =>
        v.route === 'apis' &&
        v.id !== d.id &&
        !v.retired &&
        [v.api, v.candidate?.api].some(a => a && routeConflict(a, d, src.protocol))
    );
    if (clash) {
      this.fail(
        src.protocol === 'HTTP'
          ? `${clash.id}(${clash.name}) 거래가 같은 SRC 통신 설정에서 ${d.method} ${d.sourcePath} 경로를 이미 사용합니다. 수신 URI 또는 SRC 통신 설정을 변경하세요.`
          : `${clash.id}(${clash.name}) 거래가 같은 수신 원천·조건을 이미 사용합니다. 경로 조건 또는 우선순위를 변경하세요.`
      );
      return;
    }
    const data = {
      ...d,
      transferType: d.transferType || ('GENERAL' as const),
      processingMode: d.processingMode || ('SYNC' as const),
      asyncPolicyRef: d.processingMode === 'ASYNC' ? d.asyncPolicyRef : '',
      method: src.protocol === 'HTTP' ? d.method : '',
      sourcePath: d.sourcePath,
      matchKind: src.protocol === 'HTTP' ? 'NONE' : d.matchKind || 'NONE',
      matchName: src.protocol === 'HTTP' || d.matchKind === 'NONE' || d.matchKind === 'KEY' ? '' : d.matchName || '',
      matchValue: src.protocol === 'HTTP' || !d.matchKind || d.matchKind === 'NONE' ? '' : d.matchValue || '',
      priority: src.protocol === 'HTTP' || !d.matchKind || d.matchKind === 'NONE' ? '' : d.priority || '100',
      targetPath: tgt.protocol === 'HTTP' ? d.targetPath : '',
      principalRef: src.protocol === 'HTTP' ? '' : d.principalRef
    };
    const next: Item = i
      ? {...i, name: i.rev ? i.name : d.name, candidate: {target: i.rev ? i.enabled : true, stage: '저장', name: d.name, changeReason: d.description, api: data}}
      : {
          route: 'apis',
          id: d.id,
          name: d.name,
          enabled: false,
          rev: 0,
          hold: 0,
          protected: false,
          retired: false,
          candidate: {target: true, stage: '저장', changeReason: d.description, api: data},
          acks: {}
        };
    this.confirmSave(
      'apis',
      d.id,
      d.name,
      `거래 ${d.mode}`,
      mode,
      () => {
        this.setState(s => ({
          items: {...s.items, [k]: next},
          apiEdit: null,
          focus: k,
          message: '저장했습니다. 운영 중인 설정은 아직 바뀌지 않았습니다.',
          error: ''
        }));
        this.followUp(k, mode);
        this.guard(false, false);
      },
      d.virtualResponse?.enabled ? `가상 응답을 켜서 실제 TGT를 부르지 않습니다(허용 Client ${d.virtualResponse.clients.join(', ')}).` : ''
    );
  };
  private apiForm = () => {
    const d = this.state.apiEdit!;
    const patch = (p: Partial<ApiRouteDraft>) => {
      this.update({apiEdit: {...d, ...p}, error: ''});
      this.guard(true, false);
    };
    return this.formFrame(
      `거래 ${d.mode}${d.mode === '수정' ? ` · ${d.id}` : ''}`,
      () => this.update({apiEdit: null, error: '', message: ''}),
      this.saveActions('apis', m => this.saveApi(m), d.mode === '수정'),
      editNote(this.state.items[key('apis', d.id)], d.mode !== '수정', 'apis'),
      <>
        <ApiRouteReview
          draft={d}
          sourceOptions={this.apiOptions('IN')}
          targetOptions={this.apiOptions('OUT')}
          asyncOptions={this.asyncOptions()}
          existingIds={[
            ...Object.values(this.state.items)
              .filter(x => x.route === 'apis')
              .map(x => x.id),
            // 처리 단계 거래와 같은 거래 코드 체계(04 U89).
            ...(reviewEvents.listRows?.('jobs') ?? []).map(r => r[0])
          ]}
          showIdError={!!this.state.error}
          processOptions={this.processOptions()}
          onProcessSource={ref => {
            // 같은 메뉴·같은 등록 흐름에서 처리 단계 입력으로 이어 간다(04 U89). 입력한 거래 코드·이름은 그대로 넘긴다.
            this.guard(false, false);
            this.update({apiEdit: null});
            this.props.route('jobs', undefined, openCreateWith({src: ref, ...(d.id ? {id: d.id} : {}), ...(d.name ? {name: d.name} : {})}));
          }}
          onChange={patch}
        />
        <ApiSecurityFields
          value={d.security}
          tls={channelOf(this.state.items[key('adapters', d.sourceId)]?.adapter, d.sourceChannel)?.tls}
          protocol={this.apiOptions('IN').find(x => x.id === d.sourceId)?.protocol || ''}
          onChange={security => patch({security})}
        />
        <VirtualResponseEditor
          key={[d.sourceId, d.transferType, d.processingMode, d.method].join('|')}
          value={d.virtualResponse}
          onChange={virtualResponse => patch({virtualResponse})}
          authority={this.virtualAuthority()}
          source={this.apiOptions('IN').find(x => x.id === d.sourceId)?.protocol || ''}
          transfer={d.transferType || 'GENERAL'}
          processing={d.processingMode || 'SYNC'}
          method={d.method}
          clients={this.virtualClients()}
        />
        <ApiReasonField draft={d} onChange={patch} />
      </>
    );
  };
  private openPolicy = (i?: Item, copy = false) => {
    const kind = this.props.id;
    if (!isPolicy(kind)) return;
    if (i && !copy && this.editBlocked(i)) {
      this.fail(this.editBlocked(i));
      return;
    }
    // 저장된 정책 원본이 없는 기존 항목은 상세와 같은 내용으로 채워, 상세와 수정 양식이 다른 값을 보이지 않게 한다.
    const row = i ? (reviewEvents.listRows?.(kind) || fixtures[kind] || []).find(r => r[0] === i.id) : undefined;
    const now = i?.policy || (i && row ? samplePolicy(kind, row) : undefined);
    const source = copy ? now || i?.candidate?.policy : i?.candidate?.policy || now;
    const draft = newPolicy(kind, copy ? '' : i?.id || '', copy ? `${i?.name || ''} (복사)` : source?.name || i?.name || '', source?.direction || '요청', source);
    if (kind==='value-validation' && !source) {
      const value=this.context.VALIDATION_POLICY?.find(entry=>entry.code==='DEFAULT_COST');
      if (value) draft.fields.cost=value.name;
    }
    draft.example = false;
    draft.enabled = copy || !i ? true : i.candidate ? i.candidate.target : i.enabled;
    draft.reason = copy ? '' : i?.candidate?.changeReason || '';
    draft.sample = '';
    draft.expected = '';
    this.update({
      policyEdit: {
        kind,
        draft,
        mode: copy ? '복사등록' : i ? '수정' : '등록',
        revision: i?.rev || 0
      },
      message: '',
      error: ''
    });
  };
  private closePolicy = () =>
    this.props.requestLeave(() => {
      this.update({policyEdit: null, error: '', message: ''});
      this.guard(false, false);
      this.props.onExit?.();
    });
  private savePolicy = (draft: PolicyDraft, mode: 'save' | 'request' | 'instant' = 'save') => {
    const edit = this.state.policyEdit;
    if (!edit) return;
    const k = key(edit.kind, draft.id),
      i = this.state.items[k];
    if (edit.mode !== '수정' && idError(edit.kind, draft.id)) {
      this.fail(idError(edit.kind, draft.id));
      return;
    }
    if (i?.retired || (edit.mode !== '수정' && idTaken(draft.id, Object.values(this.state.items).filter(x => x.route === edit.kind).map(x => x.id)))) {
      this.fail('이미 사용 중인 ID입니다.');
      return;
    }
    if (i && (i.rev !== edit.revision || this.editBlocked(i))) {
      this.fail(this.editBlocked(i) || '그 사이 다른 변경이 적용되었습니다. 상세를 다시 열어 확인하세요.');
      return;
    }
    if (i && !draft.enabled && (referenceCount(this.state.items, i) || i.protected)) {
      this.fail('보호 설정 또는 사용처가 있어 중지할 수 없습니다.');
      return;
    }
    this.confirmSave(edit.kind, draft.id, draft.name, `${labels[edit.kind]} ${edit.mode}`, mode, () => {
      const policy = {...draft, reason: '', sample: '', expected: '', example: false};
      const candidate: Candidate = {target: draft.enabled, stage: '저장', name: draft.name, changeReason: draft.reason, policy};
      const next: Item = i
        ? {...i, name: i.rev ? i.name : draft.name, candidate}
        : {route: edit.kind, id: draft.id, name: draft.name, enabled: false, rev: 0, hold: 0, protected: false, retired: false, candidate, acks: {}};
      this.setState(
        s => ({items: {...dropBundle(s.items, draft.id), [k]: next}, policyEdit: null, message: '저장했습니다. 운영 중인 설정은 아직 바뀌지 않았습니다.', error: ''}),
        () => {
          // 저장 결과는 돌아간 상세의 '변경 중인 내용' 위에 보인다.
          savedNotice = {at: k, text: this.state.message};
          if (!next.rev) reviewEvents.policyDraft?.(edit.kind, policyRow(edit.kind, policy));
          reviewEvents.mark?.(edit.kind, draft.id);
          if (edit.mode === '수정') this.props.onExit?.();
          else this.props.route(edit.kind, undefined, draft.id);
        }
      );
      this.followUp(k, mode);
      this.guard(false, false);
    });
  };
  /** 후보·활성 설정의 상세 읽기 모델. 설정을 확인할 수 없으면 null. */
  private buildView = (i: Item, x: {api?: ApiRouteDraft; adapter?: AdapterConfig} | undefined): DetailView | null => {
    const api = x?.api || (i.route === 'apis' ? apiSeed(i, this.state.items) : undefined);
    return api ? apiView(api, this.state.items, this.state.env) : x?.adapter ? adapterView(i, x.adapter) : null;
  };
  /** 저장된 정책 원본. 원본이 없는 표본은 상세·수정 양식과 같은 표본 값으로 채운다. */
  private savedPolicy = (i: Item): PolicyDraft | undefined => {
    if (!isPolicy(i.route)) return undefined;
    const row = fixtures[i.route]?.find(r => r[0] === i.id);
    return i.policy || (row ? samplePolicy(i.route, row) : undefined);
  };
  /**
   * 진행 중인 변경이 실제로 바꾸는 값 [항목, 현재, 변경 후]. 전체 설정이 있으면 상세와 같은 읽기 모델 두 개를 비교하고,
   * 없으면 저장할 때 기록한 차이를 쓴다(변경 사유 문장과 별개, 의견서 UI-13).
   */
  private changeRows = (i: Item): readonly (readonly string[])[] => {
    const c = i.candidate;
    if (!c) return [];
    if (c.policy && isPolicy(i.route)) {
      const now = this.savedPolicy(i);
      return now ? viewDiff(policySections(i.route, now), policySections(i.route, c.policy)) : [];
    }
    if (c.api || c.adapter) {
      const before = this.buildView(i, i),
        after = this.buildView(i, c);
      return before && after ? viewDiff(before.sections, after.sections) : [];
    }
    return c.changes || [];
  };
  /** 거래·Adapter 상세 본문: 기본 정보(상태 포함) → 고유 내용 → 등록 및 수정 정보. 프로토콜별로 의미 있는 값만 보인다. */
  private configurationDetail = (i: Item) => {
    const x = i.rev > 0 ? i : i.candidate;
    const view = this.buildView(i, x);
    if (!view) return <p className="section-note warning">전체 설정을 조회하지 못했습니다. 잠시 후 다시 여세요.</p>;
    const [basic, ...rest] = view.sections;
    const state: DetailField[] = [['사용 상태', {status: i.rev === 0 ? '적용 전' : i.enabled ? '사용' : '미사용'}]];
    const sections = [{...basic, fields: [...(basic.fields || []).slice(0, 2), ...state, ...(basic.fields || []).slice(2)]}];
    return (
      <>
        <DetailSections view={{title: view.title, sections}} />
        {x?.adapter && this.channelTable(i, x.adapter)}
        <DetailSections view={{title: view.title, sections: rest}} />
      </>
    );
  };
  /**
   * Adapter 상세의 '통신 설정' 표(04 U79·U81). 설정마다 기능·상태·대상 서버·사용 거래를 한 줄로 보고, 문제가 있는 설정만
   * 그 줄의 버튼으로 점검·재연결한다. 명령은 프로토콜별 실제 연결 자원 표(channelOperation)를 따르며 HTTP 수신은 공유 포트 전체가 대상이며 로컬 디렉터리에는 명령이 없다.
   * [재접속]·[재구동]은 '운영 명령' 반영 경로다: 설정은 바꾸지 않고 고른 인스턴스의 그 설정 자원만 새로 만든다. 진행 중 거래는
   * 마감 시간까지 끝내고 신규 거래만 새 연결로 보낸다. 권한은 'Adapter 관리:운영 조치'(사유 필수, 감사 이력), 저장·반영이 없는
   * [접속 테스트]는 '등록·수정' 또는 '운영 조치' 중 하나면 된다. 권한이 없는 버튼은 보이지 않는다(04 U88).
   */
  private channelTable = (i: Item, a: AdapterConfig) => {
    const s = this.state;
    const live = i.rev > 0;
    const canOperate = live && this.can('operate', 'adapters');
    const canTest = live && (canOperate || this.can('edit', 'adapters'));
    const channels = orderChannels(a.channels);
    const picked = channels.find(c => c.key === s.opsKey);
    const command = picked ? channelCommand(a.protocol, picked) : null;
    const test = (c: (typeof a.channels)[number]) => {
      const result = connectionTest(i.id, a.protocol!, c);
      this.update({opsKey: '', opsTest: {name: c.name, result}, message: '', error: ''});
    };
    return (
      <Section title="통신 설정" caption={`${channels.length}개`}>
        <DetailTable
          label="통신 설정"
          empty="통신 설정이 없습니다. [수정]에서 1개 이상 추가하면 사용할 수 있습니다."
          columns={['통신 설정 ID', '설정명', '기능', '상태', '대상 서버', '사용 거래', ...(canTest ? ['점검 · 연결'] : [])]}
          rows={channels.map(c => {
            const op = channelCommand(a.protocol, c);
            const servers = isInbound(c) ? [] : serverStates(i.id, c);
            const users = channelUsers(s.items, i.id, c.key).length;
            const id = channelIdFor(i.id, a.channels, c);
            const why = !i.enabled ? '사용 중지된 Adapter입니다.' : !c.enabled ? '사용 중지된 설정입니다.'
              : op === 'SHARED_RESTART' && !reviewEvents.choices?.().sharedRestart ? '권한 그룹 관리의 운영 선택에서 공용 포트 재구동을 허용하세요.' : '';
            return [
              id,
              c.name,
              `${functionLabel(c.fn)} (${isInbound(c) ? '수신' : '송신'})`,
              channelState(i.id, c),
              servers.length ? `${servers.length}대 중 ${servers.filter(x => x[1] === '정상').length}대 정상` : '—',
              users ? {text: `${users}건`, route: 'apis', conditions: [{label: isInbound(c) ? 'SRC' : 'TGT', value: id}]} : '0건',
              ...(canTest
                ? [
                    <span className="cell-buttons" key={c.key}>
                      {testable(c) && (
                        <button disabled={!!why} title={why || '저장된 설정으로 대상마다 접속을 확인합니다(업무 전문 없음).'} onClick={() => test(c)}>
                          접속 테스트
                        </button>
                      )}
                      {canOperate && op && (
                        <button
                          disabled={!!why}
                          aria-pressed={s.opsKey === c.key}
                          title={why || (op === 'SHARED_RESTART' ? '이 포트를 함께 쓰는 거래와 인스턴스를 확인합니다.' : '이 설정의 연결만 새로 만듭니다.')}
                          onClick={() => this.update({opsKey: c.key, opsReason: '', opsTest: null, message: '', error: ''})}
                        >
                          {commandLabel(op)}
                        </button>
                      )}
                      {!testable(c) && !(canOperate && op) && <span title={noCommandReason(a.protocol, c)}>—</span>}
                    </span>
                  ]
                : [])
            ];
          })}
        />
        {picked && command && this.channelCommandForm(i, picked, command)}
        {s.opsTest && (
          <>
            <Feedback kind={s.opsTest.result.ok ? 'success' : 'warning'}>{`${s.opsTest.name} 접속 테스트 · ${s.opsTest.result.summary}`}</Feedback>
            {s.opsTest.result.rows.length > 0 && (
              <DetailTable label="서버별 접속 결과" columns={['대상', '주소 확인', '연결', '보안·인증', '응답 지연', '결과']} rows={s.opsTest.result.rows} />
            )}
          </>
        )}
      </Section>
    );
  };
  /** 재접속·재구동 입력 팝업(대상 인스턴스·사유 → 확인창 → 결과). 명세 기반 '업무 조치'와 같은 흐름이다. */
  private channelCommandForm = (i: Item, c: AdapterConfig['channels'][number], command: NonNullable<ReturnType<typeof channelCommand>>) => {
    const s = this.state,
      name = commandLabel(command),
      target = s.opsNode || '전체 인스턴스';
    const shared = command === 'SHARED_RESTART';
    const affected = shared ? Object.values(s.items).flatMap(item =>
      item.rev > 0 && item.enabled && item.adapter?.protocol === 'HTTP'
        ? item.adapter.channels.filter(ch => ch.fn === 'SERVER' && ch.enabled && ch.endpoint === c.endpoint)
          .map(ch => ({name: item.id + ' · ' + ch.name, trades: channelUsers(s.items, item.id, ch.key)})) : []) : [];
    const trades = [...new Set(affected.flatMap(row => row.trades))];
    const impact = shared ? `${c.endpoint} 업무 포트를 공유하는 설정 ${affected.length}개와 거래 ${trades.length}건의 신규 수신이 잠시 중단됩니다. 관리 포트는 유지됩니다.`
      : command === 'RESTART' ? '선택한 수신 설정을 닫고 다시 엽니다. 진행 중인 처리는 최대 30초 동안 마감합니다.'
        : '이 설정의 연결을 교체합니다. 진행 중인 거래는 기존 연결로 끝냅니다.';
    const run = (password: string) => {
      if (s.opsReason.trim().length < 2) return this.fail('처리 사유를 2자 이상 입력하세요.');
      if (shared && !reviewEvents.confirmChannel?.(password)) return this.fail('운영 권한과 현재 비밀번호를 확인하세요.');
      const revision = reviewEvents.choices?.().revision;
      this.confirm(
        `${name} 확인`,
        `${i.id} · ${c.name} · 대상 ${target}. ${impact}${s.opsNode ? '' : ' 인스턴스마다 차례로 실행하며 다른 정상 인스턴스가 없으면 멈춥니다.'} 사유 ${s.opsReason.trim()}`,
        () => {
          const policy = reviewEvents.choices?.();
          if (!this.can('operate', 'adapters') || (shared && (!policy?.sharedRestart || policy.revision !== revision))) {
            return this.fail('운영 선택 또는 권한이 변경되었습니다. 다시 확인하세요.');
          }
          this.update({
            opsKey: '', opsReason: '', error: '',
            message: `검토용 화면에서 ${target}의 ${name} 범위를 확인했습니다. 실제 연결은 변경되지 않습니다.`
          });
        },
        name
      );
    };
    return (
      <ReadDialog
        title={`${name} · ${c.name}`}
        form
        onClose={() => this.update({opsKey: '', opsReason: '', error: ''})}
        footerEnd={
          <button type="submit" form="channel-command-form" className="primary">
            {name}
          </button>
        }
      >
        <form
          id="channel-command-form"
          className="action-form"
          noValidate
          onSubmit={e => {
            e.preventDefault();
            const password = e.currentTarget.querySelector<HTMLInputElement>('input[type="password"]');
            const value = password?.value || '';
            if (password) password.value = '';
            run(value);
          }}
        >
          {s.error && <Feedback kind="error">{s.error}</Feedback>}
          {shared && <>
            <Feedback kind="warning">{impact}</Feedback>
            <DetailFields fields={[
              ['공용 업무 포트', c.endpoint],
              ['공유 통신 설정', affected.map(row => row.name).join(', ') || '확인 필요'],
              ['영향 거래', this.can('view', 'apis') ? trades.join(', ') || '없음' : '거래 조회 권한 필요']
            ]} />
          </>}
          <div className="form-grid">
            <label>
              대상 인스턴스
              <select aria-label="운영 명령 대상 인스턴스" value={s.opsNode} onChange={e => this.update({opsNode: e.target.value})}>
                <option value="">전체(한 대씩 차례로)</option>
                {s.nodes.map(n => (
                  <option key={n.id} value={n.id}>
                    {n.id} · {n.state}
                  </option>
                ))}
              </select>
            </label>
            <label>
              처리 사유
              <input aria-label="운영 명령 사유" aria-required="true" maxLength={200} value={s.opsReason} placeholder="예: 대상 서버 교체 후 재연결" onChange={e => this.update({opsReason: e.target.value, error: ''})} />
            </label>
            {shared && <label className="wide">현재 비밀번호
              <input type="password" autoComplete="current-password" aria-required="true" />
            </label>}
          </div>
        </form>
      </ReadDialog>
    );
  };
  /** 목록 키(route|ID, 처리 단계 거래는 jobs|ID)를 설정 ID로 바꾼다. 처리 단계 거래는 전용 화면에서 등록하므로 설정 엑셀 대상에서 뺀다. */
  private listIds = (keys: readonly string[]) =>
    keys.filter(k => !k.startsWith('jobs|')).map(k => this.state.items[k]?.id || k.slice(k.indexOf('|') + 1));
  /** 목록 엑셀: 현재 조회 결과를 화면에 보이는 열 그대로 내려받는다(올리기 양식이 아님, 04 U83). */
  private exportList = async (keys: readonly string[], table: {columns: readonly string[]; values: readonly (readonly string[])[]}) => {
    const excel = this.props.excel;
    if (!excel?.available) return;
    try {
      const ids = keys.map(k => this.state.items[k]?.id || k.slice(k.indexOf('|') + 1));
      const r = await excel.exportList(this.props.id, table.columns, ids, '', table.values);
      this.update({exportNote: `${r.fileName} (${r.count}건)을 내려받았습니다.`, error: ''});
    } catch (e) {
      this.update({error: e instanceof Error ? e.message : '내려받기에 실패했습니다.', exportNote: ''});
    }
  };
  /**
   * 상세 맨 위 '변경 중인 내용'(진행 중인 변경이 있을 때만, 모든 설정 메뉴 공통): 지금 단계, 바뀌는 값, 다음 단계 버튼 하나와 취소 버튼.
   * 평소 상세에는 승인·적용 내용을 두지 않는다. 여러 건을 함께 승인·적용하는 일은 [승인 관리]·[설정 적용 관리]가 맡는다.
   */
  private changeSection = (i: Item) => {
    const c = i.candidate;
    if (!c) return null;
    const rows = i.rev > 0 && !c.retire && !c.reapprovalOf ? this.changeRows(i) : [];
    const keys = c.reapprovalOf ? [] : c.stage === '저장' ? this.impactedApis(i).filter(k => !this.state.items[k]?.candidate) : this.bundleOf(i);
    const together = keys.map(k => this.state.items[k]?.id || k);
    const reason = c.changeReason && !c.reapprovalOf && !/^(신규 등록|수정)$/.test(c.changeReason) ? c.changeReason : '';
    const fields: (readonly [string, FieldValue])[] = [
      ['진행 단계', {status: stageLabel(c)}],
      ['변경 구분', changeKind(i)]
    ];
    if (c.reapprovalOf) fields.push(['원인 변경', c.reapprovalOf]);
    if (reason) fields.push(['변경 사유', reason]);
    if (c.requestedBy) fields.push(['신청자', person(c.requestedBy)]);
    if (c.approvedBy) fields.push(['승인자', person(c.approvedBy)]);
    if (c.stage === '저장' && c.rejectReason) fields.push(['반려 사유', `${c.rejectReason}${c.rejectedBy ? ` (${person(c.rejectedBy)})` : ''}`]);
    if (together.length) fields.push(['함께 승인할 거래', together.slice(0, 5).join(', ') + (together.length > 5 ? ` 외 ${together.length - 5}건` : '')]);
    return (
      <Section
        title="변경 중인 내용"
        caption={c.reapprovalOf ? '원인 변경과 함께 승인·적용됩니다.' : i.rev ? '적용하기 전까지는 아래의 현재 설정으로 운영합니다.' : '적용해야 사용할 수 있습니다.'}
        action={this.changeButtons(i)}
      >
        <DetailFields fields={fields} />
        {rows.length > 0 && <DetailTable label="바뀌는 값" columns={['항목', '현재', '변경 후']} rows={rows} />}
      </Section>
    );
  };
  /** 진행 중인 변경의 버튼: [취소] 하나 + 다음 단계 하나. 권한이 없으면 보이지 않는다(04 U88). */
  private changeButtons = (i: Item) => {
    const c = i.candidate!;
    if (c.reapprovalOf) return undefined;
    const waiting = c.stage === '승인 대기';
    const cancel =
      this.can('edit', i.route) &&
      (waiting ? <button onClick={() => this.withdraw(i)}>신청 취소</button> : <button onClick={() => this.discard(i)}>변경 취소</button>);
    let next: React.ReactNode = null;
    if (c.stage === '저장') {
      const required = this.bundleRequired(i, this.impactedApis(i));
      if (required && !this.instantDeny(i.route))
        // 시스템 관리자는 승인 메뉴로 가지 않고 여기서 바로 승인한다(04 U54). 이력에는 '즉시 승인'으로 남는다.
        next = (
          <button className="primary" onClick={() => this.confirmSubmit(i, true)}>
            즉시 승인
          </button>
        );
      else if (this.can('request', i.route))
        next = (
          <button className="primary" onClick={() => this.confirmSubmit(i)}>
            {required ? '승인 신청' : '검증'}
          </button>
        );
    } else if (waiting) {
      const blocked = this.approveBlocked(i);
      if (this.can('approve', i.route))
        next = (
          <button
            className="primary"
            disabled={!!blocked}
            title={blocked || undefined}
            onClick={() =>
              this.confirm('승인', `${i.id} 변경을 승인합니다. 권한이 있으면 함께 동기화합니다.`, () => this.approve(this.state.items[key(i.route, i.id)]), '승인')
            }
          >
            승인
          </button>
        );
    } else if (this.can('sync', i.route)) {
      const blocked = this.applyBlocked(i);
      next = (
        <button
          className="primary"
          disabled={!!blocked}
          title={blocked || undefined}
          onClick={() => this.setState({scope: 'OBJECT', sel: [key(i.route, i.id)], applyMode: 'ALL'}, this.sync)}
        >
          동기화
        </button>
      );
    }
    return (
      <>
        {cancel}
        {next}
      </>
    );
  };
  /** [변경 취소]: 저장했거나 승인까지 받은 변경을 적용하지 않고 버린다. 아직 적용한 적 없는 항목은 목록에서도 지운다. */
  private discard = (i: Item) => {
    const expected = i.candidate;
    if (!expected || expected.stage === '승인 대기') return;
    const isNew = !i.rev;
    this.confirm(
      '변경 취소',
      `${i.id} · ${isNew ? '등록한 내용을 버리고 목록에서 지웁니다.' : '바꾼 내용을 버립니다. 운영 중인 설정은 그대로입니다.'}${expected.stage === '저장' ? '' : ' 이미 받은 승인도 함께 취소합니다.'}`,
      () => {
        const k = key(i.route, i.id),
          current = this.state.items[k];
        if (current?.candidate !== expected) return this.fail('그 사이 변경 상태가 바뀌었습니다. 다시 조회하세요.');
        const notice = isNew ? `${i.id} 등록을 취소했습니다.` : `${i.id} 변경을 취소했습니다. 운영 설정은 그대로입니다.`;
        this.setState(
          s => {
            const items = dropBundle({...s.items}, i.id);
            if (isNew) delete items[k];
            else items[k] = {...current, candidate: undefined};
            return {items, message: notice, error: '', ...(isNew ? {focus: ''} : {})} as Pick<State, 'items' | 'message' | 'error' | 'focus'>;
          },
          () => {
            reviewEvents.discard?.(i.route, i.id, isNew);
            this.props.onChanged?.(isNew ? notice : undefined);
          }
        );
      },
      '변경 취소'
    );
  };
  /** '업무 조치'의 '사용 중지 · 삭제' 줄. 변경이 진행 중이면 맨 위 '변경 중인 내용'에서 먼저 끝내므로 보이지 않는다. */
  private lifecycleRow = (i: Item) => {
    if (i.candidate || i.protected || i.retired) return null;
    const adapter = i.route === 'adapters';
    const canStatus = this.can('status', i.route) && (!adapter || this.can('edit',i.route)),
      canDelete = this.can('delete', i.route);
    if (!canStatus && !canDelete) return null;
    const unknown = this.unknownConfig(i);
    const owners = unknown ? [] : referrers(this.state.items, i);
    const visible = owners.filter(owner => this.can('view',owner.route) && menuEnabled(owner.route,effectiveModules(reviewModules())));
    const stop = i.enabled ? '사용 중지' : '사용 재개';
    const linked = owners.length ? '연결된 항목에서 이 설정을 교체하거나 연결을 해제하세요.' : '';
    const stopWhy = unknown || (i.enabled && !adapter ? linked : '');
    const dropWhy = unknown || (linked ? i.enabled ? '삭제하려면 사용처에서 연결을 해제하고 사용 중지를 적용하세요.' : '삭제하려면 사용처에서 연결을 해제하세요.'
      : i.enabled ? '사용 중지를 적용한 뒤 삭제할 수 있습니다.' : this.reasons(i).join(' '));
    const name = canStatus && canDelete ? stop+' · 삭제' : canStatus ? stop : '삭제';
    const usage = owners.length > 0 && <details>
      <summary>사용처 확인{visible.length ? ' · '+visible.length+'건' : ''}</summary>
      {visible.map(owner => <div key={key(owner.route,owner.id)}>
        <button type="button" onClick={()=>this.props.requestLeave(()=>this.props.route(owner.route,undefined,owner.id))}>
          {label(owner.route)} · {owner.id} · {owner.name}
        </button>
      </div>)}
      {visible.length < owners.length && <p>조회 권한이 필요한 사용처는 담당자에게 확인하세요.</p>}
    </details>;
    return (
      <ActionRow name={name} note={unknown || (canStatus && stopWhy) || (canDelete && dropWhy) || undefined}>
        {canStatus && (
          <button disabled={!!stopWhy} title={stopWhy || undefined} onClick={() => this.confirmStage(i)}>
            {stop}
          </button>
        )}
        {canDelete && (
          <button className="danger" disabled={!!dropWhy} title={dropWhy || undefined} onClick={() => this.confirmRetire(i)}>
            삭제
          </button>
        )}
        {usage}
      </ActionRow>
    );
  };
  /** 머리말 버튼 [복사등록] [수정](모든 상세 같은 순서·위치). */
  private headerActions = (i: Item) => {
    if (!this.can('edit', i.route)) return null;
    const open = (intent: 'edit' | 'copy') => {
      if (this.props.onEdit) return this.props.onEdit(intent);
      const copy = intent === 'copy';
      if (i.route === 'adapters') this.openForm(i, copy);
      else if (i.route === 'apis') this.openApi(i, copy);
      else this.openPolicy(i, copy);
    };
    const copyWhy = this.unknownConfig(i),
      editWhy = this.editBlocked(i);
    return (
      <HeaderActions>
        <button disabled={!!copyWhy} title={copyWhy || undefined} onClick={() => open('copy')}>
          복사등록
        </button>
        <button className="primary" disabled={!!editWhy} title={editWhy || undefined} onClick={() => open('edit')}>
          수정
        </button>
      </HeaderActions>
    );
  };
  /** 상세를 열면 제목으로 초점을 옮긴다(화면 낭독기·키보드 사용자가 새 화면임을 안다). */
  private heading: HTMLHeadingElement | null = null;
  private headingRef = (node: HTMLHeadingElement | null) => {
    if (node && node !== this.heading) node.focus();
    this.heading = node;
  };
  /** 거래·Adapter 상세(공통 틀): 변경 중인 내용 → 기본 정보 → 고유 내용 → 업무 조치 → 등록 및 수정 정보(04 U95). */
  private itemDetail = (i: Item) => {
    const life = this.lifecycleRow(i);
    return (
      <RecordFrame
        key={key(i.route, i.id)}
        title={`${i.rev ? i.name : i.candidate?.name || i.name} · ${i.id}`}
        label={`${label(i.route)} 상세`}
        recordId={i.id}
        headingRef={this.headingRef}
        actions={<button onClick={() => this.update({focus: '', error: '', message: ''})}>목록으로</button>}
      >
        {this.headerActions(i)}
        {this.feedback()}
        {this.changeSection(i)}
        {this.configurationDetail(i)}
        {life && (
          <Section title="업무 조치">
            <ActionTable>{life}</ActionTable>
          </Section>
        )}
        {/* 등록 및 수정 정보는 모든 상세의 맨 아래(04 U95). */}
        {i.rev > 0 && <DetailSections view={{title: '', sections: [auditSection(i)]}} />}
      </RecordFrame>
    );
  };
  /** 거래·Adapter 목록. 상세를 여는 동안에도 검색·정렬·페이지가 남도록 숨겨 둔다. */
  private listView = (hidden: boolean) => {
    const s = this.state,
      id = this.props.id as 'adapters' | 'apis',
      adapter = id === 'adapters',
      view = id + '|' + s.env,
      rows = this.current(),
      spec = screens.find(x => x.id === id)!,
      workbook = this.props.workbook?.supports(id) ? this.props.workbook : undefined,
      offline = '엑셀 서버에 연결되지 않아 사용할 수 없습니다.';
    const openWorkbook = (kind: WorkbookKind | null, keys: readonly string[], file: File | null = null) =>
      this.update({excelOpen: true, excelFile: file, workbookKind: kind, workbookIds: this.listIds(keys)});
    return (
      <div hidden={hidden}>
        {/* 목록 도구: 엑셀 · 신규 등록. 적용은 상세(그 항목만)와 설정 적용 관리(여러 건)에서 한다(사용자 결정 2026-12-18). */}
        <ConfigurationList
          key={view}
          preferences={this.props.preferences}
          environment={s.env}
          initialView={this.listViews[view]}
          onViewChange={v => {
            this.listViews[view] = v;
          }}
          searchExtraLabel={adapter ? '통신 설정 ID' : undefined}
          protocolGroup={adapter ? 'ADAPTER_PROTOCOL' : undefined}
          initialConditions={this.props.initialConditions}
          leadAction={hidden ? undefined : this.props.listAction}
          actions={
            <span className="toolbar-action-group">
              {workbook && this.can('import') && this.can('edit') && (
                <ExcelToolbar disabledReason={workbook.available ? undefined : offline} onFile={file => openWorkbook(null, rows.map(([k]) => k), file)} />
              )}
              {/* 모든 거래를 한 버튼·한 등록 화면에서 시작한다(04 U76·U89): 유형 선택 없이 SRC를 고르면 그에 맞는 입력이 이어진다. */}
              {this.can('edit') && (
                <button className="primary" onClick={() => (adapter ? this.openForm() : this.openApi())}>
                  ＋ 신규 등록
                </button>
              )}
            </span>
          }
          columns={spec.columns}
          filters={spec.filters}
          rows={[
            ...rows.map(([, x]) => projectConfiguration(x, id, s.nodes, s.observed, s.items)),
            // 처리 단계 거래(파일·DB·TCP Polling)도 같은 거래 목록에 SRC·TGT·유형과 함께 보인다(04 U76).
            ...(!adapter && this.batchOn() ? batchTradeRows(reviewEvents.listRows?.('jobs') ?? [], reviewEvents.listRows?.('adapter-channels') ?? []) : [])
          ]}
          selected={s.sel}
          // 엑셀 다운로드 ▾: ① 목록(보이는 열 그대로) ② 설정 전체(상세·하위 설정 올리기 양식) ③ 신규 등록 양식(04 U83).
          onExport={excelMode(id) !== 'none' && this.props.excel && this.can('export') ? (keys, table) => void this.exportList(keys, table) : undefined}
          exportOptions={
            workbook && [
              {
                label: '설정 전체',
                help: '상세 설정·통신 설정 등 하위 설정(1:N) 전체 · 고쳐서 [엑셀 업로드]',
                disabledReason: workbook.available ? undefined : offline,
                onSelect: (keys: readonly string[]) => openWorkbook('EDIT', keys)
              },
              ...(this.can('edit')
                ? [
                    {
                      label: '신규 등록 양식',
                      help: '빈 양식 · 여러 건을 한 번에 등록',
                      disabledReason: workbook.available ? undefined : offline,
                      onSelect: (keys: readonly string[]) => openWorkbook('NEW', keys)
                    }
                  ]
                : [])
            ]
          }
          exportDisabled={this.props.excel?.available ? undefined : offline}
          onOpen={k => (k.startsWith('jobs|') ? this.props.route('jobs', undefined, k.slice(5)) : this.update({focus: k, message: '', error: ''}))}
        />
      </div>
    );
  };
  /** 관리 역할을 가진 인스턴스(관리 전용·겸용)만 관리 연결 조치 대상이다. */
  private managementNodes = () => (reviewEvents.listRows?.('instances') || [])
    .filter(row => row[6] === '관리 전용' || row[6] === '겸용');
  /** 관리 연결 재시작: 마지막 연결도 중단을 확인한 뒤 접수한다(04 U93). 검토용 명령은 실제 포트를 건드리지 않는다. */
  private restartManagement = (node: string, portKey: string, warning: string) => {
    const {reason, env, modes} = this.state;
    // 입력은 확인 창에만 두며 세션·기록·상태에는 복사하지 않는다.
    let field: HTMLInputElement | null = null;
    this.confirm(
      '관리 연결 재시작',
      `${node} · ${warning} 작업 사유: ${reason.trim()}`,
      () => {
        const verified = reviewEvents.verifyControl?.(field?.value || '');
        if (field) field.value = '';
        if (!verified || !this.can('operate', 'instances')) return this.fail('운영 조치 권한과 본인 확인 비밀번호를 확인하세요.');
        const s = this.state;
        if (s.env !== env || s.reason !== reason || !s.observed || s.modes !== modes || !this.managementNodes().some(r => r[0] === node && r[2] === '정상'))
          return this.fail('관리 연결 상태 또는 대상이 바뀌었습니다. 다시 점검하세요.');
        this.update({
          portStates: {...s.portStates, [portKey]: `ADM-${Date.now()} · 접수 · 결과 확인 대기`},
          message: '재시작 명령을 접수했습니다. [관리 연결 점검]으로 결과를 확인하세요. 검토용 화면이라 실제 연결은 바뀌지 않습니다.',
          reason: '',
          error: ''
        });
      },
      '재시작',
      <div className="form-grid">
        <label className="wide">
          본인 확인 비밀번호
          <input
            type="password"
            autoComplete="off"
            aria-label="본인 확인 비밀번호"
            aria-required="true"
            ref={input => {
              if (input) field = input;
            }}
          />
        </label>
      </div>
    );
  };
  /**
   * 인스턴스 관리 [운영 조치] 탭: 서버군 전체의 가상 응답 허용과 관리 연결 재시작만 둔다.
   * 한 대의 재적재·Drain·복귀는 인스턴스 상세, 통신 설정의 재접속·재구동은 Adapter 상세에 있다(같은 조치를 두 곳에 두지 않는다).
   */
  private nodesView = () => {
    const s = this.state,
      management = this.managementNodes(),
      node = management.find(r => r[0] === s.portNode) || management[0],
      portKey = [s.env, node?.[0] || '', 'ADM'].join('|'),
      last = !management.some(r => r[0] !== node?.[0] && r[2] === '정상');
    const warning = `${last ? '마지막 관리 경로입니다. ' : ''}재시작하는 동안 이 콘솔 접속이 끊길 수 있습니다. 다시 접속해 결과를 확인하고, 복구되지 않으면 서버에서 직접 복구하세요.`;
    const checkWhy = !s.observed || !node ? '관리 역할을 가진 인스턴스가 없습니다.' : '';
    const restartWhy =
      checkWhy ||
      (node![2] !== '정상'
        ? '정상 상태인 인스턴스만 재시작할 수 있습니다. 먼저 [관리 연결 점검]으로 상태를 확인하세요.'
        : s.portStates[portKey]?.includes('결과 확인 대기')
          ? '접수한 명령의 결과를 먼저 확인하세요.'
          : !s.reason.trim()
              ? '작업 사유를 입력하세요.'
              : '');
    const check = () => {
      const status = this.managementNodes().find(r => r[0] === node![0])?.[2],
        id = s.portStates[portKey]?.split(' · ')[0];
      this.update({
        portStates: {...s.portStates, [portKey]: `${id?.startsWith('ADM-') ? id + ' · ' : ''}연결 점검 · ${status || '결과 불명'}`},
        message: '관리 연결 상태를 다시 조회했습니다.',
        error: ''
      });
    };
    return (
      <RecordFrame label="인스턴스 운영 조치" title="운영 조치"
        actions={<button type="button" onClick={()=>this.props.onExit?.()}>목록으로</button>}>
        {this.groupVirtualView()}
        {this.can('operate', 'instances') && (
          <Section title="관리 연결" caption="이 콘솔이 쓰는 연결입니다. 업무 거래 연결은 건드리지 않습니다.">
            <div className="form-grid">
              <label>
                대상 인스턴스
                <select aria-label="대상 인스턴스" value={node?.[0] || ''} onChange={e => this.update({portNode: e.target.value, reason: ''})}>
                  {management.map(r => (
                    <option key={r[0]} value={r[0]}>
                      {r[0]} · {r[6]}
                    </option>
                  ))}
                </select>
              </label>
              <FormField name="연결 상태">
                <StatusChip status={s.portStates[portKey] || node?.[2] || '상태 미확인'} />
              </FormField>
              <label className="wide">
                작업 사유
                <input aria-label="작업 사유" aria-required="true" maxLength={200} value={s.reason} placeholder="예: 인증서 교체 후 재시작" onChange={e => this.update({reason: e.target.value})} />
              </label>
            </div>
            <p className="section-note warning" role="status">
              {warning}
            </p>
            <div className="action-buttons end">
              <button disabled={!!checkWhy} title={checkWhy || undefined} onClick={check}>
                관리 연결 점검
              </button>
              <button className="primary" disabled={!!restartWhy} title={restartWhy || undefined} onClick={() => this.restartManagement(node![0], portKey, warning)}>
                관리 연결 재시작
              </button>
            </div>
          </Section>
        )}
      </RecordFrame>
    );
  };
  /** 반려: 후보를 '저장'으로 돌려 신청자가 고쳐 다시 신청하게 한다(사유 필수). 함께 만든 거래 재승인도 지운다. */
  private reject = (list: Item[], reason: string) => {
    this.setState(s => {
      let items = {...s.items};
      for (const i of list) {
        const k = key(i.route, i.id),
          cur = items[k];
        if (cur?.candidate?.stage !== '승인 대기') continue;
        items = dropBundle(items, i.id);
        items[k] = {...cur, candidate: {...cur.candidate, stage: '저장', withdrawn: false, rejectedBy: this.props.user, rejectReason: reason}};
      }
      return {items, approvalSel: [], rejectReason: ''};
    });
    this.notice(`${list.length}건을 반려했습니다. 신청자가 고쳐 다시 신청할 수 있습니다.`);
  };
  /**
   * 승인 관리 [설정 변경 승인](04 U85): 메뉴마다 흩어진 설정 변경 중 승인 대기를 한곳에서 보고 승인·반려한다.
   * 승인 권한은 대상 메뉴의 승인 권한으로 건마다 판정한다(본인 변경 포함).
   */
  private changeApprovalView = () => {
    const s = this.state;
    // 승인 대기를 위에, 이미 결정된 변경(승인·즉시 승인·시스템 승인·반려)은 아래에 결정 주체와 함께 보인다(04 U54·U85).
    const rank = (i: Item) => (i.candidate?.stage === '승인 대기' ? 0 : 1);
    const pending = Object.values(s.items)
      .filter(i => !!i.candidate && !i.candidate.reapprovalOf && (i.candidate.stage !== '저장' || !!i.candidate.rejectedBy))
      .sort((a, b) => rank(a) - rank(b));
    const decision = (c: NonNullable<Item['candidate']>) =>
      c.stage === '승인 대기'
        ? '결정 전'
        : c.stage === '저장'
          ? `반려 · ${person(c.rejectedBy)}${c.rejectReason ? ' · ' + c.rejectReason : ''}`
          : /시스템 승인/.test(c.stage)
            ? '관리 메뉴'
            : `${c.instant ? '즉시 승인' : '승인'} · ${person(c.approvedBy)}`;
    // 실제로 바뀌는 값(신청 당시 원본·후보의 차이)은 사유와 다른 열이다(의견서 UI-13). 비교 정보가 없으면 그렇게 보인다.
    const rowOf = (i: Item) => [
      label(i.route),
      i.id,
      i.candidate?.name || i.name,
      changeKind(i),
      changeText(i),
      i.candidate?.changeReason || '—',
      person(i.candidate?.requestedBy) || '—',
      stageLabel(i.candidate!),
      decision(i.candidate!)
    ];
    const picked = s.approvalSel || [],
      sel = picked.map(k => s.items[k]).filter((i): i is Item => !!i && i.candidate?.stage === '승인 대기'),
      count = sel.length,
      deny = sel.map(i => this.approveDeny(i)).find(Boolean) || '',
      why = !count ? '승인하거나 반려할 변경을 선택하세요.' : deny;
    // 어느 메뉴에도 승인 권한이 없으면 승인·반려 버튼이 보이지 않는다(04 U88). 권한이 있는 메뉴와 없는 메뉴가 섞여 선택되면 비활성 + 이유로 둔다.
    const approver = permissionMenus().some(m => m.actions.includes('approve') && this.can('approve', m.id));
    // 확인창에는 건수만이 아니라 실제 대상 ID를 보인다(숨은 선택 승인 방지).
    const ids = sel.map(i => i.id),
      target = `${count}건(${ids.slice(0, 6).join(', ')}${ids.length > 6 ? ` 외 ${ids.length - 6}건` : ''})`;
    const itemOf = (r: readonly string[]) => pending.find(i => i.id === r[1] && label(i.route) === r[0]);
    /** 선택 키. 이미 결정된 변경은 고를 수 없다. */
    const pickKey = (r: readonly string[]) => {
      const i = itemOf(r);
      return i?.candidate?.stage === '승인 대기' ? key(i.route, i.id) : '';
    };
    return (
      <>
        {this.feedback()}
        <RecordsTable
          preferences={this.props.preferences}
          preferenceEnvironment={s.env}
          actions={
            approver && (
              <>
                <button
                  className="danger"
                  disabled={!!why}
                  title={why || undefined}
                  onClick={() =>
                    this.confirm(
                      '선택한 변경 반려',
                      `${target}을 반려합니다. 신청자가 사유를 보고 고쳐 다시 신청합니다.`,
                      () => {
                        const reason = (this.state.rejectReason || '').trim();
                        this.reject(sel, reason);
                      },
                      '반려',
                      () => (
                        <div className="form-grid">
                          <label className="wide">
                            반려 사유
                            <textarea
                              aria-label="반려 사유"
                              aria-required="true"
                              rows={2}
                              maxLength={500}
                              value={this.state.rejectReason || ''}
                              placeholder="예: 대상 서버 IP 확인 필요"
                              onChange={e => this.setState({rejectReason: e.target.value})}
                            />
                          </label>
                        </div>
                      ),
                      () => !(this.state.rejectReason || '').trim()
                    )
                  }
                >
                  선택 반려
                </button>
                <button
                  className="primary"
                  disabled={!!why}
                  title={why || undefined}
                  onClick={() =>
                    this.confirm(
                      '선택한 변경 승인',
                      `${target}을 승인합니다. 동기화 권한이 있으면 함께 반영을 요청합니다.`,
                      () => {
                        sel.forEach(i => this.approve(this.state.items[key(i.route, i.id)]));
                        this.update({approvalSel: []});
                      },
                      '승인'
                    )
                  }
                >
                  선택 승인
                </button>
              </>
            )
          }
          identityColumn={1}
          columns={approvalColumns}
          filters={[
            {column: 0, label: '메뉴', kind: 'select', primary: true},
            {column: 1, label: '설정 ID', kind: 'text', primary: true},
            {column: 7, label: '진행 단계', kind: 'select', primary: true},
            {column: 6, label: '신청자', kind: 'text'},
            {column: 8, label: '결정', kind: 'text'},
            {column: 3, label: '변경 구분', kind: 'select'},
            {column: 4, label: '변경 내용', kind: 'text'},
            {column: 5, label: '변경 사유', kind: 'text'}
          ]}
          rows={pending.map(rowOf)}
          busy={false}
          error=""
          selection={
            approver
              ? {
                  label: '승인 대상',
                  isSelected: r => !!pickKey(r) && picked.includes(pickKey(r)),
                  blocked: r => (pickKey(r) ? '' : '이미 결정된 변경입니다.'),
                  onChange: (r, checked) => {
                    const k = pickKey(r);
                    if (k) this.setState(st => ({approvalSel: checked ? [...new Set([...(st.approvalSel || []), k])] : (st.approvalSel || []).filter(x => x !== k)}));
                  }
                }
              : undefined
          }
          onOpen={r => {
            const i = itemOf(r);
            // 변경 내용(전/후)은 그 설정 메뉴의 상세에서 본다.
            if (i) this.props.requestLeave(() => this.props.route(i.route, undefined, i.id));
          }}
        />
      </>
    );
  };
  /**
   * 설정 적용 관리 [적용 대기](r145, 04 U85). 승인된 변경을 선택·메뉴 단위·전체로 실행 인스턴스에 적용한다.
   * 실행 권한은 '적용' 권한 키로 판정한다(서버 인가가 최종 권위).
   */
  private syncView = () => {
    const s = this.state,
      routes = releaseRoutes as readonly string[],
      preview = this.scopePreview(),
      // 적용 대상 전부에 대해 그 메뉴의 적용 권한이 있어야 실행할 수 있다(04 U52).
      denied =
        [...new Set(preview.ids.map(k => s.items[k]?.route).filter(Boolean))]
          .map(r => this.deny('sync', r))
          .find(Boolean) || '';
    // 적용할 수 있는 변경을 먼저 보인다(대기 건수에서 들어오면 바로 처리할 행이 위에 있다). 진행 단계와 현재 운영 반영 상태는 다른 열이다.
    const pending = Object.entries(s.items)
      .filter(([, x]) => !!x.candidate && routes.includes(x.route))
      .sort(([, a], [, b]) => Number(candidatesReady(b.candidate)) - Number(candidatesReady(a.candidate)));
    const rows = pending.map(([, x]) => [
      label(x.route),
      x.id,
      x.rev ? x.name : x.candidate?.name || x.name,
      changeKind(x),
      changeText(x),
      stageLabel(x.candidate!),
      // 이 변경이 아니라 지금 운영 중인 설정(변경 버전 n)이 인스턴스에 반영됐는지다. 신규는 운영 중인 설정이 없다.
      !x.rev ? '운영 설정 없음(신규)' : s.observed ? `변경 버전 ${x.rev} · ${syncState(x, s.nodes)}` : '미확인'
    ]);
    const keyOf = (r: readonly string[]) => pending.find(([, x]) => x.id === r[1] && label(x.route) === r[0])?.[0] || '';
    const mode: ApplyMode = s.applyMode || 'ALL',
      changes = this.applyChanges(preview.ids),
      blockers = mode === 'ROLLING' ? rollingBlockers(changes) : [],
      versions = this.versions();
    // 적용 권한이 어느 메뉴에도 없으면 [적용] 버튼이 보이지 않는다(04 U88). 권한 없는 메뉴가 범위에 섞이면 비활성 + 이유.
    const applier = routes.some(r => this.can('sync', r)),
      why =
        preview.error ||
        (!preview.ids.length
          ? s.scope === 'OBJECT'
            ? '아래 목록에서 적용할 변경을 선택하세요.'
            : '적용할 수 있는 변경이 없습니다.'
          : denied || (blockers.length ? '순차 적용을 할 수 없는 변경이 있습니다. 전체 동시 적용을 쓰세요.' : ''));
    const names = s.nodes.map(n => n.id + (n.state === '정상' ? '' : `(${n.state})`));
    return (
      <>
        {this.feedback()}
        <ScreenTabs current={this.props.id} tabs={screenTabs[this.props.id]}
          route={r => this.props.requestLeave(() => this.route(r))}
          available={r => menuEnabled(r, effectiveModules(reviewModules())) && (!this.props.permissions || this.props.permissions.can(r, 'view'))} />
        {/* 적용 계획(04 U86): 무엇을·어디에·어떤 순서로·버전이 어떻게 바뀌는지·서비스 영향을 적용 전에 한눈에 보인다. */}
        {s.planOpen && <RecordFrame label="적용 계획">
          <Section
            title="적용 계획"
            action={
              <>
                {s.lastDeployment && (
                  <button onClick={() => this.props.route('deployment-history', undefined, s.lastDeployment)}>적용 결과 보기</button>
                )}
                {applier && (
                  <button className="primary" disabled={!!why} title={why || undefined} onClick={this.sync}>
                    적용
                  </button>
                )}
              </>
            }
          >
            <div className="form-grid">
              <label>
                적용 범위
                <select aria-label="적용 범위" value={s.scope} onChange={e => this.update({scope: e.target.value as State['scope'], sel: []})}>
                  <CodeOptions group="SYNC_SCOPE" />
                </select>
              </label>
              {s.scope === 'DOMAIN' && (
                <label>
                  대상 메뉴
                  <select aria-label="대상 메뉴" value={s.syncRoute} onChange={e => this.update({syncRoute: e.target.value})}>
                    {routes.map(r => (
                      <option key={r} value={r}>
                        {label(r)}
                        {subTypes[r] ? ` (${subLabel(r)})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                적용 방식
                <select aria-label="적용 방식" value={mode} onChange={e => this.update({applyMode: e.target.value as ApplyMode})}>
                  <CodeOptions group="APPLY_MODE" />
                </select>
              </label>
            </div>
            <DetailFields
              fields={[
                ['적용 대상', `${preview.ids.length}건${preview.excluded.length ? ` (승인 전 ${preview.excluded.length}건 제외)` : ''}`],
                ['운영 설정 버전', preview.ids.length ? `${versions.current} → ${versions.target}` : String(versions.current)],
                ['적용 인스턴스', mode === 'ROLLING' ? `${names.join(' → ')} 순서로 한 대씩` : `${s.nodes.length}대 동시 (${names.join(', ')})`],
                [
                  '서비스 영향',
                  <ul className="plain-list" key="impact">
                    {applyImpactNotes(mode, changes).map(t => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                ]
              ]}
            />
            {blockers.length > 0 && (
              <Feedback kind="warning">
                <b>순차 적용을 할 수 없는 변경이 있습니다.</b>
                <ul className="plain-list">
                  {blockers.map(t => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </Feedback>
            )}
          </Section>
        </RecordFrame>}
        <RecordsTable
          actions={<button type="button" aria-expanded={!!s.planOpen} onClick={() => this.setState({planOpen: !s.planOpen})}>
            {s.planOpen ? '적용 계획 닫기' : '적용 계획'}
          </button>}
          preferences={this.props.preferences}
          preferenceEnvironment={s.env}
          identityColumn={1}
          columns={pendingColumns}
          filters={[
            {column: 0, label: '메뉴', kind: 'select', primary: true},
            {column: 1, label: '설정 ID', kind: 'text', primary: true},
            {column: 5, label: '진행 단계', kind: 'select', primary: true},
            {column: 3, label: '변경 구분', kind: 'select'},
            {column: 4, label: '변경 내용', kind: 'text'},
            {column: 6, label: '현재 운영 반영', kind: 'text'}
          ]}
          rows={rows}
          busy={false}
          error=""
          selection={
            s.scope === 'OBJECT'
              ? {
                  label: '적용 대상',
                  isSelected: r => s.sel.includes(keyOf(r)),
                  blocked: r => (candidatesReady(s.items[keyOf(r)]?.candidate) ? '' : '아직 승인되지 않은 변경입니다.'),
                  onChange: (r, checked) => {
                    const k = keyOf(r);
                    // 전체 선택은 행마다 호출되므로 이전 상태 기준으로 누적한다.
                    if (k)
                      this.setState(st => ({sel: checked ? (st.sel.includes(k) ? st.sel : [...st.sel, k]) : st.sel.filter(v => v !== k)}));
                  }
                }
              : undefined
          }
          onOpen={r => {
            const x = s.items[keyOf(r)];
            // 그 설정의 상세(변경 전·후)로 바로 연다. 상세의 [목록으로]로 그 메뉴 목록에 돌아간다.
            if (x) this.props.requestLeave(() => this.props.route(x.route, undefined, x.id));
          }}
        />
      </>
    );
  };
  /** 처리 결과·오류 안내. 상세에서는 본문 맨 위, 목록에서는 목록 위에 보인다. */
  private feedback = () => {
    const {message, error, exportNote, excelOpen} = this.state;
    return (
      <>
        {message && <Feedback kind={/일부 인스턴스|부분 적용|대기|미확인/.test(message) ? 'warning' : 'success'}>{message}</Feedback>}
        {exportNote && !excelOpen && <Feedback kind="success">{exportNote}</Feedback>}
        {/* 입력 팝업이 열려 있으면 오류는 그 팝업 안에만 보인다. */}
        {error && !this.state.opsKey && <Feedback kind="error">{error}</Feedback>}
      </>
    );
  };
  /** 확인창. 화면 잠금과 초점 복귀는 공통 ConfirmDialog가 맡는다. */
  private dialog = () => {
    const c = this.state.confirm;
    return (
      c && (
        <ConfirmDialog
          title={c.title}
          message={c.message}
          confirmLabel={c.label}
          confirmDisabled={c.blocked?.()}
          details={typeof c.details === 'function' ? c.details() : c.details}
          returnFocus={c.trigger}
          onCancel={() => this.update({confirm: null})}
          onConfirm={() => this.setState({confirm: null}, c.run)}
        />
      )
    );
  };
  /** 다른 화면(공통 상세)에 끼워 넣는 부분. 어떤 부분인지는 Props.embedded가 정한다. */
  private embeddedView = (item: Item | undefined) => {
    const {embedded} = this.props;
    if (embedded === 'change')
      return (
        <>
          {this.feedback()}
          {item && this.changeSection(item)}
          {this.dialog()}
        </>
      );
    const row = item && this.lifecycleRow(item),
      error = this.state.error && <Feedback kind="error">{this.state.error}</Feedback>;
    if (embedded === 'rows')
      return (
        <>
          {row}
          {error}
          {this.dialog()}
        </>
      );
    return (
      <>
        {item && this.headerActions(item)}
        {row && (
          <Section title="업무 조치">
            <ActionTable>{row}</ActionTable>
          </Section>
        )}
        {error}
        {this.dialog()}
      </>
    );
  };
  /** 정책 5종의 등록·수정 화면. */
  private policyForm = (edit: PolicyEdit) => (
    <PolicyReviewEditor
      kind={edit.kind}
      draft={edit.draft}
      mode={edit.mode}
      note={editNote(this.state.items[key(edit.kind, edit.draft.id)], edit.mode !== '수정', edit.kind)}
      error={this.state.error}
      existingIds={Object.values(this.state.items)
        .filter(x => x.route === edit.kind)
        .map(x => x.id)}
      onDirty={() => this.guard(true, false)}
      onCancel={this.closePolicy}
      onSave={this.savePolicy}
      actions={run => this.saveActions(edit.kind, run, edit.mode === '수정')}
      items={Object.values(this.state.items)
        .filter(i => i.route === 'value-extraction' && !i.retired && i.enabled && i.rev > 0)
        .map(i => {
          // 시험은 값 추출 관리에 저장된 같은 추출 위치를 쓴다(검증 화면에서 위치를 다시 정의하지 않는다).
          const saved = this.savedPolicy(i);
          return {id: i.id, direction: saved?.direction || '요청', rules: saved?.rules};
        })}
    />
  );
  render() {
    if (!this.props.active || !support.has(this.props.id)) return null;
    const s = this.state,
      id = this.props.id,
      item = this.current().find(([k]) => k === s.focus)?.[1];
    if (this.props.embedded) return this.embeddedView(item);
    const workbook = s.excelOpen && this.props.workbook?.supports(id) ? this.props.workbook : undefined;
    const body = (): React.ReactNode => {
      if (workbook)
        return (
          <SettingsWorkbook
            key={id + '|' + s.env}
            route={id}
            title={label(id)}
            environment={s.env}
            ids={s.workbookIds || []}
            port={workbook}
            initialFile={s.excelFile}
            initialDownload={s.workbookKind}
            canEdit={this.can('edit')}
            canImport={this.can('import')}
            canExport={this.can('export')}
            onGuard={this.guard}
            requestLeave={this.props.requestLeave}
            onClose={() => {
              this.guard(false, false);
              this.update({excelOpen: false, excelFile: null, workbookKind: null});
            }}
            onSaved={() => this.update({})}
          />
        );
      if (id === 'instances')
        return (
          <>
            {this.feedback()}
            {this.nodesView()}
          </>
        );
      if (id === 'sync-management') return this.syncView();
      if (id === 'change-approvals') return this.changeApprovalView();
      if (s.policyEdit) return this.policyForm(s.policyEdit);
      if (s.apiEdit) return this.apiForm();
      if (s.form) return this.adapterForm();
      if (!isConfigurationRoute(id)) return null;
      return (
        <>
          {!item && this.feedback()}
          {this.listView(!!item)}
          {item && this.itemDetail(item)}
        </>
      );
    };
    return (
      <div className={'workspace' + (isConfigurationRoute(id) ? ' product-config' : '')}>
        {body()}
        {this.dialog()}
      </div>
    );
  }
}
/** 공통 화면(ScreenPage·CatalogPage)이 목록·상세·입력을 직접 그리는 메뉴. 이 시안은 승인·적용 단계만 맡는다. */
const screenPageRoutes = new Set(['clients', 'common-codes', 'common-messages']);
/** 공통 코드·메시지는 전용 화면(CatalogPage)이 변경·적용을 직접 처리하므로 겹쳐 두지 않는다. */
const catalogRoutes = new Set(['common-codes', 'common-messages']);
const approvalColumns=['메뉴', '설정 ID', '이름', '변경 구분', '변경 내용', '변경 사유', '신청자', '진행 단계', '결정'];
const pendingColumns=['메뉴', '설정 ID', '이름', '변경 구분', '변경 내용', '진행 단계', '현재 운영 반영'];
export const reviewDesign = {
  columnList(id:string) {
    const spec=screens.find(s=>s.id===id);
    if (!spec) return;
    if (isConfigurationRoute(id)) return {route:id,title:spec.title,identity:0,
      columns:[...spec.columns,...stateColumns(id==='apis'),...auditColumns],hidden:configurationHidden,blocked:[]};
    if (id==='sync-management'||id==='change-approvals') return {route:id,title:spec.title,identity:1,
      columns:id==='sync-management'?pendingColumns:approvalColumns,hidden:[],blocked:[]};
    return undefined;
  },
  // 화면 전체를 이 시안이 그리는 메뉴.
  integrated: (id: string) => isConfigurationRoute(id) || id === 'sync-management' || id === 'change-approvals',
  // 정책형 메뉴만 전용 입력 화면이 있다. 나머지 설정 메뉴는 명세 기반 입력 화면을 쓴다.
  editable: (id: string) => isPolicy(id),
  // 저장 → 승인 → 적용을 거치는 설정 메뉴(상세에 '변경 중인 내용'과 '사용 중지 · 삭제'를 둔다).
  lifecycle: (id: string) =>
    !isConfigurationRoute(id) && id !== 'log-settings' && (releaseRoutes as readonly string[]).includes(id) && !catalogRoutes.has(id),
  /** 진행 중인 변경의 단계와 [수정]을 쓸 수 없는 이유. 진행 중인 변경이 없으면 null. */
  change: (id: string, recordId: string) => {
    const i = reviewEvents.workbookItems?.()[key(id, recordId)] as Item | undefined;
    return i?.candidate ? {stage: stageLabel(i.candidate), editBlocked: editBlockedReason(i)} : null;
  },
  supports: (id: string) => support.has(id) && !screenPageRoutes.has(id),
  View: DesignWorkspace
};

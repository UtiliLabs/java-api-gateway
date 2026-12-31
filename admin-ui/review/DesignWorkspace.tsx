import type {TablePreferenceContextValue} from '../src/shared/ui/tables/table-preferences';
import {TlsPolicyFields, ApiSecurityFields} from './TlsPolicyFields';
import {TlsPolicy, validateTls, validateApiSecurity, effectiveSecurity} from './tls-policy';
import {VirtualResponseEditor} from './VirtualResponseEditor';
import {runtimeMode, VirtualAuthority, validateVirtual} from './virtual-response-model';
import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {CodeBookContext} from '../src/shared/codes/code-book';
import {
  Protocol,
  isProtocol,
  isAdapterProtocol,
  type AdapterProtocol,
  MessagingFields as MessagingValues,
  defaultMessaging,
  protocolName,
  validateMessaging,
  normalizedMessaging,
  ApiRouteDraft,
  validateRoute,
  routeConflict,
  apiSourceIds,
  topicNames,
  validateCombination
} from './messaging-model';
import {MessagingFields} from './MessagingFields';
import {TcpFields} from './TcpFields';
import {BatchAdapterFields} from './BatchAdapterFields';
import {defaultFile, defaultJdbc, fileEnvironment, isJobProtocol, normalizedFile, validateFile, validateJdbc, type FileFields as FileValues, type JdbcFields as JdbcValues} from './batch-adapter-model';
import {defaultTcp, normalizedTcp, validateTcp, type TcpFields as TcpValues} from './tcp-model';
import {MessagingOperations} from './MessagingOperations';
import {reviewEvents} from './review-events';
import {IdField} from '../src/shared/ui/forms/IdField';
import {adapterTypeCode, idError} from '../src/shared/config/id-standards';
import {AdapterChannelEditor, fromDraft, toDraft, type ChannelDraft} from './AdapterChannelEditor';
import {channelCommand, commandLabel, connectionTest, noCommandReason, testable, type ConnectionTestResult} from './connection-test';
import {channelState, serverStates} from './protocol-detail';
import {familyChannels, functionLabel} from '../src/shared/config/adapter-channels';
import {ApiRouteReview, RouteOption} from './ApiRouteReview';
import {fixtures} from './fixtures';
import {RecordsTable, type TableViewState} from '../src/shared/ui/tables/RecordsTable';
import {Permissions, permissionMenus, type PermAction} from '../src/app/router/permissions';
import {ExcelToolbar} from '../src/shared/ui/ExcelToolbar';
import {ConfigurationList} from '../src/features/configuration-management/components/ConfigurationList';
import type {SettingsWorkbookPort, WorkbookKind} from '../src/shared/api/settings-workbook-port';
import type {ExcelPort} from '../src/shared/api/excel-port';
import {excelMode} from '../src/shared/config/excel-policy';
import {isConfigurationRoute} from '../src/features/configuration-management/model/configuration-list';
import {projectConfiguration, receiveLocation, wireProtocol} from './configuration-projection';
import {DetailSections} from '../src/shared/ui/pages/DetailSections';
import type {DetailSection, DetailView, RouteTo} from '../src/shared/ui/pages/detail-view';
import {auditColumns, auditValues} from '../src/shared/ui/tables/audit-columns';
import {managedAudit} from './audit-fixture';
import {adapterView, apiView, candidateDiff} from './protocol-detail';
import {apiReferenceTables} from './api-references';
import {SettingsWorkbook} from '../src/features/configuration-management/components/SettingsWorkbook';
import {PolicyReviewEditor} from './PolicyReviewEditor';
import {isPolicy, newPolicy, PolicyDraft, PolicyRoute, labels} from './policy-review-model';
import {policySeed} from './detail-store';
import {openCreateWith, screens, screenTabs} from '../src/app/router/catalog';
import {ScreenTabs} from '../src/shared/ui/pages/ScreenTabs';
import {ChangeFlow} from '../src/shared/ui/pages/ChangeFlow';
import {ApplyMode, applyImpactNotes, restartRule, rollingBlockers, type ApplyChange} from '../src/features/deployment-history/model/apply-plan';
import {latestAppliedVersion} from '../src/features/deployment-history/model/deployment-display';
import {notifyRollback, rollbackListeners, rollbackRequests, type RollbackRequest} from './rollback-store';
import {processSources} from '../src/app/router/record-specs';
import type {Lists} from '../src/shared/ui/forms/record-spec';
import {batchTradeRows} from './batch-trade-rows';
import {effectiveModules, menuEnabled} from '../src/shared/config/feature-modules';
import {reviewModules} from './mock-port';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../src/shared/ui/dialogs/ConfirmDialog';
import {
  type AdapterConfig,
  ack,
  adapterFamily,
  affectedApis,
  type Candidate,
  applyItems,
  candidatesReady,
  capacity,
  canResync,
  nodeLag,
  createItems,
  deleteReasons,
  effectiveMode,
  key,
  normalNodes,
  policyKey,
  legacyRouteConflict,
  requireLegacyClosure,
  releaseRoutes,
  referenceCount,
  referrers,
  syncState,
  syncScope,
  validNodes,
  Env,
  Item,
  Mode,
  NodeSample,
  adapterSeed,
  apiSeed,
  decisionText,
  apiSourceRefs,
  bindConflictWith,
  channelLabel,
  channelOf,
  channelPairError,
  channelUsers,
  orderChannels,
  channelIdFor,
  isInbound,
  parseTradeRow,
  resolveRef,
  validateChannels,
  issuedSeq
} from './design-model';
/** TGT 원천 표본(02 표 385)의 전체 필드. 목록 '등록 서버' 요약과 달리 상세는 개별 서버를 모두 보여 준다. */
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
  'approval-policies',
  'sync-management',
  'change-approvals'
]);
const policyOptions = [
  {id: 'TRF-ORD-001', local: 60, global: 100},
  {id: 'TRF-PAY-001', local: 40, global: 80},
  {id: 'TRF-COM-001', local: 80, global: 160}
];
const valid = (v: string) => /^\d+$/.test(v) && Number(v) > 0 && Number(v) <= 1000000;
const today = '20261217';
interface Props {
  /** 로그인 세션 실효 권한(04 U52). 버튼 활성·비활성과 이유를 정한다. 서버 인가가 최종 권위다. */
  permissions?: Permissions;
  /** 로그인 ID. 본인이 신청한 변경은 본인이 승인할 수 없다. */
  user?: string;
  preferences?: TablePreferenceContextValue;
  navigationRevision?: number;
  id: string;
  active: boolean;
  qaMode?: boolean;
  selectedRow?: readonly string[];
  /** 연관 조회로 넘어왔을 때 바로 열 항목 ID. 이 화면에 없는 ID면 목록을 그대로 둔다. */
  openId?: string;
  /** 연관 조회로 넘어온 검색 조건(목록 열 이름 기준). 이 화면에 없는 조건은 버린다. */
  initialConditions?: readonly {label: string; value: string}[];
  route: RouteTo;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /**
   * 상세 화면 안의 '변경·적용 처리' 영역으로만 렌더링한다(목록·배너·모드 전환 없음).
   * 수정·복사등록은 onEdit으로 상위 화면에 위임해 전용 입력 화면을 연다.
   */
  embedded?: boolean;
  /** 진입 즉시 열 입력 화면(목록 '신규 등록', 상세 '수정'·'복사등록'). */
  intent?: 'create' | 'edit' | 'copy';
  onEdit?: (intent: 'edit' | 'copy') => void;
  /** 입력 화면 취소·저장 후 원래 목록/상세로 복귀한다. */
  onExit?: () => void;
  /** 설정 전체 엑셀 포트(04 U83). 없으면 [엑셀 다운로드 ▾]에 설정 전체 항목을 두지 않는다. */
  workbook?: SettingsWorkbookPort;
  /** 목록 엑셀 포트. 보이는 열 그대로 현재 조회 결과를 내려받는다. */
  excel?: ExcelPort;
}
/**
 * 검토 세션 공유 상태. 상세에 포함된 처리 영역과 전용 입력 화면이 같은 후보·승인·적용 상태를 보도록
 * 업무 권위 데이터만 인스턴스 사이에서 동기화한다(화면 입력·선택 상태는 공유하지 않는다).
 */
const sharedKeys = ['items', 'nodes', 'modes', 'history', 'env', 'observed', 'excluded', 'groups', 'portStates'] as const;
let sharedSession: Partial<Record<(typeof sharedKeys)[number], unknown>> | null = null;
const sharedListeners = new Set<(s: Partial<Record<(typeof sharedKeys)[number], unknown>>) => void>();
/**
 * 표본 Server 설정('Adapter ID · 설정명')의 수신 보안(C260 · 수신 mTLS). 상세 원천이 없는 표시 행도 운영자가 전송 보안·인증서 요청 정책을 보게 한다.
 * 실제 제품은 Adapter TLS 정책(TlsPolicy) 원본을 그대로 표시한다.
 */
const sampleInbound: Record<string, [short: string, full: string]> = {
  'ADH-0001 · 내부 업무 수신': ['HTTPS · 인증서 선택', 'HTTPS · Client 인증서 선택 요청(HTTPS·mTLS 공용) · mTLS 필수 거래는 인증서로 다시 판정'],
  'ADH-0003 · 배치 업무 수신': ['HTTPS · 인증서 선택', 'HTTPS · Client 인증서 선택 요청 · ERP 배치 Client는 인증서 결박'],
  'ADH-0001 · 외부 기관 수신': ['mTLS + OAuth', 'mTLS 필수(신뢰 CA CRT-EXT-001 체인) + OAuth 추가 필수 · 인증서 미제공 연결은 TLS 단계에서 거절'],
  'ADH-0005 · 금융 기관 수신': ['mTLS 필수', 'mTLS 필수(신뢰 CA CRT-FIN-001 체인) · 인증서 폐기 확인 HARD_FAIL'],
  'ADH-0009 · 공공 기관 수신': ['mTLS 필수', 'mTLS 필수(신뢰 CA CRT-GOV-001 체인)'],
  'ADH-0004 · 제휴 업무 수신': ['mTLS + OAuth', 'mTLS 필수 + OAuth 추가 필수 · 인증서와 Client ID 매핑 일치 확인']
};
const inboundOf = (id: string): [string, string] => sampleInbound[id] || ['HTTPS', 'HTTPS · Client 인증서 요청 안 함 · 앱 인증은 거래별 OAuth 정책'];
/**
 * 저장된 변경 후보를 다음 단계로 진행한다(04 U54). 화면 버튼·명세 기반 저장(reviewEvents.stage)이 같은 규칙을 쓴다.
 * - 승인 생략 메뉴: 검증 후 시스템 승인 기록.
 * - 승인 필수 + instant: 시스템 관리자의 즉시 승인(이력 '즉시 승인', 신청자=승인자 기록).
 * - 승인 필수 + 신청: 승인 대기.
 * 공통 설정이 영향을 주는 거래는 같은 결정으로 함께 재승인한다. 운영 반영은 별도 [동기화]다.
 */
function advanceCandidate(
  s: {items: Record<string, Item>; env: Env; modes: Record<string, Mode>},
  k: string,
  instant: boolean,
  user: string,
  qaMode = false
): {items: Record<string, Item>; message: string} | {error: string} {
  const i = s.items[k],
    c = i?.candidate;
  if (!i || !c || c.stage !== '저장') return {error: '저장된 변경 후보가 없습니다. 목록을 다시 조회하세요.'};
  if (!qaMode && i.route === 'apis' && !apiSeed(i) && !c.api) return {error: '전체 거래 경로·정책 참조가 확인되지 않아 승인할 수 없습니다.'};
  if (c.adapter?.autoProtection === 'AUTO') return {error: '승인된 자동 장애 통제 임계·복구 프로파일이 확인되지 않아 승인할 수 없습니다.'};
  let impacted: string[] = [];
  if (i.route !== 'apis')
    try {
      impacted = affectedApis(s.items, s.items, [k]);
    } catch {
      impacted = [];
    }
  const bundle = impacted.filter(x => !s.items[x]?.candidate);
  const required =
    effectiveMode(s.env, s.modes, i.route) === '승인 필수' || (bundle.length > 0 && effectiveMode(s.env, s.modes, 'apis') === '승인 필수');
  const approved = required && instant;
  const own: Candidate['stage'] = !required ? (c.retire ? '폐기 시스템 승인' : '시스템 승인') : approved ? (c.retire ? '폐기 승인 완료' : '승인 완료') : '승인 대기';
  const other: Candidate['stage'] = !required ? '시스템 승인' : approved ? '승인 완료' : '승인 대기';
  const mark = approved ? {instant: true, approvedBy: user} : {};
  const items: Record<string, Item> = {...s.items, [k]: {...i, candidate: {...c, stage: own, requestedBy: user, ...mark}}};
  for (const x of bundle) {
    const a = s.items[x];
    if (a) items[x] = {...a, candidate: {target: a.enabled, stage: other, reapprovalOf: i.id, changeReason: `${i.id} 변경 영향 재승인`, requestedBy: user, ...mark}};
  }
  const tail = bundle.length ? ` · 영향 거래 ${bundle.length}건 함께 ${approved ? '승인' : '재승인 신청'}` : '';
  return {
    items,
    message: (!required
      ? '검증 완료 · 승인 생략 메뉴라 시스템 승인으로 기록했습니다. [적용]하면 운영에 반영됩니다.'
      : approved
        ? `즉시 승인 완료 · 이력에 '즉시 승인 · ${user}'로 남았습니다. [적용]하면 운영에 반영됩니다.`
        : '승인 신청 완료 · 승인 권한자가 승인하면 [적용]로 반영합니다.') + tail
  };
}
/**
 * 명세 기반 등록(record-store)의 변경 후보 저장을 이 시안의 후보·승인·동기화 상태에 등록한다.
 * 다시 저장하면 이전 승인은 무효가 되어 '저장' 단계부터 다시 승인받는다(승인된 내용과 적용 내용 일치 보장).
 */
reviewEvents.stage = (route, id, name, created, follow, enabled, changes) => {
  const fresh = init();
  const base: NonNullable<typeof sharedSession> = sharedSession || Object.fromEntries(sharedKeys.map(k => [k, fresh[k]]));
  const items = {...(base.items as Record<string, Item>)};
  const k = key(route, id);
  const current: Item = items[k] || {
    route,
    id,
    name,
    enabled: false,
    rev: 0,
    refs: 0,
    hold: 0,
    protected: false,
    retired: false,
    acks: {}
  };
  items[k] = {...current, candidate: {target: enabled ?? (created || current.enabled), stage: '저장', name, changeReason: created ? '신규 등록' : '수정', changes}};
  let message = '';
  let next = items;
  if (follow) {
    // 저장과 승인 신청/즉시 승인을 한 요청으로 처리한다(04 U54). 권한 확인은 record-store가 먼저 한다.
    const r = advanceCandidate({items, env: base.env as Env, modes: base.modes as Record<string, Mode>}, k, follow.mode === 'instant', follow.user);
    if ('error' in r) message = '변경 후보는 저장했지만 다음 단계는 처리하지 못했습니다: ' + r.error;
    else {
      next = r.items;
      message = r.message;
    }
  }
  sharedSession = {...base, items: next};
  for (const l of sharedListeners) l(sharedSession);
  return message;
};
/** 설정 전체 엑셀(04 U83)이 읽는 현재 항목. 화면을 아직 열지 않았으면 초기 시안을 만든다(검토 대역의 서버 현재값). */
reviewEvents.workbookItems = () => ((sharedSession?.items as Record<string, Item> | undefined) || init().items);
/**
 * 설정 전체 엑셀 저장: 항목마다 단건 저장과 같은 변경 후보('저장' 단계)를 만든다. 승인·동기화는 기존 흐름을 그대로 탄다.
 * 한 번에 모두 반영해 일부만 후보가 되는 상태를 만들지 않는다(검증은 저장소가 먼저 끝낸다).
 */
reviewEvents.workbookStage = (route, entries) => {
  const fresh = init();
  const base: NonNullable<typeof sharedSession> = sharedSession || Object.fromEntries(sharedKeys.map(k => [k, fresh[k]]));
  const items = {...(base.items as Record<string, Item>)};
  for (const e of entries) {
    const k = key(route, e.id);
    const current: Item = items[k] || {route, id: e.id, name: e.name, enabled: false, rev: 0, refs: 0, hold: 0, protected: false, retired: false, acks: {}};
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
  return `변경 후보 ${entries.length}건을 저장했습니다. 상세 또는 [승인 관리]에서 승인 신청 후 [적용]하면 운영에 반영됩니다.`;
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
interface Group {
  editingId?: string;
  id: string;
  name: string;
  scope: string;
  rights: Record<string, string>;
  assigned: number;
  protected: boolean;
}
interface PolicyEdit {
  kind: PolicyRoute;
  draft: PolicyDraft;
  mode: '등록' | '수정' | '복사등록';
  revision: number;
  references: number;
}
interface State {
  virtualGroup?: boolean;
  virtualGroupRevision?: number;
  virtualGroupAcks?: Record<string, string>;
  virtualGroupCandidate?: boolean;
  virtualGroupStage?: '저장' | '승인 대기' | '승인 완료';
  query?: string;
  apiEdit: ApiRouteDraft | null;
  protocolFilter: string;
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
  excluded: string[];
  history: {target: string; decision: string; revision: number; result: string; at?: string; deployment?: string}[];
  nodes: NodeSample[];
  observed: boolean;
  items: Record<string, Item>;
  modes: Record<string, Mode>;
  routePolicy: string;
  policyMode: Mode;
  policyStage: number;
  form: AdapterForm | null;
  scenario: boolean;
  planned: string;
  goal: string;
  sel: string[];
  focus: string;
  scope: 'OBJECT' | 'DOMAIN' | 'ALL';
  /** 설정 동기화 관리의 메뉴 단위 범위. 일반 설정 메뉴에서는 현재 메뉴를 사용한다. */
  syncRoute: string;
  /** 마지막 적용의 적용 ID(적용 이력 상세로 바로 이동). */
  lastDeployment?: string;
  /** 설정 변경 승인 탭의 선택·반려 사유. 롤백 신청은 'rb:신청 ID' 키로 고른다. */
  approvalSel?: string[];
  rejectReason?: string;
  /** 적용 방식(04 U86). 기본은 전체 동시 적용. */
  applyMode?: ApplyMode;
  message: string;
  error: string;
  confirm: null | {title: string; message: string; run: () => void; label: string; details?: React.ReactNode; trigger: HTMLElement | null};
  portKind: 'SRC' | 'TGT' | 'ADM';
  portNode: string;
  portAdapter: string;
  shared: boolean;
  reason: string;
  portStates: Record<string, string>;
  /** 통신 설정 운영 명령(재접속·재구동) 입력: 대상 인스턴스('' = 전체)와 사유. */
  opsNode: string;
  opsReason: string;
  /** 이 세션의 통신 설정 운영 기록 [시각, Adapter · 설정, 명령, 대상, 결과](감사 이력 대역). */
  opsLog: string[][];
  groups: Group[];
  group: Group | null;
  rightsMenu: string;
  logNode: string;
  logLevel: string;
  logInherit: boolean;
  logAdapter: string;
  logSaved: string;
  logKind: 'gateway' | 'adapter';
  /** DEBUG 종료 시각(선택, 최대 24시간). 지나면 각 노드가 이전 수준으로 스스로 돌아간다. */
  logUntil: string;
  /** DEBUG 전문(Header·Body) 기록 최대 크기 KB(기본 4, 최대 64, 0이면 기록 안 함). */
  logBodyKb: string;
}
const init = (env: Env = '개발'): State => {
  const mode = runtimeMode(env);
  const nodes = normalNodes().map(n => ({...n, registeredMode: mode, runtimeMode: mode, modeTrusted: true}));
  return {
    virtualGroup: false,
    virtualGroupRevision: 1,
    virtualGroupAcks: Object.fromEntries(nodes.map(n => [n.id, ack(n, 1)])),
    apiEdit: null,
    protocolFilter: 'ALL',
    excelOpen: false,
    policyEdit: null,
    env,
    excluded: [],
    history: [],
    nodes,
    observed: true,
    items: createItems(nodes),
    modes: {},
    routePolicy: 'apis',
    policyMode: '상속',
    policyStage: 0,
    form: null,
    scenario: false,
    planned: '2',
    goal: '90',
    sel: [],
    focus: '',
    scope: 'OBJECT',
    syncRoute: 'adapters',
    message: '',
    error: '',
    confirm: null,
    portKind: 'SRC',
    portNode: 'JAG-01',
    portAdapter: 'ADH-0001',
    shared: false,
    reason: '',
    portStates: {},
    opsNode: '',
    opsReason: '',
    opsLog: [],
    groups: [
      {id: 'SYSADMIN', name: '시스템 관리자', scope: '운영', rights: {}, assigned: 1, protected: true},
      {
        id: 'OPS',
        name: '운영자',
        scope: '운영',
        rights: {'adapters|조회': '허용', 'adapters|운영 제어': '허용'},
        assigned: 2,
        protected: false
      }
    ],
    group: null,
    rightsMenu: 'adapters',
    logNode: 'JAG-01',
    logLevel: 'INFO',
    logInherit: true,
    logAdapter: 'ADH-0001',
    logSaved: '',
    logKind: 'adapter',
    logUntil: '',
    logBodyKb: '4'
  };
};
function Metric({title, value, detail}: {title: string; value: React.ReactNode; detail?: string}) {
  return (
    <div className="rv-metric">
      <span>{title}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
function Panel({
  title,
  desc,
  children,
  action
}: {
  title: string;
  desc?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rv-panel">
      <header className="rv-panel-head">
        <div>
          <h3>{title}</h3>
          {desc && <p>{desc}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
function Status({value}: {value: string}) {
  return (
    <span
      className={
        'rv-status ' +
        (/완료|정상|시스템 승인|^최신$/.test(value) ? 'good' : /장애|차단|미확인/.test(value) ? 'bad' : 'pending')
      }
    >
      {value}
    </span>
  );
}
/** 상세 하단 '등록 및 수정 정보'(배치·일반 설정 상세와 같은 공통 4열). 적용 이력이 있는 설정만 값이 있다. */
function auditSection(route: string, id: string): DetailSection {
  const v = auditValues(managedAudit(route, id));
  return {title: '등록 및 수정 정보', fields: auditColumns.map((c, n) => [c, v[n]] as [string, string])};
}
/** 후보가 실제로 바꾸는 값 요약(설정 변경 승인 '변경 내용' 열·적용 확인창 공통, 의견서 UI-13·P1). */
function changeText(i: Item, max = 2): string {
  const c = i.candidate!;
  const list = c.changes || [];
  if (list.length) return list.slice(0, max).map(([f, a, b]) => `${f}: ${a} → ${b}`).join(' · ') + (list.length > max ? ` 외 ${list.length - max}건` : '');
  if (c.retire) return '설정 삭제';
  if (!i.rev) return '신규 설정';
  if (c.target !== i.enabled) return c.target ? '사용 재개' : '사용 중지';
  return c.changes ? '바뀌는 값 없음' : '비교 정보 없음 · 상세에서 확인';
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
  /** 연관 조회의 openId를 이 화면 항목 키로 바꾼다(없는 ID는 무시). */
  private linkedFocus(): string {
    const id = this.props.openId;
    if (!id) return '';
    const k = key(this.props.id, id);
    return (this.state?.items || init().items)[k] ? k : '';
  }
  private fromShared = false;
  private onShared = (next: Partial<Record<(typeof sharedKeys)[number], unknown>>) => {
    this.fromShared = true;
    this.setState(next as Pick<State, keyof State>);
  };
  /** 롤백 신청이 생기거나 결정·적용되면 승인·적용 대기 화면을 다시 그린다. */
  private onRollback = () => this.forceUpdate();
  componentDidMount() {
    sharedListeners.add(this.onShared);
    rollbackListeners.add(this.onRollback);
    // 거래 코드 하나로 모든 거래를 찾는다(04 U89): 처리 단계 거래 코드로 들어오면 같은 메뉴의 그 거래 상세를 연다.
    if (this.props.id === 'apis' && this.props.openId && !this.linkedFocus() && (reviewEvents.listRows?.('jobs') ?? []).some(r => r[0] === this.props.openId))
      this.props.route('jobs', false, undefined, this.props.openId);
    if (this.props.active && this.props.intent) this.applyIntent();
  }
  componentWillUnmount() {
    sharedListeners.delete(this.onShared);
    rollbackListeners.delete(this.onRollback);
  }
  /** 공유 대상 상태가 바뀌면 다른 인스턴스에 전달한다(전달받은 변경은 다시 전파하지 않는다). */
  private broadcast(previous: State) {
    if (this.fromShared) {
      this.fromShared = false;
      return;
    }
    if (!sharedKeys.some(k => previous[k] !== this.state[k])) return;
    sharedSession = Object.fromEntries(sharedKeys.map(k => [k, this.state[k]]));
    for (const l of sharedListeners) if (l !== this.onShared) l(sharedSession);
  }
  /** 목록 '신규 등록'·상세 '수정/복사등록'에서 들어온 경우 해당 입력 화면을 바로 연다. */
  private applyIntent() {
    const intent = this.props.intent;
    if (!intent || !isPolicy(this.props.id)) return;
    const item = this.props.selectedRow ? this.state.items[key(this.props.id, this.props.selectedRow[0])] : undefined;
    if (intent === 'create') this.openPolicy();
    else if (item) this.openPolicy(item, intent === 'copy');
  }
  private envCache: Partial<Record<Env, State>> = {};
  private listViews: Record<string, TableViewState> = {};
  private resume: {route: string; form: AdapterForm} | null = null;
  private bootSeq = 10;
  componentDidUpdate(prev: Props, previousState: State) {
    this.broadcast(previousState);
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
      const restore = this.props.active && this.resume?.route === this.props.id ? this.resume.form : null;
      if (restore) this.resume = null;
      if (!this.props.active) this.resume = null;
      this.props.onGuard(!!restore, false);
      this.setState({
        apiEdit: null,
        protocolFilter: 'ALL',
        excelOpen: false,
        form: restore,
        policyEdit: null,
        group: null,
        sel: [],
        focus: this.props.active && this.props.selectedRow ? key(this.props.id, this.props.selectedRow[0]) : this.props.active ? this.linkedFocus() : '',
        query: '',
        message: '',
        error: '',
        confirm: null,
        policyStage: 0,
        policyMode: this.state.modes[this.state.env + '|' + policyKey(this.state.routePolicy)] || '상속'
      }, () => {
        if (this.props.active && this.props.intent) this.applyIntent();
      });
    }
  }
  private inspectRelated = (id: string) => {
    if (this.state.form) {
      this.resume = {route: this.props.id, form: {...this.state.form}};
      this.props.onGuard(false, false);
    }
    this.route(id);
  };
  private switchEnv = (env: Env) => {
    if (env === this.state.env) return;
    this.props.requestLeave(() => {
      this.envCache[this.state.env] = {
        ...this.state,
        form: null,
        apiEdit: null,
        policyEdit: null,
        group: null,
        confirm: null,
        sel: [],
        focus: '',
        policyStage: 0
      };
      this.resume = null;
      const next = this.envCache[env] || init(env);
      this.setState({
        ...next,
        env,
        excelOpen: false,
        form: null,
        apiEdit: null,
        policyEdit: null,
        group: null,
        confirm: null,
        policyMode: next.modes[env + '|' + policyKey(next.routePolicy)] || '상속',
        message: '',
        error: ''
      });
      this.props.onGuard(false, false);
    });
  };
  private switchPolicy = (id: string) =>
    this.props.requestLeave(() => {
      this.update({
        routePolicy: id,
        policyMode: this.state.modes[this.state.env + '|' + policyKey(id)] || '상속',
        policyStage: 0
      });
      this.props.onGuard(false, false);
    });
  private applyPolicy = () => {
    const s = this.state,
      modes = {...s.modes, [s.env + '|' + policyKey(s.routePolicy)]: s.policyMode};
    let count = 0;
    const items = Object.fromEntries(
      Object.entries(s.items).map(([k, i]) => {
        if (i.candidate?.stage.includes('시스템') && effectiveMode(s.env, modes, i.route) === '승인 필수') {
          count++;
          return [k, {...i, candidate: {...i.candidate, stage: '승인 대기' as const}}];
        }
        return [k, i];
      })
    );
    this.update({
      modes,
      items,
      policyStage: 0,
      message: count
        ? `승인 정책을 적용했습니다 · 미적용 자동 승인 후보 ${count}건은 다시 승인이 필요합니다.`
        : '승인 정책을 적용했습니다 · 기존 승인 대기 요청은 그대로 유지됩니다.',
      error: ''
    });
  };
  private reasons = (i: Item) => [
    ...deleteReasons(i, this.state.nodes, this.state.items),
    ...(this.state.excluded.length ? ['제외 노드 종료 증거 미확인'] : [])
  ];
  private update = (patch: Partial<State>) => this.setState(patch as Pick<State, keyof State>);
  private notice = (message: string) => this.update({message, error: ''});
  private fail = (error: string) => this.update({error, message: ''});
  private confirm = (title: string, message: string, run: () => void, label = '확인', details?: React.ReactNode) => {
    if (this.state.confirm) return;
    this.update({
      confirm: {
        title,
        message,
        run,
        label,
        details,
        trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null
      }
    });
  };
  /** 상태 변경·폐기처럼 내용 입력이 없는 변경은 역할에 맞는 다음 단계까지 한 번에 진행한다(04 U54). */
  private defaultFollow = (route: string): 'save' | 'request' | 'instant' =>
    this.approvalRequired(route) && !this.instantDeny(route) ? 'instant' : !this.deny('request', route) ? 'request' : 'save';
  private followLabel = (route: string, verb: string) => {
    const m = this.defaultFollow(route);
    return m === 'instant' ? `${verb} 즉시 승인` : m === 'request' ? (this.approvalRequired(route) ? `${verb} 승인 신청` : `${verb} 저장·검증`) : `${verb} 후보 저장`;
  };
  private stageAndFollow = (i: Item, target: boolean, retire = false) => {
    if (this.stage(i, target, retire)) this.followUp(key(i.route, i.id), this.defaultFollow(i.route));
  };
  private confirmStage = (i: Item) =>
    this.confirm(
      i.enabled ? '사용 중지' : '사용 재개',
      `${i.id} · ${i.enabled ? '신규 거래 차단은 승인·적용 이후 적용되고 진행 거래는 안전하게 종료합니다.' : '승인·적용 및 준비 조건 충족 후 신규 거래를 허용합니다.'} 현재 적용 상태는 [적용] 전까지 유지됩니다.`,
      () => this.stageAndFollow(i, !i.enabled),
      this.followLabel(i.route, i.enabled ? '사용 중지' : '사용 재개')
    );
  /**
   * 공통 설정 변경이 영향을 주는 거래(참조 closure). 정책·Adapter 변경은 영향 거래 전체를 같은 묶음으로 재승인해야 한다
   * (operational-ui-contract: 모든 거래 변경 재승인 · 영향 거래 건수/목록 및 일괄 신청·승인 제공).
   */
  private impactedApis = (i: Item) => {
    if (i.route === 'apis') return [] as string[];
    try {
      return affectedApis(this.state.items, this.state.items, [key(i.route, i.id)]);
    } catch {
      return [] as string[];
    }
  };
  /** 승인 모드: 원인 메뉴 또는 거래 메뉴 정책 중 하나라도 승인 필수면 묶음 전체가 수동 승인 대상이다. */
  private bundleRequired = (i: Item, apis: string[]) =>
    effectiveMode(this.state.env, this.state.modes, i.route) === '승인 필수' ||
    (apis.length > 0 && effectiveMode(this.state.env, this.state.modes, 'apis') === '승인 필수');
  private confirmSubmit = (i: Item) => {
    const apis = this.impactedApis(i).map(k => this.state.items[k]?.id || k);
    const mode = this.bundleRequired(i, apis) ? '승인 필수' : '승인 생략';
    this.confirm(
      '검증 및 승인 신청',
      `${i.id} · ${mode} · 검증 후 승인 결정을 기록합니다.` +
        (apis.length
          ? ` 영향 거래 ${apis.length}건(${apis.slice(0, 5).join(', ')}${apis.length > 5 ? ` 외 ${apis.length - 5}건` : ''})을 함께 재승인 신청합니다.`
          : '') +
        ' 실제 적용은 상세의 [적용]로 함께 진행합니다.',
      () => this.submit(i),
      '신청'
    );
  };
  private route = (id: string) => this.props.route(id);
  /** 상세의 연관 조회 이동(메뉴 · 검색 조건 · 바로 열 항목). */
  private routeTo: RouteTo = (id, keep, conditions, openId) => this.props.route(id, keep, conditions, openId);
  /** 연관 조회 대상 메뉴의 조회 권한이 없으면 사유를 돌려준다(QA 모드·권한 미연결은 제한 없음). */
  private linkDenied = (route: string) => (this.props.qaMode || !this.props.permissions ? '' : this.props.permissions.why(route, 'view'));
  private current = () => Object.entries(this.state.items).filter(([, i]) => i.route === this.props.id && !i.retired);
  private chosen = () => this.current().find(([k]) => k === this.state.focus)?.[1] || this.current()[0]?.[1];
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
    !this.props.qaMode && isConfigurationRoute(i.route) && !(i.route === 'apis' ? i.api : i.adapter)
      ? '전체 설정·참조를 확인할 수 없어 변경할 수 없습니다. 목록을 다시 조회하세요.'
      : '';
  private stage = (i: Item, target: boolean, retire = false): boolean => {
    if (this.unknownConfig(i)) {
      this.fail('전체 설정·참조를 확인할 수 없어 변경할 수 없습니다.');
      return false;
    }
    if (
      i.protected ||
      i.candidate ||
      i.retired ||
      (!target && referenceCount(this.state.items, i)) ||
      (retire && (!this.state.observed || this.reasons(i).length))
    ) {
      this.fail('보호 설정·사용처·기존 후보를 먼저 확인하세요.');
      return false;
    }
    this.changeItem(i, {candidate: {target, stage: '저장', retire}});
    this.notice('후보 저장 · 현재 설정은 변경되지 않았습니다.');
    return true;
  };
  /** 저장된 후보를 승인 신청하거나(instant=false) 시스템 관리자가 즉시 승인한다(04 U54). */
  private submit = (i: Item, instant = false) => this.advance(key(i.route, i.id), instant);
  private advance = (k: string, instant: boolean) =>
    this.setState(s => {
      const r = advanceCandidate(s, k, instant, this.props.user || '', this.props.qaMode);
      return 'error' in r ? {...s, error: r.error, message: ''} : {...s, items: r.items, message: r.message, error: ''};
    });
  /**
   * 즉시 승인 가능 여부(04 U54 · AP01): 시스템 관리자 자격 + 대상 메뉴 승인 권한. 빈 문자열이면 가능.
   * 일반 사용자에게는 버튼을 보이지 않고 [저장 후 승인 신청]을 준다(쓸 수 없는 버튼을 늘어놓지 않음).
   */
  private instantDeny = (route: string) =>
    this.deny('approve', route) || (!this.props.qaMode && !this.props.permissions?.selfApproval ? '시스템 관리자만 즉시 승인할 수 있습니다.' : '');
  private approvalRequired = (route: string) => effectiveMode(this.state.env, this.state.modes, route) === '승인 필수';
  /** 저장 버튼 묶음: [후보 저장] + 역할에 맞는 한 번에 진행 버튼. */
  private saveActions = (route: string, run: (mode: 'save' | 'request' | 'instant') => void, saveLabel = '후보 저장') => {
    const required = this.approvalRequired(route);
    // 승인 신청 권한이 없으면 한 번에 진행 버튼은 보이지 않고 [후보 저장]만 남는다(04 U88).
    const next: {mode: 'request' | 'instant'; label: string} | null = !required
      ? this.can('request', route)
        ? {mode: 'request', label: '저장 후 검증'}
        : null
      : !this.instantDeny(route)
        ? {mode: 'instant', label: '저장 후 즉시 승인'}
        : this.can('request', route)
          ? {mode: 'request', label: '저장 후 승인 신청'}
          : null;
    return (
      <>
        <button className={next ? undefined : 'primary'} onClick={() => run('save')}>
          {saveLabel}
        </button>
        {next && (
          <button className="primary" title={next.mode === 'instant' ? '저장과 동시에 승인합니다. 이력에 즉시 승인으로 남습니다.' : undefined} onClick={() => run(next.mode)}>
            {next.label}
          </button>
        )}
      </>
    );
  };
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
      '승인 신청 취소',
      `${i.id} · 현재 활성 설정을 유지하고 후보를 저장 상태로 되돌립니다.`,
      () => {
        const current = this.state.items[key(i.route, i.id)];
        if (current?.candidate !== expected) {
          this.fail('후보 상태가 변경되었습니다. 다시 조회하세요.');
          return;
        }
        const bundle = this.bundleOf(current);
        this.setState(s => {
          const items: Record<string, Item> = {...s.items, [key(current.route, current.id)]: {...current, candidate: {...expected, stage: '저장' as const}}};
          // 자동으로 만든 영향 거래 재승인 후보는 신청 취소와 함께 제거한다.
          for (const k of bundle) items[k] = {...s.items[k], candidate: undefined};
          return {items};
        });
        this.notice('승인 신청 취소 · 후보 저장 상태' + (bundle.length ? ` · 영향 거래 재승인 ${bundle.length}건 취소` : ''));
      },
      '신청 취소'
    );
  };
  /**
   * 행위 권한이 없을 때의 이유(04 U52). QA 시안은 권한을 가정한다. 빈 문자열이면 허용.
   * 화면에서는 can()으로 버튼을 그릴지 정하고(권한이 없으면 숨김, 04 U88), deny()는 실행 직전 재확인·오류 문구에만 쓴다.
   */
  private deny = (a: PermAction, route: string = this.props.id) =>
    this.props.qaMode || !this.props.permissions ? '' : this.props.permissions.why(route, a);
  /** 행위 권한이 있는가. 없으면 그 버튼은 보이지 않는다(04 U88). */
  private can = (a: PermAction, route: string = this.props.id) => !this.deny(a, route);
  /** 승인 불가 이유: 승인 권한 + 본인 신청 제외(업무 분리). 화면은 승인 권한이 있을 때만 버튼을 그리고 상태 사유(approveBlocked)를 보인다. */
  private approveDeny = (i: Item) => this.deny('approve', i.route) || this.approveBlocked(i);
  /** 승인 권한은 있으나 지금 승인할 수 없는 이유(빈 후보·본인 신청). 빈 문자열이면 승인할 수 있다. */
  private approveBlocked = (i: Item) =>
    // 바뀌는 값이 전혀 없는 수정 후보는 승인하지 않는다(무엇을 승인하는지 알 수 없음, 의견서 UI-13). 신청자가 다시 확인한다.
    (i.rev && i.candidate && !i.candidate.retire && i.candidate.target === i.enabled && i.candidate.changes && !i.candidate.changes.length
      ? '바뀌는 값이 없는 후보입니다. 신청자에게 변경 내용을 다시 확인하도록 반려하세요.'
      : '') ||
    (!this.props.qaMode && !this.props.permissions?.selfApproval && i.candidate?.requestedBy && i.candidate.requestedBy === this.props.user
      ? '본인이 신청한 변경은 승인할 수 없습니다. 다른 승인 권한자가 승인합니다.'
      : '');
  private approve = (i: Item) => {
    if (i.candidate?.stage !== '승인 대기') return;
    const bundle = this.bundleOf(i).filter(k => this.state.items[k].candidate?.stage === '승인 대기');
    this.setState(s => {
      const done: Candidate['stage'] = i.candidate!.retire ? '폐기 승인 완료' : '승인 완료';
      const items: Record<string, Item> = {...s.items, [key(i.route, i.id)]: {...i, candidate: {...i.candidate!, stage: done, approvedBy: this.props.user}}};
      // 묶음 승인: 영향 거래 재승인을 같은 결정으로 기록한다.
      for (const k of bundle) items[k] = {...s.items[k], candidate: {...s.items[k].candidate!, stage: '승인 완료', approvedBy: this.props.user}};
      return {items};
    });
    this.notice(
      this.props.qaMode ? '관리자 자체 승인 예시 · 승인/적용 권한은 별도입니다.' : '승인 결정 기록 · 적용 필요'
    );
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
  /** 승인된 롤백 신청을 적용한다(새 적용 ID·새 설정 버전, 기존 이력 불변). 롤백은 항상 전체 동시 적용이다. */
  private applyRollback = (r: RollbackRequest) => {
    const deny = this.deny('sync', 'deployment-history');
    if (deny) return this.fail(deny);
    const v = this.versions();
    this.confirm(
      '롤백 적용 확인',
      `${r.id} · 설정 버전 ${r.to}의 내용으로 새 버전 ${v.target}을(를) 만들어 게이트웨이 ${this.state.nodes.length}대에 전체 동시 적용합니다(현재 운영 버전 ${v.current}). ` +
        `버전 ${Number(r.to) + 1}~${v.current}에서 바뀐 설정이 함께 되돌아갑니다. 처리 중인 거래는 시작할 때의 버전으로 끝나고 새 거래부터 되돌린 설정을 씁니다.`,
      () => {
        if (r.stage !== '승인 완료') return this.fail('승인 완료 상태의 롤백 신청만 적용할 수 있습니다. 다시 조회하세요.');
        const id = reviewEvents.deployed?.({
          scope: '롤백',
          changes: [{route: 'deployment-history', id: r.id, kind: '롤백'}],
          nodes: this.applyRun('ALL', this.state.nodes),
          mode: 'ALL',
          rollback: {request: r.id, to: r.to}
        });
        r.stage = '적용 완료';
        r.deployment = id;
        notifyRollback();
        this.update({lastDeployment: id || undefined, message: `${r.id} 롤백 적용 · 적용 ID ${id} · 인스턴스별 결과는 적용 이력에서 확인`, error: ''});
      },
      '롤백 적용'
    );
  };
  /**
   * 적용 확인창 상세(의견서 P1): 무엇이 어떻게 바뀌는지(변경 전 → 후), 수신 중단 가능성, 실패했을 때의 복구 기준.
   * 환경·버전·대상 인스턴스·영향 거래는 확인 문장에 있다.
   */
  private applyDetails(ids: readonly string[], changes: readonly ApplyChange[], mode: ApplyMode): React.ReactNode {
    const s = this.state,
      shown = ids.slice(0, 8);
    const stops = [
      ...changes.filter(c => c.kind === '삭제' || c.kind === '사용 중지').map(c => `${c.id}: ${c.kind} — 적용 후 새 요청을 거절합니다(처리 중 거래는 끝까지 처리).`),
      ...ids
        .filter(
          k =>
            s.items[k].route === 'adapters' &&
            // 수신이 끊길 수 있는 것은 TCP Server Bind 포트뿐이다(HTTP Server는 업무 Connector를 함께 써서 유지, 04 U87 BE-05).
            (s.items[k].candidate?.adapter || s.items[k].adapter)?.protocol === 'TCP' &&
            (s.items[k].candidate?.changes || []).some(([f]) => /수신|포트|연결 주소/.test(f))
        )
        .map(k => `${s.items[k].id}: TCP 수신 포트 변경은 그 설정의 신규 연결이 잠시 거절될 수 있습니다. HTTP 수신은 업무 Connector를 함께 써서 끊기지 않습니다.`)
    ];
    return (
      <div className="apply-confirm">
        <table className="data-table compact">
          <thead>
            <tr>
              <th>설정 ID</th>
              <th>변경 구분</th>
              <th>변경 내용 (전 → 후)</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(k => {
              const c = changes.find(x => x.id === s.items[k].id);
              return (
                <tr key={k}>
                  <td>{s.items[k].id}</td>
                  <td>{c?.kind || '수정'}</td>
                  <td>{changeText(s.items[k], 3)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {ids.length > shown.length && <p className="muted">외 {ids.length - shown.length}건은 [적용 대기] 목록에서 확인합니다.</p>}
        <p>
          <strong>수신 중단 가능성</strong> · {stops.length ? stops.join(' ') : '없음 — 연결을 끊지 않고 새 거래부터 바뀐 설정을 씁니다.'}
        </p>
        <p>
          <strong>실패하면</strong> ·{' '}
          {mode === 'ALL'
            ? '어느 인스턴스도 바꾸지 않고 이전 버전으로 계속 처리합니다. 원인을 고친 뒤 다시 적용합니다.'
            : '다음 인스턴스 적용을 멈추고 부분 적용으로 남깁니다. [적용 이력] 상세에서 [실패 인스턴스 재적용] 또는 [롤백 신청](승인 후 적용)을 고릅니다.'}
        </p>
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
    const excludedText = excluded.length
      ? ` · 미승인/미검증 제외 ${excluded.length}건 (${excluded
          .slice(0, 4)
          .map(k => s.items[k].id)
          .join(', ')}${excluded.length > 4 ? ' 외 ' + (excluded.length - 4) + '건' : ''})`
      : '';
    if (!ids.length || ids.some(id => !candidatesReady(s.items[id]?.candidate))) {
      this.fail('적용 대상과 승인 상태를 확인하세요. 승인되지 않은 후보는 함께 적용할 수 없습니다.');
      return;
    }
    if (!s.observed) {
      this.fail('대상 서버 정보 미확인 · 권위 확인 후 재시도');
      return;
    }
    if (ids.some(id => s.items[id].candidate?.retire && s.excluded.length)) {
      this.fail('제외 노드 종료 증거 확인 전 폐기 불가');
      return;
    }
    if (
      ids.some(
        id =>
          s.items[id].candidate?.stage.includes('시스템') &&
          effectiveMode(s.env, s.modes, s.items[id].route) === '승인 필수'
      )
    ) {
      this.fail('최신 승인 정책에 따라 재검증이 필요합니다.');
      return;
    }
    // 검토용 immutable 모델에서 확인 전 준비 검증. 확인은 동일 대상/세대/노드/정책에만 유효하다.
    let impacts: string[];
    try {
      if (!this.props.qaMode) requireLegacyClosure(s.items, ids);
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
    const plan = JSON.stringify([ids, s.items, s.nodes, s.excluded, s.env, s.modes, s.observed, s.scope, mode]);
    const revisions = ids
      .slice(0, 4)
      .map(k => `${s.items[k].id} 변경 버전 ${s.items[k].rev} → ${s.items[k].rev + 1}`)
      .join(', ');
    const boots = s.nodes
      .slice(0, 4)
      .map(n => `${n.id}(기동 ${n.boot}회차)`)
      .join(', ');
    this.confirm(
      '설정 적용 확인',
      `${mode === 'ROLLING' ? '순차 적용(한 대씩 확인 후 다음, 실패 시 중단)' : '전체 동시 적용(모두 준비·검증 후 한 번에 전환)'} · 운영 설정 버전 ${versions.current} → ${versions.target} · ` +
      `${s.scope === 'ALL' ? '시스템 전체' : s.scope === 'DOMAIN' ? '메뉴 전체' : '선택 레코드'} · ${ids.length}개 후보 (${revisions}${ids.length > 4 ? ' 외 ' + (ids.length - 4) + '건' : ''})${excludedText} · 대상 ${s.nodes.length}대${boots ? ' (' + boots + (s.nodes.length > 4 ? ' 외 ' + (s.nodes.length - 4) + '대' : '') + ')' : ''} · ${s.env} 환경. 영향 거래 ${impacts.length}건${impacts.length ? ' (' + impacts.slice(0, 4).join(', ') + (impacts.length > 4 ? ' 외 ' + (impacts.length - 4) + '건' : '') + ')' : ''} · 확인된 참조만 검증합니다. 전체 승인 서명·서버 적용 확인은 연결된 권위 서비스가 필요합니다.`,
      () => {
        const now = this.state;
        if (
          plan !==
          JSON.stringify([
            this.selectedIds(),
            now.items,
            now.nodes,
            now.excluded,
            now.env,
            now.modes,
            now.observed,
            now.scope,
            now.applyMode || 'ALL'
          ])
        ) {
          this.fail('확인 이후 대상·설정·노드 또는 정책이 변경되었습니다. 다시 확인하세요.');
          return;
        }
        try {
          if (!this.props.qaMode) requireLegacyClosure(now.items, ids);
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
              now.nodes.length === 0
                ? '설정 저장 · 대상 서버 없음 / 적용 확인 대기'
                : ids.every(k => syncState(next[k], now.nodes) === '적용 완료')
                  ? this.props.qaMode
                    ? '적용 요청 완료 · 인스턴스별 적용 결과 확인'
                    : '적용 완료 · 인스턴스별 적용 결과 확인'
                  : '부분 적용 또는 미확인 · 실패 노드 재확인 필요',
            error: ''
          });
          for (const k of ids) for (const f of reviewEvents.applied) f(next[k].route, next[k].id, next[k].enabled);
          if (excluded.length)
            this.setState(state => ({message: state.message + ' · 미승인/미검증 제외 ' + excluded.length + '건 유지'}));
        } catch (e) {
          this.fail(String(e));
        }
      },
      this.props.qaMode ? '적용 검토' : '적용',
      this.applyDetails(ids, changes, mode)
    );
  };
  private resizeNodes = (n: number) => {
    const old = this.state.nodes;
    const nodes = Array.from(
      {length: n},
      (_, i) =>
        old[i] || {
          id: `JAG-${String(i + 1).padStart(2, '0')}`,
          boot: ++this.bootSeq,
          state: '적용 대기' as const,
          capacity: 60
        }
    );
    this.update({
      nodes,
      observed: true,
      excluded: Array.from(new Set([...this.state.excluded, ...old.slice(n).map(x => x.id + '(기동 ' + x.boot + '회차)')]))
    });
    this.notice('가정 노드 목록 갱신 · 신규 노드 적용 대기, 제외 노드는 종료 증거 별도 확인');
  };
  private nodeChange = (id: string, state: NodeSample['state'], reboot = false) =>
    this.setState(s => ({
      nodes: s.nodes.map(n => (n.id === id ? {...n, state, boot: reboot ? n.boot + 1 : n.boot} : n)),
      message: `${id} · ${state} 가정 반영 · 실제 서버 변경 없음`,
      error: ''
    }));
  private resync = (id: string) => {
    const s = this.state,
      n = s.nodes.find(n => n.id === id);
    if (!s.observed || !validNodes(s.nodes) || !n || !canResync(n, s.items)) {
      this.fail(
        '현재 인스턴스 식별·상태 또는 적용 버전을 확인하세요. 최신 정상 및 장애 인스턴스는 재적재할 수 없습니다.'
      );
      return;
    }
    const plan = JSON.stringify([s.nodes, s.items, s.observed, s.env]);
    this.confirm(
      '인스턴스 재적재',
      `${id}(기동 ${n.boot}회차) · 최신 설정 버전을 다시 적재하고 준비 상태를 확인합니다. 후보 설정을 승인하거나 적용하지 않습니다.`,
      () => {
        const now = this.state;
        if (plan !== JSON.stringify([now.nodes, now.items, now.observed, now.env])) {
          this.fail('확인 이후 노드 또는 활성 설정이 변경되었습니다. 다시 확인하세요.');
          return;
        }
        this.setState(s => ({
          nodes: s.nodes.map(x => (x.id === id ? {...x, state: x.state === '점검' ? '점검' : '정상'} : x)),
          items: Object.fromEntries(
            Object.entries(s.items).map(([k, i]) => [k, i.rev ? {...i, acks: {...i.acks, [id]: ack(n, i.rev)}} : i])
          ),
          message: `${id} · 현재 적용 설정 재적재 및 준비 상태 확인 완료`,
          error: ''
        }));
      }
    );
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
    const consumers = (f.protocol === 'KAFKA' || f.protocol === 'RABBITMQ') ? f.channels.filter(c => c.enabled && c.fn === 'CONSUMER') : [];
    const messageSource = consumers.length > 0;
    const consumerSlots = consumers.reduce((n, c) => n + (valid(c.messaging.workers) ? Number(c.messaging.workers) : 0), 0);
    const prefetch = consumers.length && valid(consumers[0].messaging.prefetch) ? Number(consumers[0].messaging.prefetch) : 0;
    const ready = s.nodes.filter(n => n.state === '정상').length;
    const show = (v: number) => (s.observed && p.local ? `${v}건` : '미확인');
    const plan = valid(s.planned) && Number(s.planned) <= 20 ? Number(s.planned) : 0;
    const goal = valid(s.goal) ? Number(s.goal) : 0;
    return (
      <Panel title="연결 및 처리 한도" desc="통신 설정마다 따로 적용되는 한 대 기준 상한입니다. 서버 수와 적용값은 자동으로 계산됩니다.">
        <div className="rv-node-strip">
          <span>
            <b>{s.observed ? s.nodes.length : '미확인'}</b> 등록 인스턴스
          </span>
          <span>
            <b>{s.observed ? ready : '미확인'}</b> 정상 가동
          </span>
          <button onClick={() => this.inspectRelated('instances')}>인스턴스 관리</button>
        </div>
        <div className="rv-grid two">
          <label>
            한 대 기준{' '}
            {f.protocol === 'HTTP' || f.protocol === 'TCP' ? '설정별 연결' : isJobProtocol(f.protocol) ? '설정별 연결 풀' : '설정별 Broker 연결 자원'}{' '}
            상한
            <select
              aria-label="연결 한도 방식"
              value={f.inherit ? 'inherit' : 'direct'}
              onChange={e => this.formChange({inherit: e.target.value === 'inherit'})}
            >
              <option value="inherit">환경 기본값 상속 (80개)</option>
              <option value="direct">직접 설정</option>
            </select>
          </label>
          {!f.inherit && (
            <label>
              연결 상한 (개)
              <input
                aria-label="연결 상한"
                type="number"
                min="1"
                max="1000000"
                value={f.limit}
                onChange={e => this.formChange({limit: e.target.value})}
              />
            </label>
          )}
          <label>
            업무 처리 정책
            <select
              aria-label="업무 처리 정책"
              value={f.policy}
              onChange={e => this.formChange({policy: e.target.value})}
            >
              {!options.some(x => x.id === f.policy) && (
                <option value={f.policy}>{f.policy} (미사용·상세 미확인)</option>
              )}
              {options.map(x => (
                <option key={x.id}>{x.id}</option>
              ))}
            </select>
            <small>
              {p.local
                ? `한 대 ${p.local}건 · 전체 ${p.global}건 (현재 적용 설정 기준 예상값)`
                : '정책 사용/상세를 확인하세요. 용량 산정 불가.'}
            </small>
          </label>
          <label>
            자동 장애 통제
            <select
              aria-label="자동 장애 통제"
              value={f.autoProtection}
              onChange={e => this.formChange({autoProtection: e.target.value as AdapterForm['autoProtection']})}
            >
              <CodeOptions group="PROTECT_MODE" />
            </select>
            <small>
              {f.autoProtection === 'INHERIT'
                ? '공통 현재 적용 정책과 승인 상태 확인 필요'
                : f.autoProtection === 'MONITOR'
                  ? '추가 자동 업무 차단 없이 관측·경고; 필수 CB·자원·보안 보호 유지'
                  : '승인된 적용 임계값·복구 조건이 확인되기 전 적용 불가'}
            </small>
          </label>
          <div>
            <button onClick={() => this.inspectRelated('traffic-control')}>관련 정책 확인</button>
          </div>
        </div>
        <p className="rv-caption">
          필수 보호(Circuit Breaker·자원 상한·수동 차단)는 이 설정과 관계없이 항상 동작합니다.
        </p>
        <div className="rv-grid four">
          <Metric title="전체 정상 가정" value={show(c.normal)} />
          <Metric title="현재 정상 기준" value={show(c.current)} />
          <Metric title="등록 기준 1대 장애" value={show(c.worst)} />
          <Metric title="현재 추가 1대 장애" value={show(c.additional)} />
        </div>
        <p className="rv-caption">
          {f.protocol === 'HTTP' || f.protocol === 'TCP' ? '물리 연결 합산:' : 'Broker 연결 예산 합산:'}{' '}
          {s.observed && Number.isInteger(limit) && limit > 0
            ? `${s.nodes.length * limit}개 / 가동 ${ready * limit}개`
            : '미확인'}{' '}
          · TPS 한도가 아닌 연결 수입니다.
        </p>
        {messageSource && (
          <div className="msg-safety">
            <b>메시징 소비 자원</b>
            <p>
              설정 Consumer 합산:{' '}
              {s.observed && consumerSlots
                ? `${s.nodes.length * consumerSlots}개 / 정상 가동 ${ready * consumerSlots}개`
                : '미확인'}
            </p>
            <small>
              {f.protocol === 'KAFKA'
                ? '실제 활성 Consumer 및 업무 병렬 처리 수는 Partition 할당·순서 정책·공유 한도에 종속됩니다. Partition 정보 미관측 시 확정 용량을 표시하지 않습니다.'
                : `Prefetch 기준 미확인 delivery 상한(전용 채널 가정): ${s.observed && consumerSlots && prefetch ? ready * consumerSlots * prefetch : '미확인'}건. 업무 동시 처리/실제 신규 허가량과 별도입니다.`}
            </small>
          </div>
        )}
        {!s.observed ? (
          <div className="rv-alert">노드 정보 미확인. 0대로 해석하지 않습니다.</div>
        ) : !s.nodes.length ? (
          <div className="rv-alert">등록 서버 없음. 사전 설정은 저장할 수 있으며 실제 적용은 대기합니다.</div>
        ) : null}
        <details className="rv-details">
          <summary>장애·증설 가정 및 목표 검토</summary>
          <div className="rv-grid two">
            <label>
              예정 서버 수 (가정)
              <input
                type="number"
                min="1"
                max="20"
                value={s.planned}
                onChange={e => this.update({planned: e.target.value})}
              />
            </label>
            <label>
              목표 동시 처리 건수
              <input type="number" min="1" value={s.goal} onChange={e => this.update({goal: e.target.value})} />
            </label>
          </div>
          {plan && goal && p.local ? (
            <p className="rv-caption">
              동종 노드 가정: 정상 {Math.min(plan * p.local, p.global)}건 · 1대 장애{' '}
              {Math.min(Math.max(0, plan - 1) * p.local, p.global)}건 · 목표 대비{' '}
              {Math.min(Math.max(0, plan - 1) * p.local, p.global) >= goal ? '충족' : '부족'}. 실제 등록 수를 변경하지
              않습니다.
            </p>
          ) : (
            <p className="rv-alert">유효한 양의 정수를 입력하세요(계획 1~20대).</p>
          )}
        </details>
      </Panel>
    );
  };
  private formChange = (patch: Partial<AdapterForm>) => {
    if (this.state.form) {
      this.update({form: {...this.state.form, ...patch}, error: ''});
      this.props.onGuard(true, false);
    }
  };
  private openForm = (i?: Item, copy = false) => {
    if (i?.adapter && !isAdapterProtocol(i.adapter.protocol)) {
      this.fail('업무 프로토콜을 확인할 수 없습니다.');
      return;
    }
    if (!this.props.qaMode && i && !adapterSeed(i)) {
      this.fail('전체 연결 설정을 조회할 수 없어 수정·복사등록할 수 없습니다.');
      return;
    }
    if ((i?.candidate || i?.protected) && !copy) {
      this.fail('기존 후보를 먼저 처리하세요.');
      return;
    }
    const old = i ? i.candidate?.adapter || adapterSeed(i) : undefined;
    this.update({
      error: '',
      message: '',
      form: {
        autoProtection: copy ? 'INHERIT' : old?.autoProtection || 'INHERIT',
        protocol: old?.protocol || 'HTTP',
        id: copy ? '' : i?.id || '',
        name: i?.name || '',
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
    this.props.onGuard(false, false);
  };
  private saveForm = (mode: 'save' | 'request' | 'instant' = 'save') => {
    const f = this.state.form!;
    if (!f.id.trim() || f.id.length > 64 || /\s|[\x00-\x1f\x7f]/.test(f.id) || !f.name.trim() || (!f.inherit && !valid(f.limit))) {
      this.fail('Adapter ID·이름 및 한도 입력을 확인하세요.');
      return;
    }
    if (f.mode !== '수정' && !adapterTypeCode(f.protocol)) {
      this.fail(`${f.protocol} 프로토콜은 지원 범위가 아니라 Adapter ID를 발급하지 않습니다.`);
      return;
    }
    if (f.mode !== '수정' && idError(this.props.id, f.id, adapterTypeCode(f.protocol))) {
      this.fail(idError(this.props.id, f.id, adapterTypeCode(f.protocol)));
      return;
    }
    if (!['INHERIT', 'MONITOR', 'AUTO'].includes(f.autoProtection)) {
      this.fail('자동 통제 정책을 확인하세요.');
      return;
    }
    const channels = f.channels.map(c => fromDraft(f.protocol, c));
    // 사용(활성화) 대상이면 사용 중인 유효 설정이 1개 이상 있어야 한다. 신규는 승인 신청·즉시 승인 때 활성화된다.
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
      this.fail('현재 사용 가능한 업무 처리 정책을 선택하세요.');
      return;
    }
    const k = key(this.props.id, f.id.trim()),
      i = this.state.items[k];
    if (i && (i.retired || f.mode !== '수정')) {
      this.fail('동일 ID가 존재합니다.');
      return;
    }
    if (i?.candidate) {
      this.fail('기존 후보를 먼저 승인·적용 또는 철회해야 합니다.');
      return;
    }
    const next: Item = i
      ? {...i, candidate: {target: i.enabled, stage: '저장', name: f.name.trim(), adapter: data}}
      : {
          route: this.props.id,
          id: f.id.trim(),
          name: f.name.trim(),
          enabled: false,
          rev: 0,
          refs: 0,
          hold: 0,
          protected: false,
          retired: false,
          candidate: {target: true, stage: '저장', adapter: data},
          acks: {}
        };
    this.confirm(
      'Adapter 후보 저장 확인',
      `${f.id} · ${protocolName(f.protocol)} · 통신 설정 ${channels.length}개 · ${f.mode} · 변경 버전 ${i?.rev || 0} · 승인 및 적용 전 적용 설정은 변경되지 않습니다. 바뀐 설정만 다시 만들고 다른 설정은 재시작하지 않습니다.`,
      () => {
        this.setState(s => ({
          items: {...s.items, [k]: next},
          form: null,
          focus: k,
          message: '설정 후보 저장 · 승인 및 적용 전에는 실제 운영에 반영되지 않습니다.',
          error: ''
        }));
        this.followUp(k, mode);
        this.props.onGuard(false, false);
      },
      mode === 'instant' ? '저장 후 즉시 승인' : mode === 'request' ? '저장 후 신청' : '후보 저장'
    );
  };
  private adapterForm = () => {
    const f = this.state.form!;
    const current = this.state.items[key(this.props.id, f.id.trim())];
    return (
      <div className="rv-stack">
        <Panel
          title={`Adapter ${f.mode}`}
          desc="공통 정보와 통신 설정을 정합니다. 하나의 Adapter는 프로토콜 하나만 씁니다. * 표시는 필수 입력 항목입니다."
          action={
            <button
              onClick={() =>
                this.props.requestLeave(() => {
                  this.update({form: null, error: '', message: ''});
                  this.props.onGuard(false, false);
                })
              }
            >
              목록으로
            </button>
          }
        >
          <div className="rv-grid two">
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
              설명
              <input aria-label="Adapter 설명" maxLength={200} value={f.description} placeholder="연계 대상·용도 (선택)" onChange={e => this.formChange({description: e.target.value})} />
            </label>
          </div>
          <p className="rv-caption">
            프로토콜을 바꾸면 통신 설정을 다시 입력합니다. 지원 기능: {familyChannels[f.protocol].in[1]}(수신) · {familyChannels[f.protocol].out[1]}(송신)
            {isJobProtocol(f.protocol) ? ' · 파일·DB Adapter는 처리 단계 거래의 SRC·TGT로 씁니다.' : ''}
          </p>
        </Panel>
        <AdapterChannelEditor
          adapterId={f.id.trim()}
          protocol={f.protocol}
          channels={f.channels}
          issued={f.issued}
          onIssued={issued => this.formChange({issued: issuedSeq([], {in: Math.max(issued.in, f.issued?.in || 0), out: Math.max(issued.out, f.issued?.out || 0)})})}
          onChange={channels => this.formChange({channels})}
          usersOf={k => (current ? channelUsers(this.state.items, current.id, k) : [])}
          canTest={this.can('edit', 'adapters')}
          onTested={(c, r) => this.recordTest(f.id.trim() || '신규 Adapter', c.name, r)}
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
        <Panel title="파일 로그" desc="공통 설정을 상속하고 필요한 경우만 개별 설정합니다.">
          <label>
            로그 레벨
            <select
              aria-label="어댑터 로그 레벨"
              value={f.level}
              onChange={e => this.formChange({level: e.target.value})}
            >
              <option value="상속">환경 기본값 상속 (INFO)</option>
              <CodeOptions group="LOG_LEVEL" only={['DEBUG', 'INFO', 'WARN', 'ERROR']} />
            </select>
          </label>
          <p className="rv-caption">
            적용 레벨 {f.level === '상속' ? 'INFO' : f.level} · 파일 {f.id || 'ADAPTER-ID'}_{today}.log
          </p>
        </Panel>
        <div className="rv-actions msg-form-actions">
          <button
            onClick={() =>
              this.props.requestLeave(() => {
                this.update({form: null, error: '', message: ''});
                this.props.onGuard(false, false);
              })
            }
          >
            취소
          </button>
          {this.saveActions(this.props.id, m => this.saveForm(m))}
        </div>
      </div>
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
      allNodesMatch: matched && !s.excluded.length && s.nodes.every(n => n.state === '정상'),
      generationValid:
        observed &&
        s.nodes.every(n => n.state === '정상' && s.virtualGroupAcks?.[n.id] === ack(n, s.virtualGroupRevision || 0))
    };
  };
  // Offline fixtures only. Production grants must be obtained from the authenticated Client authority.
  private virtualClients = (): string[] =>
    this.state.env === '운영'
      ? []
      : this.state.env === '개발'
        ? ['CLI-DEV-001', 'DEV-ERP-CLIENT']
        : ['CLI-TST-001', 'TEST-ERP-CLIENT'];
  private virtualContext = () => ({authority: this.virtualAuthority(), clients: this.virtualClients()});
  private groupVirtualView = () => {
    const s = this.state,
      a = this.virtualAuthority(),
      mode = a.registered,
      blocked = mode === 'PROD' || !a.trusted || !a.allNodesMatch || !a.generationValid;
    const pending = s.virtualGroupCandidate !== undefined;
    return (
      <Panel
        title="서버군 가상 응답 보호"
        desc="실행 모드는 배포 환경에 고정되며 일반 관리 화면에서 변경할 수 없습니다."
      >
        <div className="rv-grid four">
          <Metric title="등록 운영 모드" value={mode || '미확인'} />
          <Metric title="실행 운영 모드" value={a.runtime || '미확인'} />
          <Metric title="적용 허용" value={a.groupAllowed && !blocked ? 'ON' : 'OFF'} />
          <Metric title="설정 적용" value={pending ? s.virtualGroupStage || '저장' : '변경 후보 없음'} />
        </div>
        {blocked && (
          <div className="rv-alert">
            {mode === 'PROD'
              ? '운영 서버는 관리자 권한과 관계없이 가상 응답을 허용하지 않습니다.'
              : '실행 모드 및 적용 노드 확인 필요'}
          </div>
        )}
        <div className="rv-actions">
          <button
            disabled={blocked || pending || a.groupAllowed}
            title={
              a.groupAllowed ? '이미 서버군 가상 응답이 허용되어 있습니다.' : pending ? '처리 중인 서버군 변경 후보가 있습니다. 먼저 승인·적용하거나 폐기하세요.' : blocked ? '실행 모드·적용 노드 조건을 확인하세요(운영 모드는 허용할 수 없습니다).' : undefined
            }
            onClick={() =>
              this.confirm(
                '서버군 허용 후보 저장',
                `${mode} · ${s.nodes.length}대 · 승인 및 적용 전 적용 허용 OFF`,
                () => this.update({virtualGroupCandidate: true, virtualGroupStage: '저장'}),
                '후보 저장'
              )
            }
          >
            가상 응답 허용
          </button>
          <button
            disabled={pending || !s.virtualGroup || mode === 'PROD'}
            title={
              mode === 'PROD' ? '운영 모드는 항상 차단 상태라 바꿀 것이 없습니다.' : pending ? '처리 중인 서버군 변경 후보가 있습니다. 먼저 승인·적용하거나 폐기하세요.' : !s.virtualGroup ? '이미 서버군 가상 응답이 차단되어 있습니다.' : undefined
            }
            onClick={() =>
              this.confirm(
                '서버군 차단 후보 저장',
                '활성 가상 거래는 실제 TGT로 전환하지 않습니다.',
                () => this.update({virtualGroupCandidate: false, virtualGroupStage: '저장'}),
                '후보 저장'
              )
            }
          >
            가상 응답 차단
          </button>
          {pending && s.virtualGroupStage === '저장' && (
            <button
              disabled={blocked && s.virtualGroupCandidate === true}
              onClick={() =>
                this.confirm(
                  '검증 및 승인 신청',
                  '서버군 허용 설정 변경 · 적용은 별도 적용',
                  () =>
                    this.update({
                      virtualGroupStage:
                        effectiveMode(s.env, s.modes, 'instances') === '승인 필수' ? '승인 대기' : '승인 완료'
                    }),
                  '신청'
                )
              }
            >
              검증 · 승인 신청
            </button>
          )}
          {pending && s.virtualGroupStage === '승인 대기' && (
            <button
              disabled={blocked && s.virtualGroupCandidate === true}
              onClick={() =>
                this.confirm(
                  '서버군 변경 승인',
                  '변경 적용 전 노드 상태를 재확인합니다.',
                  () => this.update({virtualGroupStage: '승인 완료'}),
                  '승인'
                )
              }
            >
              관리자 자체 승인
            </button>
          )}
          {pending && s.virtualGroupStage === '승인 완료' && (
            <button
              disabled={blocked && s.virtualGroupCandidate === true}
              onClick={() => {
                const before = JSON.stringify([
                  s.env,
                  s.nodes,
                  s.observed,
                  s.excluded,
                  s.virtualGroupCandidate,
                  s.virtualGroupStage
                ]);
                this.confirm(
                  '서버군 설정 적용',
                  `${mode} · ${s.nodes.length}대 · ${s.virtualGroupCandidate ? '허용' : '차단'}`,
                  () => {
                    const n = this.state,
                      auth = this.virtualAuthority();
                    if (
                      before !==
                        JSON.stringify([
                          n.env,
                          n.nodes,
                          n.observed,
                          n.excluded,
                          n.virtualGroupCandidate,
                          n.virtualGroupStage
                        ]) ||
                      (n.virtualGroupCandidate === true &&
                        (!auth.trusted || !auth.allNodesMatch || !auth.generationValid || auth.runtime === 'PROD'))
                    ) {
                      this.fail('실행 모드 또는 적용 상태 변경 · 다시 확인하세요.');
                      return;
                    }
                    const rev = (n.virtualGroupRevision || 0) + 1;
                    this.update({
                      virtualGroup: n.virtualGroupCandidate,
                      virtualGroupRevision: rev,
                      virtualGroupAcks: Object.fromEntries(
                        n.nodes.filter(x => x.state === '정상').map(x => [x.id, ack(x, rev)])
                      ),
                      virtualGroupCandidate: undefined,
                      virtualGroupStage: undefined
                    });
                  },
                  '적용'
                );
              }}
            >
              적용
            </button>
          )}
          {pending && (
            <button onClick={() => this.update({virtualGroupCandidate: undefined, virtualGroupStage: undefined})}>
              후보 철회
            </button>
          )}
        </div>
        <p className="rv-caption">
          서버별 모드 및 허용 상태는 인증된 노드 관측으로 확인합니다. 실제 관리 서비스 연결 전에는 로컬 업무 데이터만
          표시합니다.
        </p>
      </Panel>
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
    if (i && (!apiSeed(i) || i.protected || i.candidate)) {
      this.fail('상세 원천이 없거나 기존 후보가 있습니다. 기존 목록 및 원천 계약을 확인하세요.');
      return;
    }
    const d = apiSeed(i);
    this.update({
      apiEdit: d
        ? {
            ...d,
            id: copy ? '' : d.id,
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
    this.props.onGuard(false, false);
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
    if (i && (i.retired || d.mode !== '수정' || i.candidate)) {
      this.fail('거래 코드 중복 또는 기존 후보 확인 필요');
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
    if (!this.props.qaMode && legacyRouteConflict(this.state.items, d, src.protocol)) {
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
      ? {...i, candidate: {target: i.enabled, stage: '저장', name: d.name, api: data}}
      : {
          route: 'apis',
          id: d.id,
          name: d.name,
          enabled: false,
          rev: 0,
          refs: 0,
          hold: 0,
          protected: false,
          retired: false,
          candidate: {target: true, stage: '저장', api: data},
          acks: {}
        };
    this.confirm(
      '거래 후보 저장 확인',
      `${d.id} · ${protocolName(src.protocol)} → ${protocolName(tgt.protocol)} · 모든 변경 재승인 후 적용${d.virtualResponse?.enabled ? ` · 가상 응답 · ${this.state.env} · 허용 Client ${d.virtualResponse.clients.join(', ')} · 실제 TGT 미호출` : ''}`,
      () => {
        this.setState(s => ({
          items: {...s.items, [k]: next},
          apiEdit: null,
          focus: k,
          message: '거래 설정 후보 저장 · 실제 운영 미적용',
          error: ''
        }));
        this.followUp(k, mode);
        this.props.onGuard(false, false);
      },
      mode === 'instant' ? '저장 후 즉시 승인' : mode === 'request' ? '저장 후 신청' : '후보 저장'
    );
  };
  private apiForm = () => {
    const d = this.state.apiEdit!;
    return (
      <Panel title={`거래 ${d.mode}`} desc="SRC·TGT 통신 설정과 Endpoint를 설정합니다. * 표시는 필수 입력 항목입니다.">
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
            this.props.onGuard(false, false);
            this.update({apiEdit: null});
            this.props.route('jobs', false, undefined, openCreateWith({src: ref, ...(d.id ? {id: d.id} : {}), ...(d.name ? {name: d.name} : {})}));
          }}
          onChange={patch => {
            this.update({apiEdit: {...d, ...patch}, error: ''});
            this.props.onGuard(true, false);
          }}
        />
        <ApiSecurityFields
          value={d.security}
          tls={channelOf(this.state.items[key('adapters', d.sourceId)]?.adapter, d.sourceChannel)?.tls}
          protocol={this.apiOptions('IN').find(x => x.id === d.sourceId)?.protocol || ''}
          onChange={security => {
            this.update({apiEdit: {...d, security}, error: ''});
            this.props.onGuard(true, false);
          }}
        />
        <VirtualResponseEditor
          value={d.virtualResponse}
          onChange={v => {
            this.update({apiEdit: {...d, virtualResponse: v}, error: ''});
            this.props.onGuard(true, false);
          }}
          authority={this.virtualAuthority()}
          source={this.apiOptions('IN').find(x => x.id === d.sourceId)?.protocol || ''}
          transfer={d.transferType || 'GENERAL'}
          processing={d.processingMode || 'SYNC'}
          method={d.method}
          clients={this.virtualClients()}
        />
        <div className="rv-actions msg-form-actions">
          {this.state.error && (
            <div className="rv-action-error">
              <Feedback kind="error">{this.state.error}</Feedback>
            </div>
          )}
          <button
            onClick={() =>
              this.props.requestLeave(() => {
                this.update({apiEdit: null, error: '', message: ''});
                this.props.onGuard(false, false);
              })
            }
          >
            취소
          </button>
          {this.saveActions('apis', m => this.saveApi(m), '거래 후보 저장')}
        </div>
      </Panel>
    );
  };
  private openPolicy = (i?: Item, copy = false) => {
    const kind = this.props.id;
    if (!isPolicy(kind)) return;
    if ((i?.candidate || i?.protected) && !copy) {
      this.fail('기존 후보를 먼저 처리하세요.');
      return;
    }
    const source = i?.policy;
    const row = i ? fixtures[kind]?.find(r => r[0] === i.id) : undefined;
    const draft = newPolicy(
      kind,
      copy ? '' : i?.id || '',
      i?.name || '',
      row?.[2] === '응답' ? '응답' : '요청',
      source
    );
    // 저장된 정책 원본이 없는 기존 항목은 상세 화면과 같은 시드로 채워, 상세와 수정 양식이 다른 값을 보이지 않게 한다.
    const seed = i && !source && row ? policySeed(kind, row) : undefined;
    if (seed) {
      draft.description = seed.description;
      if (seed.rules.length) draft.rules = seed.rules.map(r => ({...draft.rules[0], ...r}));
      if (seed.fields) draft.fields = {...draft.fields, ...seed.fields};
    }
    draft.example = !!i && !source && !seed;
    draft.enabled = copy ? true : (i?.enabled ?? true);
    draft.sample = '';
    draft.expected = '';
    this.update({
      policyEdit: {
        kind,
        draft,
        mode: copy ? '복사등록' : i ? '수정' : '등록',
        revision: i?.rev || 0,
        references: i ? referenceCount(this.state.items, i) : 0
      },
      message: '',
      error: ''
    });
  };
  private closePolicy = () =>
    this.props.requestLeave(() => {
      this.update({policyEdit: null, error: '', message: ''});
      this.props.onGuard(false, false);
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
    if (i && (i.retired || edit.mode !== '수정' || i.candidate || i.rev !== edit.revision)) {
      this.fail('ID 중복·폐기·기존 후보 또는 변경 버전을 확인하세요. 입력은 유지됩니다.');
      return;
    }
    if (i && !draft.enabled && (referenceCount(this.state.items, i) || i.protected)) {
      this.fail('보호 설정 또는 사용처가 있어 중지할 수 없습니다.');
      return;
    }
    this.confirm(
      '정책 후보 저장 확인',
      `${draft.id} · ${edit.mode} · 변경 사유: ${draft.reason} · 변경 버전 ${i?.rev || 0} · 현재 적용 설정은 유지됩니다.`,
      () => {
        const policy = {...draft, reason: '', sample: '', expected: '', example: false};
        const next: Item = i
          ? {
              ...i,
              candidate: {target: draft.enabled, stage: '저장', name: draft.name, changeReason: draft.reason, policy}
            }
          : {
              route: edit.kind,
              id: draft.id,
              name: draft.name,
              enabled: false,
              rev: 0,
              refs: 0,
              hold: 0,
              protected: false,
              retired: false,
              candidate: {target: draft.enabled, stage: '저장', changeReason: draft.reason, policy},
              acks: {}
            };
        this.setState(s => ({
          items: {...s.items, [k]: next},
          policyEdit: null,
          focus: k,
          sel: [],
          message: '후보 저장 완료 · 승인 및 적용 전까지 현재 설정 유지',
          error: ''
        }), () => {
          // 상세의 '수정'에서 왔으면 상세로 복귀해 '변경·적용 처리'에서 승인 신청을 이어 간다.
          // 신규·복사 등록은 아직 목록(적용 설정)에 없으므로 이 화면에서 승인 신청·동기화까지 처리한다.
          if (this.props.intent === 'edit') this.props.onExit?.();
        });
        this.followUp(k, mode);
        this.props.onGuard(false, false);
      },
      mode === 'instant' ? '저장 후 즉시 승인' : mode === 'request' ? '저장 후 신청' : '후보 저장'
    );
  };
  private policyDetail = (i: Item) => {
    if (!isPolicy(i.route)) return null;
    const kind = i.route;
    const show = (p: PolicyDraft | undefined, side: string) => (
      <section className="rv-edit">
        <b>{side}</b>
        {p ? (
          <div className="rv-fragment">
            <dl className="rv-policy-values">
              <dt>명칭</dt>
              <dd>{p.name}</dd>
              <dt>방향</dt>
              <dd>{p.direction}</dd>
              <dt>규칙 수</dt>
              <dd>{p.rules.length}건</dd>
              <dt>설명</dt>
              <dd>{p.description || '설명 없음'}</dd>
              {kind === 'traffic-control' && (
                <div className="rv-fragment">
                  <dt>초당 / 60초 한도</dt>
                  <dd>
                    {p.fields.rate} / {p.fields.minute}건
                  </dd>
                  <dt>한 대 / 서버군 동시</dt>
                  <dd>
                    {p.fields.local} / {p.fields.global}건
                  </dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <p className="rv-caption">
            저장된 세부값 없음
          </p>
        )}
      </section>
    );
    return (
      <div className="rv-grid two">
        {show(i.policy, '현재 활성 상세')}
        {show(i.candidate?.policy, '변경 후보 상세')}
      </div>
    );
  };
  /**
   * 타입 있는 거래·Adapter 상세(04 U66). 프로토콜별로 의미 있는 값만 공통 상세 틀로 보이고(`protocol-detail.ts`),
   * 변경 후보가 있으면 달라진 값만 [항목 · 현재 · 변경 후보] 표로 덧붙인다. 원본 HTTP 표본(legacy)은 기존 상세를 쓴다.
   */
  private typedDetail = (i: Item) => {
    const s = this.state,
      build = (x: {api?: ApiRouteDraft; adapter?: AdapterConfig} | undefined) =>
        x?.api ? apiView(i, x.api, s.items, s.env) : x?.adapter ? adapterView(i, x.adapter, s.items) : null;
    const active = i.rev > 0 ? build(i) : null,
      next = build(i.candidate);
    if (!active && !next) return null;
    const computed = next ? candidateDiff(active, next) : [];
    // 계산된 차이가 없으면 신청 당시 고정한 구조화 차이를 쓴다(사유 문장과 별개, 의견서 UI-13).
    const diff = computed.length ? computed : (i.candidate?.changes || []).map(([f, a, b]) => [f, a, b]);
    const base = active || next!;
    const view: DetailView = {
      ...base,
      badges: [...(base.badges || []), ...(next ? [{label: active ? '변경 후보 있음' : '적용 전', tone: 'warning' as const}] : [])],
      sections: [
        ...(next
          ? [
              {
                title: active ? '변경 후보 · 달라지는 값' : '적용 전 신규 설정',
                caption: `${diff.length}건`,
                accent: 'alert' as const,
                table: {columns: ['항목', '현재', '변경 후보'], rows: diff},
                note: diff.length ? '승인·적용 후 변경 후보 값이 적용됩니다.' : '값 변경 없이 사용 여부만 바뀝니다.',
                noteTone: 'muted' as const
              }
            ]
          : []),
        ...base.sections,
        ...(i.rev > 0 ? [auditSection(i.route, i.id)] : [])
      ]
    };
    return <DetailSections view={view} route={this.routeTo} linkDenied={this.linkDenied} hideTitle />;
  };
  /**
   * 기존 거래 표본의 상세(읽기 전용). 공통 상세 체계(DetailSections)로 수신(SRC 전체·허용 조건) → 송신(TGT) →
   * 인증·인가 → 적용 정책 순서로 보여 준다. 다중 SRC 원천을 단일 route draft로 강제 변환하지 않는다.
   */
  private legacyApiDetail = (i: Item) => {
    const row = this.props.selectedRow?.[0] === i.id ? this.props.selectedRow : i.displaySource;
    if (!row) return null;
    const ref = apiReferenceTables[0].slice(1).find(r => r[0] === i.id),
      pol = apiReferenceTables[1].slice(1).find(r => r[0] === i.id);
    const items = this.state.items;
    // SRC·TGT는 '통신 설정' 참조('Adapter ID · 설정명')로 읽는다(04 U79 공통 해석기).
    const parsed = parseTradeRow('apis', row);
    const srcRefs = parsed?.sources || [];
    const srcIds = srcRefs.map(r => resolveRef(items, r).id);
    const srcRows = srcRefs.map((r, n) => {
      const {id, channel} = resolveRef(items, r),
        x = items[key('adapters', id)],
        c = channelOf(x?.adapter, channel);
      return [
        r + (n === 0 ? ' (대표)' : ''),
        x?.name || '미등록',
        c ? receiveLocation(adapterFamily(x), c.endpoint, c.messaging?.destination) : '미확인',
        c ? wireProtocol(adapterFamily(x), c.endpoint, c.tls) : '미확인',
        c?.tls ? (c.tls.mode === 'MTLS' ? 'mTLS 필수' : 'HTTPS') : inboundOf(r)[0]
      ];
    });
    const tgtRef = parsed ? resolveRef(items, parsed.target) : {id: '', channel: ''};
    const tgtId = tgtRef.id,
      tgtPath = [parsed?.targetPath || ''];
    const tgt = items[key('adapters', tgtId)];
    const tgtChannel = channelOf(tgt?.adapter, tgtRef.channel);
    const servers = tgtChannel ? tgtChannel.endpoint.split(',').map(v => v.trim()) : [];
    const clients = String(ref?.[1] || '')
      .split(' / ')
      .map(v => /^(\S+)\s*\(([^/]+)\/([^)]+)\)$/.exec(v.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map(m => [m[1], m[2], m[3]]);
    const policyKind = (id: string) =>
      // 정책 ID 앞 유형 코드로 메뉴를 정한다(04 U50 ID 체계).
      id.startsWith('TRF-')
        ? '호출량·부하 관리'
        : id.startsWith('VAL-')
          ? '값 검증 관리'
          : id.startsWith('FWD-')
            ? '값 설정 관리'
            : id.startsWith('RSP-')
              ? '응답 코드 관리'
              : id.startsWith('LOG')
                ? '로그 설정 관리'
                : '처리 정책';
    const policies = String(pol?.[1] || '')
      .split(',')
      .map(v => v.trim())
      .filter(Boolean)
      .map(id => [id, policyKind(id)]);
    const [method, ...uri] = String(row[2] || '').split(' ');
    const view: DetailView = {
      title: `${row[1]} · ${row[0]}`,
      subtitle: `${method} ${uri.join(' ')} → ${parsed?.target || tgtId} ${tgtPath.join(' ')}`,
      badges: [
        {label: i.enabled ? '사용' : '미사용'},
        {label: `SRC 통신 설정 ${srcRows.length}개`, tone: 'neutral'}
      ],
      sections: [
        {
          title: '기본 정보',
          fields: [
            ['거래 코드', row[0]],
            ['거래 이름', row[1]],
            ['Method', method || '미확인'],
            ['수신 URI', uri.join(' ') || '미확인'],
            ['응답 제한 시간', row[5] || '미확인'],
            ['요청 / 응답 형식', ref?.[4] || '미등록']
          ]
        },
        {
          title: '수신 · SRC Adapter',
          caption: `${srcRows.length}개`,
          accent: 'in',
          table: {columns: ['SRC 통신 설정', 'Adapter 이름', '수신 위치', '프로토콜', '수신 보안'], rows: srcRows},
          note:
            srcRows.length > 1
              ? 'Method·수신 URI는 모든 SRC 통신 설정에 공통입니다.'
              : undefined,
          noteTone: 'muted'
        },
        {
          title: '송신 · TGT Adapter',
          accent: 'out',
          fields: [
            ['TGT Adapter', tgtId ? `${tgtId} · ${tgt?.name || '미등록'}` : '미확인'],
            ['TGT 통신 설정', tgtChannel ? `${tgtChannel.name} (${functionLabel(tgtChannel.fn)})` : '미확인'],
            ['TGT Endpoint', tgtPath.join(' ') || '등록된 TGT 목적지'],
            ['대상 서버', servers.length ? servers.join(', ') : '미확인'],
            ['TGT 응답 대기 제한', tgtChannel?.timeout || '통신 정책 상속']
          ]
        },
        {
          title: '인증 · 인가',
          caption: `허용 Client ${clients.length}개`,
          fields: [
            ['전송 보안', 'SRC 통신 설정별 수신 보안을 따릅니다(위 표) · 이 거래의 추가 조건 없음'],
            ['Scope', ref?.[2] || '미등록'],
            ['값 추출 항목', ref?.[3] || '미등록'],
            ['가상 응답', this.state.env === '운영' ? '사용 불가 · 운영 서버는 강제 차단' : '미사용 · [수정]에서 허용 Client를 정해 켤 수 있습니다']
          ],
          table: {columns: ['Client ID', '연계 시스템', '채널'], rows: clients}
        },
        {
          title: '적용 정책',
          caption: `${policies.length}개`,
          accent: 'result',
          table: {columns: ['정책 ID', '정책 메뉴'], rows: policies}
        },
        auditSection('apis', i.id)
      ],
      links: [
        // 거래 이름은 같을 수 있어 거래 코드로 찾는다.
        {label: '이 거래의 로그', route: 'transaction-logs', conditions: [{label: '거래 코드', value: String(row[0])}]},
        ...srcIds.slice(0, 1).map(id => ({label: `${id} 상세`, route: 'adapters', openId: id})),
        ...(tgtId && tgtId !== srcIds[0] ? [{label: `${tgtId} 상세`, route: 'adapters', openId: tgtId}] : []),
        {label: 'Client 관리', route: 'clients'}
      ]
    };
    return <DetailSections view={view} route={this.routeTo} linkDenied={this.linkDenied} hideTitle />;
  };
  /** 상세 상단 참조 건수. Adapter는 표본 거래 원천 참조(통신 설정 단위)까지 포함해 하단 목록과 일치시킨다. */
  private referenceTotal = (i: Item) => referenceCount(this.state.items, i);
  /** 접속 테스트 실행 기록(감사 이력 대역). 결과 값·비밀은 남기지 않고 실행 사실과 요약만 남긴다. */
  private recordTest = (adapterId: string, channel: string, r: ConnectionTestResult) =>
    this.setState(s => ({
      opsLog: [[new Date().toISOString().slice(11, 19), `${adapterId} · ${channel}`, '접속 테스트', `대상 ${r.rows.length}개`, r.ok ? '성공' : '실패'], ...s.opsLog].slice(0, 20)
    }));
  /**
   * Adapter 상세의 통신 설정 운영(04 U79·U81): 설정별 상태와 [접속 테스트]·[재접속](송신 연결 풀·세션)·[재구동](TCP 리스너·구독 소비자).
   * 명령은 프로토콜별 실제 연결 자원 표(channelOperation)를 따르며 HTTP Server·로컬 디렉터리에는 없다.
   * 재접속·재구동은 '운영 명령' 반영 경로다. 설정을 바꾸지 않고 고른 인스턴스의 그 설정 자원만 새로 만든다:
   * 진행 중 거래는 마감 시간까지 끝내고 신규 거래만 새 연결로 보낸다. 다른 설정·다른 Adapter는 영향이 없다.
   * 권한: 재접속·재구동은 'Adapter 관리:운영 조치'(사유 필수, 감사 이력). 접속 테스트는 저장·반영이 없는 확인이라
   * '등록·수정' 또는 '운영 조치' 중 하나면 된다(등록 담당자가 승인 신청 전에, 운영자가 장애 때 같은 버튼을 쓴다).
   */
  private channelOps = (i: Item) => {
    const s = this.state,
      a = i.adapter;
    if (!a || !a.channels.length || i.rev === 0) return null;
    // 권한이 없는 버튼은 보이지 않는다(04 U88): 재접속·재구동 = 운영 조치, 접속 테스트 = 등록·수정 또는 운영 조치.
    const canOperate = this.can('operate', 'adapters');
    const canTest = canOperate || this.can('edit', 'adapters');
    const reasonOk = s.opsReason.trim().length >= 2;
    const why = (cmd: string) => (!i.enabled ? '사용 중지된 Adapter입니다.' : !reasonOk ? `${cmd} 사유를 입력하세요(2자 이상).` : '');
    const run = (c: (typeof a.channels)[number], cmd: NonNullable<ReturnType<typeof channelCommand>>) => {
      const name = commandLabel(cmd),
        target = s.opsNode || '전체 인스턴스';
      this.confirm(
        `통신 설정 ${name}`,
        `${i.id} · ${c.name} · 대상 ${target} · ${
          cmd === 'RESTART'
            ? '리스너(소비자)를 닫고 다시 엽니다. 진행 중 처리는 마감 시간(최대 30초)까지 마치고, 그동안 새 요청은 다른 인스턴스가 받습니다.'
            : '연결 풀을 새 연결로 교체합니다. 진행 중 거래는 기존 연결로 끝내고 신규 거래만 새 연결을 씁니다.'
        } 다른 설정·다른 Adapter는 재시작하지 않습니다.${
          s.opsNode ? '' : ' 인스턴스마다 차례로 실행하며, 다음 인스턴스로 넘어가기 전에 다른 인스턴스가 정상인지 확인합니다(정상 인스턴스가 없으면 중단).'
        } 같은 설정에 진행 중인 명령·설정 반영이 있으면 서버가 거절합니다. 사유: ${s.opsReason.trim()}`,
        () =>
          this.setState(x => ({
            opsLog: [[new Date().toISOString().slice(11, 19), `${i.id} · ${c.name}`, name, target, '명령 전달 · 인스턴스 결과 대기'], ...x.opsLog].slice(0, 20),
            opsReason: '',
            message: `${i.id} · ${c.name} ${name} 명령을 ${target}에 전달했습니다. 인스턴스별 결과는 아래 운영 기록과 대시보드에서 확인합니다.`,
            error: ''
          })),
        name + ' 실행'
      );
    };
    const test = (c: (typeof a.channels)[number]) => {
      const r = connectionTest(i.id, a.protocol!, c);
      this.recordTest(i.id, c.name, r);
      this.update({message: `${i.id} · ${c.name} 접속 테스트 ${r.ok ? '성공' : '실패'} · ${r.summary}`, error: ''});
    };
    return (
      <Panel title="통신 설정 운영" desc="설정별 상태를 보고 문제가 있는 설정만 재접속·재구동합니다. 설정값은 바뀌지 않으며 승인 없이 즉시 전달되는 운영 명령입니다.">
        {canOperate && (
        <div className="rv-grid two">
          <label>
            대상 인스턴스
            <select aria-label="운영 명령 대상 인스턴스" value={s.opsNode} onChange={e => this.update({opsNode: e.target.value})}>
              {/* 전체: 인스턴스마다 차례로 전달해 모든 노드가 동시에 연결을 끊지 않게 한다. */}
              <option value="">전체</option>
              {s.nodes.map(n => (
                <option key={n.id} value={n.id}>
                  {n.id} · {n.state}
                </option>
              ))}
            </select>
            <small className="rv-caption">전체를 고르면 인스턴스마다 차례로 전달합니다.</small>
          </label>
          <label>
            사유
            <input aria-label="운영 명령 사유" aria-required="true" maxLength={200} value={s.opsReason} placeholder="예: 대상 서버 교체 후 재연결" onChange={e => this.update({opsReason: e.target.value})} />
          </label>
        </div>
        )}
        <table className="rv-table compact channel-ops">
          <thead>
            <tr>
              {['통신 설정 ID', '설정명', '기능', '상태', '대상 서버', ...(canTest ? ['조치'] : [])].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orderChannels(a.channels).map(c => {
              const op = channelCommand(a.protocol, c),
                cmd = op ? commandLabel(op) : '',
                servers = isInbound(c) ? [] : serverStates(i.id, c),
                off = !c.enabled ? '사용 중지된 설정입니다.' : '';
              return (
                <tr key={c.key}>
                  <td>{channelIdFor(i.id, a.channels, c)}</td>
                  <td>{c.name}</td>
                  <td>
                    {functionLabel(c.fn)} · {isInbound(c) ? '수신' : '송신'}
                  </td>
                  <td>
                    <Status value={channelState(i.id, c)} />
                  </td>
                  <td>{servers.length ? `${servers.filter(x => x[1] === '정상').length}/${servers.length} 정상` : c.endpoint}</td>
                  {canTest && (
                  <td>
                    {testable(c) && (
                      <button disabled={!!off} title={off || '저장된 설정으로 대상마다 접속을 확인합니다(업무 전문 없음).'} onClick={() => test(c)}>
                        접속 테스트
                      </button>
                    )}
                    {!canOperate ? null : op ? (
                      <button disabled={!!(why(cmd) || off)} title={why(cmd) || off || undefined} onClick={() => run(c, op)}>
                        {cmd}
                      </button>
                    ) : (
                      <span className="rv-caption" title={noCommandReason(a.protocol, c)}>
                        운영 명령 없음
                      </span>
                    )}
                  </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!!s.opsLog.length && (
          <table className="rv-table compact" aria-label="통신 설정 운영 기록">
            <thead>
              <tr>
                {['시각(UTC)', 'Adapter · 설정', '명령', '대상', '결과'].map(h => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.opsLog
                .filter(r => r[1].startsWith(i.id + ' · '))
                .map((r, n) => (
                  <tr key={n}>
                    {r.map((v, m) => (
                      <td key={m}>{v}</td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </Panel>
    );
  };
  /**
   * 환경 전환은 QA 시뮬레이션 전용. 운영 화면의 환경은 로그인한 서버의 실행 환경(상단 표시)으로 고정되며
   * 환경 간 설정 이동은 '설정 이관 관리' 메뉴에서만 수행한다.
   */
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
  private envPicker = () =>
    this.props.qaMode && (
    <label>
      대상 환경
      <select aria-label="대상 환경" value={this.state.env} onChange={e => this.switchEnv(e.target.value as Env)}>
        <CodeOptions group="ENV" by="name" />
      </select>
    </label>
  );
  private lifecycle = () => {
    const s = this.state,
      integrated = !this.props.qaMode && isConfigurationRoute(this.props.id),
      rows = this.current()
        .filter(
          ([, x]) =>
            !s.query ||
            [x.id, x.name, ...(x.displaySource || [])].some(v =>
              v.toLocaleLowerCase().includes(s.query!.trim().toLocaleLowerCase())
            )
        )
        .filter(
          ([, x]) =>
            s.protocolFilter === 'ALL' ||
            (adapterFamily(x) ??
              (isAdapterProtocol(x.candidate?.adapter?.protocol) ? x.candidate?.adapter?.protocol : undefined)) ===
              s.protocolFilter
        ),
      i =
        integrated || this.props.embedded
          ? this.current().find(([k]) => k === s.focus)?.[1]
          : rows.find(([k]) => k === s.focus)?.[1] || rows[0]?.[1];
    const reasons = i ? this.reasons(i) : [];
    const blockedApi = !!i && !this.props.qaMode && i.route === 'apis' && !apiSeed(i) && !i.candidate?.api;
    const blockedAdapter =
      !!i && integrated && i.route !== 'apis' && i.route.startsWith('adapters') && !adapterSeed(i) && !i.candidate?.adapter;
    const blocked = blockedApi || blockedAdapter;
    // 등록·수정 권한이 없으면 수정·복사등록 버튼이 보이지 않는다(04 U88). 비활성 버튼은 항상 이유를 보인다(AGENTS §1.2):
    // 진행 중 후보 → 보호 항목 → 전체 설정 조회 실패 순.
    const editWhy = (copy: boolean): string => {
      if (!i) return '';
      if (i.candidate)
        return `진행 중인 변경 후보(${i.candidate.stage})가 있습니다. ${copy ? '복사등록' : '수정'}하려면 먼저 후보를 적용하거나 폐기하세요.`;
      if (!copy && i.protected) return '시스템이 관리하는 보호 항목이라 수정할 수 없습니다.';
      if (blocked || (!this.props.qaMode && ((api && !apiSeed(i)) || (adapter && !adapterSeed(i)))))
        return '전체 설정을 서버에서 불러오지 못해 지금은 수정·복사등록할 수 없습니다. 잠시 후 다시 여세요.';
      return '';
    };
    const adapter = this.props.id === 'adapters';
    const policy = isPolicy(this.props.id),
      api = this.props.id === 'apis';
    return (
      <div className="rv-stack">
        {adapter && !(integrated && i) && (
          // 공통 탭 줄: SRC/TGT Adapter. 꺼진 기능 모듈·조회 권한 없는 탭은 보이지 않는다.
          <ScreenTabs
            current={this.props.id}
            tabs={screenTabs[this.props.id]}
            route={id => this.route(id)}
            available={id => menuEnabled(id, effectiveModules(reviewModules())) && (!this.props.permissions || this.props.permissions.can(id, 'view'))}
          />
        )}
        <div hidden={this.props.embedded || (integrated ? !!i : !!this.props.selectedRow && !i?.candidate)}>
          {integrated && isConfigurationRoute(this.props.id) ? (
            // 목록 도구: 엑셀 · 신규 등록. 동기화는 목록에 두지 않는다(사용자 결정 2026-12-18):
            // 해당 항목만 상세의 [동기화], 시스템 전체·다건 선택은 시스템 관리 > 설정 동기화 관리에서 수행한다.
            <ConfigurationList
              preferences={this.props.preferences}
              environment={s.env}
              key={this.props.id + '|' + s.env}
              initialView={this.listViews[this.props.id + '|' + s.env]}
              onViewChange={view => {
                this.listViews[this.props.id + '|' + s.env] = view;
              }}
              searchExtraLabel={adapter ? '통신 설정 ID' : undefined}
              protocolGroup={adapter ? 'ADAPTER_PROTOCOL' : undefined}
              initialConditions={this.props.initialConditions}
              actions={
                <span className="toolbar-action-group">
                  {/* 검토 전용 환경 전환. 제품은 로그인 세션 환경을 사용하므로 검색 조건에 섞지 않는다. */}
                  {this.envPicker()}
                  {this.props.workbook?.supports(this.props.id) && this.can('import') && this.can('edit') && (
                    <ExcelToolbar
                      disabledReason={(this.props.workbook.available ? undefined : '엑셀 서버에 연결되지 않아 사용할 수 없습니다.')}
                      onFile={file => this.update({excelOpen: true, excelFile: file, workbookKind: null, workbookIds: this.listIds(rows.map(([k]) => k))})}
                    />
                  )}
                  {/* 모든 거래를 한 버튼·한 등록 화면에서 시작한다(04 U76·U89): 유형 선택 없이 SRC를 고르면 그에 맞는 입력이 이어진다. */}
                  {this.can('edit') && (
                    <button className="primary" onClick={() => (adapter ? this.openForm() : api ? this.openApi() : this.openPolicy())}>
                      ＋ 신규 등록
                    </button>
                  )}
                </span>
              }
              columns={screens.find(x => x.id === this.props.id)!.columns}
              filters={screens.find(x => x.id === this.props.id)!.filters}
              rows={[
                ...rows.map(([, x]) =>
                  projectConfiguration(
                    x,
                    this.props.id as 'adapters' | 'apis',
                    s.nodes,
                    s.observed,
                    s.items
                  )
                ),
                // 처리 단계 거래(파일·DB·TCP Polling)도 같은 거래 목록에 SRC·TGT·유형과 함께 보인다(04 U76).
                ...(api && this.batchOn() ? batchTradeRows(reviewEvents.listRows?.('jobs') ?? [], reviewEvents.listRows?.('adapter-channels') ?? []) : [])
              ]}
              selected={s.sel}
              // 엑셀 다운로드 ▾: ① 목록(보이는 열 그대로) ② 설정 전체(상세·하위 설정 올리기 양식) ③ 신규 등록 양식(04 U83).
              onExport={excelMode(this.props.id) !== 'none' && this.props.excel && this.can('export') ? (keys, table) => void this.exportList(keys, table) : undefined}
              exportOptions={
                this.props.workbook?.supports(this.props.id)
                  ? [
                      {
                        label: '설정 전체',
                        help: '상세 설정·통신 설정 등 하위 설정(1:N) 전체 · 고쳐서 [엑셀 업로드]',
                        disabledReason: this.props.workbook.available ? undefined : '엑셀 서버에 연결되지 않아 사용할 수 없습니다.',
                        onSelect: keys => this.update({excelOpen: true, excelFile: null, workbookKind: 'EDIT', workbookIds: this.listIds(keys)})
                      },
                      ...(this.can('edit')
                        ? [
                            {
                              label: '신규 등록 양식',
                              help: '빈 양식 · 여러 건을 한 번에 등록',
                              disabledReason: this.props.workbook.available ? undefined : '엑셀 서버에 연결되지 않아 사용할 수 없습니다.',
                              onSelect: (keys: readonly string[]) => this.update({excelOpen: true, excelFile: null, workbookKind: 'NEW', workbookIds: this.listIds(keys)})
                            }
                          ]
                        : [])
                    ]
                  : undefined
              }
              exportDisabled={this.props.excel?.available ? undefined : '엑셀 서버에 연결되지 않아 사용할 수 없습니다.'}
              onOpen={k => (k.startsWith('jobs|') ? this.props.route('jobs', false, undefined, k.slice(5)) : this.update({focus: k}))}
            />
          ) : (
          <Panel
            title="설정 및 적용 상태"
            desc="현재값·변경 후보·인스턴스 적용 결과를 구분합니다. 승인 완료 변경은 상세의 [적용](해당 항목만) 또는 설정 적용 관리(시스템 전체·메뉴 전체·다건 선택)에서 적용합니다."
            action={
              !this.props.selectedRow && (adapter || policy || api) && this.can('edit') ? (
                <div className="rv-actions">
                  <button
                    className="primary"
                    onClick={() => (adapter ? this.openForm() : api ? this.openApi() : this.openPolicy())}
                  >
                    ＋ 신규 등록
                  </button>
                </div>
              ) : undefined
            }
          >
            {!this.props.selectedRow && (
              <div className="rv-toolbar">
                <label>
                  통합 검색
                  <input
                    aria-label="설정 검색"
                    value={s.query || ''}
                    placeholder="ID, 이름, 등록 정보"
                    onChange={e => this.update({query: e.target.value, focus: '', sel: []})}
                  />
                </label>
                {adapter && (
                  <label>
                    프로토콜
                    <select
                      aria-label="프로토콜"
                      value={s.protocolFilter}
                      onChange={e => this.update({protocolFilter: e.target.value, focus: '', sel: []})}
                    >
                      <option value="ALL">전체</option>
                      <CodeOptions group="ADAPTER_PROTOCOL" />
                    </select>
                  </label>
                )}
              </div>
            )}
            <p className="rv-caption">
              {this.props.selectedRow && i
                ? `선택 항목: ${i.id}`
                : `전체 ${this.current().length}건 · 검색 결과 ${rows.length}건`}
            </p>
              <div className="table-scroll" hidden={!!this.props.selectedRow && !!i}>
                <table className="rv-table">
                  <thead>
                    <tr>
                      <th>선택</th>
                      <th>설정 ID / 이름</th>
                      {adapter && <th>프로토콜</th>}
                      <th>현재값</th>
                      <th>후보 / 승인</th>
                      <th>노드 적용</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(([k, x]) => (
                      <tr key={k} className={i?.id === x.id ? 'rv-selected' : ''}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${x.id} 선택`}
                            checked={s.sel.includes(k)}
                            onChange={e =>
                              this.update({sel: e.target.checked ? [...s.sel, k] : s.sel.filter(v => v !== k)})
                            }
                          />
                        </td>
                        <td>
                          <button className="text-link" onClick={() => this.update({focus: k})}>
                            {x.id}
                          </button>
                          <small>{x.name}</small>
                        </td>
                        {adapter && <td>{protocolName(x.adapter?.protocol || x.candidate?.adapter?.protocol)}</td>}
                        <td>{x.enabled ? '사용' : '미사용'}</td>
                        <td>{x.candidate ? <Status value={x.candidate.stage} /> : <span className="muted">없음</span>}</td>
                        <td>
                          <Status value={s.observed ? syncState(x, s.nodes) : '미확인'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            {!rows.length && <p className="rv-caption">조회된 설정이 없습니다.</p>}
          </Panel>
          )}
        </div>
        {i && (
          <Panel
            title={this.props.embedded ? '변경·적용 처리' : `${i.name} · ${i.id}`}
            desc={
              this.props.embedded
                ? `현재 변경 버전 ${i.rev} · 변경 시 ${effectiveMode(s.env, s.modes, i.route)} · 승인 완료 변경은 [적용]로 모든 인스턴스에 적용합니다.`
                : `${label(i.route)} 상세 · 변경 버전 ${i.rev} · 변경 시 ${effectiveMode(s.env, s.modes, i.route)}`
            }
            action={
              <div className="rv-actions">
                {/* 다른 상세 화면(RecordHeader)과 같이 목록 복귀는 상세 머리말 오른쪽에 둔다. 검색·페이지 상태는 보존된다. */}
                {integrated && (
                  <button onClick={() => this.update({focus: '', error: '', message: ''})}>목록으로</button>
                )}
                {(adapter || policy || api) && this.can('edit', i.route) && (
                  <div className="rv-actions">
                    <button
                      title={editWhy(false) || undefined}
                      disabled={!!editWhy(false)}
                      onClick={() =>
                        this.props.onEdit
                          ? this.props.onEdit('edit')
                          : adapter
                            ? this.openForm(i)
                            : api
                              ? this.openApi(i)
                              : this.openPolicy(i)
                      }
                    >
                      수정
                    </button>
                    <button
                      title={editWhy(true) || undefined}
                      disabled={!!editWhy(true)}
                      onClick={() =>
                        this.props.onEdit
                          ? this.props.onEdit('copy')
                          : adapter
                            ? this.openForm(i, true)
                            : api
                              ? this.openApi(i, true)
                              : this.openPolicy(i, true)
                      }
                    >
                      복사등록
                    </button>
                  </div>
                )}
              </div>
            }
          >
            <div className="rv-grid three">
              <Metric title="사용 상태" value={i.enabled ? '사용' : '미사용'} />
              <Metric title="이 설정을 참조하는 항목" value={`${this.referenceTotal(i)}건`} />
              <Metric title="처리 중 거래" value={`${i.hold}건`} />
            </div>
            {referrers(s.items, i).length > 0 && (
              <p className="rv-caption">
                참조 항목:{' '}
                {referrers(s.items, i)
                  .map(r => `${label(r.route)} / ${r.id}`)
                  .join(', ')}
              </p>
            )}
            {policy && (!this.props.embedded || !!i.candidate) && this.policyDetail(i)}
            {api && this.legacyApiDetail(i)}
            {(api || adapter) && this.typedDetail(i)}
            {adapter && this.channelOps(i)}
            {(() => {
              // 영향 거래 일괄 재승인 안내: 후보 저장 단계에서는 예정 목록, 신청 이후에는 묶음 상태를 보여 준다.
              const bundle = i.candidate && i.candidate.stage !== '저장' ? this.bundleOf(i).map(k => s.items[k]) : [];
              const planned = i.candidate?.stage === '저장' ? this.impactedApis(i).map(k => s.items[k]) : [];
              const list = bundle.length ? bundle : planned;
              if (!list.length) return null;
              return (
                <div className="rv-alert info" role="note">
                  <b>{bundle.length ? `함께 재승인되는 거래 ${list.length}건` : `신청 시 함께 재승인할 영향 거래 ${list.length}건`}</b>
                  {' · '}
                  {list
                    .slice(0, 8)
                    .map(a => `${a.id}${bundle.length && a.candidate ? `(${a.candidate.stage})` : ''}`)
                    .join(', ')}
                  {list.length > 8 ? ` 외 ${list.length - 8}건` : ''} · 승인과 [적용]는 이 묶음 전체에 함께 적용됩니다.
                </div>
              );
            })()}
            <div className="rv-actions">
              {/* 사용 중지 권한이 있으면 숨기지 않고, 참조 중이면 비활성화하고 이유를 함께 보여 준다. 권한이 없으면 보이지 않는다(04 U88). */}
              {!blocked && !i.candidate && !i.protected && this.can('status', i.route) && (
                <button
                  disabled={(i.enabled && this.referenceTotal(i) > 0) || !!this.unknownConfig(i)}
                  title={
                    this.unknownConfig(i) ||
                    (i.enabled && this.referenceTotal(i) > 0
                      ? `이 설정을 참조하는 항목 ${this.referenceTotal(i)}건이 있어 사용 중지할 수 없습니다. 참조를 먼저 다른 설정으로 바꾸세요.`
                      : undefined)
                  }
                  onClick={() => this.confirmStage(i)}
                >
                  {i.enabled ? '사용 중지' : '사용 재개'}
                </button>
              )}
              {!blocked && !i.candidate && !i.protected && this.can('status', i.route) && i.enabled && this.referenceTotal(i) > 0 && (
                <span className="rv-caption">사용 중지 불가 · 참조 {this.referenceTotal(i)}건(아래 목록)을 먼저 정리하세요.</span>
              )}
              {i.candidate?.stage === '저장' && this.approvalRequired(i.route) && !this.instantDeny(i.route) && (
                // 시스템 관리자: 승인 메뉴로 이동하지 않고 이 화면에서 바로 승인한다(04 U54). 이력은 '즉시 승인'.
                <button
                  className="primary"
                  title="승인 신청과 승인을 한 번에 기록합니다. 운영 반영은 이어서 [적용]합니다."
                  onClick={() =>
                    this.confirm('즉시 승인', `${i.id} · 시스템 관리자 권한으로 바로 승인합니다. 이력에 '즉시 승인 · ${this.props.user || ''}'으로 남습니다.`, () => this.submit(i, true), '즉시 승인')
                  }
                >
                  즉시 승인
                </button>
              )}
              {i.candidate?.stage === '저장' && this.can('request', i.route) && (
                <button
                  className={this.approvalRequired(i.route) && !this.instantDeny(i.route) ? undefined : 'primary'}
                  onClick={() => this.confirmSubmit(i)}
                >
                  검증 · 승인 신청
                </button>
              )}
              {integrated && i.candidate?.stage === '승인 대기' && this.can('edit', i.route) && (
                <button onClick={() => this.withdraw(i)}
                >
                  신청 취소
                </button>
              )}
              {i.candidate?.stage === '승인 대기' && this.can('approve', i.route) && (
                <button
                  className="primary"
                  disabled={!!this.approveBlocked(i)}
                  title={this.approveBlocked(i) || undefined}
                  onClick={() =>
                    this.confirm(
                      '승인 확인',
                      this.props.qaMode
                        ? `${i.id} · 시안 관리자 승인 권한을 가정합니다. 실제 사용자의 권한을 부여하지 않습니다.`
                        : `${i.id} · 승인 후에도 별도 적용이 필요합니다.`,
                      () => this.approve(i),
                      '승인'
                    )
                  }
                >
                  승인
                </button>
              )}
              {candidatesReady(i.candidate) && this.can('sync', i.route) && (
                // 승인 완료된 이 항목만 적용한다. 적용 권한이 없으면 버튼이 보이지 않는다(04 U52·U88).
                <button
                  className="primary"
                  onClick={() => this.setState({scope: 'OBJECT', sel: [key(i.route, i.id)]}, this.sync)}
                >
                  {this.props.qaMode ? '적용 검토' : '적용'}
                </button>
              )}
              {!blocked && !i.candidate && !reasons.length && s.observed && this.can('delete', i.route) && (
                <button
                  className="rv-danger"
                  disabled={!!this.unknownConfig(i)}
                  title={this.unknownConfig(i) || undefined}
                  onClick={() =>
                    this.confirm(
                      '논리 폐기 후보',
                      `${i.id} · 최신 적용·사용처·점유·보호 조건을 확인합니다. 물리 기록은 보존됩니다.`,
                      () => this.stageAndFollow(i, false, true),
                      this.followLabel(i.route, '폐기')
                    )
                  }
                >
                  삭제
                </button>
              )}
            </div>
            <div className="rv-caption">
              삭제 가능 조건: 사용 중지 상태 · 모든 인스턴스 적용 완료 · 참조 항목·처리 중 거래 없음 · 삭제 권한 확인
            </div>
            {(reasons.length > 0 || !s.observed) && (
              <div className="rv-alert">
                삭제 불가: {(!s.observed ? ['인스턴스 정보 미확인', ...reasons] : reasons).join(' · ')}
              </div>
            )}
            {(() => {
              const last = [...s.history].reverse().find(h => h.target === i.id && h.at);
              return last ? (
                <p className="rv-alert info" role="status">
                  최근 적용 · {last.deployment || '적용 기록'} · 변경 버전 {last.revision} · {last.at} · 결과 {last.result}{' '}
                  <button className="text-link" onClick={() => this.route('deployment-history')}>
                    설정 적용 이력에서 인스턴스별 결과 보기
                  </button>
                </p>
              ) : null;
            })()}
            <details className="rv-details" open={s.history.some(h => h.target === i.id && h.at)}>
              <summary>인스턴스별 적용 상태</summary>
              <div className="rv-ack-list">
                {s.nodes.map(n => (
                  <div key={n.id}>
                    <b>{n.id}</b>
                    <span>기동 {n.boot}회차</span>
                    <Status
                      value={
                        s.observed && (n.state === '정상' || n.state === '점검') && i.acks[n.id] === ack(n, i.rev)
                          ? '적용 완료'
                          : '미확인'
                      }
                    />
                  </div>
                ))}
              </div>
              <button onClick={() => this.route('instances')}>인스턴스 및 재적재 확인</button>
            </details>
            {this.props.qaMode && i.refs + i.hold > 0 && (
              <details className="rv-details">
                <summary>검토용 안전 증거 변경</summary>
                <p className="rv-caption">실제 운영에서는 서버 검증과 종료 증거 없이는 변경할 수 없습니다.</p>
                <button
                  onClick={() =>
                    this.confirm(
                      '안전 증거 확인 가정',
                      `${i.id} · 시안에서만 사용처 및 미종결 점유 해소를 가정합니다.`,
                      () => {
                        this.changeItem(i, {refs: 0, hold: 0});
                        this.notice('안전 증거 가정 반영 · 실제 권위 확인 아님');
                      }
                    )
                  }
                >
                  사용처 및 종료 확인 가정
                </button>
              </details>
            )}
          </Panel>
        )}
        {adapter && (i?.adapter?.protocol === 'KAFKA' || i?.adapter?.protocol === 'RABBITMQ') && (
          <MessagingOperations
            key={s.env + '|' + i.route + '|' + i.id + '|' + i.rev}
            item={i}
            nodes={s.nodes}
            observed={s.observed}
            environment={s.env}
            excluded={s.excluded.length}
            qaMode={this.props.qaMode}
          />
        )}
        {adapter && (!integrated || !!i) && (
          <Panel
            title="인스턴스별 연결 제어"
            desc="사용 중지(설정 변경)와 특정 인스턴스의 수신 포트 일시 중지는 별개입니다."
            action={<button onClick={() => this.route('instances')}>인스턴스에서 제어</button>}
          />
        )}
      </div>
    );
  };
  private nodesView = () => {
    const s = this.state,
      c = capacity(s.nodes, 60, 100),
      n = s.nodes.find(x => x.id === s.portNode);
    const remain = capacity(
      s.nodes.filter(x => x.id !== s.portNode),
      60,
      100
    ).current;
    const targets = Object.values(s.items).filter(
      // 수신 포트 제어는 Server 설정이 있는 Adapter, 송신 제어는 송신 계열 설정이 있는 Adapter(04 U79).
      i => i.route === 'adapters' && !i.retired && !!i.adapter?.channels.some(c => isInbound(c) === (s.portKind !== 'TGT'))
    );
    const target = targets.find(i => i.id === s.portAdapter);
    const portKey = s.portNode + '|' + s.portKind + '|' + s.portAdapter;
    const blocked =
      !s.observed || !n || n.state !== '정상' || s.portKind === 'ADM' || s.shared || !target || remain < 40;
    return (
      <div className="rv-stack">
        {this.groupVirtualView()}
        <Panel
          title="서버군 현황"
          desc="운영 설정의 기준은 DB에 저장된 활성 설정이고, 각 인스턴스는 그 사본을 메모리에 올려 거래를 처리합니다. [설정 일치]가 '최신'이 아니면 [재적재]로 재시작 없이 다시 맞춥니다. 인스턴스가 재기동되면 DB 기준 설정을 다시 읽은 뒤에만 거래를 받습니다."
        >
          <div className="rv-grid five">
            <Metric title="등록" value={s.observed ? `${s.nodes.length}대` : '미확인'} />
            <Metric title="정상" value={s.observed ? `${s.nodes.filter(x => x.state === '정상').length}대` : '미확인'} />
            <Metric
              title="설정 일치"
              value={
                s.observed
                  ? `${s.nodes.filter(x => x.state !== '장애' && x.state !== '적용 대기' && nodeLag(x, s.items) === 0).length} / ${s.nodes.length}대`
                  : '미확인'
              }
            />
            <Metric title="현재 업무 상한 예시" value={s.observed ? `${c.current}건` : '미확인'} />
            <Metric title="추가 1대 장애 예시" value={s.observed ? `${c.additional}건` : '미확인'} />
          </div>
          {this.props.qaMode && (
            <div className="rv-toolbar">
              <label>
                검토용 등록 수
                <select
                  aria-label="검토용 등록 수"
                  value={s.nodes.length}
                  onChange={e => this.resizeNodes(Number(e.target.value))}
                >
                  {[0, 1, 2, 3, 4].map(x => (
                    <option key={x} value={x}>
                      {x}대
                    </option>
                  ))}
                </select>
              </label>
              <label className="rv-check">
                <input type="checkbox" checked={s.observed} onChange={e => this.update({observed: e.target.checked})} />
                등록 정보 수신
              </label>
            </div>
          )}
          <div className="table-scroll">
            <table className="rv-table">
              <thead>
                <tr>
                  <th>인스턴스</th>
                  <th>운영 모드</th>
                  <th>가상 응답</th>
                  <th>상태</th>
                  <th title="DB 운영 설정(권위)과 이 인스턴스 메모리 설정이 같은지">설정 일치</th>
                  <th>노드 한도 예시</th>
                  <th>운영 조치</th>
                </tr>
              </thead>
              <tbody>
                {s.nodes.map(x => (
                  <tr key={x.id}>
                    <td>
                      {x.id}
                      <small>기동 {x.boot}회차</small>
                    </td>
                    <td>{s.observed ? x.runtimeMode || '미확인' : '미확인'}</td>
                    <td>
                      {!this.virtualAuthority().allNodesMatch ||
                      !this.virtualAuthority().generationValid ||
                      !this.virtualAuthority().groupAllowed
                        ? '차단'
                        : '허용'}
                    </td>
                    <td>
                      <Status value={s.observed ? x.state : '미확인'} />
                    </td>
                    <td>
                      <Status
                        value={
                          !s.observed || x.state === '장애'
                            ? '미확인'
                            : nodeLag(x, s.items) === 0 && x.state !== '적용 대기'
                              ? '최신'
                              : `미적용 ${nodeLag(x, s.items) || '전체'}건`
                        }
                      />
                    </td>
                    <td>{x.capacity}건</td>
                    <td>
                      <div className="rv-actions">
                        {this.props.qaMode && (
                          <div className="rv-fragment">
                            <button disabled={!s.observed} onClick={() => this.nodeChange(x.id, '장애')}>
                              장애 가정
                            </button>
                            <button disabled={!s.observed} onClick={() => this.nodeChange(x.id, '적용 대기', true)}>
                              재기동 가정
                            </button>
                          </div>
                        )}
                        {this.can('operate', 'instances') && (
                          <button
                            disabled={!s.observed || !canResync(x, s.items)}
                            title="이 인스턴스에 현재 적용 설정을 다시 적재합니다. 승인 대기 변경은 적용하지 않습니다."
                            onClick={() => this.resync(x.id)}
                          >
                            재적재
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.excluded.length > 0 && (
            <div className="rv-alert">
              제외된 노드 종료·fencing·미종결 점유 증거 미확인 ({s.excluded.length}대) · 삭제 차단
              {this.props.qaMode && (
                <div className="rv-actions">
                  <button
                    onClick={() =>
                      this.confirm(
                        '종료 증거 확인 가정',
                        '시안에서만 실제 종료 및 원격 점유 해소 증거가 확보된 상태를 가정합니다.',
                        () => this.update({excluded: []})
                      )
                    }
                  >
                    안전 종료 증거 확인 가정
                  </button>
                </div>
              )}
            </div>
          )}
        </Panel>
        <Panel
          title="개별 Adapter / 관리 연결 제어"
          desc="실행 전 안전 조건과 영향 범위를 확인합니다."
        >
          <div className="rv-grid two">
            <label>
              대상 노드
              <select aria-label="대상 노드" value={s.portNode} onChange={e => this.update({portNode: e.target.value})}>
                <option value="">선택</option>
                {s.nodes.map(x => (
                  <option key={x.id}>{x.id}</option>
                ))}
              </select>
            </label>
            <label>
              제어 유형
              <select
                aria-label="제어 유형"
                value={s.portKind}
                onChange={e => {
                  const kind = e.target.value as State['portKind'];
                  this.update({
                    portKind: kind,
                    portAdapter:
                      Object.values(s.items).find(
                        i => i.route === 'adapters' && !i.retired && !!i.adapter?.channels.some(c => isInbound(c) === (kind !== 'TGT'))
                      )?.id || ''
                  });
                }}
              >
                <CodeOptions group="PORT_KIND" />
              </select>
            </label>
            {s.portKind !== 'ADM' && (
              <label>
                대상 Adapter
                <select
                  aria-label="제어 대상 Adapter"
                  value={s.portAdapter}
                  onChange={e => this.update({portAdapter: e.target.value})}
                >
                  <option value="">선택</option>
                  {targets.map(i => (
                    <option key={i.id} value={i.id}>
                      {i.id} · {i.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="rv-check">
              <input type="checkbox" checked={s.shared} onChange={e => this.update({shared: e.target.checked})} />
              공유 커넥터 / 풀 가정
            </label>
            <label>
              작업 사유
              <input aria-label="작업 사유" value={s.reason} onChange={e => this.update({reason: e.target.value})} />
            </label>
          </div>
          <p className="rv-caption">
            남은 서버 업무 상한 예시 {s.observed ? `${remain}건` : '미확인'} · 최소 40건 가정 · 실제 원격 점유 및 Drain 검증 별도
          </p>
          <div className="rv-alert">
            {s.portKind === 'ADM'
              ? 'ADM 재시작은 현재 허용되지 않습니다.'
              : s.shared
                ? '공유 자원 영향 전체 확인 전 단독 제어 금지'
                : blocked
                  ? '대상 노드 또는 잔존 용량 조건 미충족'
                  : '전용 자원 가정 · 실행 전 영향/진행 거래 및 승인 재검증 필요'}
          </div>
          <div className="rv-actions">
            <Status value={s.portStates[portKey] || '관측 상태 예시'} />
            <button
              disabled={blocked || !s.reason.trim()}
              title={blocked ? '대상 노드 또는 잔존 용량 조건을 먼저 맞추세요.' : !s.reason.trim() ? '제어 사유를 입력하세요.' : undefined}
              onClick={() =>
                this.confirm(
                  '개별 제어 확인',
                  `${s.portNode} / ${s.portKind} / ${s.portAdapter} · 사유: ${s.reason} · 잔존 상한 예시 ${remain}건 · Drain → 제어 → probe 순서 예시`,
                  () =>
                    this.update({
                      portStates: {...s.portStates, [portKey]: '제어 검토 완료'},
                      message: '시나리오 확인 완료 · 실제 포트 상태는 변경되지 않았습니다.',
                      error: ''
                    }),
                  '제어 검토'
                )
              }
            >
              {target?.adapter?.protocol === 'KAFKA' || target?.adapter?.protocol === 'RABBITMQ'
                ? s.portKind === 'TGT'
                  ? 'Producer 재시작 검토'
                  : 'Consumer 재시작 검토'
                : s.portKind === 'TGT'
                  ? '송신 풀 재생성 검토'
                  : '리스너 재시작 검토'}
            </button>
          </div>
        </Panel>
      </div>
    );
  };
  /**
   * 승인 정책 관리(별도 메뉴). 메뉴 × 환경 매트릭스로 현재 적용 정책을 한눈에 보여 주고, 행을 선택하면
   * 현재 로그인 환경의 정책만 후보 저장 → 검증·승인 → 적용 단계로 변경한다(04 AP01, 권한·감사·검증은 생략 불가).
   */
  private policyView = () => {
    const s = this.state,
      routes = Array.from(new Set(releaseRoutes.map(policyKey))),
      envs: Env[] = ['개발', '검증', '운영'];
    const cell = (env: Env, r: string) => {
      const own = s.modes[env + '|' + r];
      const mode = effectiveMode(env, s.modes, r);
      return (
        <span className={'policy-cell ' + (mode === '승인 필수' ? 'strict' : 'relaxed')}>
          {mode}
          <small>{own && own !== '상속' ? '메뉴 지정' : '환경 기본'}</small>
        </span>
      );
    };
    const steps = ['변경 후보 저장', '검증 · 승인', '적용'];
    return (
      <div className="rv-stack approval-policy">
        <Panel
          title="메뉴별 승인 정책"
          desc="메뉴·환경별로 변경 적용 전 승인이 필요한지 정합니다. 운영 환경 기본은 승인 필수입니다."
        >
          <div className="table-scroll">
            <table className="rv-table policy-matrix">
              <thead>
                <tr>
                  <th>메뉴</th>
                  <th>하위 유형</th>
                  {envs.map(e => (
                    <th key={e} className={e === s.env ? 'current-env' : ''}>
                      {e}
                      {e === s.env && <small> · 현재 환경</small>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {routes.map(r => (
                  <tr
                    key={r}
                    className={'record-row ' + (r === s.routePolicy ? 'rv-selected' : '')}
                    tabIndex={0}
                    onClick={() => this.switchPolicy(r)}
                    onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && this.switchPolicy(r)}
                  >
                    <td>
                      <b>{label(r)}</b>
                    </td>
                    <td>{subLabel(r)}</td>
                    {envs.map(e => (
                      <td key={e} className={e === s.env ? 'current-env' : ''}>
                        {cell(e, r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel
          title={`${label(s.routePolicy)}${subTypes[s.routePolicy] ? ' · ' + subLabel(s.routePolicy) : ''} · ${s.env} 환경 정책 변경`}
          desc="현재 로그인한 환경의 정책만 변경할 수 있습니다. 이미 승인 대기 중인 요청은 자동 승인되지 않습니다."
        >
          <ol className="step-indicator" aria-label="변경 단계">
            {steps.map((t, n) => (
              <li key={t} className={s.policyStage > n ? 'done' : s.policyStage === n ? 'current' : ''}>
                <span>{n + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          <div className="rv-grid three">
            <Metric title="현재 적용" value={effectiveMode(s.env, s.modes, s.routePolicy)} />
            <label>
              변경할 정책
              <select
                aria-label="승인 정책 후보"
                value={s.policyMode}
                onChange={e => {
                  this.update({policyMode: e.target.value as Mode, policyStage: 0});
                  this.props.onGuard(true, false);
                }}
              >
                <CodeOptions
                  group="APPROVAL_MODE"
                  by="name"
                  label={c => (c.code === 'INHERIT' ? `환경 기본 따름 (${s.env === '운영' ? '승인 필수' : '승인 생략'})` : c.name)}
                />
              </select>
            </label>
            <Metric title="진행 상태" value={['저장 전', '승인 대기', '적용 대기'][s.policyStage] || '적용 완료'} />
          </div>
          {/* 승인 정책 등록·수정 권한이 없으면 처리 버튼이 보이지 않는다(04 U88). */}
          {this.can('edit', 'approval-policies') && (
          <div className="rv-actions">
            <button
              disabled={s.policyStage !== 0}
              onClick={() => {
                this.update({policyStage: 1, message: '승인 정책 변경 후보를 저장했습니다. 적용 전까지 현재 정책이 유지됩니다.', error: ''});
                this.props.onGuard(false, false);
              }}
            >
              변경 후보 저장
            </button>
            <button
              disabled={s.policyStage !== 1}
              title={(s.policyStage === 0 ? '먼저 [변경 후보 저장]을 누르세요.' : s.policyStage === 2 ? '이미 검증·승인되었습니다. [적용]을 누르세요.' : undefined)}
              onClick={() =>
                this.confirm(
                  '승인 정책 검증 및 승인',
                  `환경 ${s.env} / 업무 ${label(s.routePolicy)} / 하위 유형 ${subLabel(s.routePolicy)} / 변경 ${effectiveMode(s.env, s.modes, s.routePolicy)} → ${s.policyMode}. 현재 정책 기준으로 검증하고 승인합니다. 적용은 다음 단계에서 합니다.`,
                  () => this.update({policyStage: 2, message: '검증·승인 완료 · 적용 대기', error: ''}),
                  '승인'
                )
              }
            >
              검증 · 승인
            </button>
            <button
              className="primary"
              disabled={s.policyStage !== 2}
              title={(s.policyStage !== 2 ? '변경 후보 저장 → 검증·승인을 마친 뒤 적용할 수 있습니다.' : undefined)}
              onClick={() =>
                this.confirm(
                  '승인 정책 적용',
                  `환경 ${s.env} / 업무 ${label(s.routePolicy)} / 하위 유형 ${subLabel(s.routePolicy)} / 변경 ${effectiveMode(s.env, s.modes, s.routePolicy)} → ${s.policyMode}. 이 환경의 이 정책만 바꿉니다. 이미 승인 대기 중인 요청은 자동 승인되지 않습니다.`,
                  this.applyPolicy,
                  '적용'
                )
              }
            >
              적용
            </button>
          </div>
          )}
        </Panel>
      </div>
    );
  };
  /** 승인·적용 관리 화면 머리(흐름 띠 + 탭, 04 U85). */
  private flowHead = (step: 'approve' | 'apply') => {
    const counts = reviewEvents.flowCounts?.();
    const can = (r: string) => this.props.qaMode || !this.props.permissions || this.props.permissions.can(r, 'view');
    return (
      <>
        <ChangeFlow current={step} counts={counts} canGo={can} go={r => this.props.requestLeave(() => this.route(r))} />
        <ScreenTabs
          current={this.props.id}
          tabs={screenTabs[this.props.id]}
          route={r => this.props.requestLeave(() => this.route(r))}
          available={can}
          counts={{'sync-management': counts?.apply}}
        />
      </>
    );
  };
  /** 반려: 후보를 '저장'으로 돌려 신청자가 고쳐 다시 신청하게 한다(사유 필수). */
  private reject = (list: Item[], reason: string) => {
    const r = reason.trim();
    if (!r || !list.length) return;
    this.setState(s => {
      const items = {...s.items};
      for (const i of list) {
        const cur = items[key(i.route, i.id)];
        if (cur?.candidate?.stage !== '승인 대기') continue;
        items[key(i.route, i.id)] = {...cur, candidate: {...cur.candidate, stage: '저장', rejectedBy: this.props.user, rejectReason: r}};
      }
      return {items, approvalSel: [], rejectReason: ''};
    });
    this.notice(`${list.length}건 반려 · 신청자가 고쳐 다시 승인 신청합니다.`);
  };
  /**
   * 승인 관리 [설정 변경 승인](04 U85): 메뉴마다 흩어진 설정 변경 후보 중 승인 대기를 한곳에서 보고 승인·반려한다.
   * 승인 권한은 대상 메뉴의 승인 권한으로 건마다 판정한다(본인 신청은 시스템 관리자만).
   */
  private changeApprovalView = () => {
    const s = this.state;
    // 행위자는 '이름 (ID)'로 보인다(공통 규칙, 04 U85).
    const accounts = reviewEvents.listRows?.('admin-accounts') || [];
    const person = (id?: string) => (!id ? '—' : `${accounts.find(a => a[0] === id)?.[1] || id} (${id})`);
    // 승인 대기를 위에, 이미 결정된 변경(승인·즉시 승인·시스템 승인·반려)은 아래에 결정 주체와 함께 보인다(04 U54·U85).
    const rank = (i: Item) => (i.candidate?.stage === '승인 대기' ? 0 : 1);
    const pending = Object.values(s.items)
      .filter(i => !!i.candidate && !i.candidate.reapprovalOf && (i.candidate.stage !== '저장' || !!i.candidate.rejectedBy))
      .sort((a, b) => rank(a) - rank(b));
    const waiting = pending.filter(i => i.candidate!.stage === '승인 대기').length;
    const decision = (c: NonNullable<Item['candidate']>) =>
      c.stage === '승인 대기'
        ? '결정 전'
        : c.stage === '저장'
          ? `반려 · ${person(c.rejectedBy)}${c.rejectReason ? ' · ' + c.rejectReason : ''}`
          : /시스템 승인/.test(c.stage)
            ? '시스템 승인(승인 생략 메뉴)'
            : `${c.instant ? '즉시 승인' : '승인'} · ${c.approvedBy || ''}`;
    // 실제로 바뀌는 값(신청 당시 원본·후보의 차이)은 사유와 다른 열이다(의견서 UI-13). 비교 정보가 없으면 그렇게 보인다.
    const rowOf = (i: Item) => [
      label(i.route),
      i.id,
      i.candidate?.name || i.name,
      i.candidate?.retire ? '삭제' : i.rev ? (i.candidate?.target !== i.enabled ? (i.candidate?.target ? '사용 재개' : '사용 중지') : '수정') : '신규',
      changeText(i),
      i.candidate?.changeReason || '—',
      person(i.candidate?.requestedBy),
      i.candidate!.stage === '저장' ? '반려' : i.candidate!.stage,
      decision(i.candidate!)
    ];
    // 롤백 신청(04 U85·UI-04): [적용 이력 › 롤백 요청]이 만든 신청을 같은 목록에서 승인·반려한다. 승인 권한은 '설정 적용 관리:승인'.
    const rbRows = rollbackRequests.map(r => [
      label('sync-management'),
      r.id,
      `설정 버전 ${r.to}로 롤백`,
      '롤백',
      `운영 설정 버전 ${r.current} → 버전 ${r.to}의 내용(새 버전으로 적용)`,
      r.reason || '—',
      person(r.requestedBy),
      r.stage,
      r.stage === '승인 대기' ? '결정 전' : r.stage === '반려' ? `반려 · ${person(r.decidedBy)}${r.rejectReason ? ' · ' + r.rejectReason : ''}` : `승인 · ${r.decidedBy || ''}${r.deployment ? ' · 적용 ' + r.deployment : ''}`
    ]);
    const rbDeny = (r: RollbackRequest) =>
      this.deny('approve', 'deployment-history') ||
      (!this.props.qaMode && !this.props.permissions?.selfApproval && r.requestedBy === this.props.user ? '본인이 신청한 롤백은 승인할 수 없습니다.' : '');
    const rbSel = rollbackRequests.filter(r => r.stage === '승인 대기' && (s.approvalSel || []).includes('rb:' + r.id));
    const sel = (s.approvalSel || []).map(k => s.items[k]).filter((i): i is Item => !!i && i.candidate?.stage === '승인 대기');
    const deny = sel.map(i => this.approveDeny(i)).find(Boolean) || rbSel.map(rbDeny).find(Boolean) || '';
    const selCount = sel.length + rbSel.length;
    // 어느 메뉴에도 승인 권한이 없으면 승인·반려 도구가 보이지 않는다(04 U88). 권한이 있는 메뉴와 없는 메뉴가 섞여 선택되면
    // 버튼은 보이되 비활성 + 이유(선택 상태 사유)로 둔다.
    const approver = permissionMenus().some(m => m.actions.includes('approve') && this.can('approve', m.id));
    // 확인창에는 건수만이 아니라 실제 대상 ID를 보인다(숨은 선택 승인 방지).
    const selIds = [...sel.map(i => i.id), ...rbSel.map(r => r.id)];
    const selText = selIds.slice(0, 6).join(', ') + (selIds.length > 6 ? ` 외 ${selIds.length - 6}건` : '');
    const decideRollbacks = (approve: boolean, reason = '') => {
      for (const r of rbSel) {
        r.stage = approve ? '승인 완료' : '반려';
        r.decidedBy = this.props.user;
        if (!approve) r.rejectReason = reason;
      }
      notifyRollback();
    };
    const keyOf = (r: readonly string[]) => pending.find(i => i.id === r[1] && label(i.route) === r[0]);
    const rbOf = (r: readonly string[]) => (r[3] === '롤백' ? rollbackRequests.find(x => x.id === r[1]) : undefined);
    return (
      <div className="rv-stack">
        {this.flowHead('approve')}
        <p className="muted">
          각 설정 메뉴에서 승인 신청한 변경입니다. 승인하면 [설정 적용 관리 › 적용 대기]로 넘어가고, 반려하면 신청자에게 사유와 함께 돌아갑니다. 승인 생략
          메뉴의 변경은 여기에 오지 않고 바로 적용 대기가 됩니다.
        </p>
        {approver && (
        <div className="rv-toolbar" role="group" aria-label="선택한 변경 처리">
          <span className="rv-caption" role="status">
            선택 {selCount}건
          </span>
          <button
            className="primary"
            disabled={!selCount || !!deny}
            title={!selCount ? '승인할 변경을 선택하세요.' : deny || undefined}
            onClick={() =>
              this.confirm(
                '선택한 변경 승인',
                `${selCount}건(${selText})을 승인합니다. 적용은 [설정 적용 관리]에서 따로 합니다.`,
                () => {
                  sel.forEach(i => this.approve(this.state.items[key(i.route, i.id)]));
                  decideRollbacks(true);
                },
                '승인'
              )
            }
          >
            선택 승인
          </button>
          <label className="inline-field">
            반려 사유
            <input
              aria-label="반려 사유"
              maxLength={500}
              value={s.rejectReason || ''}
              placeholder="예: 대상 서버 IP 확인 필요"
              onChange={e => this.setState({rejectReason: e.target.value})}
            />
          </label>
          <button
            className="danger"
            disabled={!selCount || !(s.rejectReason || '').trim() || !!deny}
            title={!selCount ? '반려할 변경을 선택하세요.' : !(s.rejectReason || '').trim() ? '반려 사유를 입력하세요.' : deny || undefined}
            onClick={() => {
              this.reject(sel, s.rejectReason || '');
              decideRollbacks(false, s.rejectReason || '');
            }}
          >
            선택 반려
          </button>
        </div>
        )}
        <RecordsTable
          preferences={this.props.preferences}
          preferenceEnvironment={s.env}
          columns={['메뉴', '설정 ID', '이름', '변경 구분', '변경 내용', '변경 사유', '신청자', '후보 상태', '결정']}
          filters={[
            {column: 0, label: '메뉴', kind: 'select', primary: true},
            {column: 1, label: '설정 ID', kind: 'text', primary: true},
            {column: 7, label: '후보 상태', kind: 'select', primary: true},
            {column: 6, label: '신청자', kind: 'text'},
            {column: 8, label: '결정', kind: 'text'},
            {column: 3, label: '변경 구분', kind: 'select'},
            {column: 4, label: '변경 내용', kind: 'text'},
            {column: 5, label: '변경 사유', kind: 'text'}
          ]}
          rows={[...rbRows.filter(r => r[7] === '승인 대기'), ...pending.map(rowOf), ...rbRows.filter(r => r[7] !== '승인 대기')]}
          busy={false}
          error=""
          selection={{
            label: '승인 대상',
            purpose: '선택한 변경을 승인하거나 반려합니다',
            isSelected: r => {
              const rb = rbOf(r);
              if (rb) return rb.stage === '승인 대기' && (s.approvalSel || []).includes('rb:' + rb.id);
              const i = keyOf(r);
              if (i?.candidate?.stage !== '승인 대기') return false;
              return !!i && (s.approvalSel || []).includes(key(i.route, i.id));
            },
            onChange: (r, checked) => {
              const rb = rbOf(r);
              const i = rb ? undefined : keyOf(r);
              // 이미 결정된 변경은 고를 수 없다(승인·반려 대상 아님).
              if (rb ? rb.stage !== '승인 대기' : !i || i.candidate?.stage !== '승인 대기') return;
              const k = rb ? 'rb:' + rb.id : key(i!.route, i!.id);
              this.setState(st => ({approvalSel: checked ? [...new Set([...(st.approvalSel || []), k])] : (st.approvalSel || []).filter(x => x !== k)}));
            }
          }}
          onOpen={r => {
            const rb = rbOf(r);
            // 롤백은 기준 적용 이력의 상세(되돌릴 버전의 변경 내용·인스턴스 결과)를 연다.
            if (rb) return this.props.requestLeave(() => this.routeTo('deployment-history', false, undefined, rb.deployment || rb.from));
            const i = keyOf(r);
            // 변경 내용(전/후)은 그 설정 메뉴의 상세에서 본다.
            if (i) this.props.requestLeave(() => this.routeTo(i.route, false, undefined, i.id));
          }}
        />
        {!waiting && !rbRows.some(r => r[7] === '승인 대기') && <p className="rv-caption">승인 대기 중인 설정 변경이 없습니다. 아래는 최근 결정된 변경입니다.</p>}
      </div>
    );
  };
  /**
   * 설정 적용 관리 [적용 대기](r145, 04 U85). 승인된 후보를 메뉴 단위·선택·전체로 실행 노드에 적용한다.
   * 후보 목록은 공통 RecordsTable을 재사용하며, 실행 권한은 '적용' 권한 키로 판정한다(서버 인가가 최종 권위).
   */
  private syncView = () => {
    const s = this.state,
      // 동기화 대상 전부에 대해 그 메뉴의 동기화 권한이 있어야 실행할 수 있다(04 U52).
      syncDeny =
        [...new Set(this.scopePreview().ids.map(k => this.state.items[k]?.route).filter(Boolean))]
          .map(r => this.deny('sync', r as string))
          .find(Boolean) || '',
      preview = this.scopePreview(),
      routes = releaseRoutes as readonly string[];
    // 적용 가능한 후보를 먼저 보인다(대기 건수에서 들어오면 바로 처리할 행이 위에 있다). 후보 준비 상태와 현재 운영 반영 상태는 다른 열이다.
    const pending = Object.entries(s.items)
      .filter(([, x]) => !!x.candidate && routes.includes(x.route))
      .sort(([, a], [, b]) => Number(candidatesReady(b.candidate)) - Number(candidatesReady(a.candidate)));
    const ready = pending.filter(([, x]) => candidatesReady(x.candidate)).length;
    const rowKey = new Map<string, string>();
    const rows = pending.map(([k, x]) => {
      rowKey.set(x.route + '|' + x.id, k);
      return [
        label(x.route),
        x.id,
        x.rev ? x.name : x.candidate?.name || x.name,
        x.candidate?.retire ? '폐기' : x.rev ? '수정' : '신규',
        x.candidate!.stage,
        candidatesReady(x.candidate) ? '적용 가능' : x.candidate!.stage === '저장' ? '승인 신청 전' : '승인 대기',
        // 이 후보가 아니라 지금 운영 중인 설정(변경 버전 n)이 인스턴스에 반영됐는지다. 신규는 운영 중인 설정이 없다.
        !x.rev ? '운영 설정 없음(신규)' : s.observed ? `현재 변경 버전 ${x.rev} · ${syncState(x, s.nodes)}` : '미확인'
      ];
    });
    const mode: ApplyMode = s.applyMode || 'ALL';
    const changes = this.applyChanges(preview.ids);
    const blockers = mode === 'ROLLING' ? rollingBlockers(changes) : [];
    const versions = this.versions();
    const rollbacks = rollbackRequests.filter(r => r.stage === '승인 완료');
    // 적용 권한이 어느 메뉴에도 없으면 [적용] 버튼이 보이지 않는다(04 U88). 권한 없는 메뉴가 범위에 섞이면 비활성 + 이유.
    const applier = routes.some(r => this.can('sync', r));
    const canRollback = this.can('sync', 'deployment-history');
    const keyOf = (r: readonly string[]) => rowKey.get((pending.find(([, x]) => x.id === r[1] && label(x.route) === r[0])?.[1].route || '') + '|' + r[1]) || '';
    // 하려는 일(04 U88 C): 적용·복구 길이 여러 화면에 나뉘어 있어, 이 화면 위에서 목적별로 바로 간다. 조회 권한이 없는 곳은 보이지 않는다.
    const view = (r: string) => this.props.qaMode || !this.props.permissions || this.props.permissions.can(r, 'view');
    const tasks: {label: string; help: string; run: () => void}[] = [
      {label: '메뉴 하나의 변경만 적용', help: "적용 범위를 '메뉴 단위'로 바꿉니다. 대상 메뉴를 고르면 그 메뉴의 승인된 변경만 적용합니다.", run: () => this.update({scope: 'DOMAIN', sel: []})},
      {label: '고른 항목만 적용', help: "적용 범위를 '선택한 항목만'으로 바꿉니다. 아래 표에서 적용할 후보를 체크합니다.", run: () => this.update({scope: 'OBJECT', sel: []})},
      ...(view('deployment-history')
        ? [
            {label: '실패한 인스턴스만 다시 적용', help: '적용 이력에서 부분 적용·적용 실패 회차를 열고 [실패 인스턴스만 재적용]을 누릅니다.', run: () => this.props.requestLeave(() => this.route('deployment-history'))},
            {label: '이전 버전으로 되돌리기', help: '적용 이력에서 되돌릴 버전의 회차를 열고 [롤백 요청]을 누릅니다. 승인 후 이 화면에서 [롤백 적용]합니다.', run: () => this.props.requestLeave(() => this.route('deployment-history'))}
          ]
        : []),
      ...(view('instances')
        ? [{label: '인스턴스 하나 설정 맞추기', help: '인스턴스 관리에서 그 인스턴스를 열고 [재적재]합니다. 운영 버전으로 다시 맞출 뿐 새 버전을 올리지 않습니다.', run: () => this.props.requestLeave(() => this.route('instances'))}]
        : [])
    ];
    return (
      <div className="rv-stack">
        {this.flowHead('apply')}
        <nav className="task-links" aria-label="하려는 일">
          <span className="muted">하려는 일</span>
          {tasks.map(t => (
            <button key={t.label} type="button" className="text-link" title={t.help} onClick={t.run}>
              {t.label}
            </button>
          ))}
        </nav>
        {s.lastDeployment && (
          <p className="rv-alert info" role="status">
            적용 ID {s.lastDeployment}의 인스턴스별 결과는 적용 이력에서 확인합니다.{' '}
            <button type="button" className="link" onClick={() => this.routeTo('deployment-history', false, undefined, s.lastDeployment)}>
              적용 결과 보기
            </button>
          </p>
        )}
        <section className="rv-panel" aria-label="적용 범위">
          <div className="rv-toolbar">
            {this.envPicker()}
            <label>
              적용 범위
              <select
                aria-label="적용 범위"
                value={s.scope}
                onChange={e => this.update({scope: e.target.value as State['scope'], sel: []})}
              >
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
            <span className="rv-caption" role="status">
              적용 대상 {preview.ids.length}건{s.scope !== 'OBJECT' && ' (적용 범위 기준 · 표 검색과 무관)'}
              {preview.excluded.length > 0 && ` · 미승인/미검증 제외 ${preview.excluded.length}건`}
            </span>
            {applier && (
            <button
              className="primary"
              disabled={!!preview.error || !preview.ids.length || !!syncDeny || blockers.length > 0}
              title={
                preview.error ||
                (!preview.ids.length ? '적용할 승인 완료 후보가 없습니다.' : syncDeny || (blockers.length ? '순차 적용을 할 수 없는 변경이 있습니다. 전체 동시 적용을 쓰세요.' : undefined))
              }
              onClick={this.sync}
            >
              {this.props.qaMode ? '적용 검토' : '적용'}
            </button>
            )}
            {applier && syncDeny && <span className="rv-caption">{syncDeny}</span>}
          </div>
          {/* 적용 계획(04 U86): 무엇을·어디에·어떤 순서로·버전이 어떻게 바뀌는지·서비스 영향을 적용 전에 한눈에 보인다. */}
          <dl className="apply-plan" aria-label="적용 계획">
            <div>
              <dt>운영 설정 버전</dt>
              <dd>
                현재 <b>{versions.current}</b> → 적용 후 <b>{versions.target}</b>
              </dd>
            </div>
            <div>
              <dt>적용 인스턴스</dt>
              <dd>
                {mode === 'ROLLING' ? (
                  <ol className="apply-order" aria-label="순차 적용 순서">
                    {s.nodes.map(n => (
                      <li key={n.id}>
                        {n.id}
                        {n.state !== '정상' && <small> {n.state}</small>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <>
                    게이트웨이 {s.nodes.length}대 동시 ({s.nodes.map(n => n.id + (n.state === '정상' ? '' : ' ' + n.state)).join(' · ')})
                  </>
                )}
                <small className="muted"> · 관리 전용 인스턴스는 거래 설정을 쓰지 않아 제외 · Drain·점검 인스턴스는 복귀할 때 받음</small>
              </dd>
            </div>
            <div>
              <dt>서비스 영향</dt>
              <dd>
                <ul>
                  {applyImpactNotes(mode, changes).map(t => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </dd>
            </div>
            <div>
              <dt>재기동</dt>
              <dd>{restartRule} 재기동은 적용이 아니므로 승인된 변경은 여기서 [적용]해야 운영에 반영됩니다.</dd>
            </div>
          </dl>
          {blockers.length > 0 && (
            <div className="rv-alert warning" role="alert">
              <b>순차 적용 불가</b> · 아래 변경은 인스턴스마다 버전이 섞이면 거래 결과가 달라져 전체 동시 적용만 할 수 있습니다.
              <ul>
                {blockers.map(t => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="muted apply-target">
            한 대만 현재 운영 버전으로 다시 맞추려면{' '}
            <button type="button" className="link" onClick={() => this.props.requestLeave(() => this.route('instances'))}>
              인스턴스 관리 › 재적재
            </button>
            , 지난 적용에서 실패한 인스턴스만 다시 하려면{' '}
            <button type="button" className="link" onClick={() => this.props.requestLeave(() => this.route('deployment-history'))}>
              적용 이력 › 실패 인스턴스만 재적용
            </button>
            . 특정 인스턴스에만 새 버전을 계속 두는 적용은 없습니다(같은 거래가 인스턴스마다 다르게 처리되므로).
          </p>
        </section>
        <RecordsTable
          preferences={this.props.preferences}
          preferenceEnvironment={s.env}
          columns={['메뉴', '설정 ID', '이름', '변경 구분', '후보 상태', '적용 준비', '현재 운영 반영']}
          filters={[
            {column: 0, label: '메뉴', kind: 'select', primary: true},
            {column: 1, label: '설정 ID', kind: 'text', primary: true},
            {column: 5, label: '적용 준비', kind: 'select', primary: true},
            {column: 3, label: '변경 구분', kind: 'select'},
            {column: 4, label: '후보 상태', kind: 'select'},
            {column: 6, label: '현재 운영 반영', kind: 'text'}
          ]}
          rows={rows}
          busy={false}
          error=""
          selection={
            s.scope === 'OBJECT'
              ? {
                  label: '적용 대상',
                  purpose: '선택한 승인 후보만 적용합니다',
                  isSelected: r => s.sel.includes(keyOf(r)),
                  onChange: (r, checked) => {
                    const k = keyOf(r);
                    // 전체 선택은 행마다 호출되므로 이전 상태 기준으로 누적한다.
                    if (k)
                      this.setState(st => ({
                        sel: checked ? (st.sel.includes(k) ? st.sel : [...st.sel, k]) : st.sel.filter(v => v !== k)
                      }));
                  }
                }
              : undefined
          }
          onOpen={r => {
            const x = pending.find(([, v]) => v.id === r[1] && label(v.route) === r[0])?.[1];
            // 그 설정의 상세(변경 전·후·적용 상태)로 바로 연다. 상세의 [목록으로]로 그 메뉴 목록에 돌아간다.
            if (x) this.props.requestLeave(() => this.routeTo(x.route, false, undefined, x.id));
          }}
        />
        <p className="rv-caption" role="status">
          후보 {pending.length}건 중 적용 가능 {ready}건{pending.length > ready && ` · 나머지 ${pending.length - ready}건은 승인 전이라 적용할 수 없습니다`}
        </p>
        {rollbacks.length > 0 && (
          <section className="rv-panel" aria-label="승인된 롤백">
            <h3>승인된 롤백</h3>
            <ul className="rollback-list">
              {rollbacks.map(r => (
                <li key={r.id}>
                  <span>
                    <b>{r.id}</b> 설정 버전 {r.to}로 롤백 · 신청 당시 운영 버전 {r.current} · 승인 {r.decidedBy || '—'}
                  </span>
                  {canRollback && (
                    <button className="primary" title="전체 동시 적용으로 새 설정 버전을 만듭니다." onClick={() => this.applyRollback(r)}>
                      롤백 적용
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {/* 적용 결과는 [적용 이력] 탭(인스턴스별 결과)에서 본다. 이 화면에 중복 표를 두지 않는다(04 U85). */}
      </div>
    );
  };
  private rolesView = () => {
    const s = this.state,
      g = s.group;
    const rights = ['조회', '등록', '수정', '삭제', '승인', '적용', '운영 제어', '민감 조회'];
    return (
      <Panel
        title="권한 그룹 관리"
        desc="메뉴·행위·데이터 범위를 분리합니다. 미부여는 거부, 명시 거부가 우선입니다."
        action={
          <button
            className="primary"
            disabled={!!g}
            onClick={() => {
              this.update({group: {id: '', name: '', scope: '개발', rights: {}, assigned: 0, protected: false}});
              this.props.onGuard(true, false);
            }}
          >
            ＋ 그룹 등록
          </button>
        }
      >
        <div className="table-scroll">
          <table className="rv-table">
            <thead>
              <tr>
                <th>그룹</th>
                <th>범위</th>
                <th>배정</th>
                <th>조작</th>
              </tr>
            </thead>
            <tbody>
              {s.groups.map(x => (
                <tr key={x.id}>
                  <td>
                    {x.name}
                    <small>{x.id}</small>
                  </td>
                  <td>{x.scope}</td>
                  <td>{x.assigned}명</td>
                  <td>
                    {x.protected ? (
                      <span className="muted">보호 그룹</span>
                    ) : (
                      <div className="rv-actions">
                        <button
                          disabled={!!g}
                          onClick={() => {
                            this.update({group: {...x, editingId: x.id, rights: {...x.rights}}});
                            this.props.onGuard(true, false);
                          }}
                        >
                          수정
                        </button>
                        <button
                          disabled={!!g}
                          onClick={() => {
                            this.update({
                              group: {...x, id: '', name: '', assigned: 0, protected: false, rights: {...x.rights}}
                            });
                            this.props.onGuard(true, false);
                          }}
                        >
                          복사등록
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {g && (
          <div className="rv-edit">
            <div className="rv-grid two">
              <IdField
                screen="role-groups"
                label="그룹 ID"
                value={g.id}
                disabled={!!g.editingId}
                existing={s.groups.filter(x => x.id !== g.editingId).map(x => x.id)}
                showError={!!s.error}
                onChange={v => this.update({group: {...g, id: v}})}
              />
              <label>
                그룹 이름
                <input aria-label="그룹 이름" aria-required="true" maxLength={80} value={g.name} onChange={e => this.update({group: {...g, name: e.target.value}})} />
              </label>
              <label>
                환경 범위
                <select value={g.scope} onChange={e => this.update({group: {...g, scope: e.target.value}})}>
                  <CodeOptions group="ENV" by="name" />
                </select>
              </label>
              <label>
                업무 메뉴
                <select value={s.rightsMenu} onChange={e => this.update({rightsMenu: e.target.value})}>
                  {screens
                    .filter(x => x.id !== 'dashboard')
                    .map(x => (
                      <option value={x.id} key={x.id}>
                        {x.title}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <div className="rv-grid two">
              {rights.map(a => (
                <label key={a}>
                  {a}
                  <select
                    aria-label={a + ' 권한'}
                    value={g.rights[s.rightsMenu + '|' + a] || '미부여'}
                    onChange={e =>
                      this.update({group: {...g, rights: {...g.rights, [s.rightsMenu + '|' + a]: e.target.value}}})
                    }
                  >
                    <CodeOptions group="GRANT_STATE" by="name" />
                  </select>
                </label>
              ))}
            </div>
            <p className="rv-caption">
              적용 권한 미리보기(단일 그룹):{' '}
              {rights.filter(a => g.rights[s.rightsMenu + '|' + a] === '허용').join(', ') || '허용 없음'}. 실제 복수
              그룹/범위·보안 epoch 검증은 서버 소유입니다.
            </p>
            <div className="rv-actions">
              <button
                onClick={() => {
                  this.props.requestLeave(() => {
                    this.update({group: null, error: '', message: ''});
                    this.props.onGuard(false, false);
                  });
                }}
              >
                취소
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (!g.editingId && idError('role-groups', g.id)) {
                    this.fail(idError('role-groups', g.id));
                    return;
                  }
                  if (
                    !g.id.trim() ||
                    !g.name.trim() ||
                    s.groups.some(x => x.id === g.id && (x.protected || x.id !== g.editingId))
                  ) {
                    this.fail('그룹 식별자·이름·중복 및 보호 여부를 확인하세요.');
                    return;
                  }
                  this.update({
                    message:
                      '권한 그룹 입력·적용값 검토 완료 · 후보 영속 저장 및 실제 권한 변경은 수행하지 않았습니다.',
                    group: null,
                    error: ''
                  });
                  this.props.onGuard(false, false);
                }}
              >
                후보 검토
              </button>
            </div>
          </div>
        )}
      </Panel>
    );
  };
  private logsView = () => {
    const s = this.state;
    const path =
      s.logKind === 'gateway'
        ? `logs/${s.logNode}/gateway/gateway_${today}.log`
        : `logs/${s.logNode}/adapters/${s.logAdapter}/${s.logAdapter}_${today}.log`;
    const debug = !s.logInherit && s.logLevel === 'DEBUG';
    // DEBUG 종료 시각은 선택이지만, 고르면 지금부터 24시간 이내여야 한다(밤새 DEBUG가 남아 디스크를 채우는 일을 막는다).
    const untilMs = s.logUntil ? Date.parse(s.logUntil) - Date.now() : 0;
    const untilError = debug && s.logUntil && (untilMs <= 0 || untilMs > 24 * 3600_000) ? '종료 시각은 지금부터 24시간 이내로 고르세요.' : '';
    const bodyKb = Number(s.logBodyKb);
    const bodyError = debug && (!/^\d+$/.test(s.logBodyKb) || bodyKb > 64) ? '전문 기록 상한은 0~64KB입니다.' : '';
    return (
      <Panel
        title="로그 파일 위치 확인"
        desc="기본 로그와 어댑터 로그 분리 · UTC ISO-8601 본문 · UTF-8 · 일자/크기 롤링"
      >
        <div className="rv-grid two">
          <label>
            대상 유형
            <select value={s.logKind} onChange={e => this.update({logKind: e.target.value as State['logKind']})}>
              <option value="adapter">Adapter</option>
              <option value="gateway">기본 Gateway 로그</option>
            </select>
          </label>
          <label>
            노드
            <select aria-label="로그 노드" value={s.logNode} onChange={e => this.update({logNode: e.target.value})}>
              <option value="">선택</option>
              {s.nodes.map(n => (
                <option key={n.id}>{n.id}</option>
              ))}
            </select>
          </label>
          {s.logKind === 'adapter' && (
            <label>
              Adapter
              <select value={s.logAdapter} onChange={e => this.update({logAdapter: e.target.value})}>
                {Object.values(s.items)
                  .filter(i => i.route === 'adapters' && !i.retired)
                  .map(i => (
                    <option key={i.id}>{i.id}</option>
                  ))}
              </select>
            </label>
          )}
          <label>
            레벨 설정
            <select
              value={s.logInherit ? '상속' : '직접'}
              onChange={e => this.update({logInherit: e.target.value === '상속'})}
            >
              <option>상속</option>
              <option>직접</option>
            </select>
          </label>
          {!s.logInherit && (
            <label>
              직접 레벨
              <select value={s.logLevel} onChange={e => this.update({logLevel: e.target.value})}>
                <CodeOptions group="LOG_LEVEL" only={['DEBUG', 'INFO', 'WARN', 'ERROR']} />
              </select>
            </label>
          )}
        </div>
        {debug && (
          <div className="rv-grid two">
            <label>
              DEBUG 종료 시각 (선택)
              <input
                type="datetime-local"
                aria-label="DEBUG 종료 시각"
                value={s.logUntil}
                aria-invalid={!!untilError}
                onChange={e => this.update({logUntil: e.target.value})}
              />
              <small className={untilError ? 'field-error' : 'muted'}>
                {untilError || '지나면 각 인스턴스가 이전 수준으로 스스로 돌아갑니다(재기동·DB 조회 없음). 최대 24시간.'}
              </small>
            </label>
            <label>
              전문 기록 상한
              <input aria-label="전문 기록 상한" inputMode="numeric" value={s.logBodyKb} aria-invalid={!!bodyError} onChange={e => this.update({logBodyKb: e.target.value})} />
              <small className={bodyError ? 'field-error' : 'muted'}>
                {bodyError || 'KB · 기본 4, 최대 64, 0이면 Header·Body를 남기지 않습니다. 비밀번호·토큰·키는 어떤 수준에서도 기록하지 않습니다.'}
              </small>
            </label>
          </div>
        )}
        <div className="rv-path">
          <small>파일 경로 예시 · 실제 파일 존재 여부는 별도</small>
          <code>
            {!s.observed
              ? '노드 정보 미확인'
              : !s.nodes.length || !s.nodes.some(n => n.id === s.logNode)
                ? '대상 서버 없음 / 경로 미확인'
                : path}
          </code>
        </div>
        <p className="rv-caption">
          적용 레벨 {s.logInherit ? 'INFO (환경 기본)' : s.logLevel}
          {debug && s.logUntil && !untilError ? ` · ${s.logUntil.replace('T', ' ')}에 이전 수준으로 자동 복귀` : ''}
 · 디스크/큐 포화 및 롤링 보존은 운영 상태에서 확인
          · DB 로그와 독립
        </p>
        <button
          disabled={!!untilError || !!bodyError}
          title={untilError || bodyError || undefined}
          onClick={() => this.update({logSaved: '파일 로그 설정 후보 검토 완료 · 실제 파일 및 적용 상태 변경 없음'})}
        >
          설정 후보 검토
        </button>
        {s.logSaved && <p role="status">{s.logSaved}</p>}
      </Panel>
    );
  };
  render() {
    if (!this.props.active || !support.has(this.props.id)) return null;
    if (this.props.embedded) {
      const s = this.state;
      return (
        <div className="rv-workspace embedded-ops">
          <div
            className="rv-stack"
            ref={el => {
              if (el) el.inert = !!s.confirm;
            }}
          >
            {s.message && (
              <Feedback kind={/부분 적용|미확인|대기|재검증 필요/.test(s.message) ? 'warning' : 'success'}>{s.message}</Feedback>
            )}
            {s.error && <Feedback kind="error">{s.error}</Feedback>}
            {this.lifecycle()}
            {this.props.id === 'log-settings-file' && this.logsView()}
          </div>
          {s.confirm && (
            <ConfirmDialog
              title={s.confirm.title}
              message={s.confirm.message}
              confirmLabel={s.confirm.label}
              details={s.confirm.details}
              returnFocus={s.confirm.trigger}
              onCancel={() => this.update({confirm: null})}
              onConfirm={() => {
                const run = s.confirm!.run;
                this.setState({confirm: null}, run);
              }}
            />
          )}
        </div>
      );
    }
    const s = this.state,
      id = this.props.id,
      integrated = !this.props.qaMode && isConfigurationRoute(id);
    return (
      <div className={'rv-workspace' + (integrated ? ' product-config' : '')}>
        <div
          className="rv-stack"
          ref={el => {
            if (el) el.inert = !!s.confirm;
          }}
        >
          <div
            className="rv-banner"
            hidden={!this.props.qaMode || integrated || id === 'sync-management'}
          >
            <div>
              <b>
                {label(id)} · {id === 'instances' ? '서버 운영' : id === 'approvals' ? '승인 처리' : '변경·적용 관리'}
              </b>
              {this.props.qaMode && <span>검토용 데이터 · 실제 시스템 변경 없음</span>}
            </div>
            {this.props.qaMode && (
            <label>
              검토 환경
              <select
                aria-label="검토 환경"
                value={s.env}
                onChange={e => this.switchEnv(e.target.value as Env)}
              >
                <CodeOptions group="ENV" by="name" />
              </select>
            </label>
            )}
          </div>
          {this.resume && (
            <div className="rv-node-strip">
              <span>Adapter 입력 보존 · 관련 설정 확인 중</span>
              <button onClick={() => this.route(this.resume!.route)}>등록·수정 화면으로 복귀</button>
            </div>
          )}
          {s.message && (
            <Feedback kind={/부분 적용|미확인|대기|재검증 필요/.test(s.message) ? 'warning' : 'success'}>
              {s.message}
            </Feedback>
          )}
          {s.error && !s.apiEdit && <Feedback kind="error">{s.error}</Feedback>}
          {s.exportNote && !s.excelOpen && <Feedback kind="success">{s.exportNote}</Feedback>}
          {s.excelOpen && this.props.workbook?.supports(id) ? (
            <SettingsWorkbook
              key={id + '|' + s.env}
              route={id}
              title={label(id)}
              environment={s.env}
              ids={s.workbookIds || []}
              port={this.props.workbook}
              initialFile={s.excelFile}
              initialDownload={s.workbookKind}
              canEdit={this.can('edit')}
              canImport={this.can('import')}
              canExport={this.can('export')}
              onGuard={this.props.onGuard}
              requestLeave={this.props.requestLeave}
              onClose={() => {
                this.props.onGuard(false, false);
                this.update({excelOpen: false, excelFile: null, workbookKind: null});
              }}
              onSaved={() => this.update({})}
            />
          ) : id === 'instances' ? (
            this.nodesView()
          ) : id === 'approval-policies' ? (
            this.policyView()
          ) : id === 'sync-management' ? (
            this.syncView()
          ) : id === 'change-approvals' ? (
            this.changeApprovalView()
          ) : id === 'role-groups' ? (
            this.rolesView()
          ) : s.policyEdit ? (
            <PolicyReviewEditor
              kind={s.policyEdit.kind}
              draft={s.policyEdit.draft}
              mode={s.policyEdit.mode}
              revision={s.policyEdit.revision}
              references={s.policyEdit.references}
              existingIds={Object.values(s.items)
                .filter(x => x.route === s.policyEdit!.kind)
                .map(x => x.id)}
              onDirty={() => this.props.onGuard(true, false)}
              onCancel={this.closePolicy}
              hideBack={!this.props.qaMode}
              onSave={this.savePolicy}
              actions={run => this.saveActions(this.props.id, run, '후보 저장')}
              items={Object.values(s.items)
                .filter(i => i.route === 'value-extraction' && !i.retired && i.enabled && i.rev > 0)
                .map(i => {
                  const row = fixtures['value-extraction']?.find(r => r[0] === i.id);
                  return {
                    id: i.id,
                    direction: i.policy?.direction || row?.[2] || '요청',
                    // 샘플 시험은 값 추출 관리에 저장된 같은 추출 위치를 쓴다(검증 화면에서 위치를 다시 정의하지 않는다).
                    rules: i.policy?.rules || (row ? policySeed('value-extraction', row)?.rules : undefined)
                  };
                })}
            />
          ) : s.apiEdit ? (
            this.apiForm()
          ) : s.form ? (
            this.adapterForm()
          ) : (
            <div className="rv-stack">
              {id === 'log-settings-file' && this.logsView()}
              {this.lifecycle()}
            </div>
          )}
        </div>
        {s.confirm && (
          <ConfirmDialog
            title={s.confirm.title}
            message={s.confirm.message}
            confirmLabel={s.confirm.label}
            details={s.confirm.details}
            returnFocus={s.confirm.trigger}
            onCancel={() => this.update({confirm: null})}
            onConfirm={() => {
              const run = s.confirm!.run;
              this.setState({confirm: null}, run);
            }}
          />
        )}
      </div>
    );
  }
}
/** 공통 화면(ScreenPage·CatalogPage)이 목록·상세를 직접 그리는 메뉴. 이 시안은 상세의 '변경·적용 처리'만 맡는다. */
const screenPageRoutes = new Set(['clients', 'common-codes', 'common-messages']);
/** 공통 코드·메시지는 전용 화면(CatalogPage)이 변경·적용을 직접 처리하므로 상세 '변경·적용 처리'를 겹쳐 두지 않는다. */
const catalogRoutes = new Set(['common-codes', 'common-messages']);
export const reviewDesign = {
  // 설정 동기화 관리는 별도 업무 목록이 없으므로 검토 구현을 화면 본문으로 직접 사용한다.
  integrated: (id: string) => isConfigurationRoute(id) || id === 'sync-management' || id === 'change-approvals' || id === 'approval-policies',
  // 정책형 메뉴만 전용 입력 화면이 있다. 나머지 설정 메뉴는 상세의 변경·적용 처리와 엑셀로 변경한다.
  editable: (id: string) => isPolicy(id),
  lifecycle: (id: string) =>
    !isConfigurationRoute(id) && id !== 'log-settings' && (releaseRoutes as readonly string[]).includes(id) && !catalogRoutes.has(id),
  supports: (id: string) => support.has(id) && !screenPageRoutes.has(id),
  View: DesignWorkspace
};

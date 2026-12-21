import type {TablePreferenceContextValue} from '../src/shared/ui/tables/table-preferences';
import {TlsPolicyFields, ApiSecurityFields} from './TlsPolicyFields';
import {TlsPolicy, validateTls, validateApiSecurity, effectiveSecurity} from './tls-policy';
import {VirtualResponseEditor} from './VirtualResponseEditor';
import {runtimeMode, VirtualAuthority, validateVirtual} from './virtual-response-model';
import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {
  Protocol,
  isProtocol,
  MessagingFields as MessagingValues,
  defaultMessaging,
  protocolName,
  validateMessaging,
  normalizedMessaging,
  ApiRouteDraft,
  validateRoute,
  routeConflict,
  apiSourceIds,
  topicNames
} from './messaging-model';
import {MessagingFields} from './MessagingFields';
import {MessagingOperations} from './MessagingOperations';
import {reviewEvents} from './review-events';
import {IdField} from '../src/shared/ui/forms/IdField';
import {adapterSystem, adapterTypeCode, idError} from '../src/shared/config/id-standards';
import {ApiRouteReview, RouteOption} from './ApiRouteReview';
import {fixtures} from './fixtures';
import {RecordsTable, type TableViewState} from '../src/shared/ui/tables/RecordsTable';
import {Permissions, type PermAction} from '../src/app/router/permissions';
import {ExcelToolbar} from '../src/shared/ui/ExcelToolbar';
import {ConfigurationList} from '../src/features/configuration-management/components/ConfigurationList';
import {
  ConfigurationWorkbook,
  unconnectedWorkbook
} from '../src/features/configuration-management/components/ConfigurationWorkbook';
import {isConfigurationRoute} from '../src/features/configuration-management/model/configuration-list';
import {projectConfiguration, receiveLocation, wireProtocol} from './configuration-projection';
import {DetailSections} from '../src/shared/ui/pages/DetailSections';
import type {DetailView} from '../src/shared/ui/pages/detail-view';
import {apiReferenceTables} from './api-references';
import {ExcelReview} from './ExcelReview';
import {excelSpecs} from './excel-contract';
import {PolicyReviewEditor} from './PolicyReviewEditor';
import {isPolicy, newPolicy, PolicyDraft, PolicyRoute, labels} from './policy-review-model';
import {policySeed} from './detail-store';
import {screens} from '../src/app/router/catalog';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../src/shared/ui/dialogs/ConfirmDialog';
import {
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
  decisionText
} from './design-model';
/** TGT 원천 표본(02 표 385)의 전체 필드. 목록 '등록 서버' 요약과 달리 상세는 개별 서버를 모두 보여 준다. */
const label = (id: string) => screens.find(s => s.id === id)?.title || id;
const support = new Set<string>([
  ...releaseRoutes,
  ...Object.keys(excelSpecs),
  'instances',
  'approval-policies',
  'approvals',
  'sync-management'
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
  route: (id: string) => void;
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
}
/**
 * 검토 세션 공유 상태. 상세에 포함된 처리 영역과 전용 입력 화면이 같은 후보·승인·적용 상태를 보도록
 * 업무 권위 데이터만 인스턴스 사이에서 동기화한다(화면 입력·선택 상태는 공유하지 않는다).
 */
const sharedKeys = ['items', 'nodes', 'modes', 'history', 'env', 'observed', 'excluded', 'groups', 'portStates'] as const;
let sharedSession: Partial<Record<(typeof sharedKeys)[number], unknown>> | null = null;
const sharedListeners = new Set<(s: Partial<Record<(typeof sharedKeys)[number], unknown>>) => void>();
/**
 * 표본 SRC Adapter의 수신 보안(C260 · 수신 mTLS). 상세 원천이 없는 표시 행도 운영자가 전송 보안·인증서 요청 정책을 보게 한다.
 * 실제 제품은 Adapter TLS 정책(TlsPolicy) 원본을 그대로 표시한다.
 */
const sampleInbound: Record<string, [short: string, full: string]> = {
  'SAH-INT-001': ['HTTPS · 인증서 선택', 'HTTPS · Client 인증서 선택 요청(HTTPS·mTLS 공용) · mTLS 필수 API는 인증서로 다시 판정'],
  'SAH-BAT-001': ['HTTPS · 인증서 선택', 'HTTPS · Client 인증서 선택 요청 · ERP 배치 Client는 인증서 결박'],
  'SAH-EXT-001': ['mTLS + OAuth', 'mTLS 필수(신뢰 CA CRT-EXT-001 체인) + OAuth 추가 필수 · 인증서 미제공 연결은 TLS 단계에서 거절'],
  'SAH-FIN-001': ['mTLS 필수', 'mTLS 필수(신뢰 CA CRT-FIN-001 체인) · 인증서 폐기 확인 HARD_FAIL'],
  'SAH-GOV-001': ['mTLS 필수', 'mTLS 필수(신뢰 CA CRT-GOV-001 체인)'],
  'SAH-PTN-001': ['mTLS + OAuth', 'mTLS 필수 + OAuth 추가 필수 · 인증서와 Client ID 매핑 일치 확인']
};
const inboundOf = (id: string): [string, string] => sampleInbound[id] || ['HTTPS', 'HTTPS · Client 인증서 요청 안 함 · 앱 인증은 API별 OAuth 정책'];
/**
 * 저장된 변경 후보를 다음 단계로 진행한다(04 U54). 화면 버튼·명세 기반 저장(reviewEvents.stage)이 같은 규칙을 쓴다.
 * - 승인 생략 메뉴: 검증 후 시스템 승인 기록.
 * - 승인 필수 + instant: 시스템 관리자의 즉시 승인(이력 '즉시 승인', 신청자=승인자 기록).
 * - 승인 필수 + 신청: 승인 대기.
 * 공통 설정이 영향을 주는 API는 같은 결정으로 함께 재승인한다. 운영 반영은 별도 [동기화]다.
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
  if (!qaMode && i.route === 'apis' && !apiSeed(i) && !c.api) return {error: '전체 API 경로·정책 참조가 확인되지 않아 승인할 수 없습니다.'};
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
  const tail = bundle.length ? ` · 영향 API ${bundle.length}건 함께 ${approved ? '승인' : '재승인 신청'}` : '';
  return {
    items,
    message: (!required
      ? '검증 완료 · 승인 생략 메뉴라 시스템 승인으로 기록했습니다. [동기화]하면 운영에 반영됩니다.'
      : approved
        ? `즉시 승인 완료 · 이력에 '즉시 승인 · ${user}'로 남았습니다. [동기화]하면 운영에 반영됩니다.`
        : '승인 신청 완료 · 승인 권한자가 승인하면 [동기화]로 반영합니다.') + tail
  };
}
/**
 * 명세 기반 등록(record-store)의 변경 후보 저장을 이 시안의 후보·승인·동기화 상태에 등록한다.
 * 다시 저장하면 이전 승인은 무효가 되어 '저장' 단계부터 다시 승인받는다(승인된 내용과 적용 내용 일치 보장).
 */
reviewEvents.stage = (route, id, name, created, follow, enabled) => {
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
  items[k] = {...current, candidate: {target: enabled ?? (created || current.enabled), stage: '저장', name, changeReason: created ? '신규 등록' : '수정'}};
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
interface AdapterForm {
  autoProtection: 'INHERIT' | 'MONITOR' | 'AUTO';
  tls?: TlsPolicy;
  protocol: Protocol;
  messaging: MessagingValues;
  id: string;
  name: string;
  endpoint: string;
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
  message: string;
  error: string;
  confirm: null | {title: string; message: string; run: () => void; label: string; trigger: HTMLElement | null};
  portKind: 'SRC' | 'TGT' | 'ADM';
  portNode: string;
  portAdapter: string;
  shared: boolean;
  reason: string;
  portStates: Record<string, string>;
  groups: Group[];
  group: Group | null;
  rightsMenu: string;
  logNode: string;
  logLevel: string;
  logInherit: boolean;
  logAdapter: string;
  logSaved: string;
  logKind: 'gateway' | 'adapter';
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
    portAdapter: 'SAH-INT-001',
    shared: false,
    reason: '',
    portStates: {},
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
    logAdapter: 'SAH-INT-001',
    logSaved: '',
    logKind: 'adapter'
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
export class DesignWorkspace extends React.Component<Props, State> {
  // 상세에 포함된 처리 영역은 처음 그릴 때부터 선택한 레코드를 대상으로 한다(첫 행으로 대체 금지).
  state = {
    ...init(),
    ...((sharedSession || {}) as Partial<State>),
    focus: this.props.selectedRow ? key(this.props.id, this.props.selectedRow[0]) : ''
  } as State;
  private fromShared = false;
  private onShared = (next: Partial<Record<(typeof sharedKeys)[number], unknown>>) => {
    this.fromShared = true;
    this.setState(next as Pick<State, keyof State>);
  };
  componentDidMount() {
    sharedListeners.add(this.onShared);
    if (this.props.active && this.props.intent) this.applyIntent();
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
        focus: this.props.active && this.props.selectedRow ? key(this.props.id, this.props.selectedRow[0]) : '',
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
  private confirm = (title: string, message: string, run: () => void, label = '확인') => {
    if (this.state.confirm) return;
    this.update({
      confirm: {
        title,
        message,
        run,
        label,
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
      `${i.id} · ${i.enabled ? '신규 거래 차단은 승인·동기화 이후 적용되고 진행 거래는 안전하게 종료합니다.' : '승인·동기화 및 준비 조건 충족 후 신규 거래를 허용합니다.'} 현재 적용 상태는 [동기화] 전까지 유지됩니다.`,
      () => this.stageAndFollow(i, !i.enabled),
      this.followLabel(i.route, i.enabled ? '사용 중지' : '사용 재개')
    );
  /**
   * 공통 설정 변경이 영향을 주는 API(참조 closure). 정책·Adapter 변경은 영향 API 전체를 같은 묶음으로 재승인해야 한다
   * (operational-ui-contract: 모든 API 변경 재승인 · 영향 API 건수/목록 및 일괄 신청·승인 제공).
   */
  private impactedApis = (i: Item) => {
    if (i.route === 'apis') return [] as string[];
    try {
      return affectedApis(this.state.items, this.state.items, [key(i.route, i.id)]);
    } catch {
      return [] as string[];
    }
  };
  /** 승인 모드: 원인 메뉴 또는 API 메뉴 정책 중 하나라도 승인 필수면 묶음 전체가 수동 승인 대상이다. */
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
          ? ` 영향 API ${apis.length}건(${apis.slice(0, 5).join(', ')}${apis.length > 5 ? ` 외 ${apis.length - 5}건` : ''})을 함께 재승인 신청합니다.`
          : '') +
        ' 실제 적용은 상세의 [동기화]로 함께 진행합니다.',
      () => this.submit(i),
      '신청'
    );
  };
  private route = (id: string) => this.props.route(id);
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
        error: e instanceof Error ? e.message : '동기화 대상 확인 실패'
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
    const next: {mode: 'request' | 'instant'; label: string; why: string} | null = !required
      ? {mode: 'request', label: '저장 후 검증', why: this.deny('request', route)}
      : !this.instantDeny(route)
        ? {mode: 'instant', label: '저장 후 즉시 승인', why: ''}
        : {mode: 'request', label: '저장 후 승인 신청', why: this.deny('request', route)};
    return (
      <>
        <button className={next ? undefined : 'primary'} onClick={() => run('save')}>
          {saveLabel}
        </button>
        {next && (
          <button className="primary" disabled={!!next.why} title={next.why || (next.mode === 'instant' ? '저장과 동시에 승인합니다. 이력에 즉시 승인으로 남습니다.' : undefined)} onClick={() => run(next.mode)}>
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
  /** 원인 설정과 함께 움직이는 재승인 API 후보 키 목록. */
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
          // 자동으로 만든 영향 API 재승인 후보는 신청 취소와 함께 제거한다.
          for (const k of bundle) items[k] = {...s.items[k], candidate: undefined};
          return {items};
        });
        this.notice('승인 신청 취소 · 후보 저장 상태' + (bundle.length ? ` · 영향 API 재승인 ${bundle.length}건 취소` : ''));
      },
      '신청 취소'
    );
  };
  /** 행위 권한이 없을 때의 이유(04 U52). QA 시안은 권한을 가정한다. 빈 문자열이면 허용. */
  private deny = (a: PermAction, route: string = this.props.id) =>
    this.props.qaMode || !this.props.permissions ? '' : this.props.permissions.why(route, a);
  /** 승인 불가 이유: 승인 권한 + 본인 신청 제외(업무 분리). */
  private approveDeny = (i: Item) =>
    this.deny('approve', i.route) ||
    (!this.props.qaMode && !this.props.permissions?.selfApproval && i.candidate?.requestedBy && i.candidate.requestedBy === this.props.user
      ? '본인이 신청한 변경은 승인할 수 없습니다. 다른 승인 권한자가 승인합니다.'
      : '');
  private approve = (i: Item) => {
    if (i.candidate?.stage !== '승인 대기') return;
    const bundle = this.bundleOf(i).filter(k => this.state.items[k].candidate?.stage === '승인 대기');
    this.setState(s => {
      const done: Candidate['stage'] = i.candidate!.retire ? '폐기 승인 완료' : '승인 완료';
      const items: Record<string, Item> = {...s.items, [key(i.route, i.id)]: {...i, candidate: {...i.candidate!, stage: done, approvedBy: this.props.user}}};
      // 묶음 승인: 영향 API 재승인을 같은 결정으로 기록한다.
      for (const k of bundle) items[k] = {...s.items[k], candidate: {...s.items[k].candidate!, stage: '승인 완료', approvedBy: this.props.user}};
      return {items};
    });
    this.notice(
      this.props.qaMode ? '관리자 자체 승인 예시 · 승인/적용 권한은 별도입니다.' : '승인 결정 기록 · 동기화 필요'
    );
  };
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
    const plan = JSON.stringify([ids, s.items, s.nodes, s.excluded, s.env, s.modes, s.observed, s.scope]);
    const revisions = ids
      .slice(0, 4)
      .map(k => `${s.items[k].id} 변경 버전 ${s.items[k].rev} → ${s.items[k].rev + 1}`)
      .join(', ');
    const boots = s.nodes
      .slice(0, 4)
      .map(n => `${n.id}(기동 ${n.boot}회차)`)
      .join(', ');
    this.confirm(
      '설정 동기화 확인',
      `${s.scope === 'ALL' ? '시스템 전체' : s.scope === 'DOMAIN' ? '메뉴 전체' : '선택 레코드'} · ${ids.length}개 후보 (${revisions}${ids.length > 4 ? ' 외 ' + (ids.length - 4) + '건' : ''})${excludedText} · 대상 ${s.nodes.length}대${boots ? ' (' + boots + (s.nodes.length > 4 ? ' 외 ' + (s.nodes.length - 4) + '대' : '') + ')' : ''} · ${s.env} 환경. 영향 API ${impacts.length}건${impacts.length ? ' (' + impacts.slice(0, 4).join(', ') + (impacts.length > 4 ? ' 외 ' + (impacts.length - 4) + '건' : '') + ')' : ''} · 확인된 참조만 검증합니다. 전체 승인 서명·서버 적용 확인은 연결된 권위 서비스가 필요합니다.`,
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
            now.scope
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
            nodes: now.nodes.map(n => ({id: n.id, boot: n.boot, applied: n.state === '정상' || n.state === '점검'}))
          });
          this.update({
            items: next,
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
                    ? '동기화 요청 완료 · 인스턴스별 적용 결과 확인'
                    : '동기화 완료 · 인스턴스별 적용 결과 확인'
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
      this.props.qaMode ? '동기화 검토' : '동기화'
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
          state: '동기화 대기' as const,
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
    const messageSource = f.protocol !== 'HTTP' && this.props.id === 'adapters';
    const consumerSlots = valid(f.messaging.workers) ? Number(f.messaging.workers) : 0;
    const prefetch = valid(f.messaging.prefetch) ? Number(f.messaging.prefetch) : 0;
    const ready = s.nodes.filter(n => n.state === '정상').length;
    const show = (v: number) => (s.observed && p.local ? `${v}건` : '미확인');
    const plan = valid(s.planned) && Number(s.planned) <= 20 ? Number(s.planned) : 0;
    const goal = valid(s.goal) ? Number(s.goal) : 0;
    return (
      <Panel title="연결 및 처리 한도" desc="한 대 기준만 설정합니다. 서버 수와 적용값은 자동으로 계산됩니다.">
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
            {f.protocol === 'HTTP' ? (this.props.id === 'adapters' ? '수신 연결' : '송신 연결 풀') : 'Broker 연결 자원'}{' '}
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
          {f.protocol === 'HTTP' ? '물리 연결 합산:' : 'Broker 연결 예산 합산:'}{' '}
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
    if (i?.adapter && !isProtocol(i.adapter.protocol)) {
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
    const old = i ? adapterSeed(i) : undefined;
    this.update({
      error: '',
      message: '',
      form: {
        autoProtection: copy ? 'INHERIT' : old?.autoProtection || 'INHERIT',
        tls: old?.tls ? (copy ? {...old.tls, serverKey: '', trustCa: '', clientKey: ''} : old.tls) : undefined,
        protocol: old?.protocol || 'HTTP',
        messaging: old?.messaging
          ? {...old.messaging, ...(copy ? {credentialRef: '', certificateRef: ''} : {})}
          : defaultMessaging(),
        id: copy ? '' : i?.id || '',
        name: i?.name || '',
        endpoint: old?.endpoint || (i ? fixtures[i.route]?.find(r => r[0] === i.id)?.[2] || '' : ''),
        inherit: old?.inherit ?? true,
        limit: old?.limit || '80',
        policy: old?.policy || 'TRF-ORD-001',
        level: old?.level || '상속',
        mode: copy ? '복사등록' : i ? '수정' : '등록'
      }
    });
    // 양식을 연 것만으로는 변경이 아니다: 이탈 확인은 실제 입력(formChange·onChange)부터 건다.
    this.props.onGuard(false, false);
  };
  private saveForm = (mode: 'save' | 'request' | 'instant' = 'save') => {
    const f = this.state.form!;
    if (
      !f.id.trim() ||
      f.id.length > 64 ||
      /\s|[\x00-\x1f\x7f]/.test(f.id) ||
      !f.name.trim() ||
      !f.endpoint.trim() ||
      (!f.inherit && !valid(f.limit))
    ) {
      this.fail('ID·이름·연결 주소 및 한도 입력을 확인하세요.');
      return;
    }
    if (f.mode !== '수정' && idError(this.props.id, f.id, adapterTypeCode(this.props.id, f.protocol))) {
      this.fail(idError(this.props.id, f.id, adapterTypeCode(this.props.id, f.protocol)));
      return;
    }
    if (!['INHERIT', 'MONITOR', 'AUTO'].includes(f.autoProtection)) {
      this.fail('자동 통제 정책을 확인하세요.');
      return;
    }
    const msgError =
      validateTls(f.tls, this.props.id === 'adapters', f.protocol, f.endpoint) ||
      validateMessaging(f.protocol, this.props.id === 'adapters', f.endpoint, f.messaging);
    if (msgError) {
      this.fail(msgError);
      if (msgError.startsWith('Topic')) {
        const field = document.querySelector<HTMLInputElement>('[aria-label="Topic"]');
        field?.focus();
        field?.scrollIntoView({block: 'center'});
      }
      return;
    }
    const data = {...f, messaging: normalizedMessaging(f.protocol, this.props.id === 'adapters', f.messaging)};
    const policy = this.state.items[key('traffic-control', f.policy)];
    if (!policy || !policy.enabled || policy.retired || !policy.rev) {
      this.fail('현재 사용 가능한 업무 처리 정책을 선택하세요.');
      return;
    }
    const k = key(this.props.id, f.id.trim()),
      i = this.state.items[k];
    if (
      this.state.items[key(this.props.id === 'adapters' ? 'adapters-tgt' : 'adapters', f.id.trim())] ||
      (i && (i.retired || f.mode !== '수정'))
    ) {
      this.fail('동일 ID가 존재합니다.');
      return;
    }
    if (i?.candidate) {
      this.fail('기존 후보를 먼저 승인·동기화 또는 철회해야 합니다.');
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
      `${f.id} · ${protocolName(f.protocol)} · ${f.mode} · 변경 버전 ${i?.rev || 0} · 승인 및 동기화 전 적용 설정은 변경되지 않습니다.`,
      () => {
        this.setState(s => ({
          items: {...s.items, [k]: next},
          form: null,
          focus: k,
          message: '설정 후보 저장 · 승인 및 동기화 전에는 실제 운영에 반영되지 않습니다.',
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
    return (
      <div className="rv-stack">
        <Panel
          title={`${this.props.id === 'adapters' ? 'SRC' : 'TGT'} Adapter ${f.mode}`}
          desc="연결 정보와 공통 정책을 정합니다. * 표시는 필수 입력 항목입니다."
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
            <IdField
              screen={this.props.id}
              label="Adapter ID"
              typeCode={adapterTypeCode(this.props.id, f.protocol)}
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
                onChange={e =>
                  this.formChange({
                    protocol: e.target.value as Protocol,
                    endpoint: '',
                    tls: undefined,
                    messaging: defaultMessaging()
                  })
                }
              >
                <CodeOptions group="ADAPTER_PROTOCOL" />
              </select>
            </label>
            <label>
              {f.protocol !== 'HTTP'
                ? 'Broker 주소 목록 (host:port, 쉼표 구분)'
                : this.props.id === 'adapters'
                  ? '수신 Bind 주소 / 포트'
                  : '대상 Endpoint'}
              <input
                aria-label="연결 주소"
                aria-required="true"
                value={f.endpoint}
                placeholder={
                  f.protocol === 'KAFKA'
                    ? 'kafka.example.invalid:9093'
                    : f.protocol === 'RABBITMQ'
                      ? 'rabbit.example.invalid:5671'
                      : this.props.id === 'adapters'
                        ? '0.0.0.0:8443'
                        : 'https://target.example.invalid:8443'
                }
                onChange={e => this.formChange({endpoint: e.target.value})}
              />
            </label>
          </div>
          <p className="rv-caption">
            {f.protocol === 'HTTP'
              ? '실제 주소 유효성·포트 충돌·TLS·공유 자원 검증은 서버 권위 계약을 적용합니다.'
              : '등록된 동일 클러스터 주소만 사용합니다. SRC는 외부 Broker에서 소비하며 포트를 열지 않습니다.'}
          </p>
        </Panel>
        {f.protocol === 'HTTP' && (
          <TlsPolicyFields
            source={this.props.id === 'adapters'}
            value={f.tls}
            onChange={tls => this.formChange({tls})}
          />
        )}{' '}
        {f.protocol !== 'HTTP' && (
          <Panel title="메시징 설정" desc="프로토콜과 수신/송신 역할에 필요한 항목만 설정합니다.">
            <MessagingFields
              protocol={f.protocol}
              source={this.props.id === 'adapters'}
              value={f.messaging}
              onChange={patch => this.formChange({messaging: {...f.messaging, ...patch}})}
            />
          </Panel>
        )}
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
            onClick={() =>
              this.confirm(
                '서버군 허용 후보 저장',
                `${mode} · ${s.nodes.length}대 · 승인 및 동기화 전 적용 허용 OFF`,
                () => this.update({virtualGroupCandidate: true, virtualGroupStage: '저장'}),
                '후보 저장'
              )
            }
          >
            가상 응답 허용
          </button>
          <button
            disabled={pending || !s.virtualGroup || mode === 'PROD'}
            onClick={() =>
              this.confirm(
                '서버군 차단 후보 저장',
                '활성 가상 API는 실제 TGT로 전환하지 않습니다.',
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
                  '서버군 허용 설정 변경 · 적용은 별도 동기화',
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
                  '서버군 설정 동기화',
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
                  '동기화'
                );
              }}
            >
              동기화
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
  private apiOptions = (direction: 'adapters' | 'adapters-tgt'): RouteOption[] =>
    Object.values(this.state.items)
      .filter(i => i.route === direction && i.enabled && !i.retired && i.rev > 0 && adapterFamily(i) !== undefined)
      .map(i => ({
        id: i.id,
        name: i.name,
        protocol: adapterFamily(i)!,
        destination: i.adapter?.messaging?.destination,
        routingKey: i.adapter?.messaging?.routingKey
      }));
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
    const src = this.apiOptions('adapters').find(x => x.id === d.sourceId),
      tgt = this.apiOptions('adapters-tgt').find(x => x.id === d.targetId);
    if (!src || !tgt) {
      this.fail('사용 중인 SRC·TGT Adapter를 선택하세요.');
      return;
    }
    // 추가 SRC: HTTP 계열만, 활성 SRC, 대표·서로 중복 금지(04 P15). 메시징은 원천별 API로 분리한다.
    const extras = d.extraSources || [];
    const ids = apiSourceIds(d);
    if (extras.length && src.protocol !== 'HTTP') {
      this.fail('추가 수신 Adapter는 HTTP·HTTPS API에서만 사용할 수 있습니다.');
      return;
    }
    if (extras.some(x => !x.id) || new Set(ids).size !== ids.length) {
      this.fail('추가 수신 Adapter를 선택하고 중복을 제거하세요.');
      return;
    }
    if (extras.some(x => this.apiOptions('adapters').find(o => o.id === x.id)?.protocol !== 'HTTP')) {
      this.fail('추가 수신 Adapter는 활성 상태의 HTTP·HTTPS SRC만 선택할 수 있습니다.');
      return;
    }
    const error =
      validateRoute(d, src.protocol, tgt.protocol) ||
      validateApiSecurity(d.security, this.state.items[key('adapters', d.sourceId)]?.adapter?.tls, src.protocol) ||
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
      this.fail('API ID 중복 또는 기존 후보 확인 필요');
      return;
    }
    if (
      src.protocol !== 'HTTP' &&
      !(src.protocol === 'KAFKA' ? topicNames(src.destination || '') : [src.destination]).includes(d.sourcePath)
    ) {
      this.fail('등록된 원천 Topic/Queue를 선택하세요.');
      return;
    }
    if (!this.props.qaMode && legacyRouteConflict(this.state.items, d, src.protocol)) {
      this.fail('등록된 API의 수신 경로와 충돌합니다.');
      return;
    }
    // 같은 수신 Adapter에서 같은 Method·수신 경로를 쓰는 API가 있으면 어떤 API와 충돌하는지 알려 준다.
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
          ? `${clash.id}(${clash.name})가 같은 수신 Adapter에서 ${d.method} ${d.sourcePath}를 이미 사용합니다. 수신 경로 또는 수신 Adapter를 변경하세요.`
          : `${clash.id}(${clash.name})가 같은 수신 원천·조건을 이미 사용합니다. 경로 조건 또는 우선순위를 변경하세요.`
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
      'API 후보 저장 확인',
      `${d.id} · ${protocolName(src.protocol)} → ${protocolName(tgt.protocol)} · 모든 변경 재승인 후 동기화${d.virtualResponse?.enabled ? ` · 가상 응답 · ${this.state.env} · 허용 Client ${d.virtualResponse.clients.join(', ')} · 실제 TGT 미호출` : ''}`,
      () => {
        this.setState(s => ({
          items: {...s.items, [k]: next},
          apiEdit: null,
          focus: k,
          message: 'API 설정 후보 저장 · 실제 운영 미적용',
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
      <Panel title={`API ${d.mode}`} desc="활성 Adapter와 수신·송신 경로를 설정합니다. * 표시는 필수 입력 항목입니다.">
        <ApiRouteReview
          draft={d}
          sourceOptions={this.apiOptions('adapters')}
          targetOptions={this.apiOptions('adapters-tgt')}
          asyncOptions={this.asyncOptions()}
          existingIds={Object.values(this.state.items)
            .filter(x => x.route === 'apis')
            .map(x => x.id)}
          showIdError={!!this.state.error}
          onChange={patch => {
            this.update({apiEdit: {...d, ...patch}, error: ''});
            this.props.onGuard(true, false);
          }}
        />
        <ApiSecurityFields
          value={d.security}
          tls={this.state.items[key('adapters', d.sourceId)]?.adapter?.tls}
          protocol={this.apiOptions('adapters').find(x => x.id === d.sourceId)?.protocol || ''}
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
          source={this.apiOptions('adapters').find(x => x.id === d.sourceId)?.protocol || ''}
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
          {this.saveActions('apis', m => this.saveApi(m), 'API 후보 저장')}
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
          message: '후보 저장 완료 · 승인 및 동기화 전까지 현재 설정 유지',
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
   * 기존 API 표본의 상세(읽기 전용). 공통 상세 체계(DetailSections)로 수신(SRC 전체·허용 조건) → 송신(TGT) →
   * 인증·인가 → 적용 정책 순서로 보여 준다. 다중 SRC 원천을 단일 route draft로 강제 변환하지 않는다.
   */
  private legacyApiDetail = (i: Item) => {
    const row = this.props.selectedRow?.[0] === i.id ? this.props.selectedRow : i.displaySource;
    if (!row) return null;
    const ref = apiReferenceTables[0].slice(1).find(r => r[0] === i.id),
      pol = apiReferenceTables[1].slice(1).find(r => r[0] === i.id);
    const items = this.state.items;
    const srcIds = String(row[4] || '')
      .split(' / ')
      .map(v => v.trim())
      .filter(Boolean);
    const srcRows = srcIds.map((id, n) => {
      const x = items[key('adapters', id)],
        endpoint = x?.adapter?.endpoint || x?.displaySource?.[2] || '';
      return [
        id + (n === 0 ? ' (대표)' : ''),
        x?.name || '미등록',
        receiveLocation(adapterFamily(x), endpoint, x?.adapter?.messaging?.destination),
        wireProtocol(adapterFamily(x), endpoint, x?.adapter?.tls),
        x?.adapter?.tls ? (x.adapter.tls.mode === 'MTLS' ? 'mTLS 필수' : 'HTTPS') : inboundOf(id)[0]
      ];
    });
    const [tgtId, ...tgtPath] = String(row[3] || '').split(' ');
    const tgt = items[key('adapters-tgt', tgtId)];
    const tgtSource = tgt?.displaySource || [];
    const servers = tgt?.adapter ? [tgt.adapter.endpoint] : tgtSource.slice(2, tgtSource.length - 1);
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
      subtitle: `${method} ${uri.join(' ')} → ${tgtId} ${tgtPath.join(' ')}`,
      badges: [
        {label: i.enabled ? '사용' : '미사용'},
        {label: srcRows.length > 1 ? `수신 Adapter ${srcRows.length}개` : '수신 Adapter 1개', tone: 'neutral'}
      ],
      sections: [
        {
          title: '기본 정보',
          fields: [
            ['API ID', row[0]],
            ['API 이름', row[1]],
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
          table: {columns: ['수신 Adapter', '이름', '수신 위치', '프로토콜', '수신 보안'], rows: srcRows},
          note:
            srcRows.length > 1
              ? 'Method·수신 URI는 모든 수신 Adapter에 공통입니다.'
              : undefined,
          noteTone: 'muted'
        },
        {
          title: '송신 · TGT Adapter',
          accent: 'out',
          fields: [
            ['TGT Adapter', tgtId ? `${tgtId} · ${tgt?.name || '미등록'}` : '미확인'],
            ['송신 경로', tgtPath.join(' ') || '등록된 TGT 목적지'],
            ['대상 서버', servers.length ? servers.join(', ') : '미확인'],
            ['TGT 타임아웃', tgtSource[tgtSource.length - 1] || '미확인']
          ]
        },
        {
          title: '인증 · 인가',
          caption: `허용 Client ${clients.length}개`,
          fields: [
            ['전송 보안', 'SRC Adapter별 수신 보안을 따릅니다(위 표) · 이 API의 추가 조건 없음'],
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
        }
      ],
      links: [
        {label: '거래 로그 조회', route: 'transaction-logs'},
        {label: 'Client 관리', route: 'clients'},
        {label: 'SRC Adapter', route: 'adapters'}
      ]
    };
    return <DetailSections view={view} route={id => this.route(id)} hideTitle />;
  };
  /**
   * 기존 Adapter 표본의 상세(읽기 전용). 공통 상세 체계로 연결 정보 → 적용 인스턴스 → 이 Adapter를 사용하는 API
   * 순서로 보여 준다. 목록은 서버·포트를 요약하므로 개별 값은 여기서 모두 표시한다.
   */
  /** 상세 상단 참조 건수. 기존 Adapter 표본은 실제 API 원천 참조 수를 사용해 하단 목록과 일치시킨다. */
  private referenceTotal = (i: Item) => {
    if ((i.route === 'adapters' || i.route === 'adapters-tgt') && i.displaySource && !i.adapter) {
      const n = (fixtures.apis || []).filter(a =>
        i.route === 'adapters' ? String(a[4] || '').split(' / ').includes(i.id) : String(a[3] || '').split(' ')[0] === i.id
      ).length;
      return Math.max(n, referenceCount(this.state.items, i));
    }
    return referenceCount(this.state.items, i);
  };
  private legacyAdapterDetail = (i: Item) => {
    if (!i.displaySource || i.adapter) return null;
    const s = this.state,
      src = i.route === 'adapters',
      row = i.displaySource;
    const certs = fixtures['keys-certificates'] || [];
    const nodeRows = s.nodes.map(n => [
      n.id,
      `기동 ${n.boot}회차`,
      s.observed ? n.state : '미확인',
      s.observed && (n.state === '정상' || n.state === '점검') && i.acks[n.id] === ack(n, i.rev) ? '적용 완료' : '미확인'
    ]);
    const apis = (fixtures.apis || []).filter(a =>
      src ? String(a[4] || '').split(' / ').includes(i.id) : String(a[3] || '').split(' ')[0] === i.id
    );
    // 상세는 최대 10개만 보여 주고 나머지는 API 등록 관리 검색으로 안내한다(긴 표로 화면 판단을 방해하지 않음).
    const apiRows = apis.slice(0, 10).map(a => [a[0], a[1], a[2], src ? String(a[3]).split(' ')[0] : String(a[4])]);
    const apiMore = apis.length > 10 ? `외 ${apis.length - 10}개는 API 등록 관리에서 ${src ? 'SRC' : 'TGT'} ${i.id}로 검색하세요.` : undefined;
    let view: DetailView;
    if (src) {
      const [bind, port] = String(row[2] || '').split(' / ')[0].split(':');
      const protocol = wireProtocol('HTTP', row[2]);
      const cert = certs.find(c => c[1] === `${row[1]} 인증서`);
      view = {
        title: `${row[1]} · ${row[0]}`,
        subtitle: `${protocol} · 포트 ${port || '미확인'}`,
        badges: [{label: i.enabled ? '사용' : '미사용'}, {label: `API ${apis.length}개`, tone: 'neutral'}],
        sections: [
          {
            title: '수신 정보',
            accent: 'in',
            fields: [
              ['SRC ID', row[0]],
              ['Adapter 이름', row[1]],
              ['프로토콜', protocol],
              ['수신 포트', port || '미확인'],
              ['Bind 주소', bind === '0.0.0.0' ? '0.0.0.0 (모든 인터페이스)' : bind || '미확인'],
              ['서버 인증서', cert ? `${cert[0]} · ${cert[1]} (만료 ${cert[4]})` : protocol.startsWith('HTTPS') ? '미확인' : '해당 없음'],
              ['수신 보안', protocol.startsWith('HTTPS') ? inboundOf(row[0])[1] : '암호화 없음 · 내부망 전용']
            ]
          },
          {
            title: '적용 인스턴스',
            caption: `${nodeRows.length}대`,
            table: {columns: ['인스턴스', '기동 회차', '운영 상태', '적용 상태'], rows: nodeRows}
          },
          {
            title: '이 Adapter로 수신하는 API',
            caption: `${apis.length}개`,
            accent: 'result',
            table: {columns: ['API ID', 'API 이름', 'Method / 수신 URI', 'TGT'], rows: apiRows},
            note: apis.length ? apiMore : '이 Adapter를 사용하는 API가 없습니다.',
            noteTone: 'muted'
          }
        ],
        links: [
          {label: 'API 등록 관리', route: 'apis'},
          {label: '키·인증서 관리', route: 'keys-certificates'},
          {label: '인스턴스 관리', route: 'instances'}
        ]
      };
    } else {
      const servers = row.slice(2, row.length - 1);
      const cert = certs.find(c => c[0].startsWith(`CRT-${adapterSystem(row[0])}-`));
      view = {
        title: `${row[1]} · ${row[0]}`,
        subtitle: `대상 서버 ${servers.length}대 · 타임아웃 ${row[row.length - 1] || '미확인'}`,
        badges: [{label: i.enabled ? '사용' : '미사용'}, {label: `API ${apis.length}개`, tone: 'neutral'}],
        sections: [
          {
            title: '송신 정보',
            accent: 'out',
            fields: [
              ['TGT ID', row[0]],
              ['Adapter 이름', row[1]],
              ['프로토콜', wireProtocol('HTTP', servers[0] || '')],
              ['타임아웃', row[row.length - 1] || '미확인'],
              ['송신 인증서', cert ? `${cert[0]} · ${cert[1]} (만료 ${cert[4]})` : '사용 안 함']
            ]
          },
          {
            title: '대상 서버',
            caption: `${servers.length}대`,
            table: {columns: ['순번', '서버 주소'], rows: servers.map((v, n) => [String(n + 1), v])},
            note: servers.length > 1 ? '등록된 서버로 분산 송신하며, 연결 실패 서버는 기존 장애 정책에 따라 제외됩니다.' : undefined,
            noteTone: 'muted'
          },
          {
            title: '적용 인스턴스',
            caption: `${nodeRows.length}대`,
            table: {columns: ['인스턴스', '기동 회차', '운영 상태', '적용 상태'], rows: nodeRows}
          },
          {
            title: '이 Adapter로 송신하는 API',
            caption: `${apis.length}개`,
            accent: 'result',
            table: {columns: ['API ID', 'API 이름', 'Method / 수신 URI', '수신 Adapter'], rows: apiRows},
            note: apis.length ? apiMore : '이 Adapter를 사용하는 API가 없습니다.',
            noteTone: 'muted'
          }
        ],
        links: [
          {label: 'API 등록 관리', route: 'apis'},
          {label: '키·인증서 관리', route: 'keys-certificates'},
          {label: '인스턴스 관리', route: 'instances'}
        ]
      };
    }
    return <DetailSections view={view} route={id => this.route(id)} hideTitle />;
  };
  /**
   * 환경 전환은 QA 시뮬레이션 전용. 운영 화면의 환경은 로그인한 서버의 실행 환경(상단 표시)으로 고정되며
   * 환경 간 설정 이동은 '설정 이관 관리' 메뉴에서만 수행한다.
   */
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
              (isProtocol(x.candidate?.adapter?.protocol) ? x.candidate?.adapter?.protocol : undefined)) ===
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
    const adapter = this.props.id === 'adapters' || this.props.id === 'adapters-tgt';
    const policy = isPolicy(this.props.id),
      api = this.props.id === 'apis';
    return (
      <div className="rv-stack">
        {adapter && !(integrated && i) && (
          <div className="rv-switch">
            <button aria-pressed={this.props.id === 'adapters'} onClick={() => this.route('adapters')}>
              SRC Adapter
            </button>
            <button aria-pressed={this.props.id === 'adapters-tgt'} onClick={() => this.route('adapters-tgt')}>
              TGT Adapter
            </button>
          </div>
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
              searchExtraLabel={this.props.id === 'adapters-tgt' ? '등록 서버' : undefined}
              actions={
                <span className="toolbar-action-group">
                  {/* 검토 전용 환경 전환. 제품은 로그인 세션 환경을 사용하므로 검색 조건에 섞지 않는다. */}
                  {this.envPicker()}
                  {excelSpecs[this.props.id] && (
                    <ExcelToolbar disabledReason={this.deny('import') || undefined} onFile={() => this.update({excelOpen: true})} />
                  )}
                  <button
                    className="primary"
                    disabled={!!this.deny('edit')}
                    title={this.deny('edit') || undefined}
                    onClick={() => (adapter ? this.openForm() : api ? this.openApi() : this.openPolicy())}
                  >
                    ＋ 신규 등록
                  </button>
                </span>
              }
              columns={screens.find(x => x.id === this.props.id)!.columns}
              filters={screens.find(x => x.id === this.props.id)!.filters}
              rows={rows.map(([, x]) =>
                projectConfiguration(
                  x,
                  this.props.id as 'adapters' | 'adapters-tgt' | 'apis',
                  s.nodes,
                  s.observed,
                  s.items
                )
              )}
              selected={s.sel}
              // 엑셀 다운로드: 현재 조회 결과 전체를 양식 내려받기 대상으로 넘긴다.
              onExport={excelSpecs[this.props.id] ? keys => this.update({sel: keys, excelOpen: true}) : undefined}
              exportDisabled={this.deny('export') || undefined}
              onOpen={k => this.update({focus: k})}
            />
          ) : (
          <Panel
            title="설정 및 적용 상태"
            desc="현재값·변경 후보·인스턴스 적용 결과를 구분합니다. 승인 완료 변경은 상세의 [동기화](해당 항목만) 또는 설정 동기화 관리(시스템 전체·메뉴 전체·다건 선택)에서 적용합니다."
            action={
              !this.props.selectedRow && (adapter || policy || api) ? (
                <div className="rv-actions">
                  <button
                    className="primary"
                    disabled={!!this.deny('edit')}
                    title={this.deny('edit') || undefined}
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
                ? `현재 변경 버전 ${i.rev} · 변경 시 ${effectiveMode(s.env, s.modes, i.route)} · 승인 완료 변경은 [동기화]로 모든 인스턴스에 적용합니다.`
                : `${label(i.route)} 상세 · 변경 버전 ${i.rev} · 변경 시 ${effectiveMode(s.env, s.modes, i.route)}`
            }
            action={
              <div className="rv-actions">
                {/* 다른 상세 화면(RecordHeader)과 같이 목록 복귀는 상세 머리말 오른쪽에 둔다. 검색·페이지 상태는 보존된다. */}
                {integrated && (
                  <button onClick={() => this.update({focus: '', error: '', message: ''})}>목록으로</button>
                )}
                {(adapter || policy || api) && (
                  <div className="rv-actions">
                    <button
                      title={this.deny('edit', i.route) || undefined}
                      disabled={
                        blocked ||
                        !!i.candidate ||
                        !!this.deny('edit', i.route) ||
                        (!this.props.qaMode && api && !apiSeed(i)) ||
                        (!this.props.qaMode && adapter && !adapterSeed(i))
                      }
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
                    <button
                      title={this.deny('edit', i.route) || undefined}
                      disabled={
                        blocked ||
                        !!i.candidate ||
                        i.protected ||
                        !!this.deny('edit', i.route) ||
                        (!this.props.qaMode && api && !apiSeed(i)) ||
                        (!this.props.qaMode && adapter && !adapterSeed(i))
                      }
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
            {adapter && this.legacyAdapterDetail(i)}
            {api && (i.api || i.candidate?.api) && (
              <div className="rv-grid two">
                {[
                  {title: '현재 활성 경로', data: i.api},
                  {title: '변경 후보 경로', data: i.candidate?.api}
                ].map(x => (
                  <section className="rv-edit" key={x.title}>
                    <b>{x.title}</b>
                    {x.data ? (
                      <dl className="rv-policy-values">
                        <dt>추가 인증 정책</dt>
                        <dd>
                          {effectiveSecurity(s.items[key('adapters', x.data.sourceId)]?.adapter?.tls, x.data.security)
                            .mtls
                            ? 'mTLS 필수'
                            : '기존 전송 정책'}
                          {effectiveSecurity(s.items[key('adapters', x.data.sourceId)]?.adapter?.tls, x.data.security)
                            .oauth
                            ? ' + OAuth 필수'
                            : ''}
                        </dd>
                        <dt>가상 응답</dt>
                        <dd>
                          {x.data.virtualResponse?.enabled
                            ? '사용 · ' + x.data.virtualResponse.clients.join(', ')
                            : '미사용'}
                        </dd>
                        <dt>수신 Adapter (SRC)</dt>
                        <dd>
                          {apiSourceIds(x.data).map((id, n) => (
                            <div key={id}>
                              {id}
                              {n === 0 ? ' (대표)' : ''} · 허용 조건{' '}
                              {(n === 0 ? x.data!.sourceAllow : x.data!.extraSources?.[n - 1]?.allow) || '제한 없음'}
                            </div>
                          ))}
                        </dd>
                        <dt>TGT</dt>
                        <dd>{x.data.targetId}</dd>
                        <dt>수신 경로 / Topic·Queue</dt>
                        <dd>
                          {x.data.method ? x.data.method + ' ' : ''}
                          {x.data.sourcePath || '해당 없음'}
                        </dd>
                        <dt>송신 상대 경로</dt>
                        <dd>{x.data.targetPath || '등록된 TGT 목적지'}</dd>
                        <dt>수신 조건 (메시징)</dt>
                        <dd>
                          {!x.data.matchKind || x.data.matchKind === 'NONE'
                            ? '기본 경로 (조건 없음)'
                            : `${x.data.matchKind === 'KEY' ? 'Key' : x.data.matchKind === 'HEADER' ? 'Header' : 'Property'} ${x.data.matchName || ''} = ${x.data.matchValue || ''} (우선순위 ${x.data.priority})`}
                        </dd>
                        <dt>전송 유형 / 처리 방식</dt>
                        <dd>
                          {{GENERAL: '일반', UPLOAD: '업로드', DOWNLOAD: '다운로드'}[x.data.transferType || 'GENERAL']} /{' '}
                          {x.data.processingMode === 'ASYNC' ? '비동기' : '동기'}
                          {x.data.asyncPolicyRef ? ' · ' + x.data.asyncPolicyRef : ''}
                        </dd>
                        <dt>업무 인가 참조</dt>
                        <dd>{x.data.principalRef || '해당 없음 (HTTP는 Client 인가 적용)'}</dd>
                      </dl>
                    ) : (
                      <p className="rv-caption">적용된 값 없음</p>
                    )}
                  </section>
                ))}
              </div>
            )}
            {adapter && (i.adapter || i.candidate?.adapter) && (
              <div className="rv-grid two">
                {[
                  {title: '현재 활성 연결 설정', data: i.adapter},
                  {title: '변경 후보 연결 설정', data: i.candidate?.adapter}
                ].map(x => (
                  <section className="rv-edit" key={x.title}>
                    <b>{x.title}</b>
                    {x.data ? (
                      <dl className="rv-policy-values">
                        <dt>프로토콜</dt>
                        <dd>{protocolName(x.data.protocol)}</dd>
                        <dt>주소</dt>
                        <dd>{x.data.endpoint}</dd>
                        {x.data.tls && (
                          <div className="rv-fragment">
                            <dt>전송 보안</dt>
                            <dd>
                              {x.data.tls.mode} · {x.data.tls.oauth ? 'OAuth 필수' : '기존 인증 정책'}
                            </dd>
                            {i.route === 'adapters' && (
                              <div>
                                <dt>인증서 요청</dt>
                                <dd>{x.data.tls.listener}</dd>
                                <dt>서버 인증서 자산</dt>
                                <dd>{x.data.tls.serverKey || '지정 안 함'}</dd>
                              </div>
                            )}
                            <dt>신뢰 CA 자산</dt>
                            <dd>{x.data.tls.trustCa || '지정 안 함'}</dd>
                            {i.route === 'adapters-tgt' && (
                              <div>
                                <dt>송신 인증서 자산</dt>
                                <dd>{x.data.tls.clientKey || '지정 안 함'}</dd>
                              </div>
                            )}
                          </div>
                        )}
                        {x.data.messaging && (
                          <div className="rv-fragment">
                            <dt>Topic / Queue / Exchange</dt>
                            <dd>{x.data.messaging.destination || '기본 Exchange'}</dd>
                            <dt>인증 자산</dt>
                            <dd>{x.data.messaging.credentialRef || '미선택'}</dd>
                            <dt>TLS</dt>
                            <dd>{x.data.messaging.tls ? '사용' : '미사용'}</dd>
                            <dt>Consumer Group / Virtual host</dt>
                            <dd>
                              {x.data.protocol === 'KAFKA'
                                ? x.data.messaging.group || '해당 없음'
                                : x.data.messaging.vhost}
                            </dd>
                          </div>
                        )}
                        <dt>연결 상한</dt>
                        <dd>{x.data.inherit ? '환경 상속' : x.data.limit}</dd>
                        <dt>호출량 정책</dt>
                        <dd>{x.data.policy}</dd>
                        <dt>추가 자동 장애 통제</dt>
                        <dd>
                          {x.data.autoProtection === 'MONITOR'
                            ? '관측 및 경고만'
                            : x.data.autoProtection === 'AUTO'
                              ? '자동 통제 요청 · 승인 프로파일 필요'
                              : x.data.autoProtection === 'INHERIT'
                                ? '공통 상속 · 적용값 확인 필요'
                                : '설정 미확인'}
                        </dd>
                        <dt>로그 레벨</dt>
                        <dd>{x.data.level}</dd>
                      </dl>
                    ) : (
                      <p className="rv-caption">저장된 세부값 없음</p>
                    )}
                  </section>
                ))}
              </div>
            )}
            {(() => {
              // 영향 API 일괄 재승인 안내: 후보 저장 단계에서는 예정 목록, 신청 이후에는 묶음 상태를 보여 준다.
              const bundle = i.candidate && i.candidate.stage !== '저장' ? this.bundleOf(i).map(k => s.items[k]) : [];
              const planned = i.candidate?.stage === '저장' ? this.impactedApis(i).map(k => s.items[k]) : [];
              const list = bundle.length ? bundle : planned;
              if (!list.length) return null;
              return (
                <div className="rv-alert info" role="note">
                  <b>{bundle.length ? `함께 재승인되는 API ${list.length}건` : `신청 시 함께 재승인할 영향 API ${list.length}건`}</b>
                  {' · '}
                  {list
                    .slice(0, 8)
                    .map(a => `${a.id}${bundle.length && a.candidate ? `(${a.candidate.stage})` : ''}`)
                    .join(', ')}
                  {list.length > 8 ? ` 외 ${list.length - 8}건` : ''} · 승인과 [동기화]는 이 묶음 전체에 함께 적용됩니다.
                </div>
              );
            })()}
            <div className="rv-actions">
              {/* 사용 중지는 숨기지 않고, 참조 중이면 비활성화하고 이유를 함께 보여 준다. */}
              {!blocked && !i.candidate && !i.protected && (
                <button
                  disabled={(i.enabled && this.referenceTotal(i) > 0) || !!this.deny('status', i.route) || !!this.unknownConfig(i)}
                  title={
                    this.deny('status', i.route) ||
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
              {!blocked && !i.candidate && !i.protected && i.enabled && this.referenceTotal(i) > 0 && (
                <span className="rv-caption">사용 중지 불가 · 참조 {this.referenceTotal(i)}건(아래 목록)을 먼저 정리하세요.</span>
              )}
              {i.candidate?.stage === '저장' && this.approvalRequired(i.route) && !this.instantDeny(i.route) && (
                // 시스템 관리자: 승인 메뉴로 이동하지 않고 이 화면에서 바로 승인한다(04 U54). 이력은 '즉시 승인'.
                <button
                  className="primary"
                  title="승인 신청과 승인을 한 번에 기록합니다. 운영 반영은 이어서 [동기화]합니다."
                  onClick={() =>
                    this.confirm('즉시 승인', `${i.id} · 시스템 관리자 권한으로 바로 승인합니다. 이력에 '즉시 승인 · ${this.props.user || ''}'으로 남습니다.`, () => this.submit(i, true), '즉시 승인')
                  }
                >
                  즉시 승인
                </button>
              )}
              {i.candidate?.stage === '저장' && (
                <button
                  className={this.approvalRequired(i.route) && !this.instantDeny(i.route) ? undefined : 'primary'}
                  disabled={!!this.deny('request', i.route)}
                  title={this.deny('request', i.route) || undefined}
                  onClick={() => this.confirmSubmit(i)}
                >
                  검증 · 승인 신청
                </button>
              )}
              {integrated && i.candidate?.stage === '승인 대기' && (
                <button
                  disabled={!!this.deny('edit', i.route)}
                  title={this.deny('edit', i.route) || undefined}
                  onClick={() => this.withdraw(i)}
                >
                  신청 취소
                </button>
              )}
              {i.candidate?.stage === '승인 대기' && (
                <button
                  className="primary"
                  disabled={!!this.approveDeny(i)}
                  title={this.approveDeny(i) || undefined}
                  onClick={() =>
                    this.confirm(
                      '승인 확인',
                      this.props.qaMode
                        ? `${i.id} · 시안 관리자 승인 권한을 가정합니다. 실제 사용자의 권한을 부여하지 않습니다.`
                        : `${i.id} · 승인 후에도 별도 동기화가 필요합니다.`,
                      () => this.approve(i),
                      '승인'
                    )
                  }
                >
                  승인
                </button>
              )}
              {candidatesReady(i.candidate) && (
                // 승인 완료된 이 항목만 동기화한다. 동기화 권한이 없으면 비활성 + 이유(04 U52).
                <button
                  className="primary"
                  disabled={!!this.deny('sync', i.route)}
                  title={this.deny('sync', i.route) || undefined}
                  onClick={() => this.setState({scope: 'OBJECT', sel: [key(i.route, i.id)]}, this.sync)}
                >
                  {this.props.qaMode ? '동기화 검토' : '동기화'}
                </button>
              )}
              {!blocked && !i.candidate && !reasons.length && s.observed && (
                <button
                  className="rv-danger"
                  disabled={!!this.deny('delete', i.route) || !!this.unknownConfig(i)}
                  title={this.deny('delete', i.route) || this.unknownConfig(i) || undefined}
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
        {adapter && i?.adapter?.protocol && i.adapter.protocol !== 'HTTP' && (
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
      i => i.route === (s.portKind === 'TGT' ? 'adapters-tgt' : 'adapters') && !i.retired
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
                  ? `${s.nodes.filter(x => x.state !== '장애' && x.state !== '동기화 대기' && nodeLag(x, s.items) === 0).length} / ${s.nodes.length}대`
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
                            : nodeLag(x, s.items) === 0 && x.state !== '동기화 대기'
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
                            <button disabled={!s.observed} onClick={() => this.nodeChange(x.id, '동기화 대기', true)}>
                              재기동 가정
                            </button>
                          </div>
                        )}
                        {!this.deny('operate', 'instances') ? (
                          <button
                            disabled={!s.observed || !canResync(x, s.items)}
                            title="이 인스턴스에 현재 적용 설정을 다시 적재합니다. 승인 대기 변경은 적용하지 않습니다."
                            onClick={() => this.resync(x.id)}
                          >
                            재적재
                          </button>
                        ) : (
                          <span className="rv-caption">재적재 권한 없음</span>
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
                        i => i.route === (kind === 'TGT' ? 'adapters-tgt' : 'adapters') && !i.retired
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
              {target?.adapter?.protocol && target.adapter.protocol !== 'HTTP'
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
          title={`${label(s.routePolicy)} · ${s.env} 환경 정책 변경`}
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
          <div className="rv-actions">
            <button
              disabled={s.policyStage !== 0 || !!this.deny('edit', 'approval-policies')}
              title={this.deny('edit', 'approval-policies') || undefined}
              onClick={() => {
                this.update({policyStage: 1, message: '승인 정책 변경 후보를 저장했습니다. 적용 전까지 현재 정책이 유지됩니다.', error: ''});
                this.props.onGuard(false, false);
              }}
            >
              변경 후보 저장
            </button>
            <button
              disabled={s.policyStage !== 1 || !!this.deny('edit', 'approval-policies')}
              title={this.deny('edit', 'approval-policies') || (s.policyStage === 0 ? '먼저 [변경 후보 저장]을 누르세요.' : s.policyStage === 2 ? '이미 검증·승인되었습니다. [적용]을 누르세요.' : undefined)}
              onClick={() =>
                this.confirm(
                  '승인 정책 검증 및 승인',
                  `${label(s.routePolicy)} · ${s.env} · ${s.policyMode} 변경을 현재 정책 기준으로 검증하고 승인합니다. 적용은 다음 단계에서 합니다.`,
                  () => this.update({policyStage: 2, message: '검증·승인 완료 · 적용 대기', error: ''}),
                  '승인'
                )
              }
            >
              검증 · 승인
            </button>
            <button
              className="primary"
              disabled={s.policyStage !== 2 || !!this.deny('edit', 'approval-policies')}
              title={this.deny('edit', 'approval-policies') || (s.policyStage !== 2 ? '변경 후보 저장 → 검증·승인을 마친 뒤 적용할 수 있습니다.' : undefined)}
              onClick={() =>
                this.confirm(
                  '승인 정책 적용',
                  '선택한 메뉴의 현재 환경 승인 정책만 변경합니다. 이미 승인 대기 중인 요청은 자동 승인되지 않습니다.',
                  this.applyPolicy,
                  '적용'
                )
              }
            >
              적용
            </button>
          </div>
        </Panel>
      </div>
    );
  };
  private approvalView = () => {
    const pending = Object.values(this.state.items).filter(i => !!i.candidate);
    return (
      <Panel title="변경 후보 및 승인" desc="API 설명·표시명 변경도 재승인 대상이며, 수동·시스템 결정은 구분합니다.">
        <div className="table-scroll">
          <table className="rv-table">
            <thead>
              <tr>
                <th>대상</th>
                <th>후보 상태</th>
                <th>결정 주체</th>
                <th>가능 조작</th>
              </tr>
            </thead>
            <tbody>
              {pending.map(i => (
                <tr key={key(i.route, i.id)}>
                  <td>
                    {i.id}
                    <small>{label(i.route)}</small>
                  </td>
                  <td>
                    <Status value={i.candidate!.stage} />
                  </td>
                  <td>
                    {decisionText(i.candidate!)}
                  </td>
                  <td>
                    {i.candidate!.stage === '저장' ? (
                      <button disabled={!!this.deny('request', i.route)} title={this.deny('request', i.route) || undefined} onClick={() => this.confirmSubmit(i)}>
                        검증 · 신청
                      </button>
                    ) : i.candidate!.stage === '승인 대기' ? (
                      <button
                        disabled={!!this.approveDeny(i)}
                        title={this.approveDeny(i) || undefined}
                        onClick={() =>
                          this.confirm(
                            '승인 확인',
                            `${i.id} · 승인 후에도 별도 동기화가 필요합니다.`,
                            () => this.approve(i),
                            '승인'
                          )
                        }
                      >
                        승인
                      </button>
                    ) : (
                      <button onClick={() => this.route(i.route)}>적용 메뉴 이동</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!pending.length && <p className="rv-caption">대기 후보 없음. 설정 메뉴에서 변경 후보를 저장하세요.</p>}
        {this.state.history.length > 0 && (
          <div>
            <h3>설정 적용 이력</h3>
            <div className="table-scroll">
              <table className="rv-table">
                <thead>
                  <tr>
                    <th>대상</th>
                    <th>승인 결정</th>
                    <th>적용 설정 버전</th>
                    <th>당시 결과</th>
                  </tr>
                </thead>
                <tbody>
                  {this.state.history.map((h, i) => (
                    <tr key={i}>
                      <td>{h.target}</td>
                      <td>{h.decision}</td>
                      <td>{h.revision}</td>
                      <td>{h.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>
    );
  };
  /**
   * 설정 동기화 관리(r145). 일반 설정 목록에서 제거한 메뉴 단위·시스템 전체 동기화를 한 화면에서 처리한다.
   * 후보 목록은 공통 RecordsTable을 재사용하며, 실행 버튼은 시스템 관리자에게만 제공한다(서버 인가가 최종 권위).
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
    const pending = Object.entries(s.items).filter(([, x]) => !!x.candidate && routes.includes(x.route));
    const rowKey = new Map<string, string>();
    const rows = pending.map(([k, x]) => {
      rowKey.set(x.route + '|' + x.id, k);
      return [
        label(x.route),
        x.id,
        x.rev ? x.name : x.candidate?.name || x.name,
        x.candidate?.retire ? '폐기' : x.rev ? '수정' : '신규',
        x.candidate!.stage,
        candidatesReady(x.candidate) ? '적용 가능' : '승인 대기',
        s.observed ? syncState(x, s.nodes) : '미확인'
      ];
    });
    const keyOf = (r: readonly string[]) => rowKey.get((pending.find(([, x]) => x.id === r[1] && label(x.route) === r[0])?.[1].route || '') + '|' + r[1]) || '';
    return (
      <div className="rv-stack">
        <section className="rv-panel" aria-label="동기화 범위">
          <div className="rv-toolbar">
            {this.envPicker()}
            <label>
              동기화 범위
              <select
                aria-label="동기화 범위"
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
            <span className="rv-caption" role="status">
              적용 대상 {preview.ids.length}건
              {preview.excluded.length > 0 && ` · 미승인/미검증 제외 ${preview.excluded.length}건`}
            </span>
            <button
              className="primary"
              disabled={!!preview.error || !preview.ids.length || !!syncDeny}
              title={preview.error || (!preview.ids.length ? '적용할 승인 완료 후보가 없습니다.' : syncDeny || undefined)}
              onClick={this.sync}
            >
              {this.props.qaMode ? '동기화 검토' : '동기화'}
            </button>
            {syncDeny && <span className="rv-caption">{syncDeny}</span>}
          </div>
        </section>
        <RecordsTable
          preferences={this.props.preferences}
          preferenceEnvironment={s.env}
          columns={['메뉴', '설정 ID', '이름', '변경 구분', '후보 상태', '적용 준비', '인스턴스 적용']}
          filters={[
            {column: 0, label: '메뉴', kind: 'select', primary: true},
            {column: 1, label: '설정 ID', kind: 'text', primary: true},
            {column: 5, label: '적용 준비', kind: 'select', primary: true},
            {column: 3, label: '변경 구분', kind: 'select'},
            {column: 4, label: '후보 상태', kind: 'select'},
            {column: 6, label: '인스턴스 적용', kind: 'select'}
          ]}
          rows={rows}
          busy={false}
          error=""
          selection={
            s.scope === 'OBJECT'
              ? {
                  label: '동기화 대상',
                  purpose: '선택한 승인 후보만 동기화합니다',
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
            if (x) this.route(x.route);
          }}
        />
        {s.history.length > 0 && (
          <Panel title="동기화 이력" desc="검토 세션에서 실행한 적용 결과입니다. 실제 서버 적용 이력이 아닙니다.">
            <div className="table-scroll">
              <table className="rv-table">
                <thead>
                  <tr>
                    <th>대상</th>
                    <th>승인 결정</th>
                    <th>적용 설정 버전</th>
                    <th>당시 결과</th>
                  </tr>
                </thead>
                <tbody>
                  {s.history.map((h, n) => (
                    <tr key={n}>
                      <td>{h.target}</td>
                      <td>{h.decision}</td>
                      <td>{h.revision}</td>
                      <td>{h.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
    );
  };
  private rolesView = () => {
    const s = this.state,
      g = s.group;
    const rights = ['조회', '등록', '수정', '삭제', '승인', '동기화', '운영 제어', '민감 조회'];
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
                  .filter(i => ['adapters', 'adapters-tgt'].includes(i.route) && !i.retired)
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
          적용 레벨 {s.logInherit ? 'INFO (환경 기본)' : s.logLevel} · 디스크/큐 포화 및 롤링 보존은 운영 상태에서 확인
          · DB 로그와 독립
        </p>
        <button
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
          {excelSpecs[id] &&
            !this.props.selectedRow &&
            !integrated &&
            !s.form &&
            !s.apiEdit &&
            !s.policyEdit &&
            !s.excelOpen && (
              <div className="rv-actions">
                <button onClick={() => this.update({excelOpen: true})}>
                  {this.props.qaMode ? 'Excel 등록·수정 검토' : 'Excel 등록·수정'}
                </button>
              </div>
            )}
          {s.excelOpen && integrated && isConfigurationRoute(id) ? (
            <ConfigurationWorkbook
              route={id}
              environment={s.env}
              selected={s.sel.map(k => s.items[k]?.id).filter(Boolean)}
              port={unconnectedWorkbook}
              onGuard={this.props.onGuard}
              requestLeave={this.props.requestLeave}
              onClose={() => this.update({excelOpen: false})}
            />
          ) : s.excelOpen && excelSpecs[id] ? (
            <ExcelReview
              key={id + '|' + s.env}
              route={id}
              spec={excelSpecs[id]}
              onGuard={this.props.onGuard}
              requestLeave={this.props.requestLeave}
              onClose={() => this.update({excelOpen: false})}
            />
          ) : id === 'instances' ? (
            this.nodesView()
          ) : id === 'approval-policies' ? (
            this.policyView()
          ) : id === 'approvals' ? (
            this.approvalView()
          ) : id === 'sync-management' ? (
            this.syncView()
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
              onSave={this.savePolicy}
              actions={run => this.saveActions(this.props.id, run, '후보 저장')}
              items={Object.values(s.items)
                .filter(i => i.route === 'value-extraction' && !i.retired && i.enabled && i.rev > 0)
                .map(i => ({
                  id: i.id,
                  direction:
                    i.policy?.direction || fixtures['value-extraction']?.find(r => r[0] === i.id)?.[2] || '요청'
                }))}
            />
          ) : s.apiEdit ? (
            this.apiForm()
          ) : s.form ? (
            this.adapterForm()
          ) : !releaseRoutes.includes(id as (typeof releaseRoutes)[number]) ? (
            <p className="rv-caption">Excel 등록·수정 업무를 선택하세요.</p>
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
const inlineExcelRoutes = new Set(['clients', 'service-controls', 'common-codes', 'common-messages']);
/** 공통 코드·메시지는 전용 화면(CatalogPage)이 변경·적용을 직접 처리하므로 상세 '변경·적용 처리'를 겹쳐 두지 않는다. */
const catalogRoutes = new Set(['common-codes', 'common-messages']);
/** Excel-only 검토는 해당 업무 목록의 조작으로 제공하고 별도 구/신 화면 전환을 없앤다. */
function InlineExcel({
  id,
  onGuard,
  requestLeave,
  onClose
}: {
  id: string;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  onClose: () => void;
}) {
  return (
    <div className="rv-workspace">
      <ExcelReview route={id} spec={excelSpecs[id]} onGuard={onGuard} requestLeave={requestLeave} onClose={onClose} />
    </div>
  );
}
export const reviewDesign = {
  // 설정 동기화 관리는 별도 업무 목록이 없으므로 검토 구현을 화면 본문으로 직접 사용한다.
  integrated: (id: string) => isConfigurationRoute(id) || id === 'sync-management' || id === 'approval-policies',
  // 정책형 메뉴만 전용 입력 화면이 있다. 나머지 설정 메뉴는 상세의 변경·적용 처리와 엑셀로 변경한다.
  editable: (id: string) => isPolicy(id),
  lifecycle: (id: string) =>
    !isConfigurationRoute(id) && id !== 'log-settings' && (releaseRoutes as readonly string[]).includes(id) && !catalogRoutes.has(id),
  supports: (id: string) => support.has(id) && !inlineExcelRoutes.has(id),
  View: DesignWorkspace,
  inlineExcel: (id: string) => !!excelSpecs[id],
  ExcelView: InlineExcel
};

import {CodeBookContext, type CodeBook} from '../shared/codes/code-book';
import {codesForModules, effectiveModules, menuEnabled} from '../shared/config/feature-modules';
import {registerChannelIds} from '../shared/config/adapter-channels';
import type {TablePreferenceContextValue} from '../shared/ui/tables/table-preferences';
import {ProtectionPanel} from '../features/traffic-control/components/ProtectionPanel';
import {CatalogPage} from '../features/catalog-management/pages/CatalogPage';
import {MessageMap, messageText} from '../shared/messages/catalog';
import {NotificationPage} from './router/NotificationPage';
import * as React from 'react';
import {applyListPaging} from '../shared/ui/tables/table-preferences';
import {Feedback} from '../shared/ui/feedback/Feedback';
import {Session, UiPort} from '../shared/api/ui-port';
import type {SettingsWorkbookPort} from '../shared/api/settings-workbook-port';
import type {ExcelPort} from '../shared/api/excel-port';
import {createRequest, navOwner, screen, screens, screenTabs, standaloneTabs, tabFamily, tabParent} from './router/catalog';
import {Shell} from './shell/Shell';
import {LoginPage} from '../features/session/pages/LoginPage';
import {DashboardPage} from '../features/dashboard/pages/DashboardPage';
import {AccountPage} from '../features/my-account/pages/AccountPage';
import {ScreenPage} from './router/ScreenPage';
import {MenuPage} from '../features/menu-management/pages/MenuPage';
import {MenuNode, MenuSnapshot, visibleTree} from '../features/menu-management/model/menu-contract';
import {ConfirmDialog} from '../shared/ui/dialogs/ConfirmDialog';
import {productName, resolvePurpose} from '../shared/config/product-identity';
import {AccountActions} from '../features/admin-accounts/components/AccountActions';
import {AccountForm} from '../features/admin-accounts/components/AccountForm';
import {SpecForm} from '../shared/ui/forms/SpecForm';
import {RecordActions} from '../shared/ui/pages/RecordActions';
import {routeTarget, type CreateVariant} from '../shared/ui/forms/record-spec';
import {recordSpecs} from './router/record-specs';
import {Permissions, actionPermission} from './router/permissions';
import {PermissionMatrix} from '../features/admin-accounts/components/PermissionMatrix';
import {StatisticsPage} from '../features/statistics/pages/StatisticsPage';
import type {RouteTo} from '../shared/ui/pages/detail-view';
/** 한 메뉴 안의 하위 업무 탭(기본 화면, 운영 화면). 메뉴를 나눌 정도로 독립적이지 않은 업무만 둔다. */
/** 상위 메뉴 안에서 여는 입력 창의 대상 이름('거래 등록 등록'처럼 메뉴 이름이 겹치지 않게, 04 U76). */
const formTitles: Readonly<Record<string, string>> = {'notification-recipients': '알림 수신 그룹', jobs: '거래'};
const workTabs: Record<string, readonly [string, string]> = {
  instances: ['인스턴스 현황', '운영 조치']
};
interface Confirmation {
  title: string;
  message: string;
  label: string;
  run: () => void;
}
export interface ReviewViewProps {
  /** 로그인 세션 실효 권한(04 U52). */
  permissions?: Permissions;
  /** 로그인 ID(본인 신청 승인 금지 판정). */
  user?: string;
  preferences?: TablePreferenceContextValue;
  navigationRevision?: number;
  id: string;
  active: boolean;
  qaMode?: boolean;
  selectedRow?: readonly string[];
  /** 연관 조회로 넘어왔을 때 목록에서 바로 열 항목 ID(예: 거래 상세 → 거래 상세). */
  openId?: string;
  /** 연관 조회로 넘어온 검색 조건(표시 이름 = 목록 열 이름, 예: Adapter 상세 → 거래 등록 관리 TGT 조건). */
  initialConditions?: readonly {label: string; value: string}[];
  route: RouteTo;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /** 상세 화면 안 '변경·적용 처리' 영역으로만 표시. */
  embedded?: boolean;
  intent?: 'create' | 'edit' | 'copy';
  onEdit?: (intent: 'edit' | 'copy') => void;
  onExit?: () => void;
  /** 설정 전체 엑셀 포트(04 U83). */
  workbook?: SettingsWorkbookPort;
  /** 목록 엑셀 포트. */
  excel?: ExcelPort;
}
export interface ReviewDesign {
  integrated?: (id: string) => boolean;
  /** 입력 화면(신규 등록·수정·복사등록)을 제공하는 메뉴. */
  editable?: (id: string) => boolean;
  /** 상세에 '변경·적용 처리' 영역(사용 중지·승인 신청·동기화·삭제)을 두는 메뉴. */
  lifecycle?: (id: string) => boolean;
  supports: (id: string) => boolean;
  View: React.ComponentType<ReviewViewProps>;
}
interface State {
  /** 다른 화면에서 넘겨받은 거래 로그 추가 조건(거래 통계 → 거래 로그 조회). 다음 이동에서 지운다. */
  linkConditions?: readonly {label: string; value: string}[];
  /** 알림 설정 관리로 이동할 때 열 탭(링크 대상에 따라). */
  notificationTab?: 'recipients' | 'rules';
  /** 이동 직후 열 상세 키(알림 종). */
  openId?: string;
  /**
   * 다른 화면의 링크(상세 열기·조건 조회)로 왔을 때 출발 화면(의견서 UI-14). 제목 옆 '○○로 복귀'로 출발 탭·넘겨받은 조건·
   * 스크롤 위치를 되살린다. 메뉴로 이동하거나 세션이 바뀌면 지운다.
   */
  returnTo?: {id: string; label: string; conditions?: readonly {label: string; value: string}[]; scrollY: number};
  navigationRevision?: number;
  design: boolean;
  operationRow?: readonly string[];
  /** 목록 '신규 등록'·상세 '수정/복사등록'으로 연 입력 화면 종류. */
  operationIntent?: 'create' | 'edit' | 'copy';
  messages: MessageMap;
  codes: CodeBook;
  session: Session | null;
  id: string;
  error: string;
  confirmation: Confirmation | null;
  leaving: boolean;
  logoutFailed: boolean;
  loginNotice: string;
  menuNodes: readonly MenuNode[] | null;
  menuError: string;
  /** 관리자 계정 등록·수정·복사등록 입력 화면. 목록/상세는 숨김 상태로 유지해 복귀 시 검색·상세가 보존된다. */
  accountForm?: {intent: 'create' | 'edit' | 'copy'; source?: string};
  /** 명세 기반 등록·수정·복사등록 입력 화면(Client·Scope·인증 정책 등). 목록/상세는 숨겨 둔 채 복귀 시 보존한다. */
  specForm?: {screen: string; intent: 'create' | 'edit' | 'copy'; source?: string; variant?: CreateVariant};
  /** 입력 저장 후 목록 위에 보여 줄 결과 안내. */
  formNotice?: string;
  /** 상세 조치·입력 저장 후 목록·상세 재조회 신호. */
  dataRevision: number;
}
/** 세션이 끝나거나 바뀔 때 비우는 화면 상태(입력 화면·상세 대상·업무 조치·이동 조건·저장 안내). */
const sessionScopedReset = {
  linkConditions: undefined,
  notificationTab: undefined,
  openId: undefined,
  operationRow: undefined,
  operationIntent: undefined,
  accountForm: undefined,
  specForm: undefined,
  formNotice: undefined,
  returnTo: undefined
} as const;
/** 화면(탭 화면이면 탭) 이름. 복귀 버튼 문구에 쓴다. */
const screenLabel = (id: string) => screenTabs[id]?.find(([x]) => x === id)?.[1] || screen(id).title;
/** 받침 유무에 따른 '로/으로'(ㄹ 받침은 '로'). */
const toParticle = (word: string) => {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 !== 0 && c % 28 !== 8 ? '으로' : '로';
};
/** 공통 세션·라우팅 조립. 업무 데이터는 UiPort 이외의 경로로 접근하지 않는다. */
export class App extends React.Component<{port: UiPort; reviewDesign?: ReviewDesign; qaMode?: boolean}, State> {
  state: State = {
    design: false,
    messages: {},
    codes: {},
    session: null,
    id: 'dashboard',
    error: '',
    confirmation: null,
    leaving: false,
    logoutFailed: false,
    loginNotice: '',
    menuNodes: null,
    menuError: '',
    dataRevision: 0
  };
  private menuRequest = 0;
  private messageRequest = 0;
  private codeRequest = 0;
  /** 활성 공통 코드(선택 상자 값). 실패하면 이전 값을 유지하고, 처음부터 없으면 선택 상자가 사유와 함께 비활성된다. */
  private reloadCodes = async () => {
    const ticket = ++this.codeRequest;
    try {
      const codes = await this.props.port.catalog.activeCodes();
      if (ticket === this.codeRequest && this.state.session) {
        // 목록 건수 선택지·기본값(04 U78)도 공통 코드에서 온다: 이후 여는 모든 목록에 적용된다.
        applyListPaging(codes);
        this.setState({codes});
      }
    } catch {
      /* 선택 상자가 missingCodeReason으로 사유를 보인다 */
    }
    void this.reloadChannelIds();
  };
  /**
   * 통신 설정 ID 표시 사전(04 U80). 목록 칸은 'Adapter ID · 설정명' 대신 짧은 ID를 보이고 설정명은 마우스를 올리면 보인다.
   * 실패해도 원래 참조를 그대로 보이므로 화면 기능에는 영향이 없다.
   */
  private reloadChannelIds = async () => {
    try {
      const rows = await this.props.port.list('adapter-channels');
      if (this.state.session) {
        registerChannelIds(rows);
        this.forceUpdate();
      }
    } catch {
      /* 권한이 없거나 일시 실패: 원래 참조 표시 */
    }
  };
  /** 활성 카탈로그(문구·공통 코드)만 반영하고 세션 종료 후 지연 응답은 폐기한다. */
  private reloadMessages = async () => {
    void this.reloadCodes();
    const ticket = ++this.messageRequest;
    try {
      const messages = await this.props.port.catalog.activeMessages();
      if (ticket === this.messageRequest && this.state.session) this.setState({messages});
    } catch {
      /* 정상 활성 문구 또는 안전 기본 리소스 유지 */
    }
  };
  private setMenu = (_s: MenuSnapshot | null) => {
    void this.reloadMenu();
  };
  /** 인증 이후 권위 메뉴만 사용하며 지연 응답을 폐기한다. */
  private reloadMenu = async () => {
    const ticket = ++this.menuRequest;
    try {
      const nodes = await this.props.port.menus.navigation();
      if (ticket === this.menuRequest && this.state.session) this.setState({menuNodes: nodes, menuError: ''});
    } catch {
      if (ticket === this.menuRequest && this.state.session)
        this.setState({menuNodes: null, menuError: messageText(this.state.messages, 'UI.MENU_LOAD_FAILED')});
    }
  };
  private dirty = false;
  private saving = false;
  componentDidMount() {
    // 브라우저 탭에서도 용도별 게이트웨이를 구분한다(표시 전용).
    document.title = `${productName(resolvePurpose(this.props.port.purpose))} · 관리자`;
    window.addEventListener('beforeunload', this.beforeUnload);
  }
  componentWillUnmount() {
    window.removeEventListener('beforeunload', this.beforeUnload);
  }
  /** 저장 중 이동을 차단하고 미저장 입력은 브라우저 종료 시에도 보호한다. */
  private beforeUnload = (e: BeforeUnloadEvent) => {
    if (this.dirty || this.saving) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  private guard = (dirty: boolean, saving: boolean) => {
    this.dirty = dirty;
    this.saving = saving;
  };
  /** 페이지 이탈·취소·로그아웃을 단일 확인 정책으로 처리한다. */
  private requestLeave = (run: () => void, logout = false) => {
    if (this.saving || this.state.leaving || this.state.confirmation) return;
    if (this.dirty || logout) {
      this.setState({
        confirmation: {
          title: messageText(this.state.messages, logout ? 'UI.LOGOUT_TITLE' : 'UI.LEAVE_TITLE'),
          message: messageText(
            this.state.messages,
            this.dirty ? (logout ? 'UI.LOGOUT_DIRTY' : 'UI.LEAVE_DIRTY') : 'UI.LOGOUT_CONFIRM'
          ),
          label: logout ? '로그아웃' : '변경 취소',
          run
        }
      });
      return;
    }
    run();
  };
  /** 기동 설정으로 꺼진 기능의 메뉴는 권한과 무관하게 숨긴다(통계 `jag.stats.enabled`, 04 U55). */
  /** 메뉴가 이 설치에서 쓸 수 있는 기능인가: 켜진 기능 모듈(04 U71)과 통계 수집 여부를 함께 본다. */
  private featureOn = (id: string) =>
    menuEnabled(id, effectiveModules(this.state.session?.modules)) && (id !== 'statistics' || !!this.props.port.statistics?.enabled());
  /** 꺼진 기능 모듈의 선택 값을 뺀 공통 코드. 화면의 모든 CodeOptions가 이 값을 쓴다. */
  private moduleCodes(): CodeBook {
    const key = this.state.session?.modules?.join(',') ?? '*';
    if (this.codeCache?.src !== this.state.codes || this.codeCache.key !== key)
      this.codeCache = {src: this.state.codes, key, out: codesForModules(this.state.codes, effectiveModules(this.state.session?.modules))};
    return this.codeCache.out;
  }
  private codeCache?: {src: CodeBook; key: string; out: CodeBook};
  /** 거래 통계의 행에서 같은 거래 코드·조건·기간으로 거래 로그 조회를 연다(24시간 초과 기간은 거래 로그가 마지막 24시간으로 줄이고 알린다). */
  private openLogs = (conditions: readonly {label: string; value: string}[]) => this.route('transaction-logs', false, conditions);
  /** openId: 이동한 목록에서 바로 열 상세 키(알림 종의 처리할 일, 04 U61). */
  private route = (id: string, keepOperation = false, linkConditions?: readonly {label: string; value: string}[], openId?: string) => {
    // 화면 안의 링크(상세·조건)로 다른 화면에 가면 출발 화면을 기억한다. 메뉴 이동(조건·상세 없음)은 복귀 정보를 지운다.
    const from = this.state.id,
      returnTo =
        (openId || linkConditions?.length) && !createRequest(openId) && navOwner(id) !== navOwner(from) && from
          ? {id: from, label: screenLabel(from), conditions: this.state.linkConditions, scrollY: window.scrollY}
          : undefined;
    // 알림 설정 관리의 탭 이동: 수신 그룹 상세 링크는 [수신 대상] 탭, 조건·항목을 가진 규칙 링크는 [발송 규칙] 탭으로 연다.
    let notificationTab: 'recipients' | 'rules' | undefined;
    if (id === 'notification-recipients') {
      id = 'notifications';
      notificationTab = 'recipients';
    } else if (id === 'notifications' && (linkConditions?.length || openId)) notificationTab = 'rules';
    if (id !== 'my-account' && id !== 'my-password' && !screens.some(s => s.id === id)) return;
    if (!this.featureOn(id)) return;
    // 하위 화면(처리 단계 거래)은 따로 목록이 없다: 상세·입력이 아니면 상위 메뉴 목록을 연다(04 U76).
    const createReq = createRequest(openId),
      create = !!createReq;
    if (tabParent[id] && !standaloneTabs.has(id) && !openId) id = tabParent[id];
    // 메뉴의 첫 탭을 볼 권한이 없으면 볼 수 있는 다음 탭으로 연다(예: 이력 조회 권한만 있으면 [적용 이력], 04 U85).
    if (this.state.session) {
      const p = new Permissions(this.state.session.permissions, !!this.state.session.selfApproval);
      if (!p.can(id, 'view')) id = tabFamily(navOwner(id)).find(t => p.can(t, 'view') && this.featureOn(t)) || id;
    }
    this.requestLeave(() => {
      this.guard(false, false);
      this.setState(s => ({
        id,
        linkConditions,
        notificationTab,
        openId: create ? undefined : openId,
        returnTo,
        error: '',
        operationRow: undefined,
        operationIntent: undefined,
        accountForm: undefined,
        specForm: create ? {screen: id, intent: 'create', ...(createReq?.preset ? {variant: {label: '저장', preset: createReq.preset}} : {})} : undefined,
        formNotice: undefined,
        // 하위 화면(처리 단계 거래)은 상위 목록의 행·입력 창으로만 열고, 옛 운영 화면을 이어받지 않는다(04 U76).
        design: this.props.qaMode ? s.design : keepOperation && !tabParent[id] && !create,
        navigationRevision: (s.navigationRevision || 0) + 1
      }));
      window.scrollTo(0, 0);
    });
  };
  /** 출발 화면으로 돌아간다(UI-14). 출발 탭과 그 화면이 받았던 조건을 다시 넘기고 스크롤 위치를 되살린다. */
  private goBack = () => {
    const back = this.state.returnTo;
    if (!back) return;
    this.requestLeave(() => {
      this.guard(false, false);
      this.setState(s => ({
        id: back.id,
        linkConditions: back.conditions,
        openId: undefined,
        returnTo: undefined,
        error: '',
        operationRow: undefined,
        operationIntent: undefined,
        accountForm: undefined,
        specForm: undefined,
        formNotice: undefined,
        design: this.props.qaMode ? s.design : false,
        navigationRevision: (s.navigationRevision || 0) + 1
      }));
      // 목록이 다시 그려진 뒤 스크롤을 되살린다(조회가 끝나기 전이면 가능한 만큼).
      window.setTimeout(() => window.scrollTo(0, back.scrollY), 120);
    });
  };
  private openOperation = (row?: readonly string[], intent?: 'create' | 'edit' | 'copy') =>
    this.requestLeave(() => {
      this.guard(false, false);
      this.setState({design: true, operationRow: row, operationIntent: intent});
      window.scrollTo(0, 0);
    });
  private closeOperation = () =>
    this.requestLeave(() => {
      this.guard(false, false);
      this.setState({design: false, operationRow: undefined, operationIntent: undefined});
    });
  private refreshData = () => this.setState(s => ({dataRevision: s.dataRevision + 1}));
  private closeAccountForm = (changed: boolean) => {
    this.guard(false, false);
    this.setState(s => ({accountForm: undefined, dataRevision: changed ? s.dataRevision + 1 : s.dataRevision}));
  };
  private closeSpecForm = (changed: boolean, notice?: string) => {
    this.guard(false, false);
    // 처리 단계 거래 신규 등록을 마치거나 취소하면 거래 등록 관리 목록으로 돌아간다.
    if (this.state.specForm?.intent === 'create' && tabParent[this.state.id] && this.state.id !== 'log-settings-file') {
      this.setState({specForm: undefined, formNotice: changed ? notice : undefined});
      this.route(navOwner(this.state.id));
      return;
    }
    this.setState(s => ({
      specForm: undefined,
      formNotice: changed ? notice : undefined,
      dataRevision: changed ? s.dataRevision + 1 : s.dataRevision
    }));
  };
  private openSpecForm = (form: NonNullable<State['specForm']>) =>
    this.requestLeave(() => this.setState({specForm: form, formNotice: undefined}));
  /**
   * 명세 기반 등록·조치 연결(02 부록 A). 목록 등록 버튼, 상세 조치 패널, 승인 대상의 '변경·적용 처리'를 한 곳에서 조립한다.
   * 알림 설정 관리처럼 한 메뉴에 여러 목록(수신 대상·발송 규칙)이 있어도 같은 방식으로 붙인다.
   */
  private specHooks = (screenId: string, permissions: Permissions, user: string) => {
    const spec = recordSpecs[screenId];
    const records = this.props.port.records;
    if (!spec || !records) return {};
    const design = this.props.port.review ? this.props.reviewDesign : undefined;
    const DesignView = design?.View;
    // 승인·동기화 대상 메뉴면 상세에 '변경·적용 처리'(승인 신청·동기화·인스턴스별 적용)를 함께 둔다.
    const lifecycle = !this.props.qaMode && !!DesignView && !!design?.lifecycle?.(screenId);
    return {
      // 등록 권한이 없으면 신규 등록 버튼 자체를 두지 않는다(04 U88).
      createActions:
        spec.form && spec.createVariants && permissions.can(screenId, 'edit')
          ? spec.createVariants.map(v => ({
              label: v.label,
              danger: v.danger,
              run: () => this.openSpecForm({screen: screenId, intent: 'create', variant: v})
            }))
          : undefined,
      onCreate: spec.form && permissions.can(screenId, 'edit') ? () => this.openSpecForm({screen: screenId, intent: 'create'}) : undefined,
      detailOperations:
        spec.actions?.length || spec.editable || lifecycle
          ? (row: readonly string[]) => (
              <>
                {/* 권한 그룹은 메뉴·버튼 권한 표가 이 화면의 핵심이라 업무 조치보다 먼저 보인다(04 U85). */}
                {screenId === 'role-groups' && this.props.port.roleGrants && (
                  <PermissionMatrix
                    key={'perm:' + row[0]}
                    port={this.props.port.roleGrants}
                    group={row[0]}
                    canEdit={permissions.can('role-groups', 'edit')}
                    onGuard={this.guard}
                  />
                )}
                <RecordActions
                  key={row[0]}
                  screen={screenId}
                  row={row}
                  actions={spec.actions || []}
                  port={records}
                  // 다른 메뉴로 가는 조치는 그 메뉴 조회 권한, 나머지는 이 메뉴의 행위 권한으로 판단한다(없으면 버튼이 보이지 않음, 04 U88).
                  allowed={a =>
                    a === 'edit'
                      ? permissions.can(screenId, 'edit')
                      : a.route
                        ? permissions.can(routeTarget(a.route(row)).route, 'view')
                        : permissions.can(screenId, actionPermission(screenId, a))
                  }
                  onEdit={spec.editable && spec.form ? intent => this.openSpecForm({screen: screenId, intent, source: row[0]}) : undefined}
                  onChanged={notice => {
                    // 삭제·폐기로 대상이 사라지면 상세가 닫히므로 결과를 목록 상단 안내로 보여 준다.
                    this.setState({formNotice: notice});
                    this.refreshData();
                  }}
                  onGuard={this.guard}
                  navigate={t => this.route(t.route, false, t.conditions, t.openId)}
                />
                {lifecycle && DesignView && (
                  <DesignView
                    embedded
                    permissions={permissions}
                    user={user}
                    id={screenId}
                    active
                    selectedRow={row}
                    route={id => this.route(id)}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                  />
                )}
              </>
            )
          : undefined
    };
  };
  private logout = () => this.requestLeave(() => void this.signOut(), true);
  /** 비밀번호 변경 또는 권위 세션 종료 후 보호 화면과 입력을 모두 폐기한다. */
  private expire = (loginNotice: string) => {
    this.menuRequest++;
    this.messageRequest++;
    this.guard(false, false);
    this.setState({
      design: false,
      messages: {},
      codes: {},
      session: null,
      id: 'dashboard',
      error: '',
      confirmation: null,
      leaving: false,
      logoutFailed: false,
      loginNotice,
      menuNodes: null,
      menuError: '',
      // 열린 입력·상세·조치·이동 조건·안내를 모두 버린다. 다음 계정이 이전 세션의 편집 화면이나 대상 ID를 이어받지 않게 한다.
      ...sessionScopedReset
    });
  };
  /** 로그아웃 결과가 불확실하면 보호 화면을 제거하고 재시도만 허용한다. */
  private signOut = async () => {
    if (this.state.leaving) return;
    this.setState({leaving: true, error: ''});
    try {
      await this.props.port.signOut();
      this.expire('');
    } catch {
      this.setState({error: messageText(this.state.messages, 'UI.LOGOUT_UNKNOWN'), leaving: false, logoutFailed: true});
    }
  };
  render() {
    const session = this.state.session;
    if (!session)
      return (
        <LoginPage
          port={this.props.port}
          notice={this.state.loginNotice}
          onLogin={session =>
            this.setState(
              // 새 세션은 빈 화면에서 시작한다(이전 세션의 입력 화면·상세·조건이 남아 있어도 열지 않는다).
              {session, id: 'dashboard', error: '', loginNotice: '', menuNodes: null, menuError: '', ...sessionScopedReset},
              () => {
                void this.reloadMenu();
                void this.reloadMessages();
              }
            )
          }
        />
      );
    if (this.state.logoutFailed || this.state.leaving)
      return (
        <main className="session-lock">
          <section className="panel record-body">
            <h2>로그아웃</h2>
            <p>{this.state.leaving ? '세션을 종료하고 있습니다.' : this.state.error}</p>
            <button className="primary" disabled={this.state.leaving} onClick={() => void this.signOut()}>
              다시 시도
            </button>
          </section>
        </main>
      );
    const account = this.state.id === 'my-account' || this.state.id === 'my-password';
    const current = account
      ? {id: 'my-account', title: '내 계정', group: '계정', section: '', columns: [], editable: false}
      : screen(this.state.id);
    const c = this.state.confirmation;
    const design = this.props.port.review ? this.props.reviewDesign : undefined;
    const canDesign = !!design?.supports(current.id);
    const integrated = !!design?.integrated?.(current.id) && !this.props.qaMode;
    const showing = canDesign && (integrated || this.state.design);
    const DesignView = design?.View;
    // 명세 기반 등록·조치(02 부록 A). 실제 포트가 연결되지 않으면 버튼 대신 '관리 API 미연결' 오류로 거부된다.
    const specForm = this.state.specForm;
    const formSpec = specForm ? recordSpecs[specForm.screen] : undefined;
    const records = this.props.port.records;
    // 실효 권한(04 U52): 메뉴 표시·버튼 활성의 단일 판정기. 서버가 내려준 권한 키만 쓴다(역할 이름으로 판단하지 않는다).
    const perms = new Permissions(session.permissions, !!session.selfApproval);
    const forbidden = !account && !perms.can(current.id, 'view');
    const hooks = account || forbidden ? {} : this.specHooks(current.id, perms, session.name);
    const preferences = this.props.port.tablePreferences
      ? {
          port: this.props.port.tablePreferences,
          account: session.name,
          environment: session.environment,
          role: session.role,
          screen: current.id
        }
      : undefined;
    return (
      <CodeBookContext.Provider value={this.moduleCodes()}>
      <div>
        <div
          ref={node => {
            if (node) node.inert = !!c || this.state.leaving;
          }}
        >
          <Shell
            purpose={resolvePurpose(this.props.port.purpose)}
            qaMode={this.props.qaMode}
            nodes={this.state.menuNodes || []}
            canView={id => tabFamily(id).some(t => perms.can(t, 'view') && this.featureOn(t))}
            canOpen={id => perms.can(id, 'view') && this.featureOn(id)}
            session={session}
            current={current}
            route={this.route}
            logout={this.logout}
            work={this.props.port.work}
            workPulse={(this.state.navigationRevision || 0) + this.state.dataRevision}
            openWork={item => this.route(item.screen, false, undefined, item.recordId)}
          >
            <div className={'page-heading ' + (current.id === 'dashboard' ? 'dashboard-heading' : '')}>
              <div>
                {/* 탭 화면은 메뉴 이름을 제목으로 쓴다(예: 적용 이력 탭 → 설정 적용 관리). */}
                <h1>{tabParent[current.id] ? screen(tabParent[current.id]).title : current.title}</h1>
                {this.state.returnTo && (
                  <button
                    className="return-link"
                    title={`링크를 누른 ${this.state.returnTo.label} 화면으로 돌아갑니다(넘겨받은 조건과 스크롤 위치 유지).`}
                    onClick={() => this.goBack()}
                  >
                    ← {this.state.returnTo.label}
                    {toParticle(this.state.returnTo.label)} 복귀
                  </button>
                )}
                {current.id === 'my-account' && <p>현재 로그인한 관리자 정보를 확인합니다.</p>}
              </div>
              {canDesign && !integrated && this.props.qaMode && (
                <button
                  className={showing ? '' : 'primary'}
                  aria-pressed={showing}
                  onClick={() =>
                    this.requestLeave(() => {
                      this.guard(false, false);
                      this.setState({design: !this.state.design, operationRow: undefined});
                    })
                  }
                >
                  {showing ? '기본 목록 보기' : '운영 화면 보기'}
                </button>
              )}
            </div>
            {forbidden ? (
              // 메뉴에서는 숨겨지지만 링크·주소로 들어온 경우: 내용 대신 필요한 권한을 안내한다(서버도 거부한다).
              <section className="rv-panel" role="alert">
                <Feedback kind="warning">{perms.why(current.id, 'view')}</Feedback>
              </section>
            ) : (
            <>
            {/* 같은 업무 대상의 하위 업무는 화면 안 탭으로 전환한다(페이지 제목 옆 모드 전환 버튼을 두지 않는다). */}
            {canDesign && !integrated && !this.props.qaMode && workTabs[current.id] && (
              <div className="tabs work-tabs" role="tablist" aria-label={current.title + ' 업무'}>
                {workTabs[current.id].map((label, n) => (
                  <button
                    key={label}
                    role="tab"
                    aria-selected={(n === 1) === showing}
                    className={(n === 1) === showing ? 'selected' : ''}
                    onClick={() => ((n === 1) === showing ? undefined : n === 1 ? this.openOperation() : this.closeOperation())}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {canDesign && !integrated && !this.props.qaMode && !workTabs[current.id] && showing && (
              <button className="back-link" onClick={this.closeOperation}>
                ← {this.state.operationRow ? '상세로 돌아가기' : '목록으로 돌아가기'}
              </button>
            )}
            {['adapters', 'traffic-control', 'service-controls'].includes(current.id) &&
              !this.props.qaMode && (
                <ProtectionPanel
                  key={current.id}
                  environment={session.environment}
                  read={this.props.port.readProtection ? () => this.props.port.readProtection!() : undefined}
                />
              )}
            {DesignView && (
              <DesignView
                permissions={perms}
                user={session.name}
                preferences={preferences}
                navigationRevision={this.state.navigationRevision}
                id={current.id}
                active={showing}
                qaMode={this.props.qaMode}
                selectedRow={integrated ? undefined : this.state.operationRow}
                openId={this.state.openId}
                initialConditions={this.state.linkConditions}
                intent={integrated ? undefined : this.state.operationIntent}
                onExit={this.closeOperation}
                workbook={this.props.port.workbook}
                excel={this.props.port.excel}
                route={(id, _keep, conditions, openId) => this.route(id, true, conditions, openId)}
                onGuard={this.guard}
                requestLeave={this.requestLeave}
              />
            )}
            {!integrated && (
              <div hidden={showing}>
                {' '}
                {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
                {this.state.menuError && (
                  <Feedback kind="error">
                    {this.state.menuError} <button onClick={() => void this.reloadMenu()}>메뉴 다시 조회</button>
                  </Feedback>
                )}
                {account ? (
                  <AccountPage
                    key={this.state.id}
                    port={this.props.port}
                    initialMode={this.state.id === 'my-password' ? 'password' : 'view'}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                    onProfile={p => this.setState({session: {...session, displayName: p.displayName}})}
                    onExpired={this.expire}
                    onLogout={this.logout}
                  />
                ) : current.id === 'menu-management' ? (
                  <MenuPage
                    preferences={preferences}
                    messages={this.state.messages}
                    key={current.id + ':' + (this.state.navigationRevision || 0)}
                    port={this.props.port.menus}
                    excel={this.props.port.excel}
                    onMenu={this.setMenu}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                  />
                ) : current.id === 'common-codes' || current.id === 'common-messages' ? (
                  <CatalogPage
                    preferences={preferences}
                    messages={this.state.messages}
                    key={current.id + ':' + (this.state.navigationRevision || 0)}
                    kind={current.id === 'common-codes' ? 'code' : 'message'}
                    workbook={this.props.port.workbook}
                    environment={session.environment}
                    port={this.props.port.catalog}
                    excel={this.props.port.excel}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                    onApplied={() => void this.reloadMessages()}
                  />
                ) : current.id === 'dashboard' ? (
                  <DashboardPage
                    preferences={preferences}
                    port={this.props.port}
                    environment={session.environment}
                    allowed={visibleTree(this.state.menuNodes || []).flatMap(n => (n.route && perms.can(n.route, 'view') && this.featureOn(n.route) ? [n.route] : []))}
                    route={this.route}
                  />
                ) : current.id === 'statistics' && this.props.port.statistics ? (
                  <StatisticsPage
                    key={current.id + ':' + (this.state.navigationRevision || 0)}
                    port={this.props.port.statistics}
                    today={new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)}
                    canExport={perms.can('statistics', 'export')}
                    openLogs={perms.can('transaction-logs', 'view') ? this.openLogs : undefined}
                  />
                ) : current.id === 'notifications' ? (
                  <NotificationPage
                    preferences={preferences}
                    messages={this.state.messages}
                    key={current.id + ':' + (this.state.navigationRevision || 0)}
                    screen={current}
                    port={this.props.port}
                    route={this.route}
                    initialTab={this.state.notificationTab}
                    initialConditions={this.state.linkConditions}
                    openId={this.state.openId}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                    hidden={!!specForm}
                    revision={this.state.dataRevision}
                    notice={this.state.formNotice}
                    permissions={perms}
                    hooks={id => this.specHooks(id, perms, session.name)}
                  />
                ) : null}
                {this.state.accountForm && current.id === 'admin-accounts' && this.props.port.adminAccounts && (
                  <AccountForm
                    key={this.state.accountForm.intent + ':' + (this.state.accountForm.source || '')}
                    port={this.props.port.adminAccounts}
                    intent={this.state.accountForm.intent}
                    source={this.state.accountForm.source}
                    onExit={this.closeAccountForm}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                  />
                )}
                {specForm && formSpec?.form && records && (
                  <SpecForm
                    key={specForm.screen + ':' + specForm.intent + ':' + (specForm.source || '') + ':' + (specForm.variant?.label || '')}
                    screen={specForm.screen}
                    title={formTitles[specForm.screen] ?? current.title}
                    spec={formSpec}
                    port={records}
                    intent={specForm.intent}
                    source={specForm.source}
                    variant={specForm.variant}
                    onExit={this.closeSpecForm}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                    followUp={
                      // 04 U54: 시스템 관리자는 저장과 함께 즉시 승인, 신청 권한자는 저장과 함께 승인 신청.
                      perms.can(specForm.screen, 'approve') && perms.selfApproval
                        ? {mode: 'instant', label: '저장 후 즉시 승인'}
                        : perms.can(specForm.screen, 'request')
                          ? {mode: 'request', label: '저장 후 승인 신청'}
                          : undefined
                    }
                  />
                )}
                {!account && !['menu-management', 'common-codes', 'common-messages', 'dashboard', 'notifications', 'statistics'].includes(current.id) && (
                  <div hidden={(!!this.state.accountForm && current.id === 'admin-accounts') || !!specForm}>
                  {this.state.formNotice && (
                    <p className="rv-alert info form-notice" role="status">
                      {this.state.formNotice}
                      <button className="text-link" onClick={() => this.setState({formNotice: undefined})}>
                        닫기
                      </button>
                    </p>
                  )}
                  <ScreenPage
                    revision={this.state.dataRevision}
                    preferences={preferences}
                    environment={session.environment}
                    messages={this.state.messages}
                    key={current.id + ':' + (this.state.navigationRevision || 0)}
                    screen={current}
                    tabAvailable={id => this.featureOn(id) && perms.can(id, 'view')}
                    onListReturn={tabParent[current.id] && !standaloneTabs.has(current.id) ? () => this.route(navOwner(current.id)) : undefined}
                    permissions={perms}
                    user={session.name}
                    selfApproval={session.selfApproval}
                    initialConditions={this.state.linkConditions}
                    openId={this.state.openId}
                    createActions={hooks.createActions}
                    onCreate={
                      hooks.onCreate
                        ? hooks.onCreate
                        : // 등록 권한이 없으면 신규 등록 버튼을 두지 않는다(04 U88).
                          !perms.can(current.id, 'edit')
                          ? undefined
                          : current.id === 'admin-accounts' && this.props.port.adminAccounts
                          ? () => this.requestLeave(() => this.setState({accountForm: {intent: 'create'}}))
                          : canDesign && !this.props.qaMode && design?.editable?.(current.id)
                          ? () => this.openOperation(undefined, 'create')
                          : undefined
                    }
                    detailOperations={
                      current.id === 'admin-accounts' && this.props.port.adminAccounts
                        ? row => (
                            <AccountActions
                              port={this.props.port.adminAccounts!}
                              loginId={row[0]}
                              onEdit={intent => this.requestLeave(() => this.setState({accountForm: {intent, source: row[0]}}))}
                              onChanged={this.refreshData}
                              onGuard={this.guard}
                            />
                          )
                        : hooks.detailOperations
                        ? hooks.detailOperations
                        : canDesign && !this.props.qaMode && DesignView && design?.lifecycle?.(current.id)
                        ? row => (
                            <DesignView
                              embedded
                              permissions={perms}
                              user={session.name}
                              id={current.id}
                              active
                              selectedRow={row}
                              onEdit={design?.editable?.(current.id) ? intent => this.openOperation(row, intent) : undefined}
                              route={this.route}
                              onGuard={this.guard}
                              requestLeave={this.requestLeave}
                            />
                          )
                        : undefined
                    }
                    port={this.props.port}
                    route={this.route}
                    onGuard={this.guard}
                    requestLeave={this.requestLeave}
                  ></ScreenPage>
                  </div>
                )}
              </div>
            )}
            </>
            )}
          </Shell>
        </div>
        {c && (
          <ConfirmDialog
            messages={this.state.messages}
            title={c.title}
            message={c.message}
            confirmLabel={c.label}
            onCancel={() => this.setState({confirmation: null})}
            onConfirm={() => this.setState({confirmation: null}, c.run)}
          />
        )}
      </div>
      </CodeBookContext.Provider>
    );
  }
}

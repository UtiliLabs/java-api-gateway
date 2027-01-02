import {unavailableExcel, type ExcelPort} from './excel-port';
import {unavailableSettingsWorkbook, type SettingsWorkbookPort} from './settings-workbook-port';
import type {TablePreferencePort} from '../ui/tables/table-preferences';
import type {DeploymentEvidence} from './contracts/deployment-display';
import type {RecordAuditMetadata} from '../ui/tables/audit-columns';
import type {DashboardTrend, DashboardStatus, WindowMinutes, DashboardRange, TrendCursor} from './contracts/dashboard';
import type {ProtectionSnapshot} from './contracts/protection-observation';
import {CatalogPort, unavailableCatalog} from './contracts/catalog';
import {DbExceptionPort, unavailableDbException} from './contracts/db-exception';
import {DbLogPort, unavailableDbLog} from './contracts/db-policy';
import {HistoryContext} from './contracts/history-query';
import {MenuPort, unavailableMenu} from './contracts/menu';
import type {DetailView} from '../ui/pages/detail-view';
import type {ClientPort} from './contracts/client-registration';
import type {ScopePort} from './contracts/scope';
import type {PolicyPort} from './contracts/oauth-policy';
import type {AdapterPort} from './contracts/adapter-management';
import type {TransferPort} from './contracts/config-transfer';
import type {TradePort} from './contracts/trade-candidate';
import {ApprovalPort} from './contracts/approval-request';
import {AdminAccountPort, unavailableAdminAccounts} from './contracts/admin-account';
import {unavailableAccount, type AccountPort} from './account-contract';
import type {SignInPort} from './contracts/sign-in';
import type {PagePort} from './list-query';
import {type RecordPort, unavailableRecords} from './record-port';
import type {RoleGrantPort} from './contracts/role-grants';
import type {StatisticsPort} from './contracts/statistics';
import type {WorkPort} from './work-port';
/** 화면 전용 데이터 모델. 외부 HTTP DTO나 권한 코드를 확정하는 계약이 아니다. */
export type Row = readonly string[] & {
  /** 표시 ID를 여러 서버에서 공유하는 화면은 행과 함께 불변 상세 키를 보존한다. */
  readonly objectId?: string;
  /** 응답 정책과 오류 메시지는 각각 독립된 설정이다. */
  readonly processingKind?: import('./contracts/communication').ProcessingKind;
  readonly logCode?:string;
  readonly trafficKind?: 'POLICY'|'GROUP';
  readonly responseKind?: 'CODE'|'MESSAGE';
};
export interface Session {
  readonly name: string;
  readonly role: string;
  readonly environment: string;
  readonly displayName?: string;
  /** 권한 그룹 ID(ADMIN·OPS 등). */
  readonly group?: string;
  /**
   * 실효 권한 키 목록(`메뉴 ID:행위`, 04 U52). 서버가 권한 그룹 설정(DB)에서 계산해 내려준다.
   * 화면은 메뉴 표시와 버튼 활성·비활성에만 쓰며, 인가는 서버가 실행 직전에 다시 한다.
   */
  readonly permissions?: readonly string[];
  /**
   * 이 설치에서 켜진 기능 모듈(04 U71, `shared/config/feature-modules.ts`). 서버가 빌드 포함 여부와 설치 설정으로 계산해 내려준다.
   * 화면은 꺼진 모듈의 메뉴·선택지를 숨기는 데만 쓰고, 꺼진 모듈의 요청은 서버가 거절한다. 없으면 전체 모듈로 본다.
   */
  readonly modules?: readonly string[];
}
/** 거래 참조 읽기 모델. 권위 거래/권한과 연결할 때에는 서버에서 범위를 재검증한다. */
export interface ApiReference {
  readonly apiId: string;
  readonly client: string;
  readonly scope: string;
  readonly extraction: string;
  readonly format: string;
  readonly policies: string;
}
/** 관리 화면이 의존하는 업무별 포트의 조립 계약이다. 구현과 검토용 대역은 외부에서 주입한다. */
export interface UiPort {
  readonly maintenance?: import('./contracts/maintenance').MaintenancePort;
  readonly instanceSettings?: import('./contracts/instance-settings').InstanceSettingsPort;
  readonly pendingDeployment?: import('./contracts/pending-deployment').PendingDeploymentPort;
  readonly deployments?: import('./contracts/deployment-history').DeploymentHistoryPort;
  readonly review: boolean;
  /** 제품 용도 표시값(서버 yml `jag.instance.purpose` / 환경 변수 `JAG_INSTANCE_PURPOSE`). 표시 전용이며 미제공 시 빌드값·기본값 Gateway. */
  readonly purpose?: string;
  /** 화면 브랜드 색(서버 yml `jag.ui.theme.primary`·`jag.ui.theme.nav`). 표시 전용이며 미제공 시 빌드값·기본값(04 U51). */
  readonly theme?: {readonly primary?: string; readonly nav?: string};
  /** 검토 대역 전용 로그인 입력 편의값. 실제 포트는 제공하지 않으며 운영 번들에 자격증명을 포함하지 않는다. */
  readonly signInPrefill?: {readonly id: string; readonly password: string};
  readonly tablePreferences?: TablePreferencePort;
  /** 권한 그룹의 메뉴·버튼 권한(04 U52). 없으면 권한 표는 읽기 불가로 표시한다. */
  readonly roleGrants?: RoleGrantPort;
  readonly catalog: CatalogPort;
  readonly menus: MenuPort;
  readonly dbLog: DbLogPort;
  readonly dbException: DbExceptionPort;
  /** 거래 신청 승인 판단 정보·처리. 미제공 시 상세는 기본 필드만 표시한다. */
  readonly policies?: PolicyPort;
  readonly clients?: ClientPort;
  readonly gidOrder?: import('./contracts/value-item').GidPort;
  readonly validations?: import('./contracts/validation').ValidationPort;
  readonly processing?: import('./contracts/communication').ProcessingPort;
  readonly fileLog?:import('./contracts/file-log').FileLogPort;
  readonly alertGroups?: import('./contracts/alert-group').AlertGroupPort;
  readonly alertRules?: import('./contracts/alert-rule').AlertRulePort;
  readonly traffic?: import('./contracts/traffic').TrafficPort;
  readonly responses?: import('./contracts/response-policy').ResponsePort;
  readonly assignments?: import('./contracts/assignment').AssignmentPort;
  readonly valueItems?: import('./contracts/value-item').ValueItemPort;
  readonly scopes?: ScopePort;
  readonly adapters?: AdapterPort;
  readonly transfer?: TransferPort;
  readonly trades?: TradePort;
  readonly approvals?: ApprovalPort;
  /** 관리자 계정 등록·수정·계정 조치(잠금 해제·비밀번호/MFA 초기화·세션 종료·사용 중지·삭제·개인정보 조회). */
  readonly adminAccounts?: AdminAccountPort;
  /** 명세 기반 등록·수정·상세 조치(Client·Scope·인증 정책·키·토큰·통신 정책·알림·서비스 통제·거래 로그·설정 이관). */
  readonly records?: RecordPort;
  /** 목록 엑셀 내려받기(02 UI-48). 미연결이면 버튼을 비활성화하고 사유를 보여 준다. */
  readonly excel?: ExcelPort;
  /** 설정 전체 엑셀(02 UI-48 · 04 U83): 상세·1:N 전체 내려받기·올리기·검증·미리보기·후보 저장. 미연결이면 비활성 + 사유. */
  readonly workbook?: SettingsWorkbookPort;
  /** 거래 통계 조회(04 U55). 미제공이거나 enabled()가 false면 메뉴를 숨긴다(서버 `jag.stats.enabled`). */
  readonly statistics?: StatisticsPort;
  /** 상단 알림(종): 로그인한 관리자가 처리할 일(04 U61). 미제공이면 종을 비활성 + 사유로 보인다. */
  readonly work?: WorkPort;
  /** 업무 상세 읽기 모델. 미제공·null이면 목록 필드 기반 기본 상세를 표시한다. */
  readDetail?(screen: string, id: string): Promise<DetailView | null>;
  /** 로그인 단계·세션 확인·로그아웃. */
  readonly signIn: SignInPort;
  /** 로그인한 본인 계정. */
  readonly account: AccountPort;
  /** 서버가 페이지 단위로 주는 목록. 연결된 화면은 검색·정렬·페이지 이동을 서버가 처리한다. */
  readonly pages?: PagePort;
  listApiReferences(): Promise<readonly ApiReference[]>;
  historyContext(screen: string): Promise<HistoryContext | null>;
  /** 같은 운영 세대에서 읽은 사용 가능한 통신 설정과 관리자의 첫 화면 선택이다. */
  readDashboardChannels?(): Promise<readonly {id:string;key:string;name:string;protocol:string;role:string;receiving:boolean;preferred:boolean;inspect:boolean}[]>;
  /** 선택한 수신·송신 전체를 한 시점의 자료를 요청한다. */
  readDashboardTrend?(window: WindowMinutes, ids: readonly string[], sources: readonly string[], range?: DashboardRange, cursor?: TrendCursor): Promise<DashboardTrend>;
  /** 내보내기는 서버가 선택 대상과 권한을 다시 확인한 뒤 같은 관측창을 조회한다. */
  exportDashboard?(window: WindowMinutes, targets: readonly string[], sources: readonly string[], range: DashboardRange): Promise<void>;
  readDashboardStatus?(): Promise<DashboardStatus>;
  readProtection?(): Promise<ProtectionSnapshot>;
  /** 목록과 감사 정보를 같은 시점에 조회한다. storedAt은 로그가 저장된 시각이다. */
  listWithAudit?(screen: string): Promise<readonly {readonly row: Row; readonly audit?: RecordAuditMetadata}[]>;
  readDeploymentEvidence?(): Promise<{environment: string; records: readonly DeploymentEvidence[]}>;
  /** 변경 처리 단계별 대기 건수(승인·적용 관리 상단 흐름 띠, 04 U85). 서버가 권한 범위로 집계한다. */
  list(screen: string): Promise<readonly Row[]>;
  saveDraft(screen: string, previousId: string | null, values: Row): Promise<void>;
}
/** 아직 연결하지 않은 업무의 기본 거부. 실제 포트는 이 값 위에 연결한 업무를 덮어써 조립한다(`app/server-port.ts`). */
export const unconnectedPort: Omit<UiPort, 'signIn'> = {
  review: false,
  catalog: unavailableCatalog,
  menus: unavailableMenu,
  dbLog: unavailableDbLog,
  dbException: unavailableDbException,
  adminAccounts: unavailableAdminAccounts,
  records: unavailableRecords,
  excel: unavailableExcel,
  workbook: unavailableSettingsWorkbook,
  account: unavailableAccount,
  async listApiReferences() {
    throw new Error('거래 참조 조회 미연결');
  },
  async historyContext() {
    throw new Error('기간 조회 API 미연결');
  },
  async list() {
    throw new Error('조회 API 미연결');
  },
  async saveDraft() {
    throw new Error('저장 API 미연결');
  }
};

import {unavailableExcel, type ExcelPort} from './excel-port';
import {unavailableSettingsWorkbook, type SettingsWorkbookPort} from './settings-workbook-port';
import type {TablePreferencePort} from '../ui/tables/table-preferences';
import type {DeploymentEvidence} from '../../features/deployment-history/model/deployment-display';
import type {RecordAuditMetadata} from '../ui/tables/audit-columns';
import type {DashboardTrend, DashboardStatus, WindowMinutes} from '../../features/dashboard/model/dashboard-contract';
import type {ProtectionSnapshot} from '../../features/traffic-control/model/protection-observation';
import {CatalogPort, unavailableCatalog} from '../../features/catalog-management/model/catalog-contract';
import {DbExceptionPort, unavailableDbException} from '../../features/log-settings/model/db-exception';
import {DbLogPort, unavailableDbLog} from '../../features/log-settings/model/db-policy';
import {HistoryContext} from '../../features/history-query/model/history-query';
import {MenuPort, unavailableMenu} from '../../features/menu-management/model/menu-contract';
import type {DetailView} from '../ui/pages/detail-view';
import {ApprovalPort} from '../../features/api-approval/model/approval-request';
import {AdminAccountPort, unavailableAdminAccounts} from '../../features/admin-accounts/model/admin-account-contract';
import {AccountError, AccountProfile, AccountSession, PasswordChange, ProfileChange} from './account-contract';
import {type RecordPort, unavailableRecords} from './record-port';
import type {RoleGrantPort} from '../../features/admin-accounts/model/role-grants';
import type {StatisticsPort} from '../../features/statistics/model/statistics';
import type {WorkPort} from './work-port';
/** 화면 전용 데이터 모델. 외부 HTTP DTO나 권한 코드를 확정하는 계약이 아니다. */
export type Row = readonly string[];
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
  /** 시스템 관리자 자격(AP01): 대상 승인 권한이 있으면 본인 신청 건도 승인할 수 있다. 서버가 판단해 내려준다. */
  readonly selfApproval?: boolean;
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
export interface UiPort {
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
  signIn(id: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  getProfile(): Promise<AccountProfile>;
  updateProfile(change: ProfileChange, currentPassword: string): Promise<AccountProfile>;
  changePassword(change: PasswordChange): Promise<void>;
  listSessions(): Promise<readonly AccountSession[]>;
  revokeSession(id: string, reason: string, currentPassword: string): Promise<void>;
  listApiReferences(): Promise<readonly ApiReference[]>;
  historyContext(screen: string): Promise<HistoryContext | null>;
  /** 대시보드를 처음 열 때 볼 송신 통신 설정 참조('Adapter ID · 설정명', 최근 호출량이 많은 순, 최대 6개). 없으면 화면이 ID 순으로 3개를 고른다. */
  readDashboardDefaults?(): Promise<readonly string[]>;
  readDashboardTrend?(window: WindowMinutes, ids: readonly string[]): Promise<DashboardTrend>;
  readDashboardStatus?(): Promise<DashboardStatus>;
  readProtection?(): Promise<ProtectionSnapshot>;
  /** Atomic read projection: storedAt is persisted log insertion time, not occurred/received/response time. */
  listWithAudit?(screen: string): Promise<readonly {readonly row: Row; readonly audit?: RecordAuditMetadata}[]>;
  readDeploymentEvidence?(): Promise<{environment: string; records: readonly DeploymentEvidence[]}>;
  /** 변경 처리 단계별 대기 건수(승인·적용 관리 상단 흐름 띠, 04 U85). 서버가 권한 범위로 집계한다. */
  changeFlow?(): Promise<import('../ui/pages/ChangeFlow').ChangeFlowCounts>;
  list(screen: string): Promise<readonly Row[]>;
  saveDraft(screen: string, previousId: string | null, values: Row): Promise<void>;
}
/** 실제 연결 전 기본 거부. 승인된 거래/DTO가 준비되면 이 조립 경계를 교체한다. */
export const unconnectedPort: UiPort = {
  review: false,
  catalog: unavailableCatalog,
  menus: unavailableMenu,
  dbLog: unavailableDbLog,
  dbException: unavailableDbException,
  adminAccounts: unavailableAdminAccounts,
  records: unavailableRecords,
  excel: unavailableExcel,
  workbook: unavailableSettingsWorkbook,
  async signIn() {
    throw new Error('실제 관리자 인증 API가 아직 연결되지 않았습니다.');
  },
  async signOut() {},
  async getProfile() {
    throw new AccountError('UNAVAILABLE');
  },
  async updateProfile() {
    throw new AccountError('UNAVAILABLE');
  },
  async changePassword() {
    throw new AccountError('UNAVAILABLE');
  },
  async listSessions() {
    throw new AccountError('UNAVAILABLE');
  },
  async revokeSession() {
    throw new AccountError('UNAVAILABLE');
  },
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

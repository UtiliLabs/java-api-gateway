import type {TablePreferencePort} from '../ui/tables/table-preferences';
import type {DeploymentEvidence} from '../../features/deployment-history/model/deployment-display';
import type {RecordAuditMetadata} from '../ui/tables/audit-columns';
import type {DashboardTrend,DashboardStatus,WindowMinutes} from '../../features/dashboard/model/dashboard-contract';
import type {ProtectionSnapshot} from '../../features/traffic-control/model/protection-observation';
import {CatalogPort,unavailableCatalog} from '../../features/catalog-management/model/catalog-contract';
import {DbExceptionPort,unavailableDbException} from '../../features/log-settings/model/db-exception';
import {DbLogPort,unavailableDbLog} from '../../features/log-settings/model/db-policy';
import {HistoryContext} from '../../features/history-query/model/history-query';
import {MenuPort,unavailableMenu} from '../../features/menu-management/model/menu-contract';
import {AccountError,AccountProfile,AccountSession,PasswordChange,ProfileChange} from './account-contract';
/** 화면 전용 데이터 모델. 외부 HTTP DTO나 권한 코드를 확정하는 계약이 아니다. */
export type Row = readonly string[];
export interface Session { readonly name:string; readonly role:string; readonly environment:string; readonly displayName?:string }
/** API 참조 읽기 모델. 권위 API/권한과 연결할 때에는 서버에서 범위를 재검증한다. */
export interface ApiReference { readonly apiId:string; readonly client:string; readonly scope:string; readonly extraction:string; readonly format:string; readonly policies:string }
export interface UiPort {
  readonly review:boolean;
  /** 게이트웨이 용도를 표시하는 운영 문구. 미지정 시 공통 기본값을 사용한다. */
  readonly gatewayPurpose?:string;
  /** 검토 대역 전용 사전 입력 자격. 제품 포트는 제공하지 않으며 제품 번들에 남기지 않는다. */
  readonly reviewCredentials?:{readonly id:string;readonly password:string};
  readonly tablePreferences?:TablePreferencePort;
  readonly catalog:CatalogPort;
  readonly menus:MenuPort;
  readonly dbLog:DbLogPort;
  readonly dbException:DbExceptionPort;
  signIn(id:string,password:string):Promise<Session>;
  signOut():Promise<void>;
  getProfile():Promise<AccountProfile>;
  updateProfile(change:ProfileChange,currentPassword:string):Promise<AccountProfile>;
  changePassword(change:PasswordChange):Promise<void>;
  listSessions():Promise<readonly AccountSession[]>;
  revokeSession(id:string,reason:string,currentPassword:string):Promise<void>;
  listApiReferences():Promise<readonly ApiReference[]>;
  historyContext(screen:string):Promise<HistoryContext|null>;
  readDashboardTrend?(window:WindowMinutes,ids:readonly string[]):Promise<DashboardTrend>;
  readDashboardStatus?():Promise<DashboardStatus>;
  readProtection?():Promise<ProtectionSnapshot>;
  /** 원자적 읽기 projection. storedAt은 로그의 DB 삽입 시각이며 발생·수신·응답 시각과 다르다. */
  listWithAudit?(screen:string):Promise<readonly {readonly row:Row;readonly audit?:RecordAuditMetadata}[]>;
  readDeploymentEvidence?():Promise<{environment:string;records:readonly DeploymentEvidence[]}>;
  list(screen:string):Promise<readonly Row[]>;
  saveDraft(screen:string,previousId:string|null,values:Row):Promise<void>;
}
/** 포트 미연결·서비스 사용 불가. 인증 자격 실패나 업무 거부와 구별하여 사용한다. */
export class PortUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PortUnavailableError';
  }
}
/** 실제 연결 전 기본 거부. 승인된 API/DTO가 준비되면 이 조립 경계를 교체한다. */
export const unconnectedPort:UiPort={
  review:false,gatewayPurpose:'Gate Way',catalog:unavailableCatalog,menus:unavailableMenu,dbLog:unavailableDbLog,dbException:unavailableDbException,
  async signIn(){throw new PortUnavailableError('실제 관리자 인증 API가 아직 연결되지 않았습니다.');},
  async signOut(){},
  async getProfile(){throw new AccountError('UNAVAILABLE');},
  async updateProfile(){throw new AccountError('UNAVAILABLE');},
  async changePassword(){throw new AccountError('UNAVAILABLE');},
  async listSessions(){throw new AccountError('UNAVAILABLE');},
  async revokeSession(){throw new AccountError('UNAVAILABLE');},
  async listApiReferences(){throw new PortUnavailableError('API 참조 조회 미연결');},
  async historyContext(){throw new PortUnavailableError('기간 조회 API 미연결');},
  async list(){throw new PortUnavailableError('조회 API 미연결');},
  async saveDraft(){throw new PortUnavailableError('저장 API 미연결');}
};

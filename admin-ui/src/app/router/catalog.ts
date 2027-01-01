import type {Screen} from '../../shared/config/screen-contract';
export type {Screen} from '../../shared/config/screen-contract';
import {dashboardScreen} from './menus/overview/dashboard';
import {adaptersScreen} from './menus/gateway/adapters';
import {apisScreen} from './menus/gateway/apis';
import {apiRequestsScreen} from './menus/gateway/api-requests';
import {authPoliciesScreen} from './menus/security/auth-policies';
import {keysCertificatesScreen} from './menus/security/keys-certificates';
import {clientsScreen} from './menus/security/clients';
import {scopesScreen} from './menus/security/scopes';
import {tokensScreen} from './menus/security/tokens';
import {authHistoryScreen} from './menus/security/auth-history';
import {transactionLogsScreen} from './menus/history/transaction-logs';
import {statisticsScreen} from './menus/overview/statistics';
import {instancesScreen} from './menus/operations/instances';
import {serviceControlsScreen} from './menus/operations/service-controls';
import {logSettingsScreen} from './menus/operations/log-settings';
import {notificationsScreen} from './menus/operations/notifications';
import {valueExtractionScreen} from './menus/policy/value-extraction';
import {valueValidationScreen} from './menus/policy/value-validation';
import {valueAssignmentScreen} from './menus/policy/value-assignment';
import {responseMappingScreen} from './menus/policy/response-mapping';
import {trafficControlScreen} from './menus/policy/traffic-control';
import {communicationPoliciesScreen} from './menus/policy/communication-policies';
import {adminAccountsScreen} from './menus/administration/admin-accounts';
import {roleGroupsScreen} from './menus/administration/role-groups';
import {adminAuditScreen} from './menus/history/admin-audit';
import {menuManagementScreen} from './menus/administration/menu-management';
import {approvalsScreen} from './menus/deployment/approvals';
import {deploymentHistoryScreen} from './menus/deployment/deployment-history';
import {changeApprovalsScreen} from './menus/deployment/change-approvals';
import {syncManagementScreen} from './menus/deployment/sync-management';
import {configTransferScreen} from './menus/deployment/config-transfer';
import {logSettingsFileScreen} from './menus/operations/log-settings-file';
import {commonCodesScreen} from './menus/catalog/common-codes';
import {commonMessagesScreen} from './menus/catalog/common-messages';
import {jobsScreen} from './menus/execution/jobs';
import {schedulesScreen} from './menus/execution/schedules';
import {calendarsScreen} from './menus/execution/calendars';
import {executionsScreen} from './menus/execution/executions';

/** 지원 화면의 등록 원천. 메뉴 노출 순서와 탭 관계는 아래 한 곳에서 정한다. */
export const screens: Screen[] = [
  dashboardScreen,
  adaptersScreen,
  apisScreen,
  apiRequestsScreen,
  authPoliciesScreen,
  keysCertificatesScreen,
  clientsScreen,
  scopesScreen,
  tokensScreen,
  authHistoryScreen,
  transactionLogsScreen,
  statisticsScreen,
  instancesScreen,
  serviceControlsScreen,
  logSettingsScreen,
  notificationsScreen,
  valueExtractionScreen,
  valueValidationScreen,
  valueAssignmentScreen,
  responseMappingScreen,
  trafficControlScreen,
  communicationPoliciesScreen,
  adminAccountsScreen,
  roleGroupsScreen,
  adminAuditScreen,
  menuManagementScreen,
  approvalsScreen,
  deploymentHistoryScreen,
  changeApprovalsScreen,
  syncManagementScreen,
  configTransferScreen,
  logSettingsFileScreen,
  commonCodesScreen,
  commonMessagesScreen,
  jobsScreen,
  schedulesScreen,
  calendarsScreen,
  executionsScreen
];

import {tabParent} from '../../shared/config/menu-policy';
export {userMenus, approvalTarget, menuAudience, tabParent} from '../../shared/config/menu-policy';

/**
 * 메뉴 표시 순서(04 U33). 원칙: ① 매일 보는 화면을 위에(대시보드 → 거래 로그 조회), ② 설정 그룹은 실제 등록 순서
 * (Adapter → 거래 → 거래 정책 → 인증·보안), ③ 거래 정책은 거래 처리 순서(수신 제어 → 값 추출 → 검증 → 설정 → 송신 통신 → 응답 변환),
 * ④ 인증·보안은 참조 순서(키 → 인증 정책 → Scope → Client → 토큰 → 이력), ⑤ 시스템 관리는 사용 빈도(운영 → 승인·적용 → 권한 → 공통 설정),
 * ⑥ 같은 그룹 안에서 이력·조회 화면은 맨 뒤, ⑦ 거래 실행 관리(04 U69·U76)는 거래 관리 다음(스케줄 → 실행 현황 조회 → 캘린더). 처리 단계 거래도 [거래 등록 관리] 한 목록에서 등록한다. 메뉴 이름은 등록·설정 화면 'OO 관리', 기록 화면 'OO 이력/내역', 조회 화면 'OO 조회'로 끝낸다.
 */
const menuOrder = [
  'dashboard',
  'transaction-logs',
  'statistics',
  'adapters',
  'apis',
  'api-requests',
  'schedules',
  'executions',
  'traffic-control',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'communication-policies',
  'response-mapping',
  'keys-certificates',
  'auth-policies',
  'scopes',
  'clients',
  'tokens',
  'auth-history',
  'instances',
  'service-controls',
  'notifications',
  'log-settings',
  'approvals',
  'sync-management',
    'config-transfer',
  'admin-accounts',
  'role-groups',
  'menu-management',
  'admin-audit',
  'common-codes',
  'common-messages',
  'calendars'
];
/**
 * 한 메뉴 화면 안의 탭 묶음(04 U76). 탭 하위 화면(`tabParent`)은 탐색 메뉴·메뉴 관리·권한 표에 따로 나오지 않고
 * 상위 메뉴의 위치·권한을 쓴다. 탭은 켜진 기능 모듈의 화면만 보인다.
 */
export const screenTabs: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  'log-settings': [['log-settings', 'DB 로그'], ['log-settings-file', '파일 로그']],
  'log-settings-file': [['log-settings', 'DB 로그'], ['log-settings-file', '파일 로그']],
  // 04 U85: 승인 관리 [거래 신청 승인 | 설정 변경 승인], 설정 적용 관리 [적용 대기 | 적용 이력].
  approvals: [['approvals', '거래 신청 승인'], ['change-approvals', '설정 변경 승인']],
  'change-approvals': [['approvals', '거래 신청 승인'], ['change-approvals', '설정 변경 승인']],
  'sync-management': [['sync-management', '적용 대기'], ['deployment-history', '적용 이력']],
  'deployment-history': [['sync-management', '적용 대기'], ['deployment-history', '적용 이력']]
};
/** 자기 목록을 가진 탭 화면(링크로 바로 열 수 있음). 처리 단계 거래(jobs)처럼 상위 목록에 합쳐진 화면은 제외. */
export const standaloneTabs: ReadonlySet<string> = new Set(['log-settings-file', 'change-approvals', 'deployment-history']);
/** 상위 메뉴와 별도로 권한(조회 등)을 갖는 탭 화면(04 U85: 적용 권한과 이력 조회 권한은 독립). */
export const ownPermissionTabs: ReadonlySet<string> = new Set(['deployment-history']);
/** 메뉴 하나에 속한 화면들(상위 + 탭). 탐색 메뉴는 이 중 하나라도 볼 수 있으면 보이고, 볼 수 있는 첫 탭으로 연다. */
export const tabFamily = (id: string): readonly string[] => (screenTabs[id] ? screenTabs[id].map(([x]) => x) : [id]);
/** 탐색 메뉴에서 이 화면을 대표하는 메뉴 ID. */
export const navOwner = (id: string) => tabParent[id] ?? id;
/**
 * 메뉴 검색 관련어(04 U88 B). 운영자가 떠올리는 다른 말·예전 이름으로도 메뉴를 찾게 한다(예: '동기화' → 설정 적용 관리,
 * '버튼 권한' → 권한 그룹 관리). 화면 이름을 바꾸면 예전 이름을 여기에 남긴다. 표시 이름의 원천은 아니며 검색에만 쓴다.
 * 탭 화면(적용 이력·설정 변경 승인·파일 로그)도 키로 둘 수 있고, 검색 결과에서 그 탭을 바로 연다.
 */
export const menuAliases: Readonly<Record<string, readonly string[]>> = {
  dashboard: ['홈', '모니터링', '현황'],
  'transaction-logs': ['로그', '전문', '추적', 'UID', '오류 조회', '실패 거래'],
  statistics: ['통계', '건수', 'TPS', '처리량'],
  adapters: ['어댑터', '통신 설정', '연결', 'Endpoint', '엔드포인트', '접속 테스트', '재접속', '재구동', 'SRC', 'TGT', '포트'],
  apis: ['API', '거래', '라우팅', '실시간 거래', '배치 거래', '처리 단계', 'Job', '잡'],
  'api-requests': ['신청', '사용 신청'],
  schedules: ['배치 실행', 'cron', '크론', '예약 실행'],
  executions: ['배치 결과', '실행 결과', '배치 재처리'],
  calendars: ['휴일', '근무일'],
  'traffic-control': ['호출량', 'Rate Limit', '부하', '쿼터', '동시 처리'],
  'value-extraction': ['추출'],
  'value-validation': ['검증'],
  'value-assignment': ['헤더 설정', '매핑'],
  'communication-policies': ['타임아웃', '재시도', '비동기', 'Health', 'Circuit'],
  'response-mapping': ['오류 코드', '코드 변환'],
  'keys-certificates': ['키', '인증서', 'TLS', 'mTLS', '만료'],
  'auth-policies': ['인증', 'OAuth', 'JWT', 'IdP'],
  scopes: ['권한 범위'],
  clients: ['클라이언트', '호출자', 'Client ID', '시크릿'],
  tokens: ['토큰 폐기'],
  'auth-history': ['인증 실패', '인증 로그'],
  instances: ['서버', '노드', '재적재', 'Drain', '진단', '로그 파일', '설정 일치', '동기화 상태'],
  'service-controls': ['차단', '점검', '긴급 차단', '서비스 중지'],
  notifications: ['알림', '수신자', '메일', '경보'],
  'log-settings': ['로그 레벨', '마스킹', '로그 보관'],
  'log-settings-file': ['파일 로그'],
  approvals: ['승인', '반려', '결재'],
  'change-approvals': ['설정 승인', '변경 승인'],
  'sync-management': ['동기화', '배포', '반영', '적용', '전체 적용', '순차 적용'],
  'deployment-history': ['배포 이력', '동기화 이력', '롤백', '되돌리기', '재적용', '적용 실패'],
  'config-transfer': ['이관', '내보내기', '가져오기', '마이그레이션'],
  'admin-accounts': ['계정', '사용자', '비밀번호', 'MFA', '잠금'],
  'role-groups': ['권한', '버튼 권한', '메뉴 권한', '역할', 'Role'],
  'menu-management': ['메뉴 순서', '메뉴 숨김'],
  'admin-audit': ['감사', '작업 이력', '변경 이력'],
  'common-codes': ['코드', '선택 값'],
  'common-messages': ['메시지', '문구']
};
/** 하위 화면을 등록 입력으로 바로 여는 경로 표시(예: 거래 등록 관리 → 처리 단계 거래 신규 등록). */
export const OPEN_CREATE = '__create__';
/** 새 등록 화면을 기본값과 함께 연다(04 U89: 거래 등록에서 고른 SRC를 처리 단계 입력으로 넘긴다). */
export const openCreateWith = (preset: Readonly<Record<string, string>>) => OPEN_CREATE + '?' + new URLSearchParams(preset).toString();
/** openId가 새 등록 요청인가. 기본값이 있으면 함께 돌려준다. */
export const createRequest = (openId?: string): {preset?: Record<string, string>} | undefined =>
  openId === OPEN_CREATE ? {} : openId?.startsWith(OPEN_CREATE + '?') ? {preset: Object.fromEntries(new URLSearchParams(openId.slice(OPEN_CREATE.length + 1)))} : undefined;
export const menu = menuOrder.map(id => screens.find(s => s.id === id)!).filter(Boolean);
export const screen = (id: string) => screens.find(s => s.id === id) ?? screens[0];

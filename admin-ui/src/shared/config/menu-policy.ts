/**
 * 메뉴 사용 대상(04 U102). 단일 원천이며 권한 그룹 시작값·승인 판정·메뉴 관리 표시가 이 표를 쓴다.
 * - 업무 메뉴(`userMenus`): 일반 개발자·사용자가 쓰는 메뉴. 거래 등록·거래 값 설정·조회·실행 현황.
 * - 관리 메뉴(나머지): 관리자·운영자가 쓰는 메뉴. 일반 사용자 그룹에는 시작값으로 주지 않아 메뉴 자체가 보이지 않는다.
 * 실제 접근은 [권한 그룹 관리]의 권한 키로 정한다(이 표는 시작값과 승인 규칙의 기준이다).
 */
export const userMenus: ReadonlySet<string> = new Set([
  'dashboard', 'transaction-logs', 'statistics', 'apis', 'api-requests', 'value-extraction', 'value-validation', 'value-assignment', 'response-mapping', 'executions'
]);
/**
 * 승인 대상 메뉴(04 U102): 일반 개발자가 올리는 거래와 거래에 딸린 값 설정. 이 메뉴에서 그 메뉴의 '승인' 권한이 없는 사람이 저장하면
 * 반드시 승인을 신청하고, 승인 권한이 있는 사람(관리자·운영자)은 [저장 후 즉시 승인]으로 바로 승인한다.
 * 그 밖의 관리 메뉴는 승인이 없고 저장하면 바로 반영된다. 처리 단계 거래(jobs)는 거래 등록 관리와 같은 규칙이다.
 */
const approvalMenus: ReadonlySet<string> = new Set(['apis', 'jobs', 'value-extraction', 'value-validation', 'value-assignment', 'response-mapping']);
export const approvalTarget = (route: string): boolean => approvalMenus.has(route.split(':')[0]);
/** 메뉴 사용 대상 이름(메뉴 관리·권한 그룹 화면 표시용). 탭 하위 화면은 상위 메뉴를 따른다. */
export const menuAudience = (id: string): '업무 메뉴' | '관리 메뉴' => (userMenus.has(tabParent[id] ?? id) ? '업무 메뉴' : '관리 메뉴');

/**
 * 하위 화면 → 탐색 메뉴에 보이는 상위 메뉴. 파일 로그는 탭, 처리 단계 거래(`jobs`)는 탭 없이 [거래 등록 관리] 한 목록에 함께 보이고
 * 상세·입력만 이 화면을 쓴다(04 U76: 모든 거래는 거래 등록 관리 한 곳에서 등록).
 */
export const tabParent: Readonly<Record<string, string>> = {
  'log-settings-file': 'log-settings',
  jobs: 'apis',
  'change-approvals': 'approvals',
  'deployment-history': 'sync-management'
};

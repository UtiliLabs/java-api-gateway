/**
 * 메뉴별 엑셀 내려받기·올리기 정책(02 UI-48 · 부록 A 각 메뉴 '내려받기' 행위 · 04 U30).
 *
 * 원칙
 * - 사람이 입력하는 설정(UI-48 양식이 있는 메뉴)은 내려받기와 올리기를 함께 둔다. 내려받기는 둘로 나뉜다(04 U83).
 *   ① 목록: 보이는 열 그대로의 조회 결과(보고·공유용, 올리기 양식이 아님).
 *   ② 설정 전체: 상세 설정·하위 설정(1:N)·참조를 모두 담은 올리기 양식(`SettingsWorkbookPort`). 그대로 다시 올리면
 *      '변경 없음'으로 처리되고, 같은 구조의 빈 신규 등록 양식도 같은 schema를 쓴다.
 * - 시스템이 만드는 기록(거래·인증·작업·적용 이력, 토큰, 인스턴스, 신청·승인 내역)은 내려받기만 둔다.
 *   올리기로 기록을 만들거나 고칠 수 있으면 감사 증거가 훼손되므로 올리기 버튼을 두지 않고 서버도 거부한다.
 * - 비밀(개인키·Webhook 등)이 핵심인 설정, 계정·권한처럼 보안 검증 흐름이 따로 있는 설정은 목록 내려받기만 두고
 *   등록은 전용 화면에서만 한다(비밀 원문은 파일에 넣지 않는다).
 * - 개인정보·업무 원문이 섞일 수 있는 기록은 내려받기 사유(1~500자)를 받고 감사 이력에 남긴다.
 * 대시보드는 이력 전용 차트 파일을 제공한다. 설정 적용 관리·설정 이관 관리는 엑셀을 쓰지 않는다. 설정 이관은 전용 패키지 파일을 쓴다.
 */
export type ExcelMode = 'both' | 'download' | 'none';

/** 목록 내려받기 + 설정 전체 내려받기·올리기(UI-48). */
const both = new Set([
  'adapters',
  'apis',
  'auth-policies',
  'clients',
  'scopes',
  'service-controls',
  'log-settings',
  'log-settings-file',
  'notifications',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'response-mapping',
  'traffic-control',
  'communication-policies',
  'common-codes',
  'common-messages'
]);

/** 시스템 생성 기록 또는 전용 등록 흐름이 있는 설정: 목록 내려받기만. */
const downloadOnly = new Set([
  'transaction-logs',
  'statistics',
  'auth-history',
  'admin-audit',
  'deployment-history',
  'api-requests',
  'approvals',
  'tokens',
  'instances',
  'keys-certificates',
  'admin-accounts',
  'role-groups',
  'notification-recipients',
  'menu-management',
  // 04 U69: 처리 단계 거래·스케줄은 SQL·조건 조합 검증이 복잡해 전용 화면에서만 등록하고, 목록은 내려받기만 둔다.
  // 캘린더의 연도 달력 엑셀(날짜별 구분)은 목록 엑셀이 아니라 상세 [연간 달력] 도구 줄의 조치로 주고받는다(04 U101).
  'jobs',
  'schedules',
  'calendars',
  'executions'
]);

/** 내려받기 전에 사유를 받는 화면(개인정보·업무 원문·보안 기록이 포함될 수 있음). */
const reasonRequired = new Set(['transaction-logs', 'auth-history', 'admin-audit', 'admin-accounts']);

export const excelMode = (screen: string): ExcelMode => (both.has(screen) ? 'both' : downloadOnly.has(screen) ? 'download' : 'none');
export const excelNeedsReason = (screen: string) => reasonRequired.has(screen);
/** 다운로드 버튼 설명(무엇을 받는지). */
export const excelDownloadHelp = (screen: string) =>
  excelMode(screen) === 'both'
    ? '목록: 현재 검색 결과를 보이는 열 그대로 내려받습니다. 설정을 고쳐 다시 올리려면 [설정 전체]를, 여러 건을 새로 등록하려면 [신규 등록 양식]을 받으세요.'
    : '현재 검색 결과 전체를 내려받습니다. 시스템이 만든 기록이라 올리기(업로드)는 없습니다.';

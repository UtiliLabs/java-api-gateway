/**
 * 메뉴별 엑셀 내려받기·올리기 정책(02 UI-48 · 부록 A 각 메뉴 '내려받기' 행위 · 04 U30).
 *
 * 원칙
 * - 사람이 입력하는 설정(UI-48 양식이 있는 메뉴)은 내려받기와 올리기를 함께 둔다. 내려받은 파일이 곧 올리기 양식이며,
 *   그대로 다시 올리면 '변경 없음'으로 처리된다. 같은 구조의 빈 신규 양식도 같은 schema를 쓴다.
 * - 시스템이 만드는 기록(거래·인증·작업·적용 이력, 토큰, 인스턴스, 신청·승인 내역)은 내려받기만 둔다.
 *   올리기로 기록을 만들거나 고칠 수 있으면 감사 증거가 훼손되므로 올리기 버튼을 두지 않고 서버도 거부한다.
 * - 비밀(개인키·Webhook 등)이 핵심인 설정, 계정·권한처럼 보안 검증 흐름이 따로 있는 설정은 목록 내려받기만 두고
 *   등록은 전용 화면에서만 한다(비밀 원문은 파일에 넣지 않는다).
 * - 개인정보·업무 원문이 섞일 수 있는 기록은 내려받기 사유(1~500자)를 받고 감사 이력에 남긴다.
 * 이 표에 없는 화면(대시보드·설정 동기화 관리·설정 이관 관리·승인 정책 관리)은 엑셀을 쓰지 않는다. 설정 이관은 전용 패키지 파일을,
 * 승인 정책 관리는 메뉴×환경 한 장 표를 화면에서 직접 바꾸고 승인받는다.
 */
export type ExcelMode = 'both' | 'download' | 'none';

/** 내려받기 = 올리기 양식(UI-48). */
const both = new Set([
  'adapters',
  'adapters-tgt',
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
  'menu-management'
]);

/** 내려받기 전에 사유를 받는 화면(개인정보·업무 원문·보안 기록이 포함될 수 있음). */
const reasonRequired = new Set(['transaction-logs', 'auth-history', 'admin-audit', 'admin-accounts']);

export const excelMode = (screen: string): ExcelMode => (both.has(screen) ? 'both' : downloadOnly.has(screen) ? 'download' : 'none');
export const excelNeedsReason = (screen: string) => reasonRequired.has(screen);
/** 다운로드 버튼 설명(무엇을 받는지). */
export const excelDownloadHelp = (screen: string) =>
  excelMode(screen) === 'both'
    ? '현재 검색 결과 전체를 올리기 양식과 같은 형식으로 내려받습니다. 고친 뒤 [엑셀 업로드]로 올리면 변경 후보로 검증됩니다.'
    : '현재 검색 결과 전체를 내려받습니다. 시스템이 만든 기록이라 올리기(업로드)는 없습니다.';

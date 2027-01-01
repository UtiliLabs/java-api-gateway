/** 메시지 식별자와 허용 변수는 배포 계약이다. 문구는 DB 활성 카탈로그로 교체한다. */
export const defaults = {
  'UI.LOGOUT_TITLE': '로그아웃 확인',
  'UI.LEAVE_TITLE': '변경사항 확인',
  'UI.LEAVE_DIRTY': '저장하지 않은 변경사항이 있습니다. 이동하면 변경사항이 사라집니다. 계속할까요?',
  'UI.LOGOUT_DIRTY': '저장하지 않은 변경사항이 있습니다. 로그아웃할까요?',
  'UI.LOGOUT_CONFIRM': '로그아웃하시겠습니까?',
  'UI.LOGOUT_UNKNOWN': '로그아웃 결과를 확인하지 못했습니다. 다시 시도하세요.',
  'UI.MENU_LOAD_FAILED': '메뉴 정보를 다시 조회하세요.',
  'UI.REQUIRED': '필수 값을 입력하세요.',
  'UI.SAVE_FAILED': '저장 실패',
  'UI.DUPLICATE_ID': '동일 식별자가 이미 존재합니다.',
  'UI.IMMUTABLE_ID': '기존 식별자는 변경할 수 없습니다.',
  'UI.DRAFT_CONFLICT': '원본이 변경되었거나 존재하지 않습니다. 다시 조회하세요.',
  'UI.DRAFT_UNAVAILABLE': '이 화면의 변경 계약은 미연결 상태입니다.',
  'UI.SAVE_CONFIRM': '입력한 변경사항을 저장할까요?',
  'UI.SAVE_DESCRIPTION': '저장 후 목록에서 변경 결과를 확인할 수 있습니다.',
  'UI.SAVE_SUCCESS': '변경사항이 저장되었습니다.',
  'UI.EMPTY': '조회 결과가 없습니다. 검색 조건을 변경하세요.',
  'UI.SESSION_ENDED': '로그인이 끝났습니다. 다시 로그인하세요.',
  'UI.SESSION_CHANGED': '이 브라우저에서 다른 계정으로 로그인했습니다. 다시 로그인하세요.',
  'UI.SERVER_UNREACHABLE': '서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.',
  'UI.RESULT_UNKNOWN': '처리 결과를 확인하지 못했습니다. 다시 조회해 결과를 확인하세요.',
  'UI.NOT_SAVED': '처리되지 않았습니다. 다시 시도하세요.',
  'UI.CATALOG_LOAD_FAILED': '설정 정보를 조회하지 못했습니다. 다시 시도하세요.',
  'UI.CATALOG_VALIDATION': '입력값을 확인하세요.',
  'UI.CATALOG_UNCHANGED': '변경된 내용이 없습니다. 현재 설정이 유지됩니다.',
  'UI.CATALOG_CONFLICT': '설정이 변경되었습니다. 최신 정보를 다시 조회하세요.',
  'UI.CATALOG_FORBIDDEN': '설정 관리 권한이 없습니다.',
  'UI.CATALOG_UNKNOWN': '처리 결과를 확인하지 못했습니다. 다시 조회한 뒤 결과를 확인하세요.',
  'UI.CATALOG_PREVIEW': '{name}의 변경 내용을 확인하세요.',
  'UI.SYNC_CONFIRM': '저장하면 모든 인스턴스에 바로 적용됩니다. 저장할까요?',
  'UI.SYNC_APPLIED': '저장했습니다. 모든 인스턴스에 적용했습니다.',
  'UI.SYNC_PENDING': '저장했습니다. 아직 모든 인스턴스에 적용되지 않았습니다. [설정 적용 관리]에서 확인하세요.',
  'GW.ROUTE_UNAVAILABLE': '사용 가능한 연계 경로가 없습니다.',
  'GW.UPSTREAM_TIMEOUT': '연계 대상의 응답 시간이 초과되었습니다.',
  'OPS.CONFIG_NOT_READY': '설정이 준비되지 않았습니다.',
  'CLI.SETUP_DB_UNAVAILABLE': '데이터베이스 연결을 확인하세요.',
  'UI.CANCEL': '취소',
  'UI.PROCESSING': '처리 중…'
} as const;
export type MessageId = keyof typeof defaults;
export type MessageMap = Readonly<Record<string, string>>;
/** 평문 템플릿만 허용한다. 임의 표현식/HTML/미승인 변수는 실행하지 않는다. */
export function variables(template: string): string[] {
  const keys = new Set<string>();
  template.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (_, key) => {
    keys.add(key);
    return '';
  });
  return [...keys].sort();
}
export function validTemplate(template: string, allowed: readonly string[]): boolean {
  if (
    typeof template !== 'string' ||
    !Array.isArray(allowed) ||
    allowed.some(v => typeof v !== 'string') ||
    /\$\{/.test(template) ||
    !template.trim() ||
    template.length > 1000 ||
    /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(template)
  )
    return false;
  if (/[{}]/.test(template.replace(/\{[A-Za-z][A-Za-z0-9_]*\}/g, ''))) return false;
  return JSON.stringify(variables(template)) === JSON.stringify([...allowed].sort());
}
/** 장애/누락/잘못된 활성 데이터에서도 안전한 기본 문구로 표시한다. */
export function messageText(
  messages: MessageMap,
  id: MessageId,
  params: Readonly<Record<string, string>> = {}
): string {
  const base = defaults[id],
    allowed = variables(base),
    value = messages[id];
  const text = typeof value === 'string' && validTemplate(value, allowed) ? value : base;
  return text.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (_, key) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : '—'
  );
}

/** 저장 오류는 등록된 메시지 ID로만 전달한다. */
export class DraftError extends Error {
  constructor(readonly messageId: MessageId) {
    super(messageId);
    this.name = 'DraftError';
  }
}

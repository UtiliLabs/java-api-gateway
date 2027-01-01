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
  'UI.LOGIN_FAILED': '아이디 또는 비밀번호가 일치하지 않습니다.',
  'UI.LOGIN_UNAVAILABLE': '로그인할 수 없습니다.',
  'UI.CATALOG_LOAD_FAILED': '설정 정보를 조회하지 못했습니다. 다시 시도하세요.',
  'UI.CATALOG_VALIDATION': '입력값을 확인하세요.',
  'UI.CATALOG_UNCHANGED': '변경된 내용이 없습니다. 현재 설정이 유지됩니다.',
  'UI.CATALOG_RESTORE_CONFIRM': '저장한 변경을 버리고 현재 적용값으로 되돌릴까요? 운영 설정은 변경되지 않습니다.',
  'UI.CATALOG_CLEARED': '현재 적용값으로 되돌렸습니다. 새 적용이 필요하지 않습니다.',
  'UI.CATALOG_SAVED': '저장했습니다. 적용하기 전까지는 현재 값으로 운영합니다.',
  'UI.CATALOG_APPLY_CONFIRM': '저장한 변경을 운영에 적용할까요?',
  'UI.CATALOG_APPLIED': '변경 내용이 적용되었습니다.',
  'UI.CATALOG_CONFLICT': '설정이 변경되었습니다. 최신 정보를 다시 조회하세요.',
  'UI.CATALOG_FORBIDDEN': '설정 관리 권한이 없습니다.',
  'UI.CATALOG_UNKNOWN': '처리 결과를 확인하지 못했습니다. 다시 조회한 뒤 결과를 확인하세요.',
  'UI.CATALOG_CANDIDATE_CONFIRM': '저장할까요? 적용하기 전까지는 현재 값으로 운영합니다.',
  'UI.CATALOG_PREVIEW': '{name}의 변경 내용을 확인하세요.',
  'GW.ROUTE_UNAVAILABLE': '사용 가능한 연계 경로가 없습니다.',
  'GW.UPSTREAM_TIMEOUT': '연계 대상의 응답 시간이 초과되었습니다.',
  'API.ACCESS_DENIED': '요청을 처리할 권한이 없습니다.',
  'OPS.CONFIG_NOT_READY': '설정이 준비되지 않았습니다.',
  'CLI.SETUP_DB_UNAVAILABLE': '데이터베이스 연결을 확인하세요.',
  'UI.CATALOG_VALIDATED': '입력 검증 완료',
  'UI.CATALOG_APPLY_GUIDE': '변경 내용과 현재 적용값을 비교한 뒤 진행하세요.',
  'UI.SYNC_PREPARE_FAILED': '변경 준비에 실패했습니다. 현재 활성 설정은 유지됩니다.',
  'UI.SYNC_STATUS': '적용 상태',
  'UI.SYNC_UNCONNECTED': '서버 적용 상태를 확인할 수 없습니다.',
  'UI.SYNC_HISTORY': '설정 적용 이력',
  'UI.SYNC_NODES': '인스턴스 관리',
  'UI.SYNC_LOCAL': '화면 적용 설정 버전 {generation}',
  'UI.SYNC_CANDIDATE': '변경 저장 · 운영 적용 전',
  'UI.SYNC_LOCAL_ONLY': '현재 화면 기준 적용값입니다. 인스턴스 적용 현황은 서버 연결 후 표시됩니다.',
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


import {type AccountAction, accountActions, type AccountSecurity, type AccountDraft} from '../../../shared/api/contracts/admin-account';
export {
  personalFields,
  type PersonalField,
  type AccountAction,
  accountActions,
  type AccountSecurity,
  type AccountDraft,
  type RoleGroupOption,
  type AccountActionResult,
  type AdminAccountPort,
  AdminAccountError,
  unavailableAdminAccounts
} from '../../../shared/api/contracts/admin-account';

/** 자기 권한보다 넓은 그룹·계정을 다루려 할 때의 안내(버튼 비활성 이유와 서버 거절 문구에 같이 쓴다). */
export const beyondMyRights = '내 권한보다 넓은 권한을 가진 계정입니다. 시스템 관리자만 바꿀 수 있습니다.';

/** 로그인 ID: 비개인 영문 소문자·숫자 코드(T06). 개인 이름·이메일 형식은 허용하지 않는다. */
export const loginIdPattern = /^[a-z][a-z0-9._-]{2,31}$/;

/** 입력 사전 검증. 필드별 오류 문구를 돌려주며 서버 검증을 대체하지 않는다. */
export function validateDraft(d: AccountDraft, creating: boolean, original?: AccountSecurity, handover = false): Partial<Record<keyof AccountDraft, string>> {
  const e: Partial<Record<keyof AccountDraft, string>> = {};
  if (creating && !loginIdPattern.test(d.loginId))
    e.loginId = '영문 소문자로 시작하는 3~32자(소문자·숫자·. _ -)로 입력하세요.';
  if (!d.name.trim() || d.name.trim().length > 80) e.name = '직원명은 1~80자로 입력하세요.';
  if (d.employeeNo !== original?.employeeNo && (!d.employeeNo.trim() || d.employeeNo.length > 64 || d.employeeNo.includes("*"))) e.employeeNo = '사번은 가림 문자 없이 1~64자로 입력하세요.';
  if (creating && d.enabled && !handover && !d.email.trim()) e.email = '일회용 비밀번호 설정 링크를 받을 이메일을 입력하세요.';
  else if (d.email.trim() && d.email !== original?.email && (d.email.includes("*") || d.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))) e.email = '이메일 형식이 올바르지 않습니다.';
  if (d.phone && d.phone !== original?.phone && !/^[0-9+\-(). ]{3,32}$/.test(d.phone)) e.phone = '휴대폰 번호는 숫자와 - 로 3~32자 입력하세요.';
  if (!d.group) e.group = '권한 그룹을 선택하세요.';
  if (!d.validFrom) e.validFrom = '권한 시작일을 입력하세요.';
  if (d.validTo && d.validFrom && d.validTo <= d.validFrom) e.validTo = '권한 종료일은 시작일보다 뒤여야 합니다.';
  return e;
}

/** 조치 사유 검증(UI-19-03·04: 필수 1~500자). */
export const reasonError = (reason: string) =>
  !reason.trim() ? '처리 사유를 입력하세요.' : reason.trim().length > 500 ? '처리 사유는 500자 이내로 입력하세요.' : '';

/**
 * 현재 상태에서 조치 버튼을 사용할 수 있는지와 불가 사유. 화면은 권한이 없는 조치를 그리지 않고(04 U88),
 * 상태 때문에 못 쓰는 조치는 숨기지 않고 사유를 보여 준다. 권한 사유는 실행 직전 재확인용으로 남긴다.
 */
export function actionBlock(a: AccountAction, s: AccountSecurity): string {
  if (!s.permissions.includes(accountActions[a].permission)) return '권한이 없습니다.';
  if (s.restricted) return s.restricted;
  switch (a) {
    case 'unlock':
      return s.locked ? '' : '잠긴 계정이 아닙니다.';
    case 'password-reset':
    case 'mfa-reset':
      return s.self ? '본인 계정은 [내 계정]에서 변경합니다.' : !s.enabled ? '사용 중지된 계정입니다.' : '';
    case 'session-revoke':
      return s.self ? '본인 세션은 [내 계정]에서 관리합니다.' : s.sessions ? '' : '로그인 중인 세션이 없습니다.';
    case 'disable':
      return s.self
        ? '본인 계정은 중지할 수 없습니다.'
        : s.lastAdministrator
          ? '마지막 시스템 관리자는 중지할 수 없습니다.'
          : !s.enabled
            ? '이미 사용 중지된 계정입니다.'
            : '';
    case 'enable':
      return s.enabled ? '사용 중인 계정입니다.' : '';
    case 'retire':
      return s.self || s.lastAdministrator
        ? '본인·마지막 시스템 관리자 계정은 삭제할 수 없습니다.'
        : s.enabled
          ? '먼저 [사용 중지]한 계정만 삭제할 수 있습니다.'
          : '';
    case 'reveal':
      return s.self ? '본인 정보는 상세에 그대로 표시됩니다.' : '';
  }
}

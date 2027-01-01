import {AccountError, FieldErrors, PasswordChange, ProfileChange} from '../../../shared/api/account-contract';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
export * from '../../../shared/api/account-contract';
/** 대역과 화면에서 공유하는 표면 입력 검사. 운영 정책·보호 저장은 서버 책임이다. */
export function validateProfile(change: ProfileChange): FieldErrors {
  const errors: FieldErrors = {};
  if (!change.name.trim() || Array.from(change.name).length > 80 || /[\u0000-\u001f\u007f]/.test(change.name))
    errors.name = '이름은 공백만 사용할 수 없으며 1~80자여야 합니다.';
  if (
    change.email != null &&
    (!change.email ||
      change.email.includes('*') ||
      change.email.length > 254 ||
      !/^\S+@[^\s@]+\.[^\s@]+$/.test(change.email) ||
      change.email.split('@').length !== 2)
  )
    errors.email = '올바른 이메일을 입력하세요 (최대 254자).';
  if (
    change.phone != null &&
    (change.phone.length < 3 ||
      change.phone.length > 32 ||
      !/[0-9]/.test(change.phone) ||
      !/^[0-9+().\- ]+$/.test(change.phone))
  )
    errors.phone = '휴대폰은 3~32자이며 숫자와 전화번호 기호를 사용하세요.';
  return errors;
}
/** 비밀번호의 세부 강도/재사용 정책은 승인된 서버 정책으로 검사한다. */
export function validatePassword(change: PasswordChange): FieldErrors {
  const errors: FieldErrors = {};
  if (!change.current) errors.current = '현재 비밀번호를 입력하세요.';
  if (!change.next) errors.next = '새 비밀번호를 입력하세요.';
  else if (change.current === change.next) errors.next = '현재와 다른 비밀번호를 입력하세요.';
  if (!change.confirmation || change.next !== change.confirmation)
    errors.confirmation = '새 비밀번호와 확인값이 일치해야 합니다.';
  return errors;
}
export function validateReason(reason: string): FieldErrors {
  return !reason.trim() || Array.from(reason).length > 500 ? {reason: '종료 사유를 1~500자로 입력하세요.'} : {};
}
/** 사용자에게 보일 안내. 서버가 이유를 주면 그 문구를 쓰고, 형식이 다른 오류는 결과를 단정하지 않는다. */
export function accountMessage(error: unknown): string {
  if (!(error instanceof AccountError)) return '요청 결과를 확인할 수 없습니다. 다시 조회하세요.';
  return (
    error.detail ||
    {
      AUTH: '세션이 종료되었습니다. 다시 로그인하세요.',
      FORBIDDEN: '허용되지 않은 계정 조작입니다.',
      REAUTH: '현재 비밀번호를 확인하세요.',
      VALIDATION: '입력 항목을 확인하세요.',
      CONFLICT: '대상이 변경되었습니다. 다시 조회하세요.',
      UNAVAILABLE: '계정 정보를 처리할 수 없습니다. 잠시 후 다시 시도하세요.'
    }[error.code]
  );
}
/** 계정 화면의 일시 표기. 다른 모든 화면과 같은 한국 시간 형식을 쓴다. 값이 없으면 '—'. */
export const accountTime = (value: string) => (value ? formatTimestamp(value) : '—');

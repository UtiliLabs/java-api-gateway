/** 본인 계정 화면의 내부 모델. HTTP DTO 및 서버 인가를 대신하지 않는다. */
export interface AccountProfile {
  readonly id: string;
  readonly displayName: string;
  readonly employeeNo: string;
  readonly organization: string;
  readonly email: string;
  readonly phone: string;
  readonly role: string;
  readonly status: string;
  readonly lastLogin: string;
  readonly passwordChanged: string;
  readonly passwordExpires: string;
  readonly mfaEnabled: boolean;
  readonly activeSessions: number;
}
/** 선택 필드 미변경(undefined)과 명시 삭제(null)를 구별한다. */
export interface ProfileChange {
  name: string;
  email?: string | null;
  phone?: string | null;
}
export interface AccountSession {
  readonly id: string;
  readonly device: string;
  readonly connectedAt: string;
  readonly lastActive: string;
  readonly current: boolean;
}
export interface PasswordChange {
  current: string;
  next: string;
  confirmation: string;
}
export type AccountField = 'name' | 'email' | 'phone' | 'current' | 'next' | 'confirmation' | 'reason';
export type FieldErrors = Partial<Record<AccountField, string>>;
/** 원문 내부 오류나 비밀을 화면에 전달하지 않는 계정 조작 오류. */
export class AccountError extends Error {
  constructor(
    readonly code: 'AUTH' | 'FORBIDDEN' | 'REAUTH' | 'VALIDATION' | 'CONFLICT' | 'UNAVAILABLE',
    readonly fields: FieldErrors = {}
  ) {
    super(code);
    this.name = 'AccountError';
  }
}

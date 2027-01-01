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
  /** 수정할 때 함께 보내는 변경 번호. */
  readonly revision: number;
}
/** 선택 필드 미변경(undefined)과 명시 삭제(null)를 구별한다. */
export interface ProfileChange {
  name: string;
  email?: string | null;
  phone?: string | null;
}
export interface AccountSession {
  readonly id: string;
  /** 접속한 기기 표시 이름. 서버가 주지 않으면 목록에 기기 열을 두지 않는다. */
  readonly device?: string;
  readonly connectedAt: string;
  readonly lastActive: string;
  readonly current: boolean;
}
export interface PasswordChange {
  current: string;
  next: string;
  confirmation: string;
}
export type AccountField = 'name' | 'email' | 'phone' | 'current' | 'next' | 'confirmation' | 'reason' | 'code';
export type FieldErrors = Partial<Record<AccountField, string>>;
/** 원문 내부 오류나 비밀을 화면에 전달하지 않는 계정 조작 오류. */
export class AccountError extends Error {
  constructor(
    readonly code: 'AUTH' | 'FORBIDDEN' | 'REAUTH' | 'VALIDATION' | 'CONFLICT' | 'UNAVAILABLE',
    readonly fields: FieldErrors = {},
    /** 서버가 준 안내 문구. 없으면 화면이 code에 맞는 기본 문구를 쓴다. */
    readonly detail = ''
  ) {
    super(detail || code);
    this.name = 'AccountError';
  }
}
/** 추가 인증 앱에 등록할 정보. 발급한 화면에서만 보이고 다시 조회할 수 없다. */
export interface MfaEnrollment {
  /** QR로 그릴 otpauth 주소. */
  readonly uri: string;
  /** 카메라를 쓸 수 없을 때 앱에 직접 입력하는 키. */
  readonly secret: string;
}
/** otpauth 주소에서 직접 입력할 키를 꺼낸다. */
export const enrollmentOf = (uri: string): MfaEnrollment => ({uri, secret: new URL(uri).searchParams.get('secret') ?? ''});

/**
 * 로그인한 본인 계정 포트. 대상 계정을 입력으로 받지 않는다. 비밀번호와 코드는 요청 한 번에만 쓰고 보관하지 않는다.
 * @throws AccountError 거절된 이유. 형식이 다른 오류는 처리 결과를 확인하지 못한 것이다
 */
export interface AccountPort {
  profile(): Promise<AccountProfile>;
  update(change: ProfileChange, currentPassword: string, revision: number): Promise<AccountProfile>;
  /** 성공하면 모든 접속이 끝나므로 로그인부터 다시 시작한다. */
  changePassword(change: PasswordChange): Promise<void>;
  sessions(): Promise<readonly AccountSession[]>;
  revokeSession(id: string, reason: string, currentPassword: string): Promise<void>;
  /** 추가 인증 교체 시작. 지금 쓰는 인증 코드나 복구 코드도 확인한다. 새 코드를 확인할 때까지 기존 수단이 유효하다. */
  prepareMfa(currentPassword: string, code: string, recovery: boolean): Promise<{enrollment: MfaEnrollment; pending: string}>;
  /** 새 기기의 코드를 확인해 교체한다. 모든 접속이 끝나고 새 복구 코드는 이 응답에서만 볼 수 있다. */
  confirmMfa(pending: string, code: string): Promise<readonly string[]>;
}
const unavailable = async (): Promise<never> => {
  throw new AccountError('UNAVAILABLE');
};
/** 서버 연결 전 기본 거부. */
export const unavailableAccount: AccountPort = {
  profile: unavailable, update: unavailable, changePassword: unavailable, sessions: unavailable,
  revokeSession: unavailable, prepareMfa: unavailable, confirmMfa: unavailable
};

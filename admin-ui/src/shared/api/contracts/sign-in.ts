import type {FieldErrors, MfaEnrollment, PasswordChange} from '../account-contract';
import type {Session} from '../ui-port';

/**
 * 서버가 정한 다음 로그인 단계. 화면은 순서를 스스로 정하지 않고 받은 단계만 보인다.
 * 비밀번호를 바꾼 뒤에는 단계가 없고 로그인부터 다시 시작한다.
 */
export type SignInStep =
  | {readonly stage: 'MFA'}
  | {readonly stage: 'CHANGE_PASSWORD'}
  /** 추가 인증 최초 등록. 등록 정보는 이 응답에서만 볼 수 있다. */
  | {readonly stage: 'ENROLL'; readonly enrollment: MfaEnrollment}
  /** 등록을 마쳤고 로그인도 끝났다. 복구 코드를 보관했는지 확인한 뒤 업무 화면으로 간다. */
  | {readonly stage: 'RECOVERY_CODES'; readonly recoveryCodes: readonly string[]; readonly session: Session}
  | {readonly stage: 'AUTHENTICATED'; readonly session: Session};

/** 로그인 단계의 거절. 계정이 있는지, 잠겼는지는 알려 주지 않는다. */
export class SignInError extends Error {
  constructor(
    message: string,
    /** 인증 단계가 끝나 아이디 입력부터 다시 시작해야 하면 참. */
    readonly restart = false,
    readonly fields: FieldErrors = {}
  ) {
    super(message);
    this.name = 'SignInError';
  }
}

/** 로그인부터 로그아웃까지의 포트. @throws SignInError */
export interface SignInPort {
  /** 서버에 남아 있는 로그인. 로그인 전이거나 인증 단계가 남았으면 null이다. 새로고침과 다른 탭의 로그아웃을 반영할 때 쓴다. */
  current(): Promise<Session | null>;
  start(id: string, password: string): Promise<SignInStep>;
  /** 인증 앱의 코드 또는 복구 코드를 확인한다. 최초 등록도 새 기기의 코드를 이 단계로 확인한다. */
  verify(code: string, recovery: boolean): Promise<SignInStep>;
  /** 최초이거나 만료된 비밀번호를 바꾼다. */
  changePassword(change: PasswordChange): Promise<void>;
  /** 관리자가 보낸 일회용 설정 링크로 비밀번호를 정한다. */
  setup(token: string, next: string, confirmation: string): Promise<void>;
  /** 현재 세션을 끝낸다. 이미 끝난 세션이면 성공으로 본다. */
  signOut(): Promise<void>;
  /** 업무 요청 중에 서버가 세션이 끝났다고 답하면 부를 함수를 정한다. */
  onEnded(listener: () => void): void;
}

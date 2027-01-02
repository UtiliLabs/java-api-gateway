/** 일시 조회가 허용된 계정 필드와 상세 화면 표시명이다. */
export const personalFields = {employeeNo: '사번', email: '이메일', phone: '휴대폰'} as const;
export type PersonalField = keyof typeof personalFields;

/**
 * 사용자 관리(02 A.26 ADM, UI-19) 화면 계약.
 * 제품 route/행위 권한 이름과 입력 검증을 한곳에 두고, 실제 서버 연결과 검토 대역이 같은 포트를 구현한다.
 * 화면 검증은 사용 편의를 위한 사전 확인이며 서버의 권위 재검증(권한·revision·마지막 관리자·세션 fence)을 대신하지 않는다.
 */

/** 상세 하단 계정 조치. 각 조치는 별도 행위 권한과 사유·본인 재확인을 요구한다(ADM-05~08·ENABLE·12·16). */
export type AccountAction =
  | 'unlock'
  | 'password-reset'
  | 'mfa-reset'
  | 'session-revoke'
  | 'disable'
  | 'enable'
  | 'retire'
  | 'reveal';

/** 계정 조치별 화면 표시·권한·결과 안내. 버튼 이름과 확인창 제목은 같은 이름을 쓴다(화면별 별칭 금지). */
export const accountActions: Record<
  AccountAction,
  {label: string; permission: string; danger?: boolean; help: string; effect: string}
> = {
  unlock: {
    label: '잠금 해제',
    permission: 'admin.unlock',
    help: '로그인 실패로 잠긴 계정을 다시 로그인할 수 있게 합니다. 다른 보안 차단(사용 중지·만료)은 해제하지 않습니다.',
    effect: '로그인 실패 횟수를 0으로 초기화하고 잠금을 해제합니다.'
  },
  'password-reset': {
    label: '비밀번호 초기화',
    permission: 'admin.password.reset',
    help: '기존 비밀번호를 무효화하고 설치 정책에 따라 일회용 설정 링크를 발급합니다. 비밀번호 원문은 화면·로그에 남기지 않습니다.',
    effect: '기존 비밀번호와 로그인 세션을 모두 무효화하고, 다음 로그인 때 새 비밀번호 설정을 강제합니다.'
  },
  'mfa-reset': {
    label: 'MFA 재등록',
    permission: 'admin.mfa',
    help: '휴대폰 교체·분실 등으로 OTP를 사용할 수 없을 때 기존 등록을 폐기합니다.',
    effect: '등록된 OTP를 폐기하고 로그인 세션을 종료합니다. 다음 로그인 때 OTP를 다시 등록해야 합니다.'
  },
  'session-revoke': {
    label: '세션 강제 종료',
    permission: 'admin.session',
    help: '분실·공용 PC 등으로 로그인 상태를 즉시 끊어야 할 때 사용합니다.',
    effect: '모든 인스턴스의 로그인 세션을 즉시 종료합니다. 계정 상태는 바뀌지 않습니다.'
  },
  disable: {
    label: '사용 중지',
    permission: 'admin.stop',
    danger: true,
    help: '퇴사·휴직·권한 회수 시 계정 로그인을 막습니다. 계정과 이력은 보존되며 [사용 재개]로 되돌릴 수 있습니다.',
    effect: '로그인을 즉시 차단하고 모든 세션을 종료합니다.'
  },
  enable: {
    label: '사용 재개',
    permission: 'admin.edit',
    help: '사용 중지된 계정을 다시 사용할 수 있게 합니다.',
    effect: '최신 권한 그룹 기준으로 로그인을 다시 허용합니다.'
  },
  retire: {
    label: '계정 삭제',
    permission: 'admin.retire',
    danger: true,
    help: '사용 중지 상태의 계정만 삭제할 수 있습니다. 작업 이력은 감사 목적으로 보존됩니다.',
    effect: '계정을 논리 삭제하고 같은 로그인 ID의 재사용을 막습니다.'
  },
  reveal: {
    label: '개인정보 조회',
    permission: 'sensitive.read',
    help: '가려진 사번·이메일·휴대폰 중 필요한 항목만 업무 목적에 한해 일시 조회합니다. 조회 사유는 감사 이력에 남습니다.',
    effect: '선택 항목의 원문을 이 화면에만 일시 표시하고, 화면을 닫으면 다시 마스킹합니다.'
  }
};

/** 상세 보안 상태. 원문 비밀번호·OTP 비밀값·세션 토큰은 포함하지 않는다. */
export interface AccountSecurity {
  loginId: string;
  name: string;
  department: string;
  employeeNo: string;
  /** 본인은 원문, 타인은 가린 값이다. 타인의 원문은 선택한 항목만 일시 조회한다. */
  email: string;
  phone: string;
  group: string;
  groupName: string;
  validFrom: string;
  validTo: string;
  /** 수정 화면에서 날짜를 바꾸지 않으면 원래의 시각과 정밀도를 유지한다. */
  startInstant?: string | null;
  endInstant?: string | null;
  enabled: boolean;
  locked: boolean;
  failures: number;
  mfa: string;
  sessions: number;
  passwordChangedAt: string;
  passwordExpiresAt: string;
  mustChangePassword: boolean;
  lastLogin: string;
  /** 로그인한 본인 계정. 자기 권한 변경·중지·삭제를 막는다. */
  self: boolean;
  /** 마지막 시스템 관리자. 중지·삭제·그룹 변경을 막는다. */
  lastAdministrator: boolean;
  revision: number;
  /**
   * 대상 계정의 권한이 요청자보다 넓을 때의 안내 문구(아니면 빈 문자열). 이 계정은 조회만 할 수 있다.
   * 자기보다 높은 계정의 비밀번호·MFA를 초기화해 권한을 얻는 일을 막으며, 서버가 실효 권한 집합을 비교해 정한다(04 U64).
   */
  restricted: string;
  /** 화면 표시 권한. 서버는 실행 시 다시 확인한다. */
  permissions: readonly string[];
}

/** 등록·수정 입력(UI-19-01·02). 비밀번호는 입력받지 않고 일회용 설정 절차로만 정한다. */
export interface AccountDraft {
  loginId: string;
  name: string;
  employeeNo: string;
  email: string;
  phone: string;
  department: string;
  group: string;
  validFrom: string;
  validTo: string;
  enabled: boolean;
}

export interface RoleGroupOption {
  id: string;
  name: string;
  /** 사용 중지된 그룹은 새로 지정할 수 없다. */
  enabled: boolean;
  /** 요청자가 줄 수 있는 그룹인지. 그룹의 실효 권한이 요청자의 실효 권한 안에 있을 때만 참이다(서버 판정, 04 U64). */
  assignable: boolean;
}

export interface AccountActionResult {
  message: string;
  /** 일회용 전달 안내(예: 설정 링크 발송 대상 마스킹 이메일). 비밀값 원문은 담지 않는다. */
  delivery?: string;
  /** 직접 전달 설치의 단회 응답. 공통 알림이나 탐색 기록으로 전달하지 않는다. */
  setupToken?: string;
  /** reveal 조치에서만 반환. 화면을 닫으면 폐기한다. */
  revealed?: readonly (readonly [string, string])[];
}

export interface AccountSetupPolicy {
  readonly handover: boolean;
  readonly optionalMfa: boolean;
  readonly canHandOver: boolean;
}
export interface AdminAccountPort {
  /** 등록 화면 안내용이다. 발급 방법은 서버가 다시 확인한다. */
  policy?(): Promise<AccountSetupPolicy>;
  read(loginId: string): Promise<AccountSecurity>;
  groups(): Promise<readonly RoleGroupOption[]>;
  /** 등록 또는 수정. 수정은 revision 일치 시에만 저장한다. */
  save(previous: string | null, draft: AccountDraft, revision: number, original?: AccountSecurity, password?: string): Promise<AccountActionResult>;
  /** 계정 조치. reason은 1~500자, password는 조치하는 관리자 본인의 현재 비밀번호(재인증)다. */
  act(loginId: string, action: AccountAction, reason: string, password: string, revision: number, fields?: readonly PersonalField[]): Promise<AccountActionResult>;
}

export class AdminAccountError extends Error {
  constructor(
    readonly status: 403 | 409 | 422 | 503,
    message: string
  ) {
    super(message);
    this.name = 'AdminAccountError';
  }
}

/** 실제 서버 연결 전 기본 거부. 검토 대역을 참조하지 않는다. */
export const unavailableAdminAccounts: AdminAccountPort = {
  async read() {
    throw new AdminAccountError(503, '사용자 관리 API가 아직 연결되지 않았습니다.');
  },
  async groups() {
    throw new AdminAccountError(503, '사용자 관리 API가 아직 연결되지 않았습니다.');
  },
  async save() {
    throw new AdminAccountError(503, '사용자 관리 API가 아직 연결되지 않았습니다.');
  },
  async act() {
    throw new AdminAccountError(503, '사용자 관리 API가 아직 연결되지 않았습니다.');
  }
};

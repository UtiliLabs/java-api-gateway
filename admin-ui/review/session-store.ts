import type {AccountAdminStore} from './account-admin-store';
import {
  AccountError,
  validatePassword,
  validateProfile,
  validateReason,
  type AccountPort,
  type AccountSession,
  type FieldErrors,
  type PasswordChange
} from '../src/features/my-account/model/account';
import {SignInError, type SignInPort, type SignInStep} from '../src/shared/api/contracts/sign-in';
import type {Session} from '../src/shared/api/ui-port';

interface Dependencies {
  /** 순환 초기화를 피하고 로그인 이후에만 본인 정보를 읽는다. */
  readonly accounts: () => AccountAdminStore;
  readonly rows: () => Record<string, string[][]>;
  /** 이 권한 그룹으로 쓸 수 있는 권한 키. 비어 있으면 로그인할 수 없다. */
  readonly permissions: (group: string) => readonly string[];
  readonly modules: readonly string[];
  /** 비밀번호를 바꾸면 검토 자료를 처음 상태로 되돌린다. */
  readonly onReset: () => void;
}
/** 검토 화면의 기본 임시 계정은 admin / admin이다. 제품 계정이 아니다. */
const START_PASSWORD = 'admin';
const sampleCodes = ['7KQ2-M9XA', 'F3TD-82LC', 'W6PN-5RYH', 'B4ZE-91KJ', 'N8VC-3SMT', 'H2GX-64QD', 'R5LA-7WBF', 'C9JU-20EP'];
/** 등록 화면을 그리기 위한 공개 예제 키다. 실제 인증에 쓰는 값이 아니다. */
const sampleEnrollment = (login: string) => ({
  uri: `otpauth://totp/JAG:${encodeURIComponent(login)}?secret=JBSWY3DPEHPK3PXP&issuer=JAG&algorithm=SHA1&digits=6&period=30`,
  secret: 'JBSWY3DPEHPK3PXP'
});

/**
 * 검토 대역의 로그인 단계와 본인 계정. 실제 인증이 아니고 새로고침하면 처음 상태로 돌아간다.
 * 주소에 `?signin=mfa`(추가 인증), `?signin=enroll`(최초 등록), `?signin=password`(비밀번호 변경)를 붙이면 그 단계를 거쳐 로그인한다.
 */
export function createSessionStore({accounts, rows, permissions, modules, onReset}: Dependencies) {
  let stage = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('signin');
  let password = START_PASSWORD,
    changed = '2026-12-16T00:00:00.000Z',
    lastLogin = '';
  /** 비밀번호까지 확인한 계정. 추가 인증을 마치기 전에는 업무 화면을 열지 않는다. */
  let pending = '';
  let current = '';
  const other: AccountSession = {
    id: 'sample-other', device: '다른 브라우저', connectedAt: changed, lastActive: changed, current: false
  };
  let sessions: AccountSession[] = [other];

  const accountOf = (login: string) => (rows()['admin-accounts'] || []).find(r => r[0] === login);
  const groupOf = (login: string) => (rows()['role-groups'] || []).find(g => g[0] === accountOf(login)?.[2]);
  const keys = () => (current ? permissions(accountOf(current)?.[2] || '') : []);
  const session = (): Session => ({
    name: current,
    role: groupOf(current)![1],
    group: groupOf(current)![0],
    environment: '개발',
    displayName: accountOf(current)![1],
    permissions: keys(),
    // 기능 모듈(04 U71). 대역은 전체 모듈을 켜고, 주소에 ?modules=GATEWAY,TCP 처럼 주면 그 설치를 흉내 낸다.
    modules
  });
  const open = () => {
    current = pending;
    pending = '';
    lastLogin = new Date().toISOString();
    sessions = [
      ...sessions.filter(s => !s.current),
      {id: 'sample-current', device: '현재 브라우저', connectedAt: lastLogin, lastActive: lastLogin, current: true}
    ];
    return session();
  };
  const end = () => {
    current = pending = '';
    sessions = [other];
  };

  const signedIn = () => {
    if (!current) throw new AccountError('AUTH');
  };
  const reauth = (value: string) => {
    signedIn();
    if (value !== password) throw new AccountError('REAUTH', {current: '현재 비밀번호를 확인하세요.'});
  };
  const valid = (fields: FieldErrors) => {
    if (Object.keys(fields).length) throw new AccountError('VALIDATION', fields);
  };
  const storePassword = (change: PasswordChange) => {
    password = change.next;
    changed = new Date().toISOString();
    end();
    sessions = [];
    onReset();
  };
  const codeError = '인증 코드를 확인하세요.';

  const signIn: SignInPort = {
    current: async () => (current ? session() : null),
    async start(id, input): Promise<SignInStep> {
      const account = accountOf(id.trim());
      // 없는 계정·잠긴 계정·틀린 비밀번호를 같은 문구로 거절한다(서버 계약과 같음).
      if (!account || input !== password || account[3] !== '사용' || groupOf(account[0])?.[3] !== '사용' || !permissions(account[2]).length)
        throw new SignInError('로그인할 수 없습니다. 입력한 정보를 확인하거나 시스템 관리자에게 문의하세요.');
      pending = account[0];
      if (stage === 'password') return {stage: 'CHANGE_PASSWORD'};
      if (stage === 'enroll') return {stage: 'ENROLL', enrollment: sampleEnrollment(pending)};
      if (stage === 'mfa') return {stage: 'MFA'};
      return {stage: 'AUTHENTICATED', session: open()};
    },
    async verify(code, recovery): Promise<SignInStep> {
      if (!pending) throw new SignInError('로그인 시간이 지났습니다. 처음부터 다시 로그인하세요.', true);
      if (recovery ? !sampleCodes.includes(code) : !/^\d{6}$/.test(code)) throw new SignInError(codeError);
      const opened = open();
      return stage === 'enroll' ? {stage: 'RECOVERY_CODES', recoveryCodes: sampleCodes, session: opened} : {stage: 'AUTHENTICATED', session: opened};
    },
    async changePassword(change) {
      const fields = {...validatePassword(change), ...(change.current === password ? {} : {current: '현재 비밀번호를 확인하세요.'})};
      if (Object.keys(fields).length) throw new SignInError('입력 항목을 확인하세요.', false, fields);
      storePassword(change);
      stage = null;
    },
    async setup(token, next, confirmation) {
      if (!token || !next || next !== confirmation) throw new SignInError('입력 항목을 확인하세요.', false, {confirmation: '새 비밀번호와 확인이 일치하지 않습니다.'});
      storePassword({current: '', next, confirmation});
    },
    // 로그아웃은 세션만 끝낸다. 저장한 설정은 그대로 남아 다른 역할 계정으로 이어서 처리할 수 있다(역할별 시뮬레이션).
    async signOut() {
      current = pending = '';
      sessions = sessions.filter(s => !s.current);
    },
    onEnded: () => undefined
  };

  const profile = () => {
    const own = accounts().security(current);
    if (!own?.self) throw new AccountError('FORBIDDEN');
    return {
      id: current,
      displayName: own.name,
      employeeNo: own.employeeNo,
      organization: own.department,
      email: own.email,
      phone: own.phone,
      role: own.groupName,
      status: '사용',
      lastLogin,
      passwordChanged: changed,
      passwordExpires: new Date(Date.parse(changed) + 90 * 86400000).toISOString(),
      mfaEnabled: own.mfa.startsWith('OTP'),
      activeSessions: sessions.length,
      revision: own.revision
    };
  };
  const account: AccountPort = {
    async profile() {
      signedIn();
      return profile();
    },
    async update(change, currentPassword, known) {
      reauth(currentPassword);
      valid(validateProfile(change));
      if (Object.keys(change).some(k => !['name', 'email', 'phone'].includes(k))) throw new AccountError('FORBIDDEN');
      if (known !== profile().revision) throw new AccountError('CONFLICT');
      accounts().updateSelf(change);
      return profile();
    },
    async changePassword(change) {
      reauth(change.current);
      valid(validatePassword(change));
      storePassword(change);
    },
    async sessions() {
      signedIn();
      return sessions.map(s => ({...s}));
    },
    async revokeSession(id, reason, currentPassword) {
      reauth(currentPassword);
      valid(validateReason(reason));
      const target = sessions.find(s => s.id === id);
      if (!target) throw new AccountError('CONFLICT');
      if (target.current) throw new AccountError('FORBIDDEN');
      sessions = sessions.filter(s => s.id !== id);
    },
    async prepareMfa(currentPassword, code, recovery) {
      reauth(currentPassword);
      if (recovery ? !sampleCodes.includes(code) : !/^\d{6}$/.test(code)) throw new AccountError('VALIDATION', {code: codeError});
      return {enrollment: sampleEnrollment(current), pending: 'sample-pending'};
    },
    async confirmMfa(held, code) {
      signedIn();
      if (held !== 'sample-pending') throw new AccountError('CONFLICT');
      if (!/^\d{6}$/.test(code)) throw new AccountError('VALIDATION', {code: codeError});
      end();
      return sampleCodes;
    }
  };
  return {
    signIn,
    account,
    /** 로그인한 계정 ID. 로그인 전이면 빈 문자열. */
    who: () => current,
    keys,
    /** 중요한 조치의 본인 확인. */
    confirms: (value: string) => !!current && value === password,
    prefill: {id: 'admin', password: START_PASSWORD}
  };
}

import {AccountError, enrollmentOf, type AccountField, type AccountPort, type AccountProfile, type AccountSession, type FieldErrors} from '../../../shared/api/account-contract';
import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';

/** 본인 정보 응답. 본인 정보이므로 서버는 이름·사번·연락처를 가리지 않고 준다(04 U124). */
interface Profile {
  login: string;
  name: string | null;
  employeeNo: string | null;
  organization: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  mfaEnabled: boolean;
  lastLogin: string | null;
  passwordChangedAt: string | null;
  passwordExpiresAt: string | null;
  sessions: number;
  revision: number;
}
const profileOf = (p: Profile): AccountProfile => ({
  id: p.login, displayName: p.name ?? '', employeeNo: p.employeeNo ?? '', organization: p.organization ?? '',
  email: p.email ?? '', phone: p.phone ?? '', role: p.role, status: '사용', lastLogin: p.lastLogin ?? '',
  passwordChanged: p.passwordChangedAt ?? '', passwordExpires: p.passwordExpiresAt ?? '', mfaEnabled: p.mfaEnabled,
  activeSessions: p.sessions, revision: p.revision
});

/** 본인 확인 비밀번호는 서버에서 password, 화면에서 현재 비밀번호 칸(current)이다. */
const fieldOf = (path: string) => (path === 'password' ? 'current' : path) as AccountField;

/** 서버 거절을 화면의 계정 오류로 바꾼다. 결과를 확인하지 못한 오류는 그대로 두어 화면이 성공·실패로 단정하지 않게 한다. */
async function call<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (e) {
    if (!(e instanceof ApiFailure) || e.status === 0) throw e;
    if (e.status === 401) throw new AccountError('AUTH');
    if (e.code === 'AUTH.REAUTH') throw new AccountError('REAUTH', {current: e.message}, e.message);
    if (e.code === 'AUTH.CODE') throw new AccountError('VALIDATION', {code: e.message}, e.message);
    if (e.status === 403) throw new AccountError('FORBIDDEN', {}, e.message);
    if (e.status === 404 || e.status === 409) throw new AccountError('CONFLICT', {}, e.message);
    if (e.status >= 500) throw new AccountError('UNAVAILABLE', {}, e.message);
    const fields: FieldErrors = {};
    for (const f of e.fields) fields[fieldOf(f.path)] = f.message;
    throw new AccountError('VALIDATION', fields, e.fields.length ? '' : e.message);
  }
}

/** 내 계정 포트의 서버 연결. 비밀번호와 코드는 요청 본문으로만 보낸다. */
export function myAccountApi(http: AdminHttp): AccountPort {
  const profile = async () => profileOf(await call(http.get<Profile>('me')));
  return {
    profile,
    async update(change, password, revision) {
      const saved = await call(http.send<Profile>('PATCH', 'me', {password, values: change}, {revision}));
      return saved ? profileOf(saved) : profile();
    },
    // 성공하면 현재 세션도 끝나 이력으로 결과를 확인할 수 없다. 끊기면 새 비밀번호로 로그인해 확인한다.
    changePassword: async change => call(http.send('POST', 'me/password', change, {recorded: false})),
    sessions: () => call(http.get<readonly AccountSession[]>('me/sessions')),
    revokeSession: async (id, reason, password) => call(http.send('POST', route`me/sessions/${id}/revoke`, {password, values: {reason}})),
    async prepareMfa(password, code, recovery) {
      const prepared = await call(http.send<{uri: string; pending: string}>('POST', 'me/mfa', {password, code, recovery}, {recorded: false}));
      if (!prepared) throw new AccountError('CONFLICT', {}, '등록 정보를 받지 못했습니다. 처음부터 다시 시작하세요.');
      return {enrollment: enrollmentOf(prepared.uri), pending: prepared.pending};
    },
    async confirmMfa(pending, code) {
      const replaced = await call(http.send<{recoveryCodes: readonly string[]}>('POST', 'me/mfa/confirm', {pending, code}, {recorded: false}));
      if (!Array.isArray(replaced?.recoveryCodes) || !replaced.recoveryCodes.length)
        throw new AccountError('CONFLICT', {}, '복구 코드를 받지 못했습니다. 다시 로그인해 추가 인증 등록 상태를 확인하세요.');
      return replaced.recoveryCodes;
    }
  };
}

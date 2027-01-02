import {enrollmentOf, type AccountField, type FieldErrors} from '../../../shared/api/account-contract';
import {SignInError, type SignInPort, type SignInStep} from '../../../shared/api/contracts/sign-in';
import {ApiFailure, type AdminHttp} from '../../../shared/api/http/admin-http';
import type {Session} from '../../../shared/api/ui-port';
import {codeName} from '../../../shared/codes/built-in-codes';

/** 서버가 주는 세션 표시 정보. 환경은 코드(DEV·TEST·PROD)다. */
interface SessionView {
  login: string;
  displayName: string | null;
  group: string;
  role: string;
  environment: string;
  permissions: readonly string[];
  modules: readonly string[];
}
interface Step {
  stage: SignInStep['stage'];
  uri: string | null;
  recoveryCodes: readonly string[] | null;
  session: SessionView | null;
}
/** 화면을 처음 열 때 받는 값. 브랜드는 로그인 전에도 쓴다. */
export interface Opening {
  readonly brand: {readonly purpose?: string; readonly primary?: string; readonly navigation?: string};
  readonly session: Session | null;
}

const sessionOf = (v: SessionView): Session => ({
  name: v.login, displayName: v.displayName ?? v.login, role: v.role, group: v.group,
  environment: codeName('ENV', v.environment), permissions: v.permissions, modules: v.modules
});

/** 제품 표시 값과 남아 있는 로그인을 함께 읽는다. 이 응답이 로그인 요청에 쓸 CSRF 쿠키도 만든다. */
export async function openSession(http: AdminHttp): Promise<Opening> {
  const {brand, session} = await http.get<{brand: Opening['brand']; session: SessionView | null}>('session');
  return {brand, session: session && sessionOf(session)};
}

function stepOf(reply: Step | undefined): SignInStep {
  switch (reply?.stage) {
    case 'MFA':
    case 'CHANGE_PASSWORD':
      return {stage: reply.stage};
    case 'ENROLL':
      return {stage: 'ENROLL', enrollment: enrollmentOf(reply.uri!)};
    case 'RECOVERY_CODES':
      if (!reply.session || !Array.isArray(reply.recoveryCodes) || !reply.recoveryCodes.length)
        throw new SignInError('복구 코드를 받지 못했습니다. 다시 로그인해 추가 인증 등록 상태를 확인하세요.', true);
      return {stage: 'RECOVERY_CODES', recoveryCodes: reply.recoveryCodes, session: sessionOf(reply.session)};
    case 'AUTHENTICATED':
      return {stage: 'AUTHENTICATED', session: sessionOf(reply.session!)};
    default:
      throw new SignInError('로그인 결과를 확인하지 못했습니다. 처음부터 다시 로그인하세요.', true);
  }
}

/** 인증 단계 요청을 보낸다. 단계 요청은 이력으로 결과를 다시 확인할 수 없으므로 끊기면 처음부터 다시 시작한다. */
async function attempt<T>(http: AdminHttp, path: string, body?: unknown): Promise<T | undefined> {
  try {
    return await http.send<T>('POST', path, body, {recorded: false});
  } catch (e) {
    if (!(e instanceof ApiFailure)) throw e;
    const fields: FieldErrors = {};
    for (const f of e.fields) fields[f.path as AccountField] = f.message;
    throw new SignInError(e.fields.length ? '입력 항목을 확인하세요.' : e.message, e.status === 401 || e.status === 0, fields);
  }
}

/** 로그인 포트. 단계 사이의 상태는 서버의 제한 세션에만 있고 화면에는 두지 않는다. */
export function sessionApi(http: AdminHttp): SignInPort {
  return {
    current: async () => (await openSession(http)).session,
    async start(id, password) {
      // 로그인 화면을 오래 열어 두면 CSRF 쿠키가 없을 수 있다. 요청 전에 다시 받는다.
      await openSession(http).catch(() => undefined);
      return stepOf(await attempt<Step>(http, 'login', {login: id, password}));
    },
    verify: async (code, recovery) => stepOf(await attempt<Step>(http, 'login/mfa', {code, recovery})),
    changePassword: async change => void (await attempt(http, 'login/password', change)),
    setup: async (token, next, confirmation) => void (await attempt(http, 'login/setup', {token, next, confirmation})),
    async signOut() {
      try {
        await http.send('POST', 'logout', undefined, {recorded: false});
      } catch (e) {
        if (!(e instanceof ApiFailure) || e.status !== 401) throw e;
        // CSRF 불일치도 401이다. 실제로 세션이 남아 있으면 종료 완료로 안내하지 않는다.
        if ((await openSession(http)).session) throw e;
      }
    },
    onEnded(listener) {
      http.onSessionEnd = listener;
    }
  };
}

import {
  accountActions, personalFields, AdminAccountError, type AccountActionResult, type AccountDraft, type AccountSecurity,
  type AdminAccountPort, type RoleGroupOption
} from '../../../shared/api/contracts/admin-account';
import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';
import {auditFields, idInName, kstDate, type ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import type {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

/** 목록과 상세의 공통 응답 항목. 개인정보가 없는 최초 관리자는 로그인 ID로 표시한다. */
interface Identity {
  login: string;
  name: string | null;
  group: string | null;
  groupName: string | null;
  lastLogin: string | null;
}
interface AccountRow extends Identity, RecordAuditMetadata {
  state: string;
}
interface Detail extends Identity {
  employeeNo: string | null;
  email: string | null;
  phone: string | null;
  organization: string | null;
  validFrom: string | null;
  validTo: string | null;
  enabled: boolean;
  locked: boolean;
  failures: number;
  mfa: boolean;
  sessions: number;
  passwordChangedAt: string | null;
  passwordExpiresAt: string | null;
  mustChange: boolean;
  self: boolean;
  lastAdministrator: boolean;
  restricted: string | null;
  revision: number;
}
interface Outcome {
  delivery?: {to: string | null; accepted: boolean; token?: string | null} | null;
  revealed?: Record<string, string | null>;
}

/** 이름은 보호 색인으로 정확히 일치하는 경우만 조회한다. */
export const accountList: ListSource<AccountRow> = {
  path: 'admins', identity: 'login',
  fields: {
    '로그인 ID': {key: 'login'}, '직원명': {key: 'name', sortable: false},
    '권한 그룹': {key: 'group', value: idInName}, '계정 상태': {key: 'state', code: 'ACCOUNT'},
    '최근 로그인': {key: 'lastLogin'}, ...auditFields
  },
  item: ({login, name, group, groupName, state, lastLogin, ...audit}) => ({
    row: [login, name || login, group ? `${groupName || group} (${group})` : '—',
      codeName('ACCOUNT', state), formatTimestamp(lastLogin)], audit
  })
};

/** 계정 상세의 동작별 표시를 메뉴 권한 키와 대응시킨다. 서버는 조치마다 다시 인가한다. */
function actions(allowed: (key: string) => boolean) {
  const byAction = {
    edit: ['admin.edit'], grant: ['admin.role.assign'], operate: ['admin.unlock', 'admin.password.reset', 'admin.mfa', 'admin.session'],
    status: ['admin.stop'], delete: ['admin.retire'], sensitive: ['sensitive.read']
  };
  const permissions = Object.entries(byAction).flatMap(([key, values]) => allowed('admin-accounts:' + key) ? values : []);
  if (permissions.includes('admin.edit') && permissions.includes('admin.role.assign')) permissions.push('admin.create');
  return permissions;
}

/** 일자 외의 정보가 잘리지 않도록 기존 시각을 우선한다. 종료일 당일 0시부터 권한이 없다. */
function values(d: AccountDraft, original?: AccountSecurity) {
  const day = (value: string) => value ? value + 'T00:00:00+09:00' : undefined;
  return {
    login: original ? undefined : d.loginId,
    name: d.name, organization: d.department, group: d.group, enabled: d.enabled,
    // 가림 문자를 실제 개인정보로 저장하지 않는다. 바꾸지 않은 칸은 JSON 키 자체를 생략한다.
    email: original?.email === d.email ? undefined : d.email,
    phone: original?.phone === d.phone ? undefined : d.phone,
    employeeNo: original?.employeeNo === d.employeeNo ? undefined : d.employeeNo,
    validFrom: original?.validFrom === d.validFrom ? original.startInstant ?? day(d.validFrom) : day(d.validFrom),
    validTo: original?.validTo === d.validTo ? original.endInstant ?? day(d.validTo) : day(d.validTo)
  };
}

/** 계정 변경의 커밋과 메일 접수는 별개다. 응답 유실 시 변경 원장으로 접수 여부를 추정하지 않는다. */
function notification(result?: Outcome): Pick<AccountActionResult, 'delivery' | 'setupToken'> {
  const sent = result?.delivery;
  if (!sent) return {delivery: '설정 링크 전달 결과를 받지 못했습니다. 수신 여부를 확인하고 필요하면 비밀번호 초기화로 재발급하세요.'};
  if (sent.token) return {setupToken: sent.token};
  return {delivery: sent.accepted ? `${sent.to} 주소로 설정 링크 발송을 접수했습니다.`
    : '설정 링크 발송에 실패했습니다. 메일 채널을 확인한 뒤 비밀번호를 초기화하세요.'};
}

/** 서버가 공개한 오류만 폼과 상세 화면으로 전달한다. */
async function perform<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (e) {
    if (!(e instanceof ApiFailure) || !e.status) throw e;
    const status = e.status === 403 || e.status === 409 ? e.status : e.status >= 400 && e.status < 500 ? 422 : 503;
    throw new AdminAccountError(status, e.summary);
  }
}

/** 계정 조회·등록·수정·재인증 조치를 공통 관리 전송부에 연결한다. */
export function adminAccountApi(http: AdminHttp, allowed: (key: string) => boolean): AdminAccountPort {
  return {
    async policy() {
      const policy = await perform(http.get<{handover: boolean; optionalMfa: boolean}>('admin-setup-policy'));
      return {...policy, canHandOver: allowed('admin-accounts:operate')};
    },
    groups: () => perform(http.get<RoleGroupOption[]>('role-group-options')),
    async read(login) {
      const r = await perform(http.get<Detail>(route`admins/${login}`));
      return {
        loginId: r.login, name: r.name || '', employeeNo: r.employeeNo || '', email: r.email || '',
        phone: r.phone || '', department: r.organization || '', group: r.group || '', groupName: r.groupName || '',
        validFrom: kstDate(r.validFrom), validTo: kstDate(r.validTo),
        startInstant: r.validFrom, endInstant: r.validTo, enabled: r.enabled, locked: r.locked, failures: r.failures,
        mfa: r.mfa ? '등록' : '미등록', sessions: r.sessions, passwordChangedAt: formatTimestamp(r.passwordChangedAt),
        passwordExpiresAt: formatTimestamp(r.passwordExpiresAt), mustChangePassword: r.mustChange,
        lastLogin: formatTimestamp(r.lastLogin), self: r.self, lastAdministrator: r.lastAdministrator,
        restricted: r.restricted || '', revision: r.revision, permissions: actions(allowed)
      };
    },
    async save(previous, draft, revision, original, password) {
      if (previous !== null) {
        if (original?.loginId !== previous || original.revision !== revision || draft.loginId !== previous)
          throw new AdminAccountError(409, '수정할 계정을 다시 조회하세요.');
        await perform(http.send('PATCH', route`admins/${previous}`, values(draft, original), {revision}));
        return {message: '사용자 정보를 저장했습니다.'};
      }
      const saved = password === undefined
        ? await perform(http.send<Outcome>('POST', 'admins', values(draft)))
        : await perform(http.send<Outcome>('POST', 'admins/handover', {password, values: values(draft)}));
      return {message: '사용자를 등록했습니다.', ...(!draft.enabled
        ? {delivery: '사용 재개 후 비밀번호 초기화로 설정 링크를 발급하세요.'}
        : notification(saved))};
    },
    async act(login, action, reason, password, revision, fields = []): Promise<AccountActionResult> {
      const result = await perform(http.send<Outcome>('POST', route`admins/${login}/actions/${action}`,
        {password, values: action === 'reveal' ? {reason, fields} : {reason}}, {revision}));
      if (action === 'reveal') {
        const raw = result?.revealed;
        if (!raw) throw new AdminAccountError(503, '조회 응답을 받지 못했습니다. 필요한 경우 다시 인증하세요.');
        return {message: '개인정보를 조회했습니다.',
          revealed: fields.map(field => [personalFields[field], raw[field] || '—'] as const)};
      }
      return {
        message: `${accountActions[action].label} 처리를 마쳤습니다.`,
        ...(action === 'password-reset' ? notification(result) : {})
      };
    }
  };
}

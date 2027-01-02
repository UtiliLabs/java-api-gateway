import type {ProfileChange} from '../src/shared/api/account-contract';
import {
  AccountAction,
  AccountDraft,
  AccountSecurity,
  AdminAccountError,
  AdminAccountPort,
  accountActions,
  personalFields,
  actionBlock,
  beyondMyRights,
  loginIdPattern,
  reasonError,
  validateDraft
} from '../src/features/admin-accounts/model/admin-account-contract';

/**
 * 사용자 관리 검토 대역. 메모리에만 상태를 두며 실제 계정·비밀번호·세션·메일 발송이 없다.
 * 목록 행(rows['admin-accounts'])과 보안 상태를 같은 원천으로 갱신해 목록·상세·조치 결과가 어긋나지 않게 한다.
 */
type Rows = () => Record<string, string[][]>;
const teams = ['주문플랫폼팀', '전사ERP팀', '결제서비스팀', '고객경험팀', '물류운영팀', '정보보호팀'];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const mask = (email: string) => email.replace(/^([^@]{0,2})[^@]*(?=@)/, '$1****');
const maskPhone = (p: string) => {
  if (!p) return '';
  const parts = p.split('-');
  return parts.length === 3 ? parts[0] + '-****-' + parts[2] : '***-****-' + (p.length > 4 ? p.slice(-4) : '****');
};
const maskEmployee = (id: string) => id ? id.slice(0, Math.max(1, id.indexOf('-') + 1)) + '***' : '';
const nowText = () => {
  const d = new Date(),
    p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
interface Record_ {
  employeeNo: string;
  email: string;
  phone: string;
  department: string;
  validFrom: string;
  validTo: string;
  failures: number;
  mfa: string;
  sessions: number;
  passwordChangedAt: string;
  passwordExpiresAt: string;
  mustChangePassword: boolean;
  revision: number;
  retired: boolean;
}
export interface AccountAdminStore extends AdminAccountPort {
  /** 상세 읽기 모델(detail-store)이 같은 보안 상태를 표시하기 위한 조회. */
  security(loginId: string): AccountSecurity | null;
  /** 로그인한 본인에게만 적용하는 프로필 변경. 계정 상세와 같은 저장소를 사용한다. */
  updateSelf(change: ProfileChange): void;
  reset(): void;
}
export function createAccountAdminStore(
  rows: Rows,
  user: () => string,
  verify: (password: string) => boolean,
  permissions: () => readonly string[] = () => [
    'admin.read',
    'admin.create',
    'admin.edit',
    'admin.unlock',
    'admin.password.reset',
    'admin.mfa',
    'admin.session',
    'admin.stop',
    'admin.retire',
    'admin.role.assign',
    'sensitive.read'
  ],
  /** 요청자가 다룰 수 있는 그룹인지: 그룹 실효 권한 ⊆ 요청자 실효 권한(04 U64 권한 상승 차단). */
  covers: (group: string) => boolean = () => true
): AccountAdminStore {
  let extra: Record<string, Record_> = {};
  const list = () => rows()['admin-accounts'] || [];
  const groupRows = () => rows()['role-groups'] || [];
  const base = (r: string[]): Record_ => {
    const h = hash(r[0]);
    const locked = r[3] === '잠금';
    return {
      employeeNo: `E20${String(18 + (h % 8)).padStart(2, '0')}-${String(100 + (h % 900)).padStart(4, '0')}`,
      email: `${r[0]}@utililabs.example`,
      phone: `010-${String(2000 + (h % 7000))}-${String(1000 + (h % 8999))}`,
      department: teams[h % teams.length],
      validFrom: '2026-01-02',
      validTo: r[0].startsWith('dev1') ? '2027-06-30' : '',
      failures: locked ? 5 : 0,
      mfa: r[0] === 'dev16' || r[0] === 'dev17' ? '미등록 · 첫 로그인 때 등록' : `OTP 앱 등록 · 2026-0${1 + (h % 9)}-${String(1 + (h % 27)).padStart(2, '0')}`,
      sessions: r[3] !== '사용' || /이력 없음|^2026-0/.test(r[4]) ? 0 : 1 + (h % 2),
      passwordChangedAt: `2026-${String(9 + (h % 3)).padStart(2, '0')}-${String(1 + (h % 27)).padStart(2, '0')}`,
      passwordExpiresAt: `2027-${String(1 + (h % 3)).padStart(2, '0')}-${String(1 + (h % 27)).padStart(2, '0')}`,
      mustChangePassword: r[0] === 'dev16' || r[0] === 'dev17',
      revision: 1 + (h % 4),
      retired: false
    };
  };
  const rec = (id: string) => {
    const r = list().find(x => x[0] === id);
    if (!r) return null;
    return (extra[id] ||= base(r));
  };
  const admins = () => list().filter(r => r[2] === 'ADMIN' && r[3] !== '중지');
  const security = (id: string): AccountSecurity | null => {
    const r = list().find(x => x[0] === id),
      x = rec(id);
    if (!r || !x) return null;
    const self = id === user();
    const g = groupRows().find(g => g[0] === r[2]);
    return {
      loginId: r[0],
      name: r[1],
      department: x.department,
      employeeNo: self ? x.employeeNo : maskEmployee(x.employeeNo),
      email: self ? x.email : mask(x.email),
      phone: self ? x.phone : maskPhone(x.phone),
      group: r[2],
      groupName: g?.[1] || r[2],
      validFrom: x.validFrom,
      validTo: x.validTo,
      enabled: r[3] !== '중지',
      locked: r[3] === '잠금',
      failures: x.failures,
      mfa: x.mfa,
      sessions: x.sessions,
      passwordChangedAt: x.passwordChangedAt,
      passwordExpiresAt: x.passwordExpiresAt,
      mustChangePassword: x.mustChangePassword,
      lastLogin: r[4],
      self,
      lastAdministrator: r[2] === 'ADMIN' && admins().length <= 1 && r[3] !== '중지',
      restricted: covers(r[2]) ? '' : beyondMyRights,
      revision: x.revision,
      permissions: permissions()
    };
  };
  const need = (p: string) => {
    if (!user()) throw new AdminAccountError(403, '로그인이 필요합니다.');
    if (!permissions().includes('admin.read') || !permissions().includes(p)) throw new AdminAccountError(403, '권한이 없습니다.');
  };
  /** 권한 그룹 계정 수(role-groups 2열)를 계정 목록에서 다시 계산한다. */
  const recount = () => {
    for (const g of groupRows()) g[2] = String(list().filter(a => a[2] === g[0]).length);
  };
  return {
    security,
    updateSelf(change) {
      const id = user();
      const row = list().find(r => r[0] === id);
      const target = rec(id);
      if (!id || !row || !target) throw new AdminAccountError(403, '로그인이 필요합니다.');
      row[1] = change.name.trim();
      if (change.email !== undefined) target.email = change.email || '';
      if (change.phone !== undefined) target.phone = change.phone || '';
      target.revision++;
    },
    reset() {
      extra = {};
    },
    async read(id) {
      need('admin.read');
      const s = security(id);
      if (!s) throw new AdminAccountError(422, '계정을 찾을 수 없습니다. 목록을 다시 조회하세요.');
      return s;
    },
    async groups() {
      need('admin.read');
      return groupRows().map(g => ({id: g[0], name: g[1], enabled: g[3] === '사용', assignable: covers(g[0])}));
    },
    async save(previous, d: AccountDraft, revision) {
      need(previous ? 'admin.edit' : 'admin.create');
      // 수정 화면에 준 가린 값 그대로면 바꾸지 않은 것으로 본다. 그 밖의 가림 문자는 거절한다.
      const errors = validateDraft(d, !previous, (previous && security(previous)) || undefined);
      if (Object.keys(errors).length) throw new AdminAccountError(422, Object.values(errors)[0]!);
      const g = groupRows().find(x => x[0] === d.group);
      if (!g || g[3] !== '사용') throw new AdminAccountError(422, '사용 중인 권한 그룹을 선택하세요.');
      // 자기보다 넓은 권한을 주거나, 그런 계정을 고치지 못하게 한다(화면 선택 비활성과 별개로 서버가 다시 판정).
      if (!covers(d.group)) throw new AdminAccountError(403, '내 권한보다 넓은 권한 그룹은 줄 수 없습니다.');
      const all = list();
      if (!previous) {
        if (!loginIdPattern.test(d.loginId)) throw new AdminAccountError(422, '로그인 ID 형식을 확인하세요.');
        if (all.some(r => r[0] === d.loginId)) throw new AdminAccountError(422, '이미 사용 중이거나 삭제된 로그인 ID입니다.');
        if (Object.values(extra).some(x => x.employeeNo === d.employeeNo.trim()))
          throw new AdminAccountError(422, '같은 사번의 계정이 이미 있습니다.');
        all.unshift([d.loginId, d.name.trim(), d.group, d.enabled ? '사용' : '중지', '로그인 이력 없음']);
        extra[d.loginId] = {
          employeeNo: d.employeeNo.trim(),
          email: d.email.trim(),
          phone: d.phone.trim(),
          department: d.department.trim(),
          validFrom: d.validFrom,
          validTo: d.validTo,
          failures: 0,
          mfa: '미등록 · 첫 로그인 때 등록',
          sessions: 0,
          passwordChangedAt: '설정 전',
          passwordExpiresAt: '설정 후 90일',
          mustChangePassword: true,
          revision: 1,
          retired: false
        };
        recount();
        if (!d.enabled) return {message: `${d.loginId} 계정을 사용 중지 상태로 등록했습니다.`};
        return {message: `${d.loginId} 계정을 등록했습니다.`, delivery: `${mask(d.email)}(으)로 비밀번호 설정 링크를 보냈습니다(30분 유효).`};
      }
      const r = all.find(x => x[0] === previous),
        x = rec(previous),
        s = security(previous);
      if (!r || !x || !s) throw new AdminAccountError(422, '계정을 찾을 수 없습니다.');
      if (s.restricted) throw new AdminAccountError(403, s.restricted);
      if (x.revision !== revision) throw new AdminAccountError(409, '다른 관리자가 먼저 수정했습니다. 상세를 다시 열어 최신 내용으로 수정하세요.');
      if ((s.self || s.lastAdministrator) && (d.group !== r[2] || d.enabled !== s.enabled || d.validFrom !== s.validFrom || d.validTo !== s.validTo))
        throw new AdminAccountError(422, '본인·마지막 시스템 관리자의 권한 그룹·사용 여부·권한 기간은 변경할 수 없습니다.');
      if ((d.group !== r[2] || d.validFrom !== s.validFrom || d.validTo !== s.validTo) && !permissions().includes('admin.role.assign'))
        throw new AdminAccountError(403, '권한 그룹을 변경할 권한이 없습니다.');
      r[1] = d.name.trim();
      r[2] = d.group;
      if (!d.enabled) {
        r[3] = '중지';
        x.sessions = 0;
      } else if (r[3] === '중지') r[3] = '사용';
      // 마스킹 값을 그대로 저장하지 않는다(수정하지 않은 개인정보는 기존 원문 유지).
      if (d.email !== s.email) x.email = d.email.trim();
      if (d.phone !== s.phone) x.phone = d.phone.trim();
      if (d.employeeNo !== s.employeeNo) x.employeeNo = d.employeeNo.trim();
      Object.assign(x, {department: d.department.trim(), validFrom: d.validFrom, validTo: d.validTo});
      x.revision++;
      recount();
      return {message: `${previous} 계정을 저장했습니다.`};
    },
    async act(id, action: AccountAction, reason, password, revision, fields = []) {
      need(accountActions[action].permission);
      const r = list().find(x => x[0] === id),
        x = rec(id),
        s = security(id);
      if (!r || !x || !s) throw new AdminAccountError(422, '계정을 찾을 수 없습니다. 목록을 다시 조회하세요.');
      const reasonErr = reasonError(reason);
      if (reasonErr) throw new AdminAccountError(422, reasonErr);
      if (!verify(password)) throw new AdminAccountError(422, '본인 확인 비밀번호가 일치하지 않습니다.');
      if (x.revision !== revision) throw new AdminAccountError(409, '계정 상태가 바뀌었습니다. 최신 상태를 확인한 뒤 다시 진행하세요.');
      const block = actionBlock(action, s);
      if (block) throw new AdminAccountError(422, block);
      if (action !== 'reveal') x.revision++;
      switch (action) {
        case 'unlock':
          x.failures = 0;
          r[3] = '사용';
          return {message: `${id} 계정의 잠금을 해제했습니다. 바로 로그인할 수 있습니다.`};
        case 'password-reset':
          if (!x.email) throw new Error('등록된 이메일이 없어 설정 링크를 보낼 수 없습니다. 이메일을 먼저 등록하세요.');
          x.mustChangePassword = true;
          x.sessions = 0;
          x.passwordChangedAt = nowText().slice(0, 10);
          if (r[3] === '잠금') r[3] = '사용';
          x.failures = 0;
          return {
            message: `${id} 계정의 비밀번호를 초기화하고 로그인 세션을 종료했습니다.`,
            delivery: `${mask(x.email)}(으)로 비밀번호 설정 링크를 보냈습니다(30분 유효). 링크가 만료되면 다시 초기화하세요.`
          };
        case 'mfa-reset':
          x.mfa = '재등록 대기 · 다음 로그인 때 등록';
          x.sessions = 0;
          return {message: `${id} 계정의 OTP 등록을 폐기하고 로그인 세션을 종료했습니다.`};
        case 'session-revoke': {
          const n = x.sessions;
          x.sessions = 0;
          return {message: `${id} 계정의 로그인 세션 ${n}개를 종료했습니다(인스턴스 3대 반영).`};
        }
        case 'disable':
          r[3] = '중지';
          x.sessions = 0;
          return {message: `${id} 계정을 사용 중지했습니다. 로그인이 즉시 차단됩니다.`};
        case 'enable':
          r[3] = x.failures >= 5 ? '잠금' : '사용';
          return {message: `${id} 계정을 다시 사용할 수 있습니다.`};
        case 'retire': {
          const all = list();
          all.splice(all.indexOf(r), 1);
          x.retired = true;
          recount();
          return {message: `${id} 계정을 삭제했습니다. 작업 이력은 보존됩니다.`};
        }
        case 'reveal':
          if (!fields.length || new Set(fields).size !== fields.length || fields.some(key => !Object.hasOwn(personalFields, key)))
            throw new AdminAccountError(422, '조회할 개인정보 항목을 선택하세요.');
          return {
            message: '선택한 개인정보를 일시 표시합니다.',
            revealed: fields.map(key => [personalFields[key], x[key] || '미등록'] as const)
          };
      }
    }
  };
}

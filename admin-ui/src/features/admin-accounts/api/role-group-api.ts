import {markInstalledGroup} from '../../../shared/auth/built-in-groups';
import {permActions, type PermissionMenu} from '../../../shared/auth/permission-actions';
import type {ApprovalRule, OperatingChoices, RoleGrantPort, RoleGrants, RoleScope} from '../../../shared/api/contracts/role-grants';
import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';
import {auditFields, flagOf, type ListSource} from '../../../shared/api/http/list-http';
import {RecordPortError, type RecordPort, type RecordResult} from '../../../shared/api/record-port';
import type {Row} from '../../../shared/api/ui-port';
import {codeName} from '../../../shared/codes/built-in-codes';
import type {DetailView} from '../../../shared/ui/pages/detail-view';
import type {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

/** 권한 그룹 기본 정보와 조회한 시점의 변경 버전이다. */
interface Group extends RecordAuditMetadata {
  builtIn: boolean;
  id: string;
  name: string;
  description: string | null;
  accounts: number;
  enabled: boolean;
  application: string;
  revision: number;
}
interface Confirmation {
  revision: number;
  minEpoch: number | null;
  maxEpoch: number | null;
  fenced: number;
  node: string | null;
  result: string | null;
  checkedAt: string | null;
}
type Grants = Omit<RoleGrants, 'updatedBy' | 'updatedAt'> & {
  enabled: boolean; updatedBy: string | null; updatedAt: string | null; revision: number;
};

const display = (r: Grants): RoleGrants => ({
  ...r, updatedAt: formatTimestamp(r.updatedAt), updatedBy: r.updatedBy || '시스템'
});

function requireRevision(version?: number): number {
  if (version === undefined || !Number.isSafeInteger(version) || version < 1)
    throw new RecordPortError(409, '조회한 버전이 없습니다. 목록을 다시 조회하세요.');
  return version;
}

/** 응답이 없는 변경은 결과 불명으로 두고 자동 재전송하지 않는다. */
async function attempt<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation;
  } catch (e) {
    if (!(e instanceof ApiFailure) || !e.status) throw e;
    const status = e.status === 403 || e.status === 409 ? e.status : e.status >= 400 && e.status < 500 ? 422 : 503;
    throw new RecordPortError(status, e.summary);
  }
}

function statusResult(rows: Confirmation[]): RecordResult {
  const first = rows[0];
  if (!first) throw new RecordPortError(503, '권한 반영 상태를 받지 못했습니다.');
  const complete = rows.every(n => n.result === 'APPLIED');
  return {
    message: complete ? '모든 관리 인스턴스가 현재 권한 버전을 확인했습니다.' : '현재 권한 버전을 확인하지 못한 관리 인스턴스가 있습니다.',
    tone: complete ? 'success' : 'warning',
    result: [
      ['저장 버전', String(first.revision)],
      ['계정별 보안 세대 범위', first.minEpoch === null ? '배정 계정 없음' : `${first.minEpoch} ~ ${first.maxEpoch}`],
      ['만료 전 차단된 세션', String(first.fenced)],
      ...rows.map(n => [n.node || '관리 인스턴스', n.result
        ? `${codeName('APPLY_STATE', n.result)} · 마지막 확인 ${formatTimestamp(n.checkedAt)}` : '등록 정보 없음'] as const)
    ]
  };
}

/** 권한 그룹의 일반 양식·조치·권한표가 같은 서버 버전을 기준으로 동작하게 한다. */
export function roleGroupApi(http: AdminHttp, environment: () => string) {
  const revisions = new WeakMap<Row, number>();
  const find = (id: string) => attempt(http.get<Group>(route`role-groups/${id}`));
  const grants = (id: string) => attempt(http.get<Grants>(route`role-groups/${id}/grants`));
  const all = () => attempt(http.get<Grants[]>('role-group-grants'));
  const item = ({id, name, accounts, enabled, application, revision, builtIn, ...audit}: Group) => {
    const row = [id, name, String(accounts), enabled ? '사용' : '미사용', codeName('APPLY_STATE', application)];
    // 같은 ID를 다른 탭에서 조회해도 이전 확인창의 변경 기준을 덮지 않는다.
    if (builtIn) markInstalledGroup(row);
    revisions.set(row, revision);
    return {row, audit};
  };
  const source: ListSource<Group> = {
    path: 'role-groups', item, find: async id => item(await find(id)),
    fields: {
      '그룹 ID': {key: 'id'}, '그룹 이름': {key: 'name'}, '계정 수': {key: 'accounts'},
      '사용 여부': {key: 'enabled', value: flagOf('사용')}, '적용 상태': {key: 'application', code: 'APPLY_STATE'},
      ...auditFields
    }
  };
  const roleGrants: RoleGrantPort = {
    async menus() {
      const rows = await attempt(http.get<{key:string; title:string; parent:string; section:string}[]>('role-group-actions'));
      const grouped = new Map<string, PermissionMenu>();
      for (const row of rows) {
        const [id, action] = row.key.split(':');
        const known = permActions.find(a => a.id === action);
        if (!known || !id) throw new Error('서버와 화면의 권한 항목이 다릅니다. 최신 화면을 불러오세요.');
        const current = grouped.get(id);
        grouped.set(id, {id, title:row.title, group:row.parent, section:row.section, actions:[...(current?.actions ?? []), known.id]});
      }
      return [...grouped.values()];
    },
    policies: group => attempt(http.get<ApprovalRule[]>(route`role-groups/${group}/approval-policies`)),
    async savePolicy(group, {action,required,instant,inherited}, reason, revision) {
      await attempt(http.send('PUT', route`role-groups/${group}/approval-policies`,
        {action,required,instant,inherited,reason}, {revision:requireRevision(revision)}));
      try {
        return display(await grants(group));
      } catch {
        throw new Error('정책을 저장했습니다. 다시 로그인하거나 최신 그룹을 조회하세요.');
      }
    },
    choices: () => attempt(http.get<OperatingChoices>(route`operating-choices`)),
    async saveChoices({revision, ...values}, reason) {
      const changed = await attempt(http.send<OperatingChoices>('PUT', route`operating-choices`, {...values, reason},
        {revision: requireRevision(revision)}));
      if (!changed) throw new Error('저장 결과를 다시 조회해 주세요.');
      return changed;
    },
    list: async () => (await all()).map(display),
    scopes: (group, q) => attempt(http.get<RoleScope[]>(route`role-groups/${group}/scopes`, new URLSearchParams({q}))),
    async saveScope(group, target, reason, revision) {
      const {keys, denies} = target;
      await attempt(http.send('PUT', route`role-groups/${group}/scopes/${target.id}`, {keys, denies, reason},
        {revision: requireRevision(revision)}));
      try {
        return display(await grants(group));
      } catch {
        throw new Error('범위를 저장했지만 최신 상태를 읽지 못했습니다. 새로 조회하세요.');
      }
    },
    async save(group, keys, denies, reason, revision) {
      await attempt(http.send('PUT', route`role-groups/${group}/grants`, {keys, denies, reason},
        {revision: requireRevision(revision)}));
      try {
        return display(await grants(group));
      } catch {
        throw new Error('권한을 저장했지만 변경 후 상태를 읽지 못했습니다. 새로 조회하세요.');
      }
    }
  };

  const records: RecordPort = {
    revisionOf: row => revisions.get(row),
    async lists() { return {'management-environment': [[environment()]]}; },
    async ids() { return (await all()).map(r => r.group); },
    async read(_screen, id) {
      const r = await find(id);
      return {
        revision: r.revision,
        values: {id, name: r.name, enabled: r.enabled ? '사용' : '미사용', description: r.description || '', environment: environment()}
      };
    },
    async save(_screen, previous, v, revision, follow, copyFrom) {
      if (follow) throw new RecordPortError(422, '권한 그룹은 별도 승인 신청 없이 저장합니다.');
      if (v.enabled !== '사용' && v.enabled !== '미사용') throw new RecordPortError(422, '사용 여부를 선택하세요.');
      const body = {name: v.name, description: v.description, enabled: v.enabled === '사용'};
      if (previous === null) {
        await attempt(http.send('POST', 'role-groups', {id: v.id, ...body, copyFrom,
          copyRevision: copyFrom ? requireRevision(revision) : undefined}));
      } else {
        await attempt(http.send('PATCH', route`role-groups/${previous}`, body, {revision: requireRevision(revision)}));
      }
      return {message: '권한 그룹을 저장했습니다. 권한 변경은 다음 요청부터 적용됩니다.'};
    },
    async act(_screen, id, action, _input, reason, password, _files, revision) {
      if (action === 'preview') {
        const r = await grants(id);
        const denied = new Set(r.denies);
        return {message: '선택한 그룹만 배정한 경우의 권한입니다.', result: [
          ['관리 환경', environment()], ['사용 여부', r.enabled ? '사용' : '미사용'],
          ['허용', r.enabled ? r.keys.filter(k => !denied.has(k)).join(', ') || '없음' : '없음'],
          ['명시 거부', r.enabled ? r.denies.join(', ') || '없음' : '없음']
        ]};
      }
      if (action === 'apply-status')
        return statusResult(await attempt(http.get<Confirmation[]>(route`role-groups/${id}/apply-status`)));
      if (!['disable', 'enable', 'delete'].includes(action)) throw new RecordPortError(422, '지원하지 않는 권한 그룹 조치입니다.');
      const remove = action === 'delete';
      await attempt(http.send('POST', route`role-groups/${id}/${action}`, remove ? {password, values: {reason}} : {reason},
        {revision: requireRevision(revision)}));
      return {message: remove ? '권한 그룹을 삭제했습니다.' : '권한 그룹의 사용 여부를 변경했습니다.', removed: remove};
    }
  };
  const detail = async (id: string): Promise<DetailView> => {
    const r = await find(id);
    return {title: `${r.name} · ${r.id}`, sections: [{title: '기본 정보', fields: [
      ['그룹 ID', id], ['그룹 이름', r.name], ['관리 환경', environment()], ['계정 수', String(r.accounts)],
      ['사용 여부', r.enabled ? '사용' : '미사용'], ['적용 상태', {status: codeName('APPLY_STATE', r.application), group: 'APPLY_STATE'}],
      ['설명', r.description || '—']
    ]}]};
  };
  return {source, roleGrants, records, detail};
}

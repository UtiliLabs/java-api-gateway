import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';
import {auditFields, flagOf, listAbility, listParams} from '../../../shared/api/http/list-http';
import type {CodeBook} from '../../../shared/codes/code-book';
import {messageText, type MessageMap} from '../../../shared/messages/catalog';
import type {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
import {CatalogError, validateEntry, type CatalogCommand, type CatalogItem, type CatalogKind, type CatalogPort,
  type Entry, type CatalogSaveResult} from '../model/catalog-contract';

interface ActiveCatalog {generation: number; codes: CodeBook; messages: MessageMap}
interface Row extends RecordAuditMetadata {
  canEdit: boolean; canChangeStatus: boolean;
  id: string; group: string; name: string; text: string | null; enabled: boolean;
  locked: boolean; variables: string[]; references: number; revision: number;
  applied: boolean; operating: {name: string; text: string | null; enabled: boolean} | null;
}
interface Receipt {changed: boolean; deployment: string | null}

const path = (kind: CatalogKind) => kind === 'code' ? 'common-codes' : 'common-messages';
export const catalogFields = {
  '식별 코드': {key: 'id'}, '그룹': {key: 'group'}, '이름': {key: 'name'}, '표시 내용': {key: 'text', sortable: false},
  '사용 여부': {key: 'enabled', value: flagOf('사용')}, '적용 상태': {key: 'applied', value: flagOf('적용 완료')},
  '참조 수': {key: 'references'}, ...auditFields
};

/** 서버가 마지막으로 저장한 값과 실제 운영 값을 구분한다. */
function itemOf(row: Row): CatalogItem {
  const entry: Entry = {
    id: row.id, group: row.group, name: row.name, text: row.text ?? '', enabled: row.enabled,
    protected: row.locked, variables: row.variables, references: row.references
  };
  const {createdBy, createdAt, updatedBy, updatedAt} = row;
  const active = row.applied ? entry : row.operating ? {...entry, ...row.operating, text: row.operating.text ?? ''} : null;
  return {canEdit: row.canEdit, canChangeStatus: row.canChangeStatus, revision: row.revision, active, candidate: row.applied ? null : entry, audit: {createdBy, createdAt, updatedBy, updatedAt}};
}

/** 등록 시에만 식별 정보를 전송한다. 수정은 화면을 연 시점의 그룹 또는 메시지 버전으로 한정한다. */
async function save(http: AdminHttp, command: CatalogCommand): Promise<CatalogSaveResult> {
  const {kind, entry, previousId, revision} = command;
  const {id, group, name, text, enabled} = entry;
  const code = id.slice(group.length + 1);
  const changes = {name, text, enabled};
  let receipt: Receipt | undefined;
  try {
    if (previousId === null) {
      receipt = await http.send<Receipt>('POST', path(kind), kind === 'code' ? {group, code, ...changes} : {id, ...changes});
    } else {
      if (previousId !== id || !revision) throw new CatalogError('CONFLICT');
      const url = kind === 'code' ? route`common-codes/${group}/${code}` : route`common-messages/${id}`;
      receipt = await http.send<Receipt>('PATCH', url, changes, {revision});
    }
  } catch (e) {
    if (!(e instanceof ApiFailure)) throw e;
    const failure = e.status === 403 ? 'FORBIDDEN' : e.status === 409 ? 'CONFLICT'
      : e.status === 400 || e.status === 422 ? 'VALIDATION' : 'UNKNOWN';
    throw new CatalogError(failure, e.summary);
  }
  if (receipt?.changed === false) return 'UNCHANGED';
  // 저장 응답을 잃어 원장에서 처리 여부만 확인했으면 모든 노드에 적용됐다고 표시하지 않는다.
  if (!receipt?.deployment) return 'PENDING';
  try {
    const state = await http.get<{state: string}>(route`deployments/${receipt.deployment}`);
    return state.state === 'SUCCESS' ? 'APPLIED' : 'PENDING';
  } catch {
    return 'PENDING';
  }
}

/** 목록은 필요할 때 한 페이지만 읽고 로그인용 공통 코드와 메시지는 같은 세대의 응답을 공유한다. */
export function catalogApi(http: AdminHttp, allowed: (key: string) => boolean): CatalogPort {
  let loading: Promise<ActiveCatalog> | undefined;
  // 같은 화면 갱신에서만 응답을 공유한다. 저장 직후나 재로그인 때 이전 조회를 다시 쓰지 않는다.
  let latest = 0;
  const active = () => {
    if (loading) return loading;
    const ticket = ++latest;
    queueMicrotask(() => { loading = undefined; });
    return loading = http.get<ActiveCatalog>('active-catalog').then(result => {
      if (ticket === latest) http.text = id => messageText(result.messages, id);
      return result;
    });
  };
  return {
    ability: listAbility(catalogFields),
    exportList: (kind, query, columns, signal) => http.workbook(path(kind) + '/export',
      listParams(catalogFields, query), columns, kind === 'code' ? '공통 코드 목록.xlsx' : '공통 메시지 목록.xlsx', signal),
    activeCodes: async () => (await active()).codes,
    activeMessages: async () => (await active()).messages,
    async read(kind, query, signal) {
      if (!query) throw new CatalogError('VALIDATION');
      const url = path(kind);
      const page = await http.get<{items: Row[]; total: number; canCreate: boolean}>(url, listParams(catalogFields, query), signal);
      return {
        items: page.items.map(itemOf), total: page.total, canCreate: page.canCreate, canWrite: allowed(url + ':edit'),
        canExport: allowed(url + ':export'), canImport: allowed(url + ':import'),
        canChangeStatus: allowed(url + ':status')
      };
    },
    async validate(command) {
      // 사전 입력 검사만 수행한다. 참조·저장 권한·버전은 서버가 변경 트랜잭션 안에서 재검사한다.
      validateEntry(command.kind, command.entry, command.original ?? null);
    },
    save: command => save(http, command)
  };
}

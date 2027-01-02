import {validateDisplayPolicy} from './display-policy';
import {managedAudit} from './audit-fixture';
import {codeSeed, messageSeed} from './catalog-seed';
import {defaults} from '../src/shared/messages/catalog';
import {
  CatalogPort,
  CatalogKind,
  CatalogSnapshot,
  CatalogCommand,
  CatalogError,
  Entry,
  entryOf,
  validateEntry,
  sameEntry
} from '../src/features/catalog-management/model/catalog-contract';
/** 검토 대역: 저장과 함께 활성값을 갱신한다. DB/승인/노드 ACK는 구현하지 않는다. */
export function createCatalogStore(
  assertSession: () => void,
  permissions: (kind: CatalogKind, code?: string) => {
    read: boolean; write: boolean; status: boolean; upload: boolean; download: boolean
  },
  prepare: () => void = () => {}
): CatalogPort & {reset(): void} {
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const initial = () => ({
    code: {
      version: 1,
      generation: 1,
      items: codeSeed.map(e => ({
        active: clone(e),
        candidate: null,
        revision: 1,
        audit: managedAudit('common-codes', e.id)
      }))
    },
    message: {
      version: 1,
      generation: 1,
      items: messageSeed.map(e => ({
        active: clone(e),
        candidate: null,
        revision: 1,
        audit: managedAudit('common-messages', e.id)
      }))
    }
  });
  let states: Record<CatalogKind, Required<Pick<CatalogSnapshot, 'version' | 'generation' | 'items'>>> = initial();
  const access = (kind: CatalogKind, action: 'read' | 'write', version?: number) => {
    assertSession();
    if (kind !== 'code' && kind !== 'message') throw new CatalogError('VALIDATION');
    const s = states[kind];
    if (action !== 'read' && (!Number.isSafeInteger(version) || version !== s.version))
      throw new CatalogError('CONFLICT');
    return s;
  };
  const target = (kind: CatalogKind, entry: Entry) => kind === 'code' ? entry.group : entry.id;
  const check = (c: CatalogCommand) => {
    if (
      !c ||
      typeof c !== 'object' ||
      !c.entry ||
      typeof c.entry.id !== 'string' ||
      (c.previousId !== null && typeof c.previousId !== 'string')
    )
      throw new CatalogError('VALIDATION');
    const s = access(c.kind, 'write', c.version),
      old = s.items.find(i => entryOf(i).id === c.previousId);
    if ((c.previousId && !old) || (!c.previousId && s.items.some(i => entryOf(i).id === c.entry.id)))
      throw new CatalogError('CONFLICT');
    const p = permissions(c.kind, old && target(c.kind, entryOf(old)));
    if (!p.read || !p.write || (old && entryOf(old).enabled !== c.entry.enabled && !p.status))
      throw new CatalogError('FORBIDDEN');
    validateEntry(c.kind, c.entry, old ? entryOf(old) : null);
    if (c.kind === 'code' && /^(LIST_PAGE_|DASHBOARD_|STAT_)/.test(c.entry.group))
      validateDisplayPolicy([...s.items.filter(i => i !== old).map(entryOf), c.entry]);
    return {s, old};
  };
  return {
    async read(kind) {
      const s = access(kind, 'read');
      const p = permissions(kind);
      const items = clone(s.items).flatMap(item => {
        const rights = permissions(kind, target(kind, entryOf(item)));
        return rights.read ? [{...item, canEdit: rights.write, canChangeStatus: rights.status}] : [];
      });
      if (!p.read && !items.length) throw new CatalogError('FORBIDDEN');
      return {...s, items, canCreate: p.read && p.write, canWrite: (p.read && p.write) || items.some(i => i.canEdit),
        canChangeStatus: p.status || items.some(i => i.canChangeStatus), canImport: p.upload, canExport: p.download};
    },
    async activeCodes() {
      assertSession();
      const book: Record<string, {code: string; name: string}[]> = {};
      for (const {active: e} of states.code.items) if (e?.enabled) (book[e.group] ||= []).push({code: e.id.slice(e.group.length + 1), name: e.name});
      return book;
    },
    async activeMessages() {
      assertSession();
      return Object.fromEntries(
        states.message.items
          .filter(i => i.active?.enabled && Object.prototype.hasOwnProperty.call(defaults, i.active.id))
          .map(i => [i.active!.id, i.active!.text])
      );
    },
    async validate(c) {
      check(c);
    },
    async save(c) {
      const {s, old} = check(c);
      const entry: Entry = clone(c.entry);
      if (old && sameEntry(entryOf(old), entry)) return 'UNCHANGED';
      try {
        prepare();
      } catch {
        throw new CatalogError('PREPARE_FAILED');
      }
      if (old) {
        old.active = entry;
        old.candidate = null;
        old.revision++;
      } else s.items.push({active: entry, candidate: null, revision: 1});
      s.version++;
      s.generation++;
      return 'APPLIED';
    },
    reset() {
      states = initial();
    }
  };
}

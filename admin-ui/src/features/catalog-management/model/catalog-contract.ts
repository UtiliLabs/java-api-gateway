import {serverPageCap} from '../../../shared/ui/tables/table-preferences';
import type {CodeBook} from '../../../shared/codes/code-book';
import type {SearchField} from '../../../shared/ui/search/search-conditions';
import type {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
import {MessageMap, validTemplate} from '../../../shared/messages/catalog';
/** 코드 의미와 메시지 변수 계약은 배포에서 고정한다. 편집 가능한 표시 데이터와 분리한다. */
export type CatalogKind = 'code' | 'message';
export interface Entry {
  id: string;
  group: string;
  name: string;
  text: string;
  enabled: boolean;
  protected: boolean;
  variables: string[];
  references: number;
}
export interface CatalogItem {
  audit?: RecordAuditMetadata;
  active: Entry | null;
  candidate: Entry | null;
  revision: number;
}
export interface CatalogSnapshot {
  version: number;
  generation: number;
  items: CatalogItem[];
  canWrite: boolean;
  canApply: boolean;
}
export interface CatalogCommand {
  kind: CatalogKind;
  entry: Entry;
  version: number;
  previousId: string | null;
}
export type CatalogErrorCode = 'VALIDATION' | 'CONFLICT' | 'FORBIDDEN' | 'UNKNOWN' | 'PREPARE_FAILED';
export class CatalogError extends Error {
  constructor(readonly code: CatalogErrorCode) {
    super(code);
    this.name = 'CatalogError';
  }
}
export type CatalogSaveResult = 'SAVED' | 'UNCHANGED' | 'CANDIDATE_CLEARED';
export interface CatalogPort {
  read(kind: CatalogKind): Promise<CatalogSnapshot>;
  activeMessages(): Promise<MessageMap>;
  /** 활성·사용 중인 공통 코드 전체(선택 상자 값, 04 U61). 로그인한 모든 사용자가 읽는다(메뉴 조회 권한과 무관). */
  activeCodes(): Promise<CodeBook>;
  validate(command: CatalogCommand): Promise<void>;
  save(command: CatalogCommand): Promise<CatalogSaveResult>;
  apply(kind: CatalogKind, id: string, version: number): Promise<void>;
}
const denied = async (): Promise<never> => {
  throw new CatalogError('FORBIDDEN');
};
export const unavailableCatalog: CatalogPort = {
  read: denied,
  activeMessages: denied,
  activeCodes: denied,
  validate: denied,
  save: denied,
  apply: denied
};
export function entryOf(item: CatalogItem): Entry {
  return (item.candidate || item.active)!;
}
export const emptyEntry = (kind: CatalogKind): Entry => ({
  id: '',
  group: kind === 'message' ? 'CUSTOM' : '',
  name: '',
  text: '',
  enabled: true,
  protected: false,
  variables: [],
  references: 0
});
/** UI와 서버 대역의 동일 입력 검증. 실제 서버는 권위 참조/권한을 재검증한다. */
export function validateEntry(kind: CatalogKind, entry: Entry, old: Entry | null): void {
  const fail = () => {
    throw new CatalogError('VALIDATION');
  };
  // DTO의 런타임 타입까지 확인한다. 참조/보호 필드가 임의 입력되거나 추가 키가 저장되지 않게 한다.
  const fields = ['id', 'group', 'name', 'text', 'enabled', 'protected', 'variables', 'references'];
  if (
    !entry ||
    typeof entry !== 'object' ||
    Object.keys(entry).length !== fields.length ||
    fields.some(k => !Object.prototype.hasOwnProperty.call(entry, k))
  )
    fail();
  if (
    !['id', 'group', 'name', 'text'].every(k => typeof entry[k as 'id' | 'group' | 'name' | 'text'] === 'string') ||
    typeof entry.protected !== 'boolean' ||
    typeof entry.enabled !== 'boolean' ||
    !Number.isSafeInteger(entry.references) ||
    entry.references < 0 ||
    !Array.isArray(entry.variables) ||
    entry.variables.some(v => typeof v !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(v)) ||
    new Set(entry.variables).size !== entry.variables.length
  )
    fail();
  if (
    !/^[A-Z][A-Z0-9_]{0,31}\.[A-Z][A-Z0-9_]{0,63}$/.test(entry.id) ||
    entry.id.length > 64 ||
    entry.id.split('.')[0] !== entry.group ||
    !entry.name.trim() ||
    entry.name.length > 80 ||
    /[<>\x00-\x1f\x7f]/.test(entry.name) ||
    typeof entry.enabled !== 'boolean'
  )
    fail();
  if (
    old &&
    (entry.id !== old.id ||
      entry.group !== old.group ||
      entry.protected !== old.protected ||
      entry.references !== old.references ||
      JSON.stringify(entry.variables) !== JSON.stringify(old.variables))
  )
    fail();
  if (
    !old &&
    (entry.protected ||
      entry.references !== 0 ||
      entry.variables.length ||
      (kind === 'message' ? entry.group !== 'CUSTOM' : !/^BIZ_[A-Z0-9_]+$/.test(entry.group)))
  )
    fail();
  if (!entry.enabled && (entry.protected || entry.references > 0)) fail();
  // 목록 건수 코드(04 U78·U81)는 표시 이름이 곧 건수다: 5~서버 페이지 상한(100) 사이 정수만 허용(서버도 같은 규칙, 기본값은 선택지 안의 값이어야 적용).
  if (kind === 'code' && (entry.group === 'LIST_PAGE_SIZE' || entry.group === 'LIST_PAGE_DEFAULT')) {
    const n = Number(entry.name);
    if (!/^\d{1,3}$/.test(entry.name) || n < 5 || n > serverPageCap) fail();
    if (entry.group === 'LIST_PAGE_DEFAULT' && !entry.enabled) fail();
  }
  if (kind === 'message') {
    if (!validTemplate(entry.text, entry.variables)) fail();
  } else if (
    entry.variables.length ||
    !entry.text.trim() ||
    entry.text.length > 1000 ||
    /[<>\x00-\x1f\x7f]/.test(entry.text)
  )
    fail();
}
/** JSON 속성 입력 순서가 아니라 카탈로그 필드 의미로 비교한다. 변수 순서는 배포 schema에서 고정한다. */
export function sameEntry(a: Entry | null, b: Entry): boolean {
  return (
    !!a &&
    a.id === b.id &&
    a.group === b.group &&
    a.name === b.name &&
    a.text === b.text &&
    a.enabled === b.enabled &&
    a.protected === b.protected &&
    a.references === b.references &&
    JSON.stringify(a.variables) === JSON.stringify(b.variables)
  );
}
export function catalogRows(kind: CatalogKind, s: CatalogSnapshot): string[][] {
  return s.items.map(item => {
    const e = entryOf(item);
    return [
      e.id,
      e.group,
      e.name,
      e.text,
      e.enabled ? '사용' : '미사용',
      item.candidate ? '변경 저장' : '적용 완료',
      String(e.references)
    ];
  });
}
export const catalogColumns = ['식별 코드', '그룹', '이름', '표시 내용', '사용 여부', '적용 상태', '참조 수'];
/**
 * 공통 코드·메시지 검색 항목. 기본 3개: 식별 코드 · 그룹 · 사용 여부(업무 분류별 운영 확인 빈도 기준).
 * 이름·표시 내용(부분 일치), 적용 상태, 참조 수는 추가 조건이다.
 */
export const catalogSearchFields: readonly SearchField[] = [
  {column: 0, label: '식별 코드', kind: 'text', primary: true},
  {column: 1, label: '그룹', kind: 'reference', primary: true},
  {column: 4, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN', primary: true},
  {column: 2, label: '이름', kind: 'text'},
  {column: 3, label: '표시 내용', kind: 'text'},
  {column: 5, label: '적용 상태', kind: 'select', codeGroup: 'CATALOG_STATE'},
  {column: 6, label: '참조 수', kind: 'numberRange'}
];

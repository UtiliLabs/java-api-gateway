import type {Row} from '../../api/ui-port';
import type {ListQuery} from '../../api/list-query';
import {headingLabel} from '../display-labels';
import {fieldKey, isEmptyValue, rowMatches, type SearchField} from '../search/search-conditions';
import {compareDisplayValues} from '../timestamp-display';
import {auditColumns, auditSortValues, auditValues, storedRaw, storedValue} from './audit-columns';
import type {RecordsTableProps as Props, TableViewState} from './records-table-contract';

/** 공통 표가 보일 열·값·검색 항목·행 순서의 계산. 화면 상태를 바꾸지 않는다. */

/** 화면 열 뒤에 등록·수정 정보(설정) 또는 등록일시(이력)를 더한 전체 열. */
export const tableColumns = (p: Props): readonly string[] =>
  p.auditFor ? [...p.columns, ...auditColumns] : p.storedFor ? [...p.columns, '등록일시'] : p.columns;

export const rowValues = (p: Props, row: Row): readonly string[] =>
  p.auditFor
    ? [...p.columns.map((_, i) => row[i] || ''), ...auditValues(p.auditFor(row))]
    : p.storedFor
      ? [...row, storedValue(p.storedFor(row))]
      : row;

const sortValues = (p: Props, row: Row): readonly string[] =>
  p.auditFor
    ? [...p.columns.map((_, i) => row[i] || ''), ...auditSortValues(p.auditFor(row))]
    : p.storedFor
      ? [...row, storedRaw(p.storedFor(row))]
      : row;

/**
 * 처음에 숨길 열 번호. 설정 목록은 수정일시·등록일시를 보이고 등록자·수정자는 숨긴다(04 U83, 상세에는 모두 보임).
 * 이력 목록의 등록일시(최초 저장 시각)는 요청·발생 시각과 달라 기본으로 보인다.
 */
export function hiddenByDefault(p: Props): number[] {
  const names = [...(p.defaultHidden || []), ...(p.auditFor ? ['등록자', '수정자'] : [])];
  return tableColumns(p).flatMap((c, i) => (names.includes(c) ? [i] : []));
}

/**
 * 검색 항목 전체. 화면 정의(filters) 뒤에 참조값과 등록·수정 정보를 추가 선택 항목으로 덧붙인다.
 * 등록일시·수정일시는 기본 조건으로 내놓지 않는다(04 §11.2). 서버 목록은 서버가 검색할 수 있는 항목만 남긴다.
 */
export function searchFieldsOf(p: Props): SearchField[] {
  const columns = tableColumns(p);
  const at = (c: string) => columns.indexOf(c);
  const base: SearchField[] = p.filters
    ? p.filters.map(f => ({...f, label: headingLabel(f.label)}))
    : p.columns.slice(0, 2).map((c, i) => ({column: i, label: headingLabel(c), kind: 'text' as const, primary: true}));
  const extra: SearchField[] = [];
  if (p.searchExtra) extra.push({key: 'extra', label: p.searchExtraLabel || '참조 관계', kind: 'text', values: p.searchExtra});
  if (p.auditFor)
    extra.push(
      {key: 'audit:updatedBy', label: '수정자', kind: 'text', column: at('수정자')},
      {key: 'audit:updatedAt', label: '수정일시', kind: 'datetimeRange', column: at('수정일시')},
      {key: 'audit:createdBy', label: '등록자', kind: 'text', column: at('등록자')},
      {key: 'audit:createdAt', label: '등록일시', kind: 'datetimeRange', column: at('등록일시')}
    );
  else if (p.storedFor) extra.push({key: 'stored', label: '등록일시', kind: 'datetimeRange', column: columns.length - 1});
  const labels = new Set(base.map(f => f.label));
  const all = [...base, ...extra.filter(f => !labels.has(f.label))];
  return p.remote ? all.filter(f => p.remote!.ability.searchable.includes(f.label)) : all;
}

const conditionsOf = (p: Props, state: TableViewState) => [...state.conditions, ...(p.externalConditions || [])];

/**
 * 정렬 값. 시각만 있는 열(요청시간 등)은 같은 행의 날짜 열(거래일자 등 '…일자')을 붙여 실제 시각으로 비교한다
 * (자정 경계: 12-12 23:45가 12-13 00:00보다 앞선다).
 */
function sortKey(p: Props, row: Row, i: number): string {
  const values = sortValues(p, row);
  const v = values[i] || '';
  if (!/^\d{2}:\d{2}:\d{2}/.test(v)) return v;
  const d = tableColumns(p).findIndex((c, k) => /일자$/.test(c) && /^\d{4}-\d{2}-\d{2}$/.test(values[k] || ''));
  return d >= 0 ? `${values[d]} ${v}` : v;
}

/** 받은 행에서 조건을 모두 만족하는 행. 서버 목록은 서버가 이미 골랐으므로 그대로 둔다. */
export function matchedRows(p: Props, state: TableViewState): readonly Row[] {
  if (p.remote) return p.rows;
  const fields = searchFieldsOf(p);
  const conditions = conditionsOf(p, state);
  return p.rows.filter(r => rowMatches(r, conditions, fields, (row, column) => rowValues(p, row)[column] || ''));
}
/** 고른 행을 표의 정렬 열로 정렬한다. 서버 목록은 받은 순서를 지킨다. */
export function sortedRows(p: Props, state: TableViewState, rows: readonly Row[]): readonly Row[] {
  if (p.remote || state.sort < 0) return rows;
  const column = tableColumns(p)[state.sort];
  const id = p.identityColumn ?? 0;
  return [...rows].sort(
    (a, b) =>
      compareDisplayValues(sortKey(p, a, state.sort), sortKey(p, b, state.sort), column, state.asc) ||
      // 같은 값이면 행 식별 키로 순서를 고정한다(페이지를 넘겨도 순서가 흔들리지 않음).
      String(a[id] || '').localeCompare(String(b[id] || ''), 'ko', {numeric: true})
  );
}

/** 지금 표 상태를 서버 질의로 옮긴다. 비어 있는 조건은 보내지 않는다. */
export function queryOf(p: Props, state: TableViewState): ListQuery {
  const fields = searchFieldsOf(p);
  const column = state.sort < 0 ? undefined : tableColumns(p)[state.sort];
  return {
    page: state.page,
    size: state.size,
    ...(column ? {sort: {column: headingLabel(column), descending: !state.asc}} : {}),
    conditions: conditionsOf(p, state).flatMap(slot => {
      const field = fields.find(f => fieldKey(f) === slot.field);
      return field && !isEmptyValue(slot.value) ? [{label: field.label, kind: field.kind, value: slot.value}] : [];
    })
  };
}
/** 정렬할 수 없는 열(표시 계약상 금지, 서버가 정렬하지 않음). */
export const unsortable = (p: Props): readonly string[] => [
  ...(p.unsortableColumns || []),
  ...(p.remote ? tableColumns(p).filter(c => !p.remote!.ability.sortable.includes(headingLabel(c))) : [])
];

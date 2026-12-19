import {TablePreferenceContextValue, searchDefaults,
  tablePreferenceKey, decodePreference, preferenceSizes, defaultPageSize} from './table-preferences';
import {compareDisplayValues, displayTimestamp} from '../timestamp-display';
import {auditColumns, auditValues, auditSortValues, storedRaw, storedValue, RecordAuditMetadata} from './audit-columns';
import {headingLabel, stateLabel, stateTone} from '../display-labels';
import type {MessageMap} from '../../messages/catalog';
import {Message} from '../../messages/Message';
import * as React from 'react';
import {Feedback} from '../feedback/Feedback';
import type {Row} from '../../api/ui-port';
import {SearchConditions} from '../search/SearchConditions';
import {alignClass, columnAlign, summarizeMulti} from './column-align';
/** 상태 배지로 표시하는 업무 상태 어휘. */
const STATUS_WORDS = [
  '정상',
  '장애',
  '주의',
  '성공',
  '실패',
  '거부',
  '차단',
  '사용',
  '미사용',
  '활성',
  '승인',
  '결과 불명',
  '결과 미확인',
  '결과 전달 실패',
  '상태 미확인',
  '전체 적용 완료',
  '일부 적용 실패',
  '적용 진행 중',
  '적용 완료',
  '적용 대기',
  '적용 실패',
  '승인 대기',
  '승인 완료',
  '반려',
  '검증 실패',
  '검증 대기',
  '예약',
  '종료',
  '잠금',
  '만료',
  '유효'
];
import {SearchField, SearchSlot, rowMatches} from '../search/search-conditions';
/** 화면별 검색 항목 정의. 공통 선택형 검색 모델을 그대로 사용한다. */
export type ColumnFilter = SearchField;
/** 목록 복귀 시 복원하는 표 상태. 검색은 적용된 조건만 보관한다(입력 초안 제외). */
export interface TableViewState {
  page: number;
  size: number;
  sort: number;
  asc: boolean;
  hidden: number[];
  columnOpen: boolean;
  conditions: SearchSlot[];
}
interface Props {
  actions?: React.ReactNode;
  searchControls?: React.ReactNode;
  preferences?: TablePreferenceContextValue;
  preferenceScreen?: string;
  preferenceEnvironment?: string;
  className?: string;
  storedFor?: (row: Row) => RecordAuditMetadata | undefined;
  auditFor?: (row: Row) => RecordAuditMetadata | undefined;
  identityColumn?: number;
  hideSearch?: boolean;
  /**
   * 행 선택. 일괄 처리 행위가 있는 화면에서만 사용한다(엑셀 다운로드는 선택 없이 조회 결과 전체).
   * label은 선택 열 제목(예: 동기화 대상)으로 선택 용도를 화면에 드러낸다.
   */
  selection?: {
    isSelected: (row: Row) => boolean;
    onChange: (row: Row, checked: boolean) => void;
    label?: string;
    /** 선택 건수 안내와 함께 표시할 일괄 처리 설명(예: 선택한 후보를 동기화합니다). */
    purpose?: string;
  };
  /** 엑셀 다운로드: 현재 검색·정렬 결과 전체(모든 페이지)를 대상으로 한다. */
  onExport?: (rows: readonly Row[]) => void;
  /** 다운로드 버튼 설명(메뉴별: 올리기 양식 겸용 / 기록 내려받기 전용). */
  exportHelp?: string;
  /** 다운로드를 쓸 수 없는 사유(서버 미연결 등). 있으면 버튼을 비활성화하고 사유를 보여 준다. */
  exportDisabled?: string;
  messages?: MessageMap;
  initialView?: TableViewState;
  onViewChange?: (state: TableViewState) => void;
  searchRevision?: number;
  onReset?: () => void;
  /** 표시 열 밖의 참조값(연결 Client·Scope·후보 값 등)을 선택형 추가 조건으로 제공한다. */
  searchExtra?: (row: Row) => readonly string[];
  /** searchExtra 조건의 표시명. */
  searchExtraLabel?: string;
  /** 화면별 검색 항목(기본 노출은 primary 최대 3개). */
  filters?: readonly ColumnFilter[];
  /** 상위 검색 패널(이력 기간 검색 등)이 적용한 추가 조건. hideSearch와 함께 사용한다. */
  externalConditions?: readonly SearchSlot[];
  /** 02 표시 계약상 정렬 금지 열(마스킹·암호화 검색 필드 등)의 표시명. */
  unsortableColumns?: readonly string[];
  /** 기본 숨김 열(원본 열 이름). 목록은 식별·핵심 상태 위주로 보이고, 나머지는 컬럼 설정과 상세에서 확인한다. */
  defaultHidden?: readonly string[];
  /** 값에 따라 셀을 강조할 추가 클래스(예: 오류 응답 코드·느린 소요시간). 색 외에 값 자체도 함께 표시된다. */
  cellClass?: (column: string, value: string) => string | undefined;
  columns: string[];
  rows: readonly Row[];
  onOpen: (row: Row) => void;
  /** [조회] 시 서버 최신 데이터 재조회(별도 새로고침 버튼 없음). 검색 조건 적용과 함께 실행한다. */
  onSearch?: () => void;
  busy: boolean;
  error: string;
}
/**
 * 페이지 번호 목록. 현재 페이지가 속한 10개 단위 그룹에서 실제 존재하는 번호만 표시한다(02 공통 조회, 04 §11.4).
 * 처음/이전/다음/마지막 버튼은 별도로 렌더링한다.
 */
export function paginationItems(page: number, pages: number): number[] {
  const start = Math.floor((Math.max(1, page) - 1) / 10) * 10 + 1;
  return Array.from({length: Math.max(0, Math.min(start + 9, pages) - start + 1)}, (_, i) => start + i);
}
/** 공통 조회 표. 검색·페이지 이동·행 상세 진입을 제공하고 업무 변경을 소유하지 않는다. */
export class RecordsTable extends React.Component<Props, TableViewState> {
  state: TableViewState = this.props.initialView
    ? {...this.props.initialView, columnOpen: false}
    : {page: 1, size: defaultPageSize, sort: -1, asc: true, hidden: this.defaultHidden(), columnOpen: false, conditions: []};
  /** 기본 숨김 열 인덱스. 상태 초기화 시점에도 호출되므로 props만 참조한다. */
  private defaultHidden(): number[] {
    const names = this.props.defaultHidden || [];
    return this.props.columns.map((c, i) => (names.includes(c) ? i : -1)).filter(i => i >= 0);
  }
  private prefKey: string | null = null;
  private prefPort: TablePreferenceContextValue['port'] | null = null;
  componentDidMount() {
    const c = this.props.preferences;
    if (!c) return;
    this.prefPort = c.port;
    this.prefKey = tablePreferenceKey(c, this.props.preferenceScreen, this.props.preferenceEnvironment);
    try {
      const pref = decodePreference(c.port.read(this.prefKey), this.columns(), this.props.identityColumn ?? 0);
      if (pref) this.setState({...pref, page: 1});
    } catch {
      /* safe default */
    }
  }
  private savePreference() {
    if (!this.prefKey || !this.prefPort) return;
    try {
      this.prefPort.write(this.prefKey, {
        size: this.state.size,
        hidden: this.state.hidden.map(i => this.columns()[i]).filter(Boolean)
      });
    } catch {
      /* preference failure is not business failure */
    }
  }
  private columns = () =>
    this.props.auditFor
      ? [...this.props.columns, ...auditColumns]
      : this.props.storedFor
        ? [...this.props.columns, '등록일시']
        : this.props.columns;
  private values = (row: Row) =>
    this.props.auditFor
      ? [...this.props.columns.map((_, i) => row[i] || ''), ...auditValues(this.props.auditFor(row))]
      : this.props.storedFor
        ? [...row, storedValue(this.props.storedFor(row))]
        : row;
  private sortValues = (row: Row) =>
    this.props.auditFor
      ? [...this.props.columns.map((_, i) => row[i] || ''), ...auditSortValues(this.props.auditFor(row))]
      : this.props.storedFor
        ? [...row, storedRaw(this.props.storedFor(row))]
        : row;
  /**
   * 검색 항목 전체. 화면 정의(filters)에 등록·수정 이력/참조값 조건을 추가 선택 항목(비기본)으로 덧붙인다.
   * 등록일시·수정일시는 기본 조건으로 기계적으로 노출하지 않는다(04 §11.2).
   */
  private searchFields = (): SearchField[] => {
    const columns = this.columns();
    const base: SearchField[] = this.props.filters
      ? this.props.filters.map(f => ({...f, label: headingLabel(f.label)}))
      : this.props.columns.slice(0, 2).map((c, i) => ({column: i, label: headingLabel(c), kind: 'text' as const, primary: true}));
    const extra: SearchField[] = [];
    if (this.props.searchExtra)
      extra.push({key: 'extra', label: this.props.searchExtraLabel || '참조 관계', kind: 'text', values: this.props.searchExtra});
    if (this.props.auditFor) {
      const at = (c: string) => columns.indexOf(c);
      extra.push(
        {key: 'audit:updatedBy', label: '수정자', kind: 'text', column: at('수정자')},
        {key: 'audit:updatedAt', label: '수정일시', kind: 'datetimeRange', column: at('수정일시')},
        {key: 'audit:createdBy', label: '등록자', kind: 'text', column: at('등록자')},
        {key: 'audit:createdAt', label: '등록일시', kind: 'datetimeRange', column: at('등록일시')}
      );
    } else if (this.props.storedFor)
      extra.push({key: 'stored', label: '등록일시', kind: 'datetimeRange', column: columns.length - 1});
    const labels = new Set(base.map(f => f.label));
    return [...base, ...extra.filter(f => !labels.has(f.label))];
  };
  private valueAt = (row: Row, column: number) => this.values(row)[column] || '';
  private reset = () => {
    this.setState({page: 1, conditions: [], columnOpen: false});
    this.props.onReset?.();
  };
  /** 적용된 조건의 AND 결과. 빈 값 조건은 무시한다. */
  private filtered = () => {
    const fields = this.searchFields();
    const conditions = [...this.state.conditions, ...(this.props.externalConditions || [])];
    return this.props.rows.filter(r => rowMatches(r, conditions, fields, this.valueAt));
  };
  /** 조회 결과 축소 시 숨은 이전 페이지 번호가 복원되지 않도록 보정한다. */
  componentDidUpdate(prev: Props, previousState: TableViewState) {
    if (previousState !== this.state) this.props.onViewChange?.(this.state);
    if (previousState.size !== this.state.size || previousState.hidden !== this.state.hidden) this.savePreference();
    if (prev.searchRevision !== this.props.searchRevision && this.state.page !== 1) {
      this.setState({page: 1});
      return;
    }
    const max = Math.max(1, Math.ceil(this.filtered().length / this.state.size));
    if (!this.props.busy && !this.props.error && this.state.page > max) this.setState({page: max});
  }
  render() {
    let rows = this.filtered();
    if (this.state.sort >= 0) {
      const i = this.state.sort;
      rows = [...rows].sort((a, b) =>
        compareDisplayValues(
          this.sortValues(a)[i] || '',
          this.sortValues(b)[i] || '',
          this.columns()[i],
          this.state.asc
        )
      );
    }
    const pages = Math.max(1, Math.ceil(rows.length / this.state.size));
    const page = Math.min(this.state.page, pages);
    const shown = rows.slice((page - 1) * this.state.size, page * this.state.size);
    // 현재 페이지 값 기준 컬럼 정렬(숫자 오른쪽, 일시·상태 가운데, 문자열 왼쪽). 머리글과 본문을 같은 기준으로 맞춘다.
    const shownValues = shown.map(r => this.values(r));
    const align = (i: number) =>
      i === identity
        ? ''
        : alignClass(
            columnAlign(
              columns[i],
              shownValues.map(v => v[i]),
              v => stateLabel(v, columns[i]) !== v || STATUS_WORDS.includes(v)
            )
          );
    const identity = this.props.identityColumn ?? 0;
    const columns = this.columns();
    const indices = columns.map((_, i) => i).filter(i => !this.state.hidden.includes(i));
    return (
      <section className={'panel list-panel ' + (this.props.className || '')}>
        {(this.props.searchControls || !this.props.hideSearch) && (
          <div className="list-search">
            {this.props.searchControls}
            {!this.props.hideSearch && (
              <SearchConditions
                fields={this.searchFields()}
                applied={this.state.conditions}
                defaults={searchDefaults(this.props.preferences, this.props.preferenceScreen)}
                rows={this.props.rows}
                valueAt={this.valueAt}
                onApply={conditions => {
                  this.setState({conditions, page: 1});
                  this.props.onSearch?.();
                }}
                onReset={this.reset}
              />
            )}
          </div>
        )}
        <div className="list-meta">
          <span>
            검색 결과 <b>{rows.length}</b>건
            {this.props.selection && (
              <span className="selection-info">
                · {this.props.selection.label || '선택'} <b>{rows.filter(this.props.selection.isSelected).length}</b>건
                {this.props.selection.purpose && <small className="muted"> ({this.props.selection.purpose})</small>}
                {/* 머리글 체크박스는 현재 페이지만 고른다. 검색으로 좁힌 묶음(예: 같은 업무 시스템) 전체는 이 버튼으로 고른다. */}
                {rows.length > shown.length && !rows.every(this.props.selection.isSelected) && (
                  <button
                    className="text-link"
                    onClick={() => rows.forEach(r => !this.props.selection!.isSelected(r) && this.props.selection!.onChange(r, true))}
                  >
                    검색 결과 {rows.length}건 모두 선택
                  </button>
                )}
                {rows.some(this.props.selection.isSelected) && (
                  <button
                    className="text-link"
                    onClick={() => rows.forEach(r => this.props.selection!.isSelected(r) && this.props.selection!.onChange(r, false))}
                  >
                    선택 해제
                  </button>
                )}
              </span>
            )}
          </span>
          <div className="table-actions">
            {this.props.onExport && (
              <button
                disabled={!rows.length || !!this.props.exportDisabled}
                title={this.props.exportDisabled || (!rows.length ? '내려받을 검색 결과가 없습니다.' : this.props.exportHelp || '현재 검색 결과 전체를 같은 양식으로 내려받습니다.')}
                onClick={() => this.props.onExport!(rows)}
              >
                엑셀 다운로드
              </button>
            )}
            {this.props.actions}
            <div className="column-control">
              <button
                aria-expanded={this.state.columnOpen}
                onClick={() => this.setState(s => ({columnOpen: !s.columnOpen}))}
              >
                컬럼 설정
              </button>
              {this.state.columnOpen && (
                <div className="column-menu">
                  {columns.map((c, i) => (
                    <label key={c}>
                      <input
                        type="checkbox"
                        checked={!this.state.hidden.includes(i)}
                        disabled={i === identity}
                        onChange={() =>
                          this.setState(s => ({
                            hidden: s.hidden.includes(i) ? s.hidden.filter(x => x !== i) : [...s.hidden, i]
                          }))
                        }
                      />
                      {headingLabel(c)}
                    </label>
                  ))}
                  <button onClick={() => this.setState({hidden: this.defaultHidden(), columnOpen: false})}>기본 컬럼 복원</button>
                </div>
              )}
            </div>
            <label>
              페이지당{' '}
              <select
                aria-label="페이지당 건수"
                value={this.state.size}
                onChange={e => this.setState({size: Number(e.target.value), page: 1})}
              >
                {preferenceSizes.map(n => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              건
            </label>
          </div>
        </div>
        {this.props.error ? (
          <Feedback kind="error">{this.props.error}</Feedback>
        ) : this.props.busy ? (
          <div role="status" className="empty">
            조회 중…
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {this.props.selection && (
                    <th scope="col" className="col-center select-col">
                      <label className="select-all">
                        <input
                          type="checkbox"
                          aria-label={`현재 페이지 전체 ${this.props.selection.label || '선택'}`}
                          checked={!!shown.length && shown.every(this.props.selection.isSelected)}
                          ref={el => {
                            if (el)
                              el.indeterminate =
                                shown.some(this.props.selection!.isSelected) && !shown.every(this.props.selection!.isSelected);
                          }}
                          onChange={e => shown.forEach(r => this.props.selection!.onChange(r, e.target.checked))}
                        />
                        <span>{this.props.selection.label || '선택'}</span>
                      </label>
                    </th>
                  )}
                  {indices.map(i =>
                    this.props.unsortableColumns?.includes(columns[i]) ? (
                      <th key={i} data-field={columns[i]} className={align(i)} title="정렬할 수 없는 항목입니다.">
                        <span className="th-label">{headingLabel(columns[i])}</span>
                      </th>
                    ) : (
                      <th key={i} data-field={columns[i]} className={align(i)} aria-sort={this.state.sort === i ? (this.state.asc ? 'ascending' : 'descending') : undefined}>
                        <button
                          onClick={() => this.setState(s => ({sort: i, asc: s.sort === i ? !s.asc : true, page: 1}))}
                        >
                          {headingLabel(columns[i])}
                          {this.state.sort === i ? (this.state.asc ? ' ↑' : ' ↓') : ''}
                        </button>
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, k) => {
                  const values = this.values(r);
                  return (
                    <tr
                      className="record-row"
                      key={`${r[identity]}-${k}`}
                      onClick={e => {
                        const el = e.target as HTMLElement;
                        if (el.closest('button,input,select,a,label') || window.getSelection()?.toString()) return;
                        e.currentTarget.querySelector<HTMLElement>('.identity-cell button')?.focus();
                        this.props.onOpen(r);
                      }}
                    >
                      {this.props.selection && (
                        <td className="col-center">
                          <input
                            type="checkbox"
                            aria-label={`${r[identity]} 선택`}
                            checked={this.props.selection.isSelected(r)}
                            onChange={e => this.props.selection?.onChange(r, e.target.checked)}
                          />
                        </td>
                      )}
                      {indices.map(i => (
                        <td
                          key={i}
                          data-field={columns[i]}
                          className={
                            (i === identity ? 'identity-cell' : align(i)) +
                            (this.props.cellClass?.(columns[i], values[i]) ? ' ' + this.props.cellClass(columns[i], values[i]) : '')
                          }
                        >
                          {i === identity ? (
                            <button className="record-identity" title={values[i]} onClick={() => this.props.onOpen(r)}>
                              {values[i]}
                            </button>
                          ) : stateLabel(values[i], columns[i]) !== values[i] ||
                            STATUS_WORDS.includes(values[i]) ? (
                            <span className={'status ' + stateTone(stateLabel(values[i], columns[i]))}>
                              {stateLabel(values[i], columns[i])}
                            </span>
                          ) : (
                            <span title={values[i]}>{summarizeMulti(displayTimestamp(values[i], columns[i]))}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!shown.length && (
              <div className="empty">
                <Message messages={this.props.messages} id="UI.EMPTY" />
              </div>
            )}
          </div>
        )}
        <nav className="pagination" aria-label="페이지 이동">
          <span className="page-range">
            {rows.length ? (page - 1) * this.state.size + 1 : 0}–{Math.min(page * this.state.size, rows.length)} /{' '}
            {rows.length}건
          </span>
          <div className="page-numbers">
            <button aria-label="처음" title="처음" disabled={page === 1} onClick={() => this.setState({page: 1})}>
              «
            </button>
            <button
              aria-label="이전"
              title="이전"
              disabled={page === 1}
              onClick={() => this.setState({page: page - 1})}
            >
              ‹
            </button>
            {paginationItems(page, pages).map(n => (
              <button
                key={n}
                aria-label={n + ' 페이지'}
                aria-current={n === page ? 'page' : undefined}
                onClick={() => this.setState({page: n})}
              >
                {n}
              </button>
            ))}
            <button
              aria-label="다음"
              title="다음"
              disabled={page === pages}
              onClick={() => this.setState({page: page + 1})}
            >
              ›
            </button>
            <button
              aria-label="마지막"
              title="마지막"
              disabled={page === pages}
              onClick={() => this.setState({page: pages})}
            >
              »
            </button>
          </div>
          <span className="page-count" aria-label="현재 페이지">
            {page} / {pages}
          </span>
        </nav>
      </section>
    );
  }
}

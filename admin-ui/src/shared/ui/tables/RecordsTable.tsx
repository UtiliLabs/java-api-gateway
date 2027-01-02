import {TablePreferenceContextValue, searchDefaults, tablePreferenceKey, decodePreference, defaultPageSize, PREFERENCE_VERSION} from './table-preferences';
import {displayTimestamp} from '../timestamp-display';
import * as React from 'react';
import {Feedback} from '../feedback/Feedback';
import type {Row} from '../../api/ui-port';
import {SearchConditions} from '../search/SearchConditions';
import {SearchSlot, rowMatches} from '../search/search-conditions';
import type {RecordsTableProps as Props, TableViewState} from './records-table-contract';
import {RecordsGrid} from './RecordsGrid';
import {RecordsToolbar} from './RecordsToolbar';
import {TablePagination} from './TablePagination';
import {columnState,visibleIndices,choices,encodeColumns,tableList} from './column-layout';
import {matchedRows, queryOf, rowValues, searchFieldsOf, sortedRows, tableColumns, unsortable} from './table-rows';
export {paginationItems} from './TablePagination';
export type {ColumnFilter, TableViewState} from './records-table-contract';

/**
 * 공통 조회 표. 검색·정렬·페이지 이동·열 설정·행 상세 진입을 제공하고 업무 변경을 소유하지 않는다.
 * 받은 행 전체를 브라우저에서 다루거나, 서버 목록(remote)이면 표 상태가 바뀔 때마다 서버에 한 페이지를 묻는다.
 */
export class RecordsTable extends React.Component<Props, TableViewState> {
  state: TableViewState = this.props.initialView
    ? {...this.props.initialView, columnOpen: false}
    : {page: 1, size: defaultPageSize, ...columnState(this.props), columnOpen: false, conditions: [...(this.props.initialConditions || [])]};
  /** 목록 엑셀: 보이는 열 = 파일 열, 검색 결과 전체 = 파일 행(04 U82). */
  private exportList = (rows: readonly Row[]) => {
    const all = tableColumns(this.props);
    const visible = visibleIndices(this.props,this.state);
    const columns = visible.map(i => all[i]);
    // 파일 값 = 목록 표시 규칙(일시는 날짜까지, 요청시간처럼 날짜가 다른 열에 있는 값은 그대로).
    const values = rows.map(r => {
      const cells = rowValues(this.props, r);
      return visible.map(i => displayTimestamp(String(cells[i] ?? ''), all[i]));
    });
    this.props.onExport!(rows, {columns, values});
  };
  private prefKey: string | null = null;
  private prefPort: TablePreferenceContextValue['port'] | null = null;
  componentDidMount() {
    const stored = this.storedPreference();
    if (stored) this.setState({...stored, page: 1});
    else this.ask();
  }
  /** 사용자가 저장한 열·건수. 읽지 못하면 화면 기본 구성을 쓴다. */
  private storedPreference(): (ReturnType<typeof columnState> & {size:number}) | null {
    const c = this.props.preferences;
    if (!c) return null;
    this.prefPort = c.port;
    this.prefKey = tablePreferenceKey(c, this.props.preferenceScreen, this.props.preferenceEnvironment);
    try {
      const saved=c.port.read(this.prefKey);
      const pref = decodePreference(saved, tableColumns(this.props), this.props.identityColumn ?? 0, this.props.addedHidden);
      if (!pref) return null;
      this.sizeChosen = pref.sizeChosen;
      if (saved?.followColumns) return {...columnState(this.props),size:pref.size};
      const list=tableList(this.props);
      const order=Array.isArray(saved?.order) && saved.order.length ? saved.order :
        encodeColumns(list.route,choices(list).map((item,i)=>({...item,visible:!pref.hidden.includes(i)})));
      return {...columnState(this.props,order),size:pref.size};
    } catch {
      return null;
    }
  }
  /** 사용자가 이 목록의 건수를 직접 골랐는가. 아니면 0(기본값 따름)으로 저장해 공통 코드 기본값 변경이 바로 적용된다. */
  private sizeChosen = false;
  private savePreference() {
    if (!this.prefKey || !this.prefPort) return;
    try {
      this.prefPort.write(this.prefKey, {
        v: PREFERENCE_VERSION,order:this.state.followColumns?[]:this.state.order,followColumns:this.state.followColumns,
        size: this.sizeChosen ? this.state.size : 0,
        hidden: this.state.hidden.map(i => tableColumns(this.props)[i]).filter(Boolean)
      });
    } catch {
      /* preference failure is not business failure */
    }
  }
  private asked = '';
  /** 같은 질의라도 다시 묻는다([조회]·초기화·상위 검색 패널의 조회). */
  private again = false;
  /** 서버 목록이면 표 상태가 바뀌었을 때 한 번만 묻는다. 열 표시처럼 결과와 무관한 변경은 묻지 않는다. */
  private ask() {
    if (!this.props.remote) return;
    const query = queryOf(this.props, this.state);
    const key = JSON.stringify(query);
    if (!this.again && key === this.asked) return;
    this.again = false;
    this.asked = key;
    this.props.remote.onQuery(query);
  }
  private reset = () => {
    this.again = true;
    this.setState({page: 1, conditions: [], columnOpen: false});
  };
  private search = (conditions: SearchSlot[]) => {
    this.again = true;
    this.dropHiddenSelection(conditions);
    this.setState({conditions, page: 1});
    if (!this.props.remote) this.props.onSearch?.();
  };
  /**
   * 새 검색 조건을 확정하면 결과에서 빠진 행의 선택을 해제한다. 보이지 않는 행이 선택된 채 일괄 승인·적용되지 않게 한다
   * (의견서 UI-11: 검색 결과 0건인데 이전 선택이 승인됨). 결과에 남은 행의 선택은 유지한다.
   */
  private dropHiddenSelection = (conditions: readonly SearchSlot[]) => {
    const sel = this.props.selection;
    if (!sel || this.props.remote) return;
    const fields = searchFieldsOf(this.props);
    const all = [...conditions, ...(this.props.externalConditions || [])];
    for (const r of this.props.rows) if (sel.isSelected(r) && !rowMatches(r, all, fields, this.valueAt)) sel.onChange(r, false);
  };
  private valueAt = (row: Row, column: number) => rowValues(this.props, row)[column] || '';
  private total = () => this.props.remote?.total ?? matchedRows(this.props, this.state).length;
  componentDidUpdate(prev: Props, previousState: TableViewState) {
    if (previousState !== this.state) this.props.onViewChange?.(this.state);
    if (previousState.size !== this.state.size || previousState.hidden !== this.state.hidden) this.savePreference();
    if (prev.searchRevision !== this.props.searchRevision) {
      this.again = true;
      if (this.state.page !== 1) return this.setState({page: 1});
    }
    this.ask();
    // 결과가 줄어 지금 페이지가 없어졌으면 마지막 페이지로 옮긴다.
    const max = Math.max(1, Math.ceil(this.total() / this.state.size));
    if (!this.props.busy && !this.props.error && this.state.page > max) this.setState({page: max});
  }
  render() {
    const {remote, busy, error} = this.props;
    const rows = sortedRows(this.props, this.state, matchedRows(this.props, this.state));
    const total = remote?.total ?? rows.length;
    const pages = Math.max(1, Math.ceil(total / this.state.size));
    const page = remote ? this.state.page : Math.min(this.state.page, pages);
    const shown = remote ? rows : rows.slice((page - 1) * this.state.size, page * this.state.size);
    const identity = this.props.identityColumn ?? 0;
    const columns = tableColumns(this.props);
    /** 고를 수 있는 행(전체 선택·선택 상태 판정 대상). */
    const pickable = (list: readonly Row[]) => list.filter(r => !this.props.selection?.blocked?.(r));
    return (
      <section className={'panel list-panel ' + (this.props.className || '')}>
        {(this.props.searchControls || !this.props.hideSearch) && (
          <div className="list-search">
            {this.props.searchControls}
            {!this.props.hideSearch && (
              <SearchConditions
                fields={searchFieldsOf(this.props)}
                applied={this.state.conditions}
                defaults={searchDefaults(this.props.preferences, this.props.preferenceScreen)}
                rows={this.props.rows}
                valueAt={this.valueAt}
                onApply={this.search}
                onReset={this.reset}
              />
            )}
          </div>
        )}
        <RecordsToolbar props={this.props} state={this.state} update={this.setState.bind(this)} shown={shown}
          columns={columns} identity={identity} pickable={pickable} rows={rows} total={total}
          exportList={this.exportList}
          chooseSize={size => {
            this.sizeChosen = true;
            this.setState({size, page: 1});
          }}
        />
        {error ? (
          <Feedback kind="error">{error}</Feedback>
        ) : busy && !(remote && rows.length) ? (
          <div role="status" className="empty">
            조회 중…
          </div>
        ) : (
          // 서버 목록은 다음 페이지를 받는 동안 이전 행을 흐리게 남겨 화면이 깜빡이지 않게 한다.
          <div className={busy ? 'list-rows list-waiting' : 'list-rows'} aria-busy={busy || undefined}>
            <RecordsGrid props={{...this.props, unsortableColumns: unsortable(this.props)}} state={this.state} update={this.setState.bind(this)}
              shown={shown} columns={columns} identity={identity} pickable={pickable} values={row => rowValues(this.props, row)} />
          </div>
        )}
        <TablePagination page={page} pages={pages} size={this.state.size} total={total}
          onChange={next => this.setState({page: next})} />
      </section>
    );
  }
}

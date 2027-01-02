import type {PermAction} from './permissions';
import {SettingsWorkbook} from '../../features/configuration-management/components/SettingsWorkbook';
import {messageText} from '../../shared/messages/catalog';
import {standaloneTabs, tabParent} from './catalog';
import * as React from 'react';
import {Feedback} from '../../shared/ui/feedback/Feedback';
import {Row} from '../../shared/api/ui-port';
import {type SearchSlot} from '../../shared/ui/search/search-conditions';
import type {HistoryQuery} from '../../features/history-query/model/history-query';
import type {ListQuery} from '../../shared/api/list-query';
import {RemoteList} from '../../shared/api/remote-list';
import {Section} from '../../shared/ui/pages/Section';
import {excelNeedsReason} from '../../shared/config/excel-policy';
import type {ScreenProps as Props, ScreenState as State} from './screen/screen-state';
import {linkedConditions, droppedConditions} from './screen/linked-conditions';
import {readPeriod, readScreen} from './screen/screen-data';
import {ScreenList} from './screen/ScreenList';
import {ScreenDetail} from './screen/ScreenDetail';

/** 라우트 조립 전용. 공통 표시 컴포넌트와 기능별 조회·편집 포트를 결합하며 shared UI에 업무 분기를 역류시키지 않는다. */
export class ScreenPage extends React.Component<Props, State> {
  state: State = {
    deployment: null,
    audit: new Map(),
    excelOpen: false,
    exceptionCreate: false,
    exceptionCopy: false,
    exceptionCanCreate: false,
    history: null,
    historyQuery: null,
    historyReset: 0,
    historyRevision: 0,
    historyExtra: linkedConditions(this.props, this.props.screen.id),
    references: [],
    rows: [],
    total: 0,
    busy: true,
    error: '',
    message: '',
    dialog: null
  };
  /** 이 화면의 행위 권한(04 U52). 권한이 없는 버튼은 그리지 않는다(04 U88). 서버가 실행 직전에 다시 판정한다. */
  private can = (a: PermAction) => !!this.props.permissions?.can(this.props.screen.id, a);
  private origin: HTMLElement | null = null;
  private alive = false;
  private generation = 0;
  /** 알림 종의 openId를 이미 열었는가(재조회 때 다시 열지 않는다). */
  private opened = false;
  /** 서버가 페이지 단위로 주는 목록이면 그 조회. 처음 조회는 표가 자기 상태로 묻는다. */
  private remote = this.props.port.pages?.supports(this.props.screen.id) ? new RemoteList(this.props.port.pages, this.props.screen.id) : null;
  componentDidMount() {
    this.alive = true;
    if (!this.remote) void this.load();
  }
  /** 표의 페이지·정렬·조건이 바뀌었다. */
  private ask = (query: ListQuery) => {
    this.remote!.ask(query);
    // 표가 먼저 그려지므로 첫 질의는 이 화면의 componentDidMount보다 먼저 올 수 있다.
    this.alive = true;
    void this.load();
  };
  componentDidUpdate(prev: Props, prevState: State) {
    if (prev.revision !== this.props.revision) void this.refresh();
    // 상세에서 목록으로 돌아갈 때 상위 메뉴 목록이 따로 있으면 그쪽으로 간다(처리 단계 거래 → 거래 등록 관리).
    if (this.props.onListReturn && prevState.dialog?.mode === 'detail' && !this.state.dialog) this.props.onListReturn();
  }
  componentWillUnmount() {
    this.alive = false;
    this.generation++;
    this.exportController?.abort();
    this.remote?.cancel();
  }
  /** 목록을 다시 읽고, 열린 상세는 최신 행으로 교체한다. 행이 사라졌으면(삭제) 목록으로 돌아간다. */
  private refresh = async () => {
    await this.load();
    const d = this.state.dialog;
    if (!this.alive || !d?.row || d.mode !== 'detail') return;
    const key = this.detailKey(d.row);
    const row = await this.rowOf(key, this.state.rows);
    if (!this.alive || this.state.dialog !== d) return;
    if (!row) {
      this.detailSeq++;
      this.setState({dialog: null, detailView: null, detailStatus: 'idle', message: `${key} 항목이 삭제되었거나 더 이상 조회할 수 없습니다.`});
      return;
    }
    this.setState({dialog: {...d, row}});
    this.loadDetail(key);
  };
  /** 상세 요청 순번. 마지막 요청의 응답만 반영한다(화면 상태가 아직 반영되지 않았어도 순번으로 판정). */
  private detailSeq = 0;
  /**
   * 상세를 읽는 단일 경로. 목록 클릭·알림·ID 링크(openId)·재조회가 모두 이 함수를 쓴다.
   * 같은 화면·같은 ID면 진입점과 응답 속도에 관계없이 같은 상세가 뜬다.
   */
  private loadDetail = (id: string) => {
    const seq = ++this.detailSeq;
    if (!id || !this.props.port.readDetail || (this.props.screen.id === 'deployment-history' && this.props.port.deployments)
        || (this.props.screen.id === 'clients' && this.props.port.clients)
        || (this.props.screen.id === 'value-validation' && this.props.port.validations)
        || (this.props.screen.id === 'communication-policies' && this.props.port.processing)
        || (this.props.screen.id === 'traffic-control' && this.props.port.traffic)
        || (this.props.screen.id === 'response-mapping' && this.props.port.responses)
        || (this.props.screen.id === 'value-assignment' && this.props.port.assignments)
        || (this.props.screen.id === 'value-extraction' && this.props.port.valueItems)
        || (this.props.screen.id === 'scopes' && this.props.port.scopes)
        || (this.props.screen.id === 'auth-policies' && this.props.port.policies)
        || (this.props.screen.id === 'service-controls' && this.props.port.maintenance)
        || (this.props.screen.id === 'instances' && this.props.port.instanceSettings)
        || (this.props.screen.id === 'adapters' && this.props.port.adapters)
        || (this.props.screen.id === 'config-transfer' && this.props.port.transfer)
        || (this.props.screen.id === 'apis' && this.props.port.trades)
        || (['api-requests', 'approvals'].includes(this.props.screen.id) && this.props.port.approvals)) {
      this.setState({detailStatus: 'idle', detailError: ''});
      return;
    }
    this.setState({detailStatus: 'loading', detailError: ''});
    this.props.port
      .readDetail(this.props.screen.id, id)
      .then(view => {
        // 다른 행·메뉴로 이동한 뒤 늦게 도착한 응답은 버린다.
        if (this.alive && seq === this.detailSeq) this.setState({detailView: view, detailStatus: 'idle'});
      })
      .catch(e => {
        if (this.alive && seq === this.detailSeq)
          this.setState({detailStatus: 'error', detailError: e instanceof Error ? e.message : '상세를 읽지 못했습니다.'});
      });
  };
  /** 목록과 함께 보이는 자료를 읽는다. 늦게 온 응답은 버린다. 서버 목록은 표가 마지막으로 물은 페이지를 다시 읽는다. */
  private load = async () => {
    const g = ++this.generation;
    const stale = () => !this.alive || g !== this.generation;
    this.setState({busy: true, error: ''});
    try {
      const dropped = this.state.historyQuery ? [] : droppedConditions(this.props);
      const period = await readPeriod(this.props, this.state);
      if (stale()) return;
      if (period) this.setState(period);
      const data = await readScreen(this.props, period, this.remote);
      if (!data || stale()) return;
      this.setState({
        ...data,
        busy: false,
        message: dropped.length ? `이 화면에서 검색할 수 없는 조건은 적용하지 않았습니다: ${dropped.join(', ')}` : this.state.message
      });
      await this.openAsked(data.rows);
    } catch (e) {
      if (!stale())
        this.setState({
          deployment: null,
          rows: [],
          audit: new Map(),
          total: 0,
          references: [],
          busy: false,
          exceptionCanCreate: false,
          error: e instanceof Error ? e.message : '조회 실패'
        });
    }
  };
  /** 알림 종이나 다른 화면의 링크가 가리킨 항목을 기간·페이지와 무관하게 찾아 한 번만 연다. */
  private openAsked = async (rows: readonly Row[]) => {
    const ask = this.props.openId;
    if (!ask || this.opened) return;
    this.opened = true;
    // 철거한 서버는 기본 목록에 없다. 이력의 정확한 ID로 전용 상세에서 현재 권한과 기동을 다시 읽는다.
    if (this.props.screen.id === 'instances' && this.props.port.instanceSettings) {
      this.open({mode:'detail',row:[ask]});
      return;
    }
    const row = await this.rowOf(ask, rows);
    if (!this.alive) return;
    // 같은 메뉴의 하위 화면(예: 거래 등록 관리 → 처리 단계 거래)은 같은 ID 체계를 쓰므로 거기서 한 번 더 찾는다(04 U89).
    const child = Object.keys(tabParent).find(c => tabParent[c] === this.props.screen.id && !standaloneTabs.has(c));
    if (row) this.open({mode: 'detail', row});
    else if (child) this.props.route(child, undefined, ask);
    else this.setState({message: `${ask} 항목을 찾지 못했습니다. 이미 처리되었거나 삭제되었을 수 있습니다.`});
  };
  /** 식별자가 같은 행. 서버 목록은 지금 페이지에 없으면 서버에서 한 건을 찾는다. */
  private rowOf = async (id: string, rows: readonly Row[]): Promise<Row | undefined> => {
    const row = rows.find(r => this.detailKey(r) === id);
    if (row || !this.remote) return row;
    const found = await this.remote.find(id).catch(() => null);
    if (!found || !this.alive) return undefined;
    this.setState(s => ({audit: new Map(s.audit).set(found.row, found.audit)}));
    return found.row;
  };
  /** 후보 저장은 검토 전용. 실제 적용·승인으로 표현하지 않는다. */
  private save = async (values: Row) => {
    const d = this.state.dialog;
    if (!d || d.mode === 'detail') return;
    await this.props.port.saveDraft(this.props.screen.id, d.mode === 'edit' ? d.row![0] : null, values);
    if (this.alive) {
      this.props.onGuard(false, false);
      this.setState({dialog: null, message: messageText(this.props.messages || {}, 'UI.SAVE_SUCCESS')});
      await this.load();
    }
  };
  /** 복귀 시 원래 조작 버튼으로 포커스를 되돌린다. */
  private open = (dialog: State['dialog']) => {
    this.origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.setState({dialog, message: '', detailView: null});
    this.loadDetail(dialog?.mode === 'detail' && dialog.row ? this.detailKey(dialog.row) : '');
  };
  /** 상세 식별 키: 원본 행 첫 열(거래 로그는 거래 ID). */
  private detailKey = (row: Row) => row.objectId || row[0] || '';
  private close = () => {
    this.props.onGuard(false, false);
    this.setState({dialog: null, exceptionCreate: false, exceptionCopy: false}, () => this.origin?.focus());
  };
  private startException = (copy = false) => {
    if (!this.state.exceptionCanCreate) return;
    this.origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.setState({exceptionCreate: true, exceptionCopy: copy});
  };
  private closeException = () => {
    if (this.state.exceptionCopy && this.state.dialog) {
      this.props.onGuard(false, false);
      this.setState({exceptionCreate: false, exceptionCopy: false});
    } else this.close();
  };
  private exceptionSaved = () => {
    this.close();
    void this.load();
  };
  private deploymentFor = (r: Row) => {
    const rows = this.state.deployment?.records.filter(e => e.id === r[0]);
    return rows?.length === 1 && (!rows[0].sample || this.props.port.review) ? rows[0] : undefined;
  };
  /**
   * 이력의 기간과 조건을 바꾸고 최신 기록을 다시 읽는다. 서버 목록은 표가 첫 페이지부터 다시 묻는다.
   * @param redraw 검색 칸도 새 기간으로 다시 그릴지(기간 구간 선택)
   */
  private applyHistory = (historyQuery: HistoryQuery, historyExtra: SearchSlot[], redraw = false) =>
    this.setState(
      s => ({historyQuery, historyExtra, historyRevision: s.historyRevision + 1, historyReset: s.historyReset + (redraw ? 1 : 0)}),
      () => {
        if (!this.remote) void this.load();
      }
    );
  /** 마지막으로 누른 내려받기의 목록 열·표시 행(파일 열 = 목록 열, 파일 행 = 검색 결과 전체). */
  private exportQuery?: ListQuery;
  private exportController?: AbortController;
  private exportTable?: {columns: readonly string[]; values: readonly (readonly string[])[]};
  /** 엑셀 다운로드(02 UI-48): 사유가 필요한 메뉴는 사유를 먼저 받는다. 서버가 식별자로 다시 조회해 파일을 만든다. */
  private exportIds = (ids: readonly string[], table?: {columns: readonly string[]; values: readonly (readonly string[])[]}) => {
    this.exportQuery = this.remote?.appliedQuery;
    this.exportTable = table;
    if (excelNeedsReason(this.props.screen.id)) this.setState({exportAsk: ids, exportReason: '', exportError: ''});
    else void this.runExport(ids, '');
  };
  private runExport = async (ids: readonly string[], reason: string) => {
    const excel = this.props.port.excel;
    if (!excel?.available || this.state.exportBusy || excel.supports?.(this.props.screen.id) === false) return;
    this.exportController = new AbortController();
    this.setState({exportBusy: true, exportError: ''});
    try {
      const t = this.exportTable;
      const r = await excel.exportList(this.props.screen.id, t?.columns || this.props.screen.columns, ids, reason, t?.values, this.exportQuery, this.exportController.signal);
      if (!this.alive) return;
      this.setState({exportBusy: false, exportAsk: undefined, message: `${r.fileName} (${r.count}건)을 내려받았습니다.`});
    } catch (e) {
      const text = e instanceof Error ? e.message : '내려받기에 실패했습니다.';
      if (!this.alive) return;
      if (this.state.exportAsk) this.setState({exportBusy: false, exportError: text});
      else this.setState({exportBusy: false, error: text});
    }
  };
  /** 설정 전체 엑셀 작업창을 연다(업로드 파일·내려받기 종류·대상 ID를 이어받음). 닫으면 원래 버튼으로 초점을 돌린다. */
  private openWorkbook = (patch: Pick<State, 'excelFile' | 'workbookKind' | 'workbookIds'>) => {
    this.origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.setState({...patch, excelOpen: true});
  };
  private closeExcel = () => {
    this.props.onGuard(false, false);
    this.setState({excelOpen: false, excelFile: null, workbookKind: null}, () => this.origin?.focus());
  };
  render() {
    const {screen, port} = this.props;
    const workbook = port.workbook?.supports(screen.id) ? port.workbook : undefined;
    const history = this.state.history;
    const trade = screen.id === 'transaction-logs',
      deployment = screen.id === 'deployment-history';
    return (
      <div
        className={
          'component-group ' +
          (trade ? 'transaction-history' : history ? 'event-history' : deployment ? 'deployment-history' : '')
        }
      >
        <ScreenList
          props={this.props} state={this.state} update={this.setState.bind(this)}
          open={this.open} can={this.can} load={this.load} deploymentFor={this.deploymentFor}
          appliedQuery={this.remote?.appliedQuery} applyHistory={this.applyHistory} remote={this.remote && {total: this.state.total, ability: this.remote.ability, onQuery: this.ask}} openWorkbook={this.openWorkbook}
          startException={this.startException} exportIds={this.exportIds}
        />
        {this.state.exportAsk && (
          <form
            className="panel export-reason"
            noValidate
            onSubmit={e => {
              e.preventDefault();
              void this.runExport(this.state.exportAsk!, this.state.exportReason || '');
            }}
          >
            <Section title="엑셀 다운로드 사유" caption={`${this.state.exportAsk.length}건`}>
              <div className="form-grid">
                <label className="wide">
                  내려받기 사유
                  <textarea
                    autoFocus
                    aria-required="true"
                    maxLength={500}
                    value={this.state.exportReason || ''}
                    placeholder="예: 12-13 결제 지연 장애 원인 분석 보고"
                    onChange={e => this.setState({exportReason: e.target.value})}
                  />
                </label>
              </div>
              <p className="section-note">
                개인정보·업무 기록이 포함될 수 있어 사유를 작업 이력에 남깁니다. 민감 원문과 비밀값은 파일에 넣지 않습니다.
              </p>
              {this.state.exportError && <Feedback kind="error">{this.state.exportError}</Feedback>}
              <div className="action-buttons end">
                <button type="button" onClick={() => this.setState({exportAsk: undefined})}>
                  취소
                </button>
                <button className="primary" disabled={this.state.exportBusy}>
                  내려받기
                </button>
              </div>
            </Section>
          </form>
        )}
        {this.state.excelOpen && workbook ? (
          <SettingsWorkbook
            route={screen.id}
            title={screen.title}
            environment={this.props.environment || ''}
            ids={this.state.workbookIds || []}
            port={workbook}
            query={this.remote?.appliedQuery}
            canCreate={this.props.permissions?.can(screen.id,'edit')}
            initialFile={this.state.excelFile}
            initialDownload={this.state.workbookKind}
            canEdit={this.can('edit')}
            canImport={this.can('import')}
            canExport={this.can('export')}
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.closeExcel}
            openApproval={this.props.tabAvailable?.('api-requests') ? id=>this.props.route('api-requests',undefined,id) : undefined}
            openDeployment={this.props.tabAvailable?.('deployment-history') ? id=>this.props.route('deployment-history',undefined,id) : undefined}
            onSaved={() => void this.load()}
          />
        ) : (
          <ScreenDetail
            props={this.props} state={this.state} update={this.setState.bind(this)}
            load={this.load} loadDetail={this.loadDetail} detailKey={this.detailKey} close={this.close}
            closeException={this.closeException} exceptionSaved={this.exceptionSaved} startException={this.startException}
            save={this.save} deploymentFor={this.deploymentFor}
          />
        )}
      </div>
    );
  }
}

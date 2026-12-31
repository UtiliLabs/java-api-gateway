import {searchDefaults} from '../../shared/ui/tables/table-preferences';
import {ExcelToolbar} from '../../shared/ui/ExcelToolbar';
import type {Permissions, PermAction} from './permissions';
import type {TablePreferenceContextValue} from '../../shared/ui/tables/table-preferences';
import {
  managedAuditScreens,
  logRegistrationScreens,
  auditColumns,
  auditValues,
  storedValue,
  RecordAuditMetadata
} from '../../shared/ui/tables/audit-columns';
import {SettingsWorkbook} from '../../features/configuration-management/components/SettingsWorkbook';
import type {WorkbookKind} from '../../shared/api/settings-workbook-port';
import {MessageMap, messageText} from '../../shared/messages/catalog';
import {ScreenTabs} from '../../shared/ui/pages/ScreenTabs';
import {screenTabs} from './catalog';
import {DbLogException} from '../../features/log-settings/components/DbLogException';
import {DbLogPolicy} from '../../features/log-settings/components/DbLogPolicy';
import {ChangeFlow, ChangeFlowCounts} from '../../shared/ui/pages/ChangeFlow';
import * as React from 'react';
import {Feedback} from '../../shared/ui/feedback/Feedback';
import {SectionToolbar} from '../../shared/ui/pages/SectionToolbar';
import {ApiReference, Row, UiPort} from '../../shared/api/ui-port';
import {RecordsTable, ColumnFilter, TableViewState} from '../../shared/ui/tables/RecordsTable';
import {HistorySearch} from '../../features/history-query/components/HistorySearch';
import {LinkedRangePicker} from '../../features/history-query/components/LinkedRangePicker';
import {historyExtraFields} from '../../features/history-query/model/history-search-fields';
import {fieldKey, type SearchSlot} from '../../shared/ui/search/search-conditions';
import {
  defaultHistory,
  eventDisplay,
  historyRows,
  isHistory,
  parseKst,
  HistoryContext,
  HistoryQuery
} from '../../features/history-query/model/history-query';
import {
  transactionColumns,
  transactionListHidden,
  transactionDisplay,
  transactionCellClass,
  transactionIdentity
} from '../../features/history-query/model/transaction-display';
import {
  DeploymentEvidence,
  deploymentColumns,
  deploymentDisplay,
  deploymentListHidden
} from '../../features/deployment-history/model/deployment-display';
import {DeploymentDetail} from '../../features/deployment-history/components/DeploymentDetail';
import {deploymentSearchFields} from '../../features/deployment-history/model/deployment-search';
import {DetailFields} from '../../shared/ui/pages/DetailFields';
import {DetailSections} from '../../shared/ui/pages/DetailSections';
import type {DetailView, RouteTo} from '../../shared/ui/pages/detail-view';
import {ApprovalRequestDetail} from '../../features/api-approval/components/ApprovalRequestDetail';
import {RecordPage} from '../../shared/ui/pages/RecordPage';
import {excelDownloadHelp, excelMode, excelNeedsReason} from '../../shared/config/excel-policy';
import {excelUnavailableReason} from '../../shared/api/excel-port';
interface ScreenMeta {
  id: string;
  title: string;
  columns: string[];
  editable: boolean;
  filters?: ColumnFilter[];
}
interface Props {
  preferences?: TablePreferenceContextValue;
  environment?: string;
  /** 목록 '＋ 신규 등록'(전용 입력 화면이 있는 설정 메뉴). */
  onCreate?: () => void;
  /** 유형별 등록 버튼(예: 점검 등록·긴급 차단, 내보내기·가져오기). 있으면 '＋ 신규 등록' 대신 표시한다. */
  createActions?: readonly {label: string; danger?: boolean; disabledReason?: string; run: () => void}[];
  /** 로그인 세션 실효 권한(04 U52). 없으면 버튼을 제한하지 않는다(서버가 최종 판단). */
  permissions?: Permissions;
  /** 로그인 ID(본인 신청 승인 금지 판정). */
  user?: string;
  /** 시스템 관리자 자격(AP01): 본인 신청 건 자체 승인 가능. */
  selfApproval?: boolean;
  /**
   * 다른 화면에서 넘어올 때 미리 채울 이력 추가 조건(예: 거래 통계 → 거래 로그 조회, 04 U55).
   * 조건 이름은 검색 항목 표시 이름이며, 없는 항목은 무시한다. 기간은 기본(최대 24시간) 그대로 둔다.
   */
  initialConditions?: readonly {label: string; value: string}[];
  /** 첫 조회 뒤 바로 열 상세 키(알림 종의 처리할 일). 없으면(이미 처리·삭제) 목록에 안내한다. */
  openId?: string;
  /** 상세 하단 '변경·적용 처리' 영역 렌더러(설정형 메뉴, 권한자). */
  detailOperations?: (row: Row) => React.ReactNode;
  /** 상세 조치·입력 저장 후 증가. 변경되면 목록과 열린 상세를 다시 조회한다(검색·페이지 상태는 유지). */
  revision?: number;
  messages?: MessageMap;
  initialView?: TableViewState;
  onViewChange?: (state: TableViewState) => void;
  screen: ScreenMeta;
  port: UiPort;
  route: RouteTo;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  children?: (rows: readonly Row[]) => React.ReactNode;
  /** 탭 화면을 이 설치·사용자가 쓸 수 있는가(기능 모듈, 04 U71·U76). 없으면 모두 보인다. */
  tabAvailable?: (id: string) => boolean;
  /** 상세를 닫았을 때 이 화면 대신 보일 상위 목록으로 이동(하위 화면 전용). */
  onListReturn?: () => void;
}
interface State {
  /** [엑셀 업로드]로 고른 파일(설정 전체 엑셀 작업창이 이어받아 바로 검증). */
  excelFile?: File | null;
  /** [엑셀 다운로드 ▾]에서 고른 설정 전체·신규 양식 내려받기. */
  workbookKind?: WorkbookKind | null;
  /** 설정 전체 내려받기 대상(목록 검색 결과 전체의 ID). */
  workbookIds?: readonly string[];
  /** 사유가 필요한 내려받기의 대상 식별자(사유 입력 중). */
  exportAsk?: readonly string[];
  exportReason?: string;
  exportError?: string;
  exportBusy?: boolean;
  deployment: {environment: string; records: readonly DeploymentEvidence[]} | null;
  /** 변경 처리 흐름 띠 건수(승인·적용 관리, 04 U85). */
  flow?: ChangeFlowCounts | null;
  /** 파일 로그 환경 공통 보존·정리 요약(목록 위 안내). */
  fileRetention?: string;
  audit: ReadonlyMap<Row, RecordAuditMetadata | undefined>;
  excelOpen: boolean;
  exceptionCreate: boolean;
  exceptionCopy: boolean;
  exceptionCanCreate: boolean;
  history: HistoryContext | null;
  historyQuery: HistoryQuery | null;
  historyReset: number;
  historyRevision: number;
  /** 이력 검색 패널에서 적용한 추가 조건. */
  historyExtra: SearchSlot[];
  /** 연관 이동이 넘긴 원래 기간이 24시간을 넘을 때 그 기간(구간 선택 표시용, 04 U83). */
  linkedRange?: {from: string; to: string} | null;
  references: readonly ApiReference[];
  rows: readonly Row[];
  busy: boolean;
  error: string;
  message: string;
  dialog: null | {mode: 'detail' | 'create' | 'edit' | 'copy'; row: Row | null};
  /** 열린 상세의 업무 읽기 모델(서버 제공). 실패·미제공이면 기본 상세를 사용한다. */
  detailView?: DetailView | null;
  /** 상세 조회 상태. loading·error는 행 요약으로 조용히 대신하지 않고 그대로 보인다. */
  detailStatus?: 'idle' | 'loading' | 'error';
  detailError?: string;
}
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
    historyExtra: [],
    references: [],
    rows: [],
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
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentDidUpdate(prev: Props, prevState: State) {
    if (prev.revision !== this.props.revision) void this.refresh();
    // 상세에서 목록으로 돌아갈 때 상위 메뉴 목록이 따로 있으면 그쪽으로 간다(처리 단계 거래 → 거래 등록 관리).
    if (this.props.onListReturn && prevState.dialog?.mode === 'detail' && !this.state.dialog) this.props.onListReturn();
  }
  componentWillUnmount() {
    this.alive = false;
    this.generation++;
  }
  /** 목록을 다시 읽고, 열린 상세는 최신 행으로 교체한다. 행이 사라졌으면(삭제) 목록으로 돌아간다. */
  private refresh = async () => {
    await this.load();
    const d = this.state.dialog;
    if (!this.alive || !d?.row || d.mode !== 'detail') return;
    const key = this.detailKey(d.row);
    const row = this.state.rows.find(r => this.detailKey(r) === key);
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
   * 상세를 읽는 단일 경로. 목록 클릭·알림·연관 링크(openId)·재조회가 모두 이 함수를 쓴다.
   * 같은 화면·같은 ID면 진입점과 응답 속도에 관계없이 같은 상세가 뜬다.
   */
  private loadDetail = (id: string) => {
    const seq = ++this.detailSeq;
    if (!id || !this.props.port.readDetail) {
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
  /** 페이지 이동 이후 도착한 응답을 무시한다. */
  private load = async () => {
    const g = ++this.generation;
    this.setState({busy: true, error: ''});
    try {
      const id = this.props.screen.id;
      const flowStep = id === 'approvals' ? 'approve' : id === 'deployment-history' ? 'result' : null;
      const [records, references, history, exception, deployment, fileCommon, flow] = await Promise.all([
        (managedAuditScreens.has(id) || logRegistrationScreens.has(id)) && this.props.port.listWithAudit
          ? this.props.port.listWithAudit(id)
          : this.props.port.list(id).then(rows => rows.map(row => ({row, audit: undefined}))),
        id === 'apis' ? this.props.port.listApiReferences() : Promise.resolve([]),
        isHistory(id) ? this.props.port.historyContext(id) : Promise.resolve(null),
        id === 'log-settings' ? this.props.port.dbException.read().catch(() => null) : Promise.resolve(null),
        id === 'deployment-history' && this.props.port.readDeploymentEvidence
          ? this.props.port.readDeploymentEvidence().catch(() => null)
          : Promise.resolve(null),
        // 파일 로그 보존·정리는 환경 공통 한 곳에서 정한다: 목록 위에 요약해 어디서 바꾸는지 보인다(FL04).
        id === 'log-settings-file' && this.props.port.records
          ? this.props.port.records.read('log-settings-file', 'JAG-GATEWAY').then(r => r.values).catch(() => null)
          : Promise.resolve(null),
        flowStep && this.props.port.changeFlow ? this.props.port.changeFlow().catch(() => null) : Promise.resolve(null)
      ]);
      const rows = records.map(r => r.row);
      const audit = new Map(records.map(r => [r.row, r.audit]));
      if (isHistory(id) && !history) throw Error('기간 조회 기준을 확인하지 못했습니다.');
      const period = history && !this.state.historyQuery ? this.linkedPeriod(history) : null;
      const linkedRange = period ? period.range : this.state.linkedRange;
      const historyQuery = history ? this.state.historyQuery || period?.query || defaultHistory(history) : null;
      const linked = history && isHistory(id) && !this.state.historyQuery ? this.linkedConditions(id) : this.state.historyExtra;
      if (history && historyQuery) historyRows(rows, history, historyQuery);
      if (this.alive && g === this.generation)
        this.setState({
          rows,
          audit,
          references,
          history,
          historyQuery,
          historyExtra: linked,
          linkedRange,
          deployment,
          flow,
          fileRetention: fileCommon
            ? `파일 보존 ${fileCommon.retentionDays || '30'}일 · 인스턴스별 총 ${fileCommon.totalGb || '20'} GB 상한 · 지난 파일 압축 ${fileCommon.compress || '사용'} · 매일 ${fileCommon.cleanupTime || '03:00'} 정리`
            : undefined,
          busy: false,
          exceptionCanCreate: !!exception?.permissions.includes('proc.create'),
          message:
            [this.droppedConditions().length && !this.state.historyQuery ? `이 화면에서 검색할 수 없는 조건은 적용하지 않았습니다: ${this.droppedConditions().join(', ')}` : '']
              .filter(Boolean)
              .join(' ') || this.state.message
        });
      // 알림 종에서 넘어온 항목은 기간 필터와 무관하게 전체 행에서 찾아 한 번만 연다.
      const ask = this.props.openId;
      if (ask && !this.opened && this.alive && g === this.generation) {
        this.opened = true;
        const row = records.find(r => this.detailKey(r.row) === ask)?.row;
        if (row) this.open({mode: 'detail', row});
        else this.setState({message: `${ask} 항목을 찾지 못했습니다. 이미 처리되었거나 삭제되었을 수 있습니다.`});
      }
    } catch (e) {
      if (this.alive && g === this.generation)
        this.setState({
          deployment: null,
          rows: [],
          audit: new Map(),
          references: [],
          history: null,
          historyQuery: null,
          busy: false,
          exceptionCanCreate: false,
          error: e instanceof Error ? e.message : '조회 실패'
        });
    }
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
  private detailKey = (row: Row) => row[0] || '';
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
  private referenceFor = (row: Row) => this.state.references.find(r => r.apiId === row[0]);
  private searchExtra = (row: Row) => {
    const ref = this.referenceFor(row);
    return ref ? [ref.client, ref.scope, ref.extraction, ref.format, ref.policies] : [];
  };
  /** 기존 등록 관계는 상세 조회에만 사용한다. 등록/복사 후보의 저장 입력으로 재사용하지 않는다. */
  private renderReferences = (row: Row) => {
    const r = this.referenceFor(row);
    return (
      <section className="api-references" aria-label="거래 참조 관계">
        <h3>등록 참조 관계</h3>
        {r ? (
          <dl className="reference-grid">
            {[
              ['Client / 시스템·채널', r.client],
              ['Scope', r.scope],
              ['값 추출 항목', r.extraction],
              ['요청 / 응답', r.format],
              ['참조 정책', r.policies]
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>조회된 등록 참조 관계가 없습니다.</p>
        )}
      </section>
    );
  };
  /**
   * 일반 목록의 연관 조회 조건(표시 이름 → 이 화면 검색 칸 키). 검색 항목 이름은 목록 열 이름과 같으므로(04 U61)
   * 다른 화면이 열 이름으로 조건을 넘기면 그대로 채워 조회한다. 이 화면에 없는 조건은 버린다.
   */
  private listConditions(): SearchSlot[] {
    const asks = this.props.initialConditions || [];
    if (!asks.length || isHistory(this.props.screen.id)) return [];
    const fields = this.listFields();
    return asks.flatMap(a => {
      const f = fields.find(x => x.label === a.label);
      return f && a.value ? [{field: fieldKey(f), value: a.value}] : [];
    });
  }
  /** 이 화면 목록의 검색 항목(설정 적용 이력은 표시 스키마 전용 항목). */
  private listFields() {
    return this.props.screen.id === 'deployment-history' ? deploymentSearchFields : this.props.screen.filters || [];
  }
  /**
   * 넘겨받은 조건 중 이 화면이 검색할 수 없는 것. 자동으로 전체 검색으로 바꾸지 않고 빠진 사실을 목록 위에 알린다.
   */
  private droppedConditions(): string[] {
    const asks = (this.props.initialConditions || []).filter(a => a.value && a.label !== '기간');
    if (!asks.length) return [];
    const id = this.props.screen.id;
    const labels = isHistory(id)
      ? historyExtraFields(id, [...(id === 'transaction-logs' ? transactionColumns : this.props.screen.columns), '등록일시']).map(f => f.label)
      : this.listFields().map(f => f.label);
    return asks.filter(a => !labels.includes(a.label)).map(a => `${a.label}=${a.value}`);
  }
  /**
   * 연관 이동이 넘긴 기간('기간' = 'yyyy-MM-ddTHH:mm:ss~yyyy-MM-ddTHH:mm:ss'). 조회 상한(24시간, 04 U56)을 넘으면
   * 원래 기간을 range로 함께 돌려주고 마지막 24시간을 기본 제안 구간으로 연다. 화면은 구간 선택(LinkedRangePicker)으로
   * 원래 기간과 지금 구간을 보이고 사용자가 다른 24시간을 고른다(04 U83: 자동 축소 금지).
   */
  private linkedPeriod(c: HistoryContext): {query: HistoryQuery; range: {from: string; to: string} | null} | null {
    const p = (this.props.initialConditions || []).find(a => a.label === '기간')?.value;
    if (!p) return null;
    const [from, to] = p.split('~').map(x => x.trim());
    const a = parseKst(from), b = parseKst(to);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) return null;
    const day = 24 * 3600000;
    const kst = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 19);
    if (b - a <= day) return {query: {...defaultHistory(c), from, to}, range: null};
    return {query: {...defaultHistory(c), from: kst(b - day), to}, range: {from, to}};
  }
  /** 넘겨받은 조건(표시 이름)을 추가 조건 칸의 키로 바꾼다. 이 화면에 없는 조건은 droppedConditions가 알린다. */
  private linkedConditions(id: string): SearchSlot[] {
    const asks = this.props.initialConditions || [];
    if (!asks.length || !isHistory(id)) return [];
    const columns = id === 'transaction-logs' ? transactionColumns : this.props.screen.columns;
    const fields = historyExtraFields(id, [...columns, '등록일시']);
    return asks.flatMap(a => {
      const f = fields.find(x => x.label === a.label);
      return f && a.value ? [{field: fieldKey(f), value: a.value}] : [];
    });
  }
  /** 이력 [조회]: 조건 적용과 함께 서버 최신 기록을 다시 읽는다. */
  private applyHistory = (query: HistoryQuery, historyExtra: SearchSlot[]) => {
    this.setState(s => ({historyQuery: query, historyExtra, historyRevision: s.historyRevision + 1}));
    void this.load();
  };
  /** 엑셀 다운로드(02 UI-48): 사유가 필요한 메뉴는 사유를 먼저 받는다. 서버가 식별자로 다시 조회해 파일을 만든다. */
  /** 마지막으로 누른 내려받기의 목록 열·표시 행(파일 열 = 목록 열, 파일 행 = 검색 결과 전체). */
  private exportTable?: {columns: readonly string[]; values: readonly (readonly string[])[]};
  private exportIds = (ids: readonly string[], table?: {columns: readonly string[]; values: readonly (readonly string[])[]}) => {
    this.exportTable = table;
    if (excelNeedsReason(this.props.screen.id)) this.setState({exportAsk: ids, exportReason: '', exportError: ''});
    else void this.runExport(ids, '');
  };
  private runExport = async (ids: readonly string[], reason: string) => {
    const excel = this.props.port.excel;
    if (!excel?.available) return;
    this.setState({exportBusy: true, exportError: ''});
    try {
      const t = this.exportTable;
      const r = await excel.exportList(this.props.screen.id, t?.columns || this.props.screen.columns, ids, reason, t?.values);
      this.setState({exportBusy: false, exportAsk: undefined, message: `${r.fileName} (${r.count}건)을 내려받았습니다.`});
    } catch (e) {
      const text = e instanceof Error ? e.message : '내려받기에 실패했습니다.';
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
  private resetHistory = () => {
    if (this.state.history)
      this.setState(s => ({
        historyQuery: defaultHistory(s.history!),
        historyExtra: [],
        historyReset: s.historyReset + 1,
        historyRevision: s.historyRevision + 1
      }));
  };
  render() {
    const {screen, port} = this.props;
    const workbook = port.workbook?.supports(screen.id) ? port.workbook : undefined;
    const d = this.state.dialog;
    const history = this.state.history,
      query = this.state.historyQuery;
    const shown = history && query ? historyRows(this.state.rows, history, query) : this.state.rows;
    const trade = screen.id === 'transaction-logs',
      deployment = screen.id === 'deployment-history';
    const displayRows = trade
      ? shown.map(r => transactionDisplay(r, history))
      : deployment
        ? shown.map(r => deploymentDisplay(r, this.deploymentFor(r), this.props.environment))
        : history
          ? shown.map(r => eventDisplay(r, history))
          : shown;
    const displayColumns = trade ? transactionColumns : deployment ? deploymentColumns : screen.columns;
    // 이력 화면의 추가 조건은 표시 열 + DB 저장 등록일시 열(마지막)에 결박한다.
    const historyFields =
      history && isHistory(screen.id) ? historyExtraFields(screen.id, [...displayColumns, '등록일시']) : undefined;
    const metadataFor = (row: Row) =>
      this.state.audit.get(
        trade || deployment || history ? shown.find(r => r[0] === row[trade ? transactionIdentity : 0]) || row : row
      );
    const edit = screen.editable;
    const isDb = screen.id === 'log-settings';
    const exceptionDetail = isDb && d?.row && d.row[0] !== 'LOG-DEFAULT';
    const logs = screen.id === 'log-settings' || screen.id === 'log-settings-file';
    return (
      <div
        className={
          'component-group ' +
          (trade ? 'transaction-history' : history ? 'event-history' : deployment ? 'deployment-history' : '')
        }
      >
        <div hidden={!!d || this.state.exceptionCreate || this.state.excelOpen} className="list-region">
          {this.props.children?.(this.state.rows)}
          {(screen.id === 'approvals' || screen.id === 'deployment-history') && (
            <ChangeFlow
              current={screen.id === 'approvals' ? 'approve' : 'result'}
              counts={this.state.flow}
              canGo={r => this.props.tabAvailable?.(r) ?? true}
              go={r => this.props.requestLeave(() => this.props.route(r))}
            />
          )}
          <ScreenTabs
            current={screen.id}
            tabs={screenTabs[screen.id]}
            route={id => this.props.route(id)}
            available={this.props.tabAvailable}
            counts={{'sync-management': this.state.flow?.apply}}
          />
          <SectionToolbar title={null} />
          {screen.id === 'log-settings' && (
            <p className="muted">보존: 최소 거래 이력과 상세 로그를 따로 정합니다(LOG-DEFAULT 상세). 공통 정책과 실제 등록된 예외만 표시합니다. 미등록 대상은 공통 정책을 상속합니다. 최소 거래 이력(거래 ID·결과·SRC·TGT·실행 ID 등)은 항상 기록되며, 여기서는 Header·Body 등 상세 로그 저장 방식만 정합니다(04 U81).</p>
          )}
          {(screen.id === 'role-groups' || screen.id === 'admin-accounts') && (
            <p className="muted list-summary">
              권한 설정 순서: ① [권한 그룹 관리] 그룹 상세의 <b>메뉴·버튼 권한</b> 표에서 메뉴별 버튼(조회·등록·승인·적용 등)을 허용 → ② [관리자 계정
              관리]에서 계정마다 권한 그룹을 지정. 계정별 개별 권한은 없습니다.{' '}
              {screen.id === 'admin-accounts' ? (
                <button type="button" className="link" onClick={() => this.props.route('role-groups')}>
                  권한 그룹 관리로
                </button>
              ) : (
                <button type="button" className="link" onClick={() => this.props.route('admin-accounts')}>
                  관리자 계정 관리로
                </button>
              )}
            </p>
          )}
          {screen.id === 'log-settings-file' && this.state.fileRetention && (
            <p className="muted list-summary">
              {this.state.fileRetention} — 환경 공통(JAG-GATEWAY) 상세의 [수정]에서 바꿉니다. 레벨은 대상별로, 보존은 모든 인스턴스 공통입니다.{' '}
              <button type="button" className="link" onClick={() => { const row = this.state.rows.find(r => r[0] === 'JAG-GATEWAY'); if (row) this.open({mode: 'detail', row}); }}>
                보존 설정 보기
              </button>
            </p>
          )}
          {this.state.message && <Feedback kind="success">{this.state.message}</Feedback>}
          {history && query && this.state.linkedRange && (
            <LinkedRangePicker
              range={this.state.linkedRange}
              current={query}
              onPick={w =>
                // 구간을 바꾸면 검색 패널을 새 기간으로 다시 그리고(추가 조건 유지) 그 구간으로 조회한다.
                this.setState(
                  s => ({
                    historyQuery: {...(s.historyQuery || query), from: w.from, to: w.to},
                    historyReset: s.historyReset + 1,
                    historyRevision: s.historyRevision + 1
                  }),
                  () => void this.load()
                )
              }
              onClose={() => this.setState({linkedRange: null})}
            />
          )}
          <RecordsTable
            // 기간 필수 이력 화면(거래 로그 조회·인증 이력·관리자 작업 이력)도 다른 목록과 같은 자리(목록 패널 맨 위 검색 줄)에
            // 검색 조건을 둔다. 따로 떨어진 '검색 조건' 패널을 만들지 않는다(04 U90).
            searchControls={
              history && query ? (
                <HistorySearch
                  key={this.state.historyReset}
                  context={history}
                  rows={this.state.rows}
                  query={query}
                  extraFields={historyFields}
                  extraApplied={this.state.historyExtra}
                  displayRows={displayRows}
                  valueAt={(r, c) => r[c] || ''}
                  onApply={this.applyHistory}
                  defaults={searchDefaults(this.props.preferences)}
                />
              ) : undefined
            }
            actions={
              <span className="toolbar-action-group">
                {excelMode(screen.id) === 'both' && this.can('import') && (
                  <ExcelToolbar
                    disabledReason={workbook?.available ? undefined : excelUnavailableReason}
                    onFile={file => this.openWorkbook({excelFile: file, workbookKind: null, workbookIds: this.state.rows.map(r => r[0])})}
                  />
                )}
                {isDb && this.state.exceptionCanCreate && this.can('edit') && (
                  <button className="primary" onClick={() => this.startException()}>
                    ＋ 예외 등록
                  </button>
                )}
                {edit && this.can('edit') && (
                  <button className="primary" onClick={() => this.open({mode: 'create', row: null})}>
                    ＋ 신규 등록
                  </button>
                )}
                {!edit && this.props.createActions?.map(a => (
                  <button
                    key={a.label}
                    className={a.danger ? 'danger' : 'primary'}
                    disabled={!!a.disabledReason}
                    title={a.disabledReason || undefined}
                    onClick={a.run}
                  >
                    ＋ {a.label}
                  </button>
                ))}
                {!edit && !this.props.createActions && this.props.onCreate && (
                  <button className="primary" onClick={this.props.onCreate}>
                    ＋ 신규 등록
                  </button>
                )}
              </span>
            }
            onExport={excelMode(screen.id) !== 'none' && this.can('export') ? (rows, table) => this.exportIds(rows.map(r => r[trade ? transactionIdentity : 0]), table) : undefined}
            exportHelp={excelDownloadHelp(screen.id)}
            exportOptions={
              workbook
                ? [
                    {
                      label: '설정 전체',
                      help: '상세 설정·하위 설정(1:N) 전체 · 고쳐서 [엑셀 업로드]',
                      disabledReason: workbook.available ? workbook.editUnavailable(screen.id) || undefined : excelUnavailableReason,
                      onSelect: rows => this.openWorkbook({workbookKind: 'EDIT', excelFile: null, workbookIds: rows.map(r => r[0])})
                    },
                    ...(this.can('edit')
                      ? [
                          {
                            label: '신규 등록 양식',
                            help: '빈 양식 · 여러 건을 한 번에 등록',
                            disabledReason: workbook.available ? undefined : excelUnavailableReason,
                            onSelect: (rows: readonly Row[]) => this.openWorkbook({workbookKind: 'NEW', excelFile: null, workbookIds: rows.map(r => r[0])})
                          }
                        ]
                      : [])
                  ]
                : undefined
            }
            exportDisabled={this.props.port.excel?.available ? undefined : excelUnavailableReason}
            preferences={this.props.preferences}
            preferenceScreen={screen.id}
            className={trade ? 'transaction-table' : ''}
            cellClass={trade ? transactionCellClass : undefined}
            storedFor={logRegistrationScreens.has(screen.id) ? metadataFor : undefined}
            auditFor={managedAuditScreens.has(screen.id) ? row => this.state.audit.get(row) : undefined}
            messages={this.props.messages}
            initialView={this.props.initialView}
            onViewChange={this.props.onViewChange}
            searchRevision={this.state.historyRevision}
            onReset={history ? this.resetHistory : undefined}
            searchExtra={screen.id === 'apis' ? this.searchExtra : undefined}
            identityColumn={trade ? transactionIdentity : 0}
            hideSearch={trade || !!history}
            externalConditions={history ? this.state.historyExtra : undefined}
            initialConditions={history ? undefined : this.listConditions()}
            filters={historyFields || (deployment ? deploymentSearchFields : screen.filters)}
            defaultHidden={
              deployment
                ? deploymentListHidden
                : trade
                  ? transactionListHidden
                  : screen.id === 'common-codes' || screen.id === 'common-messages'
                    ? ['그룹']
                    : screen.id === 'executions'
                      ? ['거래 코드', '실행 인스턴스']
                      : screen.id === 'schedules'
                        ? // 다음 실행이 캘린더를 반영한 결과라 캘린더·수정자는 [컬럼 설정]·상세에서 본다(한 화면에 들어오게, 04 U80).
                          ['캘린더', '수정자']
                        : undefined
            }
            unsortableColumns={screen.id === 'admin-accounts' ? ['직원명'] : undefined}
            columns={displayColumns}
            rows={displayRows}
            busy={this.state.busy}
            error={this.state.error}
            onSearch={() => void this.load()}
            onOpen={row => {
              const source =
                trade || deployment || history ? shown.find(r => r[0] === row[trade ? transactionIdentity : 0]) : row;
              if (source) this.open({mode: 'detail', row: source});
            }}
          />
        </div>
        {this.state.exportAsk && (
          <form
            className="rv-panel export-reason"
            noValidate
            onSubmit={e => {
              e.preventDefault();
              void this.runExport(this.state.exportAsk!, this.state.exportReason || '');
            }}
          >
            <h3>엑셀 다운로드 사유</h3>
            <p className="rv-caption">
              {this.state.exportAsk.length}건을 내려받습니다. 개인정보·업무 기록이 포함될 수 있어 사유를 관리자 작업 이력에 남깁니다. 민감 원문과 비밀값은 파일에 넣지 않습니다.
            </p>
            <label>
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
            {this.state.exportError && <Feedback kind="error">{this.state.exportError}</Feedback>}
            <div className="rv-actions">
              <button type="button" onClick={() => this.setState({exportAsk: undefined})}>
                취소
              </button>
              <button className="primary" disabled={this.state.exportBusy}>
                내려받기
              </button>
            </div>
          </form>
        )}
        {this.state.excelOpen && workbook ? (
          <SettingsWorkbook
            route={screen.id}
            title={screen.title}
            environment={this.props.environment || ''}
            ids={this.state.workbookIds || []}
            port={workbook}
            initialFile={this.state.excelFile}
            initialDownload={this.state.workbookKind}
            canEdit={this.can('edit')}
            canImport={this.can('import')}
            canExport={this.can('export')}
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.closeExcel}
            onSaved={() => void this.load()}
          />
        ) : this.state.exceptionCreate ? (
          <DbLogException
            port={port.dbException}
            id={null}
            initialCopy={this.state.exceptionCopy}
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.closeException}
            onSaved={this.exceptionSaved}
          />
        ) : exceptionDetail ? (
          <DbLogException
            port={port.dbException}
            id={d!.row![0]}
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.close}
            onSaved={this.exceptionSaved}
          />
        ) : (
          d && (
            <RecordPage
              readOnlyMetadata={
                d.mode === 'detail' &&
                d.row &&
                (managedAuditScreens.has(screen.id) || logRegistrationScreens.has(screen.id)) ? (
                  <section className="record-audit">
                    <h3>{logRegistrationScreens.has(screen.id) ? '기록 저장 정보' : '등록 및 수정 정보'}</h3>
                    <DetailFields
                      fields={
                        logRegistrationScreens.has(screen.id)
                          ? [['등록일시', storedValue(this.state.audit.get(d.row))]]
                          : auditColumns.map((c, i) => [c, auditValues(this.state.audit.get(d.row!))[i]] as const)
                      }
                    />
                  </section>
                ) : undefined
              }
              customDetail={
                d.mode === 'detail' && d.row ? (
                  (screen.id === 'approvals' || screen.id === 'api-requests') && port.approvals ? (
                    <ApprovalRequestDetail
                      port={port.approvals}
                      id={d.row[0]}
                      decidable={screen.id === 'approvals'}
                      canApprove={!!this.props.permissions?.can('api-requests', 'approve')}
                      user={this.props.user}
                      selfApproval={this.props.selfApproval}
                      onDecided={() => void this.load()}
                    />
                  ) : deployment ? (
                    <DeploymentDetail
                      row={d.row}
                      evidence={this.deploymentFor(d.row)}
                      environment={this.props.environment}
                      rows={this.state.rows}
                    />
                  ) : this.state.detailStatus === 'loading' && !this.state.detailView ? (
                    <p className="rv-caption" role="status">상세를 읽는 중입니다…</p>
                  ) : this.state.detailStatus === 'error' ? (
                    <div className="notice warning-notice" role="alert">
                      상세를 읽지 못했습니다: {this.state.detailError}{' '}
                      <button type="button" className="text-link" onClick={() => d.row && this.loadDetail(this.detailKey(d.row))}>
                        다시 읽기
                      </button>
                    </div>
                  ) : this.state.detailView ? (
                    <DetailSections view={this.state.detailView} route={this.props.route} linkDenied={r => this.props.permissions?.why(r, 'view') ?? ''} hideTitle />
                  ) : trade ? (
                    <div>
                      <h3>거래 요약</h3>
                      <DetailFields
                        fields={transactionColumns.map((c, i) => [c, transactionDisplay(d.row!, history)[i]] as const)}
                      />
                    </div>
                  ) : history ? (
                    <DetailFields
                      fields={screen.columns.map((c, i) => [c, eventDisplay(d.row!, history)[i]] as const)}
                    />
                  ) : undefined
                ) : undefined
              }
              messages={this.props.messages}
              reference={
                screen.id === 'apis' && d.row ? (
                  this.renderReferences(d.row)
                ) : screen.id === 'log-settings' && d.row?.[0] === 'LOG-DEFAULT' ? (
                  <DbLogPolicy
                    onCopy={this.state.exceptionCanCreate ? () => this.startException(true) : undefined}
                    port={port.dbLog}
                    route={this.props.route}
                    onGuard={this.props.onGuard}
                    requestLeave={this.props.requestLeave}
                  />
                ) : undefined
              }
              operations={
                d.mode === 'detail' && d.row && this.props.detailOperations ? this.props.detailOperations(d.row) : undefined
              }
              key={d.mode}
              heading={
                this.state.detailView?.title ||
                (trade && d.row ? `거래 ${d.row[0]}` : undefined)
              }
              title={screen.title}
              columns={screen.columns}
              row={d.row}
              mode={d.mode}
              editable={edit}
              onClose={() => this.props.requestLeave(this.close)}
              onGuard={this.props.onGuard}
              onMode={mode => this.setState({dialog: {mode, row: d.row}})}
              onSave={this.save}
            />
          )
        )}
      </div>
    );
  }
}

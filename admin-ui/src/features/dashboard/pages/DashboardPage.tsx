import {ApiFailure} from '../../../shared/api/http/admin-http';
import {mergeTrend} from '../model/merge-trend';
import {observationRange} from '../../../shared/api/contracts/dashboard';
import * as React from 'react';
import {Row} from '../../../shared/api/ui-port';
import {validDashboardTrend, validDashboardStatus, statusAdapterId, statusByAdapter} from '../model/dashboard-contract';
import type {DashboardProps as Props, DashboardState as State} from '../model/dashboard-state';
import {DashboardCharts} from '../components/DashboardCharts';
import {DashboardStatusTable} from '../components/DashboardStatusTable';
import {DashboardDialog} from '../components/DashboardDialog';

/** 대시보드 조회 주기와 응답 세대를 관리하고 동일한 관측 자료를 각 패널에 전달한다. */
export class DashboardPage extends React.Component<Props, State> {
  state: State = {
    inspectable: new Set<string>(), sources: [], defaultSources: [], defaultTargets: [], incoming: [],
    targets: [],
    selected: [],
    draft: [],
    query: '',
    window: this.props.initialWindow, range: undefined,
    trend: null,
    status: null,
    chartBusy: false,
    statusBusy: false,
    chartError: '',
    statusError: '',
    popup: null,
    detail: null,
    view: 'role',
    popupRows: [],
    popupBusy: false,
    popupError: '',
    autoChart: this.props.autoChart,
    autoStatus: this.props.autoStatus
  };
  private live = false;
  private initGen = 0;
  private chartGen = 0;
  private statusGen = 0;
  private popGen = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private statusTimer: ReturnType<typeof setInterval> | null = null;
  private channelsReady = false;
  // 이력 차트는 고정하고, 탭이 숨겨진 동안의 요청을 복귀 후 몰아서 보내지 않는다.
  private refreshChart = () => {
    if (!this.live || document.hidden) return;
    if (this.state.autoChart && !this.state.range) {
      if (this.channelsReady) void this.loadChart(false,true);
      else if (!this.loadingChannels) void this.init();
    }
  };
  private refreshStatus = () => {
    if (this.live && !document.hidden && this.state.autoStatus) void this.loadStatus(true);
  };
  private refresh = () => {
    this.refreshChart();
    this.refreshStatus();
  };
  private loadingChannels = false;
  componentDidMount() {
    this.live = true;
    void this.init();
    document.addEventListener('visibilitychange',this.refresh);
    this.statusTimer = setInterval(this.refreshStatus,this.props.statusSeconds * 1000);
    this.timer = setInterval(this.refreshChart,this.props.refreshSeconds * 1000);
  }
  componentWillUnmount() {
    this.live = false;
    document.removeEventListener('visibilitychange',this.refresh);
    this.chartGen++;
    this.statusGen++;
    this.popGen++;
    if (this.statusTimer) clearInterval(this.statusTimer);
    if (this.timer) clearInterval(this.timer);
  }
  componentDidUpdate(prev: Props, before:State) {
    // 사용자가 보던 값을 고정한다. 수동 조회와 이력 요청은 독립적으로 완료한다.
    if (before.autoChart && !this.state.autoChart && this.autoChartGen === this.chartGen) {
      this.chartGen++;
      this.setState({chartBusy:false});
    }
    if (before.autoStatus && !this.state.autoStatus && this.autoStatusGen === this.statusGen) {
      this.statusGen++;
      this.setState({statusBusy:false});
    }
    if (prev.environment !== this.props.environment || prev.allowed.join('|') !== this.props.allowed.join('|')) {
      this.chartGen++;
      this.statusGen++;
      this.close();
      this.props.remember(undefined);
      this.setState(
        {autoChart:this.props.autoChart,autoStatus:this.props.autoStatus,window: this.props.initialWindow, range: undefined, trend: null, status: null, inspectable: new Set<string>(), sources: [], defaultSources: [], defaultTargets: [], incoming: [], draft: [], query: '', selected: [], targets: [], chartBusy: false, statusBusy: false},
        () => {void this.init(); void this.loadStatus();}
      );
    }
  }
  private init = async () => {
    const generation = ++this.initGen;
    this.channelsReady = false;
    this.loadingChannels = true;
    if (generation === 1) void this.loadStatus();
    try {
      const rows = await this.props.port.readDashboardChannels?.();
      if (!this.live || generation !== this.initGen) return;
      if (!rows) throw Error();
      const channels = (receiving: boolean) => rows.filter(r => r.receiving === receiving)
        .map(r => [r.id,r.name,r.protocol,r.role,r.key]).sort((a,b) => a[0].localeCompare(b[0]));
      this.channelsReady = true;
      const inspectable = new Set(rows.filter(r => r.inspect).map(r => statusAdapterId(r.id)));
      const preferred = new Set(rows.filter(r => r.preferred).map(r => r.key));
      // 사용자가 전체 해제한 빈 배열과 아직 한 번도 고르지 않은 상태를 구분한다.
      const initial = (choices: readonly Row[], personal?: readonly string[]) => {
        const checked = personal === undefined ? preferred : new Set(personal);
        return choices.filter(r => checked.has(r[4])).map(r => r[0]);
      };
      const targets = channels(false), sources = channels(true);
      const incoming = initial(sources,this.props.selection?.incoming);
      const selected = initial(targets,this.props.selection?.selected);
      const saved = this.props.selection;
      const window = saved?.window && saved.window <= this.props.maximum ? saved.window : this.props.initialWindow;
      this.setState(
        {inspectable,window,sources,incoming,defaultSources:initial(sources),
          targets,selected,defaultTargets:initial(targets)},
        () => void this.loadChart()
      );
    } catch (error) {
      if (!this.live || generation !== this.initGen || this.accessLost(error)) return;
      this.setState({chartError: '수신·송신 통신 설정 조회 실패'});
    } finally {
      if (generation === this.initGen) this.loadingChannels = false;
    }
  };
  private autoChartGen = -1;
  private autoStatusGen = -1;
  private loadChart = async (force = false, automatic = false) => {
    if (this.state.chartBusy && !force) return;
    if (!this.channelsReady) {
      if (!this.loadingChannels) await this.init();
      return;
    }
    const gen = ++this.chartGen;
    if (automatic) this.autoChartGen = gen;
    const {range,selected:ids,incoming:sources} = this.state;
    this.setState({chartBusy: true, chartError: ''});
    try {
      const period = range && observationRange(range,this.props.historyMaximum,this.props.months);
      const window = this.state.window;
      const base = range || force ? null : this.state.trend;
      const cursor = base ? {snapshotId:base.snapshotId,observedAt:base.observedAt} : undefined;
      const read = this.props.port.readDashboardTrend?.bind(this.props.port);
      if (!read) throw Error();
      let v = await read(window,ids,sources,range,cursor);
      if (!this.live || gen !== this.chartGen) return;
      if (v.after !== undefined) {
        // 증분 경계가 어긋난 경우에만 전체 창으로 한 번 복구한다.
        v = (base && mergeTrend(base,v,ids,sources)) || await read(window,ids,sources,range);
      }
      if (v !== base && (v.after !== undefined || !validDashboardTrend(v,this.props.environment,window,ids,sources,period))) throw Error();
      if (this.live && gen === this.chartGen) this.setState({trend: v, chartBusy: false});
    } catch (error) {
      if (!this.live || gen !== this.chartGen || this.accessLost(error)) return;
      this.setState({chartError: this.state.trend ? '갱신하지 못했습니다. 마지막 관측값을 표시합니다.' : '차트를 조회하지 못했습니다. 다시 조회하세요.', chartBusy: false});
    }
  };
  private loadStatus = async (automatic = false) => {
    if (this.state.statusBusy) return;
    const gen = ++this.statusGen;
    if (automatic) this.autoStatusGen = gen;
    this.setState({statusBusy: true, statusError: ''});
    try {
      const v = await this.props.port.readDashboardStatus?.();
      if (!validDashboardStatus(v, this.props.environment)) throw Error();
      if (this.live && gen === this.statusGen) this.setState({status: v, statusBusy: false});
    } catch (error) {
      if (!this.live || gen !== this.statusGen || this.accessLost(error)) return;
      this.setState({statusError: this.state.status ? '갱신하지 못했습니다. 마지막 관측값을 표시합니다.' : '상태를 조회하지 못했습니다.', statusBusy: false});
    }
  };
  /** 권한이 사라진 경우 마지막 응답·상세·사용자 선택을 함께 폐기한다. */
  private accessLost(error:unknown) {
    if (!(error instanceof ApiFailure) || ![401,403].includes(error.status)) return false;
    this.chartGen++;
    this.statusGen++;
    this.initGen++;
    this.channelsReady = this.loadingChannels = false;
    this.close();
    this.props.remember(undefined);
    const reason = '접속 또는 조회 권한을 확인하세요.';
    this.setState({trend:null,status:null,inspectable:new Set<string>(),sources:[],targets:[],incoming:[],selected:[],
      defaultSources:[],defaultTargets:[],draft:[],query:'',autoChart:false,autoStatus:false,
      chartBusy:false,statusBusy:false,chartError:reason,statusError:reason});
    return true;
  }
  private selectChart = (patch: Partial<State>) => {
    this.chartGen++;
    // 이름이 바뀌어도 같은 통신 설정을 찾을 수 있게 키만 세션에 둔다.
    const saved = {...this.props.selection};
    const chosen = (options:readonly Row[],ids:string[],defaults:string[]) => {
      const wanted = new Set(ids);
      return defaults.length === wanted.size && defaults.every(id => wanted.has(id)) ? undefined
        : options.filter(row => wanted.has(row[0])).map(row => row[4]);
    };
    if (patch.incoming) saved.incoming = chosen(this.state.sources,patch.incoming,this.state.defaultSources);
    if (patch.selected) saved.selected = chosen(this.state.targets,patch.selected,this.state.defaultTargets);
    if (patch.window !== undefined) saved.window = patch.window;
    this.props.remember(saved);
    this.setState({...patch, trend: null} as State, () => void this.loadChart(true));
  };
  private can = (id: string, ref?: string) =>
    this.props.allowed.includes(id === 'protection' ? 'traffic-control' : id) &&
    (id !== 'adapters' || !ref || this.state.inspectable.has(statusAdapterId(ref)));
  private close = () => {
    this.popGen++;
    this.setState({popup: null, detail: null, popupRows: [], popupBusy: false, popupError: ''});
  };
  private open = (id: string, row?: Row) => {
    if (id !== 'selection' && id !== 'source-selection' && !this.can(id === 'status' ? 'adapters' : id)) return;
    const gen = ++this.popGen;
    this.setState({
      popup: id,
      detail: row || null,
      popupRows: [],
      popupBusy: !row && !['selection', 'source-selection', 'protection', 'transaction-logs', 'status'].includes(id),
      popupError: ''
    });
    if (id === 'source-selection') this.setState({draft: [...this.state.incoming], query: ''});
    if (id === 'selection') this.setState({draft: [...this.state.selected], query: ''});
    if (!row && !['selection', 'source-selection', 'protection', 'transaction-logs', 'status'].includes(id))
      void this.props.port.list(id).then(
        rows => {
          if (this.live && gen === this.popGen) this.setState({popupRows: rows, popupBusy: false});
        },
        () => {
          if (this.live && gen === this.popGen) this.setState({popupError: '조회 실패', popupBusy: false});
        }
      );
  };
  /** 상태 팝업을 연다. id는 통신 설정 참조('ADH-0012 · 운영 서버군') 또는 Adapter 보기의 Adapter ID다. */
  private adapter = (id: string) => {
    if (!this.can('adapters',id)) return;
    const rows = this.state.view === 'adapter' && !id.includes(' · ') ? statusByAdapter(this.state.status?.rows || []) : this.state.status?.rows || [];
    const r = rows.find(r => r[0] === id);
    this.open(
      'status',
      r || [id, [...this.state.sources, ...this.state.targets].find(r => r[0] === id)?.[1] || id, this.state.sources.some(r => r[0] === id) ? 'SRC' : 'TGT', '미관측', '—', '—', '상태 목록에 포함되지 않았습니다. 상세에서 현재 상태를 확인하세요.']
    );
  };
  private node = (id: string) => {
    if (!this.can('instances')) return;
    const gen = ++this.popGen;
    this.setState({popup: 'instances', detail: null, popupRows: [], popupBusy: true, popupError: ''});
    void this.props.port.list('instances').then(
      rows => {
        if (this.live && gen === this.popGen) {
          const r = rows.find(r => r[0] === id);
          this.setState({
            detail: r || null,
            popupRows: r ? [r] : [],
            popupBusy: false,
            popupError: r ? '' : '인스턴스 조회 결과 없음'
          });
        }
      },
      () => {
        if (this.live && gen === this.popGen) this.setState({popupBusy: false, popupError: '인스턴스 조회 실패'});
      }
    );
  };
  render() {
    const {screen} = this.props;
    const s = this.state,
      v = s.status,
      rows = s.view === 'adapter' ? statusByAdapter(v?.rows || []) : v?.rows || [],
      statusCols = s.view === 'adapter' ? ['Adapter ID', ...screen('dashboard').columns.slice(1)] : screen('dashboard').columns;
    const update = this.setState.bind(this);
    return (
      <div className="product-dashboard mon-dashboard">
        <DashboardCharts display={this.props.display} refreshSeconds={this.props.refreshSeconds} s={s} download={this.props.port.exportDashboard?.bind(this.props.port)} maximum={this.props.maximum} historyMaximum={this.props.historyMaximum} legendCount={this.props.legendCount} months={this.props.months} exportAllowed={this.props.exportAllowed} can={this.can} open={this.open} adapter={this.adapter} update={update}
          node={this.node} loadChart={this.loadChart} selectChart={this.selectChart} />
        <DashboardStatusTable preferences={this.props.preferences} refreshSeconds={this.props.statusSeconds} s={s} can={this.can} open={this.open} adapter={this.adapter} update={update}
          route={this.props.route} loadStatus={this.loadStatus} rows={rows} statusCols={statusCols} />
        {s.popup && <DashboardDialog s={s} props={this.props} rows={rows} statusCols={statusCols} can={this.can}
          close={this.close} update={update} selectChart={this.selectChart} />}
      </div>
    );
  }
}

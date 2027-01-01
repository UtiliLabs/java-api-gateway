import * as React from 'react';
import {Row} from '../../../shared/api/ui-port';
import {validDashboardTrend, validDashboardStatus, statusByAdapter} from '../model/dashboard-contract';
import type {DashboardProps as Props, DashboardState as State} from '../model/dashboard-state';
import {DashboardCharts} from '../components/DashboardCharts';
import {DashboardStatusTable} from '../components/DashboardStatusTable';
import {DashboardDialog} from '../components/DashboardDialog';

/** 대시보드 조회 주기와 응답 세대를 관리하고 동일한 관측 자료를 각 패널에 전달한다. */
export class DashboardPage extends React.Component<Props, State> {
  state: State = {
    targets: [],
    selected: [],
    draft: [],
    query: '',
    group: 0,
    window: 5,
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
    autoChart: false,
    autoStatus: false
  };
  private live = false;
  private chartGen = 0;
  private statusGen = 0;
  private popGen = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  componentDidMount() {
    this.live = true;
    void this.init();
    this.timer = setInterval(() => {
      if (document.hidden) return;
      if (this.state.autoChart) void this.loadChart();
      if (this.state.autoStatus) void this.loadStatus();
    }, 30000);
  }
  componentWillUnmount() {
    this.live = false;
    this.chartGen++;
    this.statusGen++;
    this.popGen++;
    if (this.timer) clearInterval(this.timer);
  }
  componentDidUpdate(prev: Props) {
    if (prev.environment !== this.props.environment || prev.allowed.join('|') !== this.props.allowed.join('|')) {
      this.chartGen++;
      this.statusGen++;
      this.close();
      this.setState(
        {trend: null, status: null, selected: [], targets: [], group: 0, chartBusy: false, statusBusy: false},
        () => void this.init()
      );
    }
  }
  private init = async () => {
    try {
      // 기본 선택을 못 받아도 대시보드는 열려야 하므로 그 실패만 무시하고 ID 순으로 대신한다.
      const [rows, defaults] = await Promise.all([
        // 차트 대상은 송신 통신 설정(TGT 역할)이다. 목록 행 [참조, Adapter ID, Adapter 이름, 설정명, 기능, 수신/송신, …].
        this.props.port.list('adapter-channels'),
        this.props.port.readDashboardDefaults?.().catch(() => []) ?? []
      ]);
      if (!this.live) return;
      const targets = rows
        .filter(r => r[5] === '송신')
        .map(r => [r[0], r[2]])
        .sort((a, b) => a[0].localeCompare(b[0]));
      const preferred = defaults.filter(id => targets.some(r => r[0] === id)).slice(0, 6);
      this.setState(
        {
          targets,
          selected: preferred.length ? preferred : targets.slice(0, 3).map(r => r[0]),
          group: 0
        },
        () => void this.loadChart()
      );
    } catch {
      if (this.live) this.setState({chartError: '송신 통신 설정 조회 실패'});
    }
    void this.loadStatus();
  };
  private loadChart = async (force = false) => {
    if (this.state.chartBusy && !force) return;
    const gen = ++this.chartGen;
    const {window, group, selected} = this.state,
      ids = selected.slice(group * 6, group * 6 + 6);
    this.setState({chartBusy: true, chartError: ''});
    try {
      const v = await this.props.port.readDashboardTrend?.(window, ids);
      if (!validDashboardTrend(v, this.props.environment, window, ids)) throw Error();
      if (this.live && gen === this.chartGen) this.setState({trend: v, chartBusy: false});
    } catch {
      if (this.live && gen === this.chartGen)
        this.setState({chartError: '갱신하지 못했습니다. 마지막 관측값을 표시합니다.', chartBusy: false});
    }
  };
  private loadStatus = async () => {
    if (this.state.statusBusy) return;
    const gen = ++this.statusGen;
    this.setState({statusBusy: true, statusError: ''});
    try {
      const v = await this.props.port.readDashboardStatus?.();
      if (!validDashboardStatus(v, this.props.environment)) throw Error();
      if (this.live && gen === this.statusGen) this.setState({status: v, statusBusy: false});
    } catch {
      if (this.live && gen === this.statusGen)
        this.setState({statusError: '갱신하지 못했습니다. 마지막 관측값을 표시합니다.', statusBusy: false});
    }
  };
  private selectChart = (patch: Partial<State>) => {
    this.setState({...patch, trend: null} as State, () => void this.loadChart(true));
  };
  private can = (id: string) =>
    this.props.allowed.includes(id === 'protection' ? 'traffic-control' : id);
  private close = () => {
    this.popGen++;
    this.setState({popup: null, detail: null, popupRows: [], popupBusy: false, popupError: ''});
  };
  private open = (id: string, row?: Row) => {
    if (id !== 'selection' && !this.can(id === 'status' ? 'adapters' : id)) return;
    const gen = ++this.popGen;
    this.setState({
      popup: id,
      detail: row || null,
      popupRows: [],
      popupBusy: !row && !['selection', 'protection', 'transaction-logs', 'status'].includes(id),
      popupError: ''
    });
    if (id === 'selection') this.setState({draft: [...this.state.selected], query: ''});
    if (!row && !['selection', 'protection', 'transaction-logs', 'status'].includes(id))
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
    const rows = this.state.view === 'adapter' && !id.includes(' · ') ? statusByAdapter(this.state.status?.rows || []) : this.state.status?.rows || [];
    const r = rows.find(r => r[0] === id);
    this.open(
      'status',
      r || [id, this.state.targets.find(r => r[0] === id)?.[1] || id, 'TGT', '미관측', '0/0', '0', '관측값 없음']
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
        <DashboardCharts s={s} can={this.can} open={this.open} adapter={this.adapter} update={update}
          node={this.node} loadChart={this.loadChart} selectChart={this.selectChart} />
        <DashboardStatusTable s={s} can={this.can} open={this.open} adapter={this.adapter} update={update}
          route={this.props.route} loadStatus={this.loadStatus} rows={rows} statusCols={statusCols} />
        {s.popup && <DashboardDialog s={s} props={this.props} rows={rows} statusCols={statusCols} can={this.can}
          close={this.close} update={update} selectChart={this.selectChart} />}
      </div>
    );
  }
}

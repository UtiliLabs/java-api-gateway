import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import {tableAlign} from '../../../shared/ui/tables/column-align';
import {managedAuditScreens} from '../../../shared/ui/tables/audit-columns';
import * as React from 'react';
import {channelDisplayId} from '../../../shared/config/adapter-channels';
import {Row, UiPort} from '../../../shared/api/ui-port';
import {screen} from '../../../app/router/catalog';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';
import {ProtectionPanel} from '../../traffic-control/components/ProtectionPanel';
import {
  DashboardTrend,
  DashboardStatus,
  WindowMinutes,
  Series,
  validDashboardTrend,
  validDashboardStatus,
  StatusView,
  statusByAdapter,
  statusAdapterId
} from '../model/dashboard-contract';
import {ScreenPage} from '../../../app/router/ScreenPage';
interface Props {
  preferences?: TablePreferenceContextValue;
  port: UiPort;
  environment: string;
  allowed: readonly string[];
  /** 화면 이동. openId를 주면 이동한 목록에서 그 상세를 바로 연다(장애 설정 → Adapter 상세, 의견서 UI-14). */
  route: (id: string, conditions?: readonly {label: string; value: string}[], openId?: string) => void;
}
interface State {
  targets: readonly Row[];
  selected: string[];
  draft: string[];
  query: string;
  group: number;
  window: WindowMinutes;
  trend: DashboardTrend | null;
  status: DashboardStatus | null;
  chartBusy: boolean;
  statusBusy: boolean;
  chartError: string;
  statusError: string;
  popup: string | null;
  detail: Row | null;
  popupRows: readonly Row[];
  popupBusy: boolean;
  popupError: string;
  autoChart: boolean;
  autoStatus: boolean;
  /** 'Adapter 서비스 상태' 표 보기 기준(역할 = 통신 설정 단위, Adapter = Adapter 단위 요약). */
  view: StatusView;
}
/** 계열 색은 공통 차트 토큰(theme.css --chart-1~6)을 순서대로 쓴다. SVG 속성은 CSS 변수를 못 읽으므로 style로 넘긴다. */
const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];
const fmt = (n: number) => n.toLocaleString('ko-KR', {maximumFractionDigits: 1});
const time = (s: string) =>
  new Date(s).toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Seoul'
  });
function TrendChart({
  label,
  points,
  series,
  percent = false,
  onOpen,
  legend = true
}: {
  label: string;
  points: readonly string[];
  series: readonly Series[];
  percent?: boolean;
  onOpen?: (id: string) => void;
  legend?: boolean;
}) {
  const max = Math.max(1, ...series.flatMap(p => p.values.filter((x): x is number => x !== null)));
  const ceiling = percent
    ? 100
    : Math.ceil(max / Math.pow(10, Math.floor(Math.log10(max)))) * Math.pow(10, Math.floor(Math.log10(max)));
  const has = series.some(s => s.values.some(x => x !== null));
  const x = (i: number) => (i * 1000) / Math.max(1, points.length - 1);
  const y = (n: number) => 100 - (n / ceiling) * 100;
  return (
    <div className="mon-chart">
      <div className="mon-chart-head">
        <h3 title={label.includes('TPS') ? '최근 완료된 5초 구간의 TGT 송신 시도 건수 ÷ 5' : label}>{label}</h3>
        {legend && (
          <div className="mon-legend">
            {series.map((s, i) =>
              // 인스턴스 조회 권한이 없으면 범례는 글자로만 보인다(누를 수 없는 버튼을 두지 않는다, 04 U88).
              onOpen ? (
                <button key={s.id} title={s.id + ' · ' + s.name} onClick={() => onOpen(s.id)}>
                  <i style={{background: colors[i]}} />
                  {s.id}
                  {s.values.every(v => v === null) ? ' · N/A' : ''}
                </button>
              ) : (
                <span key={s.id} className="mon-legend-item" title={s.id + ' · ' + s.name}>
                  <i style={{background: colors[i]}} />
                  {s.id}
                  {s.values.every(v => v === null) ? ' · N/A' : ''}
                </span>
              )
            )}
          </div>
        )}
      </div>
      {has ? (
        <div className="mon-plot">
          <div className="mon-y-axis">
            {[1, 0.5, 0].map(v => (
              <span key={v}>{fmt(ceiling * v)}</span>
            ))}
          </div>
          <svg role="img" aria-label={label + ' 추이'} viewBox="0 0 1000 100" preserveAspectRatio="none">
            {[0, 0.5, 1].map(v => (
              <line
                key={v}
                x1="0"
                x2="1000"
                y1={y(ceiling * v)}
                y2={y(ceiling * v)}
                className="mon-grid-line"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {series.map((s, i) => {
              let path = '',
                previous = -1;
              const interval = percent && label === 'Disk (%)' ? 6 : 1;
              s.values.forEach((v, j) => {
                if (v === null) return;
                path += (previous >= 0 && j - previous <= interval ? ' L' : ' M') + x(j) + ',' + y(v);
                previous = j;
              });
              // 앞뒤로 이어질 관측이 없는 점만 둥근 점으로 보인다(늘어나는 그림이라 circle은 찌그러진다).
              const lone = s.values
                .map((v, j) =>
                  v !== null && !s.values.some((w, k) => w !== null && k !== j && Math.abs(k - j) <= interval) ? `M${x(j)},${y(v)}h0` : ''
                )
                .join('');
              return (
                <g key={s.id}>
                  {lone && <path d={lone} style={{stroke: colors[i]}} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
                  <path d={path} fill="none" style={{stroke: colors[i]}} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  {s.values.map((v, j) =>
                    v === null ? null : (
                      <circle key={j} cx={x(j)} cy={y(v)} r="3" fill="transparent">
                        <title>{s.id + ' · ' + time(points[j]) + ' · ' + fmt(v) + (percent ? '%' : '')}</title>
                      </circle>
                    )
                  )}
                </g>
              );
            })}
          </svg>
          <div className="mon-x-axis">
            <span>{time(points[0]).slice(0, 5)}</span>
            <span>{time(points[points.length - 1]).slice(0, 5)}</span>
          </div>
        </div>
      ) : (
        <div className="mon-na">{series.length ? 'N/A · 관측값 없음' : '표시할 Adapter를 선택해 주세요.'}</div>
      )}
    </div>
  );
}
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
    const s = this.state,
      t = s.trend,
      v = s.status,
      rows = s.view === 'adapter' ? statusByAdapter(v?.rows || []) : v?.rows || [],
      statusCols = s.view === 'adapter' ? ['Adapter ID', ...screen('dashboard').columns.slice(1)] : screen('dashboard').columns,
      points = t?.points || [];
    const series = (k: 'tps' | 'completed'): Series[] =>
      t?.targets.map(r => ({id: r.id, name: r.name, values: r[k]})) ||
      s.selected.slice(s.group * 6, s.group * 6 + 6).map(id => ({id, name: id, values: []}));
    const ns = (k: 'cpu' | 'memory' | 'heap' | 'disk'): Series[] =>
      t?.nodes.map(r => ({id: r.id, name: r.name, values: r[k]})) || [];
    const pages = Math.max(1, Math.ceil(s.selected.length / 6));
    const title =
      s.popup === 'selection'
        ? '송신 통신 설정 선택'
        : s.popup === 'status'
          ? 'Adapter 운영 상태'
          : s.popup === 'protection'
            ? '자동 통제 현황'
            : s.popup
              ? screen(s.popup).title
              : '';
    const cols =
      s.popup === 'status'
        ? s.detail && !s.detail[0].includes(' · ')
          ? statusCols
          : screen('dashboard').columns
        : s.popup && !['selection', 'protection', 'transaction-logs'].includes(s.popup)
          ? screen(s.popup).columns
          : [];
    return (
      <div className="product-dashboard mon-dashboard">
        <section className="panel mon-controls">
          <label>
            관측 기간{' '}
            <select
              aria-label="관측 기간"
              value={s.window}
              onChange={e => this.selectChart({window: Number(e.target.value) as WindowMinutes})}
            >
              <option value={1}>최근 1분</option>
              <option value={3}>최근 3분</option>
              <option value={5}>최근 5분</option>
            </select>
          </label>
          <span className="mon-select">
            송신 통신 설정{' '}
            <button onClick={() => this.open('selection')}>
              {s.selected.length
                ? s.selected[0] + (s.selected.length > 1 ? ' 외 ' + (s.selected.length - 1) + '개' : '')
                : '선택 없음'}{' '}
              ▾
            </button>
            <small>
              {s.selected.length}/{s.targets.length} 선택
            </small>
          </span>
          <label className="mon-auto">
            <input type="checkbox" checked={s.autoChart} onChange={e => this.setState({autoChart: e.target.checked})} />
            자동 갱신
          </label>
          <button className="primary" disabled={s.chartBusy} onClick={() => void this.loadChart()}>
            새로고침
          </button>
        </section>
        <div className="mon-charts">
          <div className="mon-tgt">
            <div className="mon-chart-tools">
              <span>
                {s.chartBusy
                  ? '조회 중…'
                  : s.chartError ||
                    (t ? `관측 ${t.observedNodes}/${t.expectedNodes} · ${time(t.observedAt)}` : '미관측')}
              </span>
              <div>
                <button
                  aria-label="이전 범례"
                  disabled={s.group === 0}
                  onClick={() => this.selectChart({group: s.group - 1})}
                >
                  ‹
                </button>
                <small>
                  {s.group + 1}/{pages}
                </small>
                <button
                  aria-label="다음 범례"
                  disabled={s.group + 1 >= pages}
                  onClick={() => this.selectChart({group: s.group + 1})}
                >
                  ›
                </button>
              </div>
            </div>
            <TrendChart
              label="송신 통신 설정별 TPS"
              points={points}
              series={series('tps')}
              onOpen={id => this.adapter(id)}
            />
            <TrendChart
              label="송신 통신 설정별 처리 건수 (5초 구간)"
              points={points}
              series={series('completed')}
              onOpen={id => this.adapter(id)}
            />
          </div>
          <div className="mon-resources">
            {(
              [
                ['CPU (%)', 'cpu'],
                ['시스템 Memory (%)', 'memory'],
                ['JVM Heap (%)', 'heap'],
                ['Disk (%)', 'disk']
              ] as const
            ).map(([label, key]) => (
              <TrendChart
                key={key}
                label={label}
                points={points}
                series={ns(key)}
                percent
                onOpen={this.can('instances') ? id => this.node(id) : undefined}
              />
            ))}
          </div>
        </div>
        <section className="panel mon-status">
          <div className="mon-status-head">
            <h2>Adapter 서비스 상태</h2>
            <div className="seg-toggle" role="group" aria-label="상태 보기 기준">
              {(
                [
                  ['role', '역할 기준'],
                  ['adapter', 'Adapter 기준']
                ] as const
              ).map(([k, label]) => (
                <button key={k} aria-pressed={s.view === k} className={s.view === k ? 'on' : ''} onClick={() => this.setState({view: k})}>
                  {label}
                </button>
              ))}
            </div>
            <label className="mon-auto">
              <input
                type="checkbox"
                checked={s.autoStatus}
                onChange={e => this.setState({autoStatus: e.target.checked})}
              />
              자동 갱신
            </label>
            <button disabled={s.statusBusy} onClick={() => void this.loadStatus()}>
              새로고침
            </button>
          </div>
          <div className="mon-status-meta">
            <span>
              {v
                ? s.view === 'adapter'
                  ? `관측된 통신 설정 ${v.rows.length}건을 Adapter ${rows.length}개로 요약 · 일부 설정만 장애면 '주의'`
                  : `통신 설정 전체 ${v.total}건 · 장애 우선 ${rows.length}건 · 확인된 상태 ${v.observed}건`
                : '상태 미관측'}
            </span>
            <span>
              {s.statusBusy
                ? '조회 중…'
                : s.statusError || (v ? `관측 ${v.observedNodes}/${v.expectedNodes} · ${time(v.observedAt)}` : '')}
            </span>
          </div>
          <div className="mon-state-scroll">
            <table>
              <thead>
                <tr>
                  {statusCols.map((c, j) => (
                    <th key={c} className={tableAlign(statusCols, rows)[j]}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r[0]}>
                    {r.map((c, i) => (
                      <td key={i} className={tableAlign(statusCols, rows)[i]}>
                        {i === 0 && !this.can('adapters') ? (
                          // Adapter 관리 조회 권한이 없으면 상태 팝업 링크 없이 ID만 보인다(04 U88).
                          <span title={c}>{channelDisplayId(c)}</span>
                        ) : i === 0 ? (
                          <button
                            className="text-link"
                            onClick={() => this.adapter(r[0])}
                            title={c}
                          >
                            {/* 통신 설정 ID만 보이고 설정명은 마우스를 올리면 보인다(04 U80). Adapter 이름은 옆 열에 있다. */}
                            {channelDisplayId(c)}
                          </button>
                        ) : i === 3 ? (
                          <span
                            className={
                              'status ' +
                              (c === '장애' ? 'danger' : c === '주의' ? 'warning' : c === '정상' ? 'good' : 'neutral')
                            }
                          >
                            {c}
                          </span>
                        ) : (
                          c
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <div className="empty">관측값 없음</div>}
          </div>
          <div className="mon-status-foot">
            <small>오류 건수는 최근 5분 완료 관측 구간 기준</small>
            {/* 조회 권한이 있는 메뉴로 가는 버튼만 보인다(04 U88). */}
            <div>
              {this.can('adapters') && <button onClick={() => this.props.route('adapters')}>Adapter 관리</button>}
              {this.can('transaction-logs') && <button onClick={() => this.open('transaction-logs')}>거래 로그</button>}
              {this.can('instances') && <button onClick={() => this.open('instances')}>인스턴스</button>}
              {this.can('protection') && <button onClick={() => this.open('protection')}>자동 통제 현황</button>}
            </div>
          </div>
        </section>
        {s.popup && (
          <ReadDialog
            title={title}
            onClose={this.close}
            footer={
              s.popup === 'selection' ? (
                <button
                  className="primary"
                  onClick={() => {
                    const selected = [...s.draft].sort();
                    this.close();
                    this.selectChart({selected, group: 0});
                  }}
                >
                  적용
                </button>
              ) : s.popup !== 'protection' ? (
                <>
                  {s.popup === 'status' && s.detail && this.can('adapters') && (
                    // 장애 설정을 고른 상태면 그 Adapter 상세로 바로 간다(전체 목록에서 다시 찾지 않는다, UI-14).
                    <button
                      className="primary"
                      onClick={() => {
                        const id = statusAdapterId(s.detail![0]);
                        this.close();
                        this.props.route('adapters', undefined, id);
                      }}
                    >
                      {statusAdapterId(s.detail[0])} 상세로 이동
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const id = s.popup === 'status' ? 'adapters' : s.popup!;
                      this.close();
                      this.props.route(id);
                    }}
                  >
                    전체 업무 화면으로 이동
                  </button>
                </>
              ) : undefined
            }
          >
            {s.popup === 'selection' ? (
              <div className="mon-picker">
                <input
                  aria-label="Adapter 검색"
                  value={s.query}
                  onChange={e => this.setState({query: e.target.value})}
                />
                <div>
                  <button onClick={() => this.setState({draft: s.targets.map(r => r[0])})}>전체 선택</button>
                  <button onClick={() => this.setState({draft: []})}>전체 해제</button>
                  <span>{s.draft.length}개 선택</span>
                </div>
                <div className="mon-picker-rows">
                  {s.targets
                    .filter(r => (r[0] + ' ' + r[1]).toLowerCase().includes(s.query.toLowerCase()))
                    .map(r => (
                      <label key={r[0]}>
                        <input
                          type="checkbox"
                          checked={s.draft.includes(r[0])}
                          onChange={e =>
                            this.setState({
                              draft: e.target.checked ? [...s.draft, r[0]] : s.draft.filter(x => x !== r[0])
                            })
                          }
                        />
                        {r[0]} · {r[1]}
                      </label>
                    ))}
                </div>
              </div>
            ) : s.popup === 'protection' ? (
              <ProtectionPanel
                environment={this.props.environment}
                read={this.props.port.readProtection ? () => this.props.port.readProtection!() : undefined}
                initialOpen={true}
              />
            ) : s.popup === 'transaction-logs' ? (
              <ScreenPage
                screen={screen('transaction-logs')}
                port={this.props.port}
                route={this.props.route}
                onGuard={() => {}}
                requestLeave={fn => fn()}
              />
            ) : s.detail ? (
              <div>
                <button onClick={() => this.setState({detail: null})}>목록으로</button>
                {s.popup === 'status' && (
                  <p className="hint">
                    {statusAdapterId(s.detail[0])}의 통신 설정별·대상 서버별 상태는 [Adapter 관리] 상세에서 확인합니다. 장애가 이어지면
                    상세의 [통신 설정 운영]에서 Server 설정은 [재구동], Client·Consumer·Producer 등 나머지 설정은 [재접속]을 사유와
                    함께 요청합니다.
                  </p>
                )}
                <dl className="details">
                  {cols.map((c, i) => (
                    <div key={c}>
                      <dt>{c}</dt>
                      <dd>{s.detail?.[i] ?? '미확인'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <RecordsTable
                preferences={this.props.preferences}
                preferenceScreen={s.popup || 'dashboard'}
                auditFor={s.popup && managedAuditScreens.has(s.popup) ? () => undefined : undefined}
                columns={cols}
                rows={s.popup === 'status' ? rows : s.popupRows}
                busy={s.popupBusy}
                error={s.popupError}
                onOpen={row => this.setState({detail: row})}
              />
            )}
          </ReadDialog>
        )}
      </div>
    );
  }
}

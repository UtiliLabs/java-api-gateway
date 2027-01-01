import * as React from 'react';
import {DateField} from '../../../shared/ui/forms/DateField';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {paginationItems} from '../../../shared/ui/tables/RecordsTable';
import {chartPageSize, preferenceSizes} from '../../../shared/ui/tables/table-preferences';
import {SearchConditions} from '../../../shared/ui/search/SearchConditions';
import type {SearchField, SearchSlot} from '../../../shared/ui/search/search-conditions';
import {anchorDay, defaultRange, presetOf, presetRange, statPresets, groupLabels, periodLabels, usageProblem, rangeProblem, rate, type StatGroup, type StatisticsPort, type StatOptions, type StatPeriod, type StatRow, type UsageQuery, type UsageResult} from '../model/statistics';
import {n, ms} from '../model/stat-format';
import {StatisticsSummary} from '../components/StatisticsSummary';

interface Props {
  port: StatisticsPort;
  /** 엑셀 다운로드 권한(04 U52). 없으면 [엑셀 다운로드] 버튼이 보이지 않는다(04 U88). */
  canExport: boolean;
  /** 오늘 날짜(YYYY-MM-DD, 표시 시간대). */
  today: string;
  /** [거래 로그 조회]로 이동(조건 전달). */
  openLogs?: (conditions: readonly {label: string; value: string}[]) => void;
}
interface State {
  /** 입력 중인 조건(초안). [조회]·Enter·빠른 기간에서만 적용한다(공통 검색 규칙). */
  draft: UsageQuery;
  /** 추가 조건 칸 초안(공통 선택형 조건). */
  extra: SearchSlot[];
  /** 마지막으로 적용·조회한 조건. 결과 표의 단위·기준 표시는 항상 이 값을 따른다(초안과 결과 불일치 방지). */
  applied: UsageQuery;
  appliedExtra: SearchSlot[];
  options: StatOptions | null;
  result: UsageResult | null;
  busy: boolean;
  error: string;
  notice: string;
  /** 구분별 표의 현재 페이지·페이지당 건수(공통 코드 LIST_PAGE_SIZE 선택지 · 차트 화면 기본값 LIST_PAGE_DEFAULT/CHART, 04 U78). */
  page: number;
  size: number;
  /** 초기화 시 추가 조건 입력을 다시 그리기 위한 토큰. */
  resetToken: number;
}

/**
 * 행을 눌러 거래 로그로 이동할 수 있는 기준. 응답 코드·처리 유형은 거래 로그 조건과 1:1이 아니라 이동하지 않는다
 * (대신 기준을 거래로 바꿔 좁힌다).
 */
const drillable = (g: StatGroup) => g === 'api' || g === 'src' || g === 'tgt' || g === 'node' || g === 'client' || g === 'trigger';
/** 통계 조건 → 거래 로그 조건 이름. Adapter(역할 무관)는 거래 로그에 같은 조건이 없어 넘기지 않고 안내한다. */
const logLabels: Readonly<Record<string, string>> = {api: '거래 코드', src: 'SRC 통신 설정', tgt: 'TGT 통신 설정', client: 'Client ID', node: '인스턴스 ID', trigger: '실행 계기'};
/** 통계 기간(시·일·월·연) → 거래 로그 기간 'yyyy-MM-ddTHH:mm:ss~yyyy-MM-ddTHH:mm:ss'(종료 제외). 24시간을 넘으면 거래 로그가 원래 기간을 보이고 24시간 구간을 고르게 한다. */
function logPeriod(q: UsageQuery): string {
  const lastDay = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
  };
  const from = q.period === 'year' ? `${q.from}-01-01` : q.period === 'month' ? `${q.from}-01` : q.from;
  const to = q.period === 'year' ? `${q.to}-12-31` : q.period === 'month' ? lastDay(q.to) : q.to;
  // 거래 로그 구간은 시작 포함·종료 제외다. 마지막 날 전체를 넣도록 종료는 다음 날 00:00:00이다(23:59:59.5 같은 기록도 빠지지 않게).
  const next = new Date(Date.parse(`${to}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return `${from}T00:00:00~${next}T00:00:00`;
}
/** 통신 설정 차원(src·tgt): 서버는 내부 키로 세고, 화면 행·선택지는 'Adapter ID · 설정명'으로 보인다(조회 때 키로 바꾼다). */
const channelGroup = (g: string) => g === 'src' || g === 'tgt';
/** 추가 조건 키 → 조회 조건 필드. 선택지는 `ID · 이름`이며 서버에는 ID만 보낸다. */
type FilterKey = 'api' | 'src' | 'client' | 'tgt' | 'adapter' | 'node' | 'trigger' | 'result';
const filterLabels: Readonly<Record<FilterKey, string>> = {
  api: '거래',
  src: 'SRC 통신 설정',
  client: 'Client',
  tgt: 'TGT 통신 설정',
  adapter: 'Adapter',
  node: '인스턴스',
  trigger: '실행 계기',
  result: '처리 결과'
};
const idOf = (v: string) => v.split(' · ')[0].trim();
/** [이것만 보기]가 가능한 기준과 좁힌 뒤 보여 줄 기준. */
type NarrowGroup = 'api' | 'src' | 'client' | 'tgt' | 'adapter' | 'node' | 'trigger';
const narrowable = (g: StatGroup): g is NarrowGroup => g !== 'outcome' && g !== 'code';
const nextGroup: Readonly<Record<NarrowGroup, StatGroup>> = {api: 'src', src: 'api', client: 'api', tgt: 'api', adapter: 'api', node: 'api', trigger: 'api'};

export class StatisticsPage extends React.Component<Props, State> {
  private alive = true;
  /** 공통 목록과 같은 페이지 이동(머리 영역·버튼 모양 동일). 서버가 상위 100행까지만 주므로 화면에서 나눈다. */
  private pager(total: number) {
    const size = this.state.size,
      pages = Math.ceil(total / size),
      page = Math.min(this.state.page, pages),
      go = (p: number) => this.setState({page: p});
    return (
      <nav className="pagination" aria-label="페이지 이동">
        <span className="page-range">
          {(page - 1) * size + 1}–{Math.min(page * size, total)} / {total}건
        </span>
        <div className="page-numbers">
          <button aria-label="처음" title="처음" disabled={page === 1} onClick={() => go(1)}>«</button>
          <button aria-label="이전" title="이전" disabled={page === 1} onClick={() => go(page - 1)}>‹</button>
          {paginationItems(page, pages).map(p => (
            <button key={p} aria-label={p + ' 페이지'} aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>
              {p}
            </button>
          ))}
          <button aria-label="다음" title="다음" disabled={page === pages} onClick={() => go(page + 1)}>›</button>
          <button aria-label="마지막" title="마지막" disabled={page === pages} onClick={() => go(pages)}>»</button>
        </div>
        <span className="page-count" aria-label="현재 페이지">
          {page} / {pages}
        </span>
      </nav>
    );
  }
  constructor(props: Props) {
    super(props);
    const q = this.initial();
    this.state = {draft: q, extra: [], applied: q, appliedExtra: [], options: null, result: null, busy: false, error: '', notice: '', page: 1, size: chartPageSize, resetToken: 0};
  }
  /** 빠른 기간의 기준일: 오늘 집계가 있으면 오늘, 없으면 어제(서버가 알려 준 최근 집계 일자 기준). */
  private anchor(options = this.state?.options): string {
    return anchorDay(this.props.today, options?.latestDay);
  }
  /** 단위별 빠른 기간 기준일: 시간별은 진행 중인 오늘도 의미가 있으므로 늘 오늘, 나머지는 집계 기준일. */
  private anchorFor(period: StatPeriod): string {
    return period === 'hour' ? this.props.today : this.anchor();
  }
  /** 기본 조건: 일별 최근 14일(기준일까지), 거래별, 추가 조건 없음. */
  private initial(options = this.state?.options): UsageQuery {
    return {period: 'day', ...defaultRange('day', this.anchor(options)), group: 'api', api: '', src: '', client: '', tgt: '', adapter: '', node: '', trigger: '', result: ''};
  }
  componentDidMount() {
    // 선택지와 최근 집계 일자를 먼저 받아 기준일을 정한 뒤 첫 조회를 한다(오늘 집계가 없으면 어제까지).
    void this.props.port.options().then(
      o => {
        if (!this.alive) return;
        const draft = this.initial(o);
        this.setState({options: o, draft, applied: draft});
        void this.load(draft, []);
      },
      () => void this.load(this.state.draft, [])
    );
  }
  componentWillUnmount() {
    this.alive = false;
  }
  /** 추가 조건 칸 정의. 선택지는 현재 등록된 거래·Adapter·Client·인스턴스(서버 제공). */
  private fields(): SearchField[] {
    const o = this.state.options;
    const opts = (list: readonly (readonly [string, string])[] = []) => list.map(([id, name]) => `${id} · ${name}`);
    // 통신 설정 선택지는 내부 키를 보이지 않고 'Adapter ID · 설정명'만 보인다(조회 때 키로 바꾼다).
    const refs = (list: readonly (readonly [string, string])[] = []) => list.map(([, ref]) => ref);
    return [
      {key: 'api', label: filterLabels.api, kind: 'select', options: opts(o?.apis)},
      {key: 'src', label: filterLabels.src, kind: 'select', options: refs(o?.srcs)},
      {key: 'client', label: filterLabels.client, kind: 'select', options: opts(o?.clients)},
      {key: 'tgt', label: filterLabels.tgt, kind: 'select', options: refs(o?.tgts)},
      {key: 'adapter', label: filterLabels.adapter, kind: 'select', options: opts(o?.adapters)},
      {key: 'node', label: filterLabels.node, kind: 'select', options: opts(o?.nodes)},
      // 실행 방식별 조회(04 U89). 값은 공통 코드 TRIGGER_TYPE.
      {key: 'trigger', label: filterLabels.trigger, kind: 'select', codeGroup: 'TRIGGER_TYPE'},
      {key: 'result', label: filterLabels.result, kind: 'select', codeGroup: 'OUTCOME'}
    ];
  }
  /** 기본 조건 + 추가 조건 칸을 하나의 조회 조건으로 합친다(빈 칸은 전체). */
  private compose(base: UsageQuery, extra: readonly SearchSlot[]): UsageQuery {
    const q: UsageQuery = {...base, api: '', src: '', client: '', tgt: '', adapter: '', node: '', trigger: '', result: ''};
    const o = this.state.options;
    for (const slot of extra) {
      const v = typeof slot.value === 'string' ? slot.value : '';
      if (!v) continue;
      if (slot.field === 'result') q.result = v as UsageQuery['result'];
      else if (slot.field === 'trigger') q.trigger = v;
      else if (channelGroup(slot.field)) q[slot.field as 'src' | 'tgt'] = (slot.field === 'src' ? o?.srcs : o?.tgts)?.find(x => x[1] === v)?.[0] || '';
      else if (slot.field in filterLabels) q[slot.field as Exclude<FilterKey, 'result'>] = idOf(v);
    }
    return q;
  }
  private load = async (draft: UsageQuery, extra: SearchSlot[]) => {
    const q = this.compose(draft, extra);
    const problem = usageProblem(q, this.props.today);
    if (problem) return this.setState({error: problem});
    this.setState({busy: true, error: '', notice: ''});
    try {
      const result = await this.props.port.usage(q);
      // 조회가 성공해야 적용 조건이 바뀐다. 실패하면 이전 결과와 조건을 그대로 유지한다.
      if (this.alive) this.setState({result, applied: q, appliedExtra: extra, busy: false, page: 1});
    } catch (e) {
      if (this.alive) this.setState({busy: false, error: e instanceof Error ? e.message : '통계를 불러오지 못했습니다.'});
    }
  };
  /** 서버가 같은 조건으로 다시 집계해 만든 파일을 받는다(화면 표 값을 보내지 않는다). 적용된 조건 기준. */
  private exportUsage = async () => {
    const port = this.props.port;
    if (!port.exportUsage) return;
    this.setState({busy: true, error: '', notice: ''});
    try {
      const done = await port.exportUsage(this.state.applied);
      if (this.alive) this.setState({busy: false, notice: `${done.fileName} 내려받기 완료 (${n(done.count)}행).`});
    } catch (e) {
      if (this.alive) this.setState({busy: false, error: e instanceof Error ? e.message : '엑셀 파일을 만들지 못했습니다.'});
    }
  };
  private change = (patch: Partial<UsageQuery>) => this.setState(s => ({draft: {...s.draft, ...patch}, error: ''}));
  /** 단위를 바꾸면 기간 형식이 달라지므로 그 단위의 기본 기간으로 바꾼다(조회는 [조회]에서). */
  private unit = (p: StatPeriod) => this.change({period: p, ...defaultRange(p, this.anchorFor(p))});
  /** 빠른 기간: 기간만 바꾸고 나머지 조건은 유지한 채 바로 조회한다(거래 로그 빠른 기간 선택과 같다). */
  private preset = (key: string) => {
    const draft = {...this.state.draft, ...presetRange(this.state.draft.period, key, this.anchorFor(this.state.draft.period))};
    this.setState({draft});
    void this.load(draft, this.state.extra);
  };
  /** 모든 조건을 기본으로 되돌리고 즉시 조회한다. */
  private reset = () => {
    const draft = this.initial();
    this.setState(s => ({draft, extra: [], error: '', resetToken: s.resetToken + 1}));
    void this.load(draft, []);
  };
  private rangeInput = (label: string, key: 'from' | 'to') => {
    const p = this.state.draft.period;
    const invalid = !!rangeProblem(p, this.state.draft.from, this.state.draft.to);
    if (p === 'year') {
      // 연도는 숫자 입력칸(스피너가 값을 가림) 대신 선택 목록으로 고른다: 올해부터 조회 상한(10년)까지.
      const thisYear = Number(this.props.today.slice(0, 4));
      const years = Array.from({length: 10}, (_, i) => String(thisYear - i));
      return (
        <select className="search-value stat-year" aria-label={label} value={this.state.draft[key]} aria-invalid={invalid} onChange={e => this.change({[key]: e.target.value} as Partial<UsageQuery>)}>
          {years.map(y => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
      );
    }
    return (
      <DateField
        className="search-value"
        kind={p === 'day' || p === 'hour' ? 'date' : 'month'}
        label={label}
        value={this.state.draft[key]}
        invalid={invalid}
        onChange={v => this.change({[key]: v} as Partial<UsageQuery>)}
      />
    );
  };
  private drill = (row: StatRow) => {
    const g = this.state.applied.group;
    if (!this.props.openLogs || !drillable(g)) return;
    // 같은 거래 코드·조건·기간을 넘긴다(거래 이름은 같을 수 있어 코드로 구분). 값은 모두 ID다(통신 설정 ID·Client ID 등).
    const a = this.state.applied;
    const conds: {label: string; value: string}[] = [{label: '기간', value: logPeriod(a)}];
    for (const k of ['api', 'src', 'tgt', 'client', 'node', 'trigger'] as const) {
      const v = k === g ? row.key : a[k];
      if (v) conds.push({label: logLabels[k], value: v});
    }
    if (a.result) conds.push({label: '처리 결과', value: a.result});
    // Adapter 조건도 그대로 넘긴다. 거래 로그에서 검색할 수 없는 조건이면 도착 화면이 '적용하지 않은 조건'으로 알려 결과 차이를 설명한다(의견서 UI-09).
    if (a.adapter) conds.push({label: 'Adapter', value: a.adapter});
    this.props.openLogs(conds);
  };
  /** 통신 설정 ID → 서버가 준 선택지의 참조('Adapter ID · 설정명'). 없으면 ID 그대로. */
  private channelRefOf = (g: string, id: string) => {
    const o = this.state.options;
    return (g === 'src' ? o?.srcs : o?.tgts)?.find(x => x[0] === id)?.[1] || id;
  };
  /**
   * [이것만 보기]: 이 행(대상 하나)으로 조건을 좁히고 다음에 궁금한 기준으로 바꿔 바로 조회한다.
   * TGT·SRC·Client·인스턴스 → 거래별(무슨 거래가 오갔나), 거래 → SRC별(어디서 호출했나).
   * 같은 조건이 이미 있으면 값만 바꾼다. 결과는 검색 패널 조건과 같아 [초기화]로 되돌린다.
   */
  private narrow = (row: StatRow) => {
    const g = this.state.applied.group;
    if (!narrowable(g)) return;
    const options = this.fields().find(f => f.key === g)?.options || [];
    const value = channelGroup(g) ? this.channelRefOf(g, row.key) : options.find(o => idOf(o) === row.key) || `${row.key} · ${row.name}`;
    const extra = [...this.state.appliedExtra.filter(x => x.field !== g), {field: g, value}];
    const draft = {...this.state.applied, group: nextGroup[g]};
    this.setState(s => ({draft, extra, resetToken: s.resetToken + 1}));
    void this.load(draft, extra);
  };
  render() {
    const {draft: d, applied: q, options, result, busy, error, notice} = this.state;
    // 기간·입력 오류는 입력 즉시 보이고 [조회]를 막는다. 서버도 같은 규칙으로 다시 거절한다(04 U56).
    const problem = usageProblem(this.compose(d, this.state.extra), this.props.today);
    const exportDenied = this.props.port.exportUsage ? '' : '엑셀 서버에 연결되지 않아 사용할 수 없습니다.';
    const size = this.state.size;
    return (
      <div className="stat-page">
        <section className="panel history-search" aria-label="통계 검색 조건">
          {/* 다른 목록과 같이 검색 칸만 둔다. 시간대·단위별 기간 상한 안내는 화면 도움말에 있다(04 U95). */}
          <form
            role="search"
            aria-label="검색 조건"
            onSubmit={e => {
              e.preventDefault();
              if (!problem) void this.load(this.state.draft, this.state.extra);
            }}
          >
            <div className="history-fields">
              {/* 집계 단위는 기간 입력 형식을 정하므로 기간 칸의 조건명 자리에 둔다(공통 [조건명][값] 형식). */}
              <div className="search-slot is-range is-fixed">
                <select className="search-field" aria-label="집계 단위" value={d.period} onChange={e => this.unit(e.target.value as StatPeriod)}>
                  {(Object.keys(periodLabels) as StatPeriod[]).map(p => (
                    <option key={p} value={p}>
                      {periodLabels[p]}
                    </option>
                  ))}
                </select>
                <span className="search-range">
                  {this.rangeInput('시작', 'from')}
                  <span aria-hidden="true">~</span>
                  {this.rangeInput('끝', 'to')}
                </span>
                <select
                  className="search-preset"
                  aria-label="빠른 기간 선택"
                  title={
                    d.period === 'hour'
                      ? '고르면 그 날짜의 시간별 추이를 바로 조회합니다(시간별은 최근 35일 안, 최대 7일).'
                      : `고르면 ${this.anchor()}까지의 기간으로 바로 조회합니다(오늘 집계가 아직 없으면 어제까지).`
                  }
                  value={presetOf(d.period, d.from, d.to, this.anchorFor(d.period))}
                  onChange={e => e.target.value && this.preset(e.target.value)}
                >
                  <option value="" disabled>
                    직접 입력
                  </option>
                  {statPresets[d.period].map(p => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="search-slot is-fixed">
                <span className="search-field-label">나눠 볼 기준</span>
                <select className="search-value" aria-label="나눠 볼 기준" value={d.group} onChange={e => this.change({group: e.target.value as StatGroup})}>
                  {(Object.keys(groupLabels) as StatGroup[]).map(g => (
                    <option key={g} value={g}>
                      {groupLabels[g]}
                    </option>
                  ))}
                </select>
              </div>
              {options && (
                <SearchConditions
                  key={this.state.resetToken}
                  embedded
                  fields={this.fields()}
                  applied={this.state.extra}
                  rows={[]}
                  valueAt={() => ''}
                  onDraftChange={extra => this.setState({extra, error: ''})}
                  onApply={() => undefined}
                  onReset={() => undefined}
                />
              )}
            </div>
            <div className="search-actions">
              <button type="button" onClick={this.reset}>
                초기화
              </button>
              <button className="primary" type="submit" disabled={busy || !!problem} title={problem || undefined}>
                조회
              </button>
            </div>
          </form>
          {(error || problem) && <Feedback kind="error">{error || problem} 이전 조회 결과를 유지합니다.</Feedback>}
          {notice && <Feedback kind="success">{notice}</Feedback>}
        </section>

        {result && <StatisticsSummary result={result} q={q} today={this.props.today} />}
        {result && (
          <section className="panel stat-group-panel" aria-label={`${groupLabels[q.group]}별 집계`}>
              <div className="stat-head">
                <h2>{groupLabels[q.group]}별</h2>
              </div>
              <div className="list-meta">
                <span>
                  검색 결과 <b>{result.rows.length}</b>건<span className="muted"> · 집계 기준 {result.collectedUntil}</span>
                </span>
                <div className="table-actions">
                  {this.props.canExport && (
                  <button
                    disabled={busy || !result.rows.length || !!exportDenied}
                    title={exportDenied || (!result.rows.length ? '내려받을 검색 결과가 없습니다.' : '적용된 조건의 집계 표를 서버가 다시 집계해 내려받습니다.')}
                    onClick={() => void this.exportUsage()}
                  >
                    엑셀 다운로드
                  </button>
                  )}
                  <label>
                    페이지당{' '}
                    <select aria-label="페이지당 건수" value={size} onChange={e => this.setState({size: Number(e.target.value), page: 1})}>
                      {preferenceSizes.map(v => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                    건
                  </label>
                </div>
              </div>
              {result.overflow && <Feedback kind="warning">{result.overflow}</Feedback>}
              <div className="table-scroll">
                <table className="detail-table stat-table">
                  <thead>
                    <tr>
                      <th>{groupLabels[q.group]}</th>
                      <th className="col-num">총 거래</th>
                      <th className="col-num">성공</th>
                      <th className="col-num">실패</th>
                      <th className="col-num" title="실패 중 게이트웨이가 TGT 호출 전에 막은 건수">차단·제한</th>
                      <th className="col-num">실패율</th>
                      <th className="col-num">평균</th>
                      <th className="col-num">P95</th>
                      <th className="col-num">최대</th>
                      {narrowable(q.group) && <th className="col-center" title="이 행만 남기고 다른 기준으로 나눠 봅니다">좁혀 보기</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.slice((this.state.page - 1) * size, this.state.page * size).map(r => (
                      <tr key={r.key} className={drillable(q.group) ? 'stat-link' : ''} onClick={() => this.drill(r)} tabIndex={drillable(q.group) ? 0 : -1} onKeyDown={e => e.key === 'Enter' && this.drill(r)}>
                        <td>
                          {/* 식별자와 이름을 한 묶음으로 둬 머리글 시작선과 맞춘다. */}
                          <span>
                            <b>{r.key}</b> <span className="muted">{r.name}</span>
                          </span>
                        </td>
                        <td className="col-num">{n(r.total)}</td>
                        <td className="col-num">{n(r.success)}</td>
                        <td className={'col-num' + (r.fail ? ' stat-fail' : '')}>{n(r.fail)}</td>
                        <td className="col-num">{n(r.blocked)}</td>
                        <td className="col-num">{rate(r.fail, r.total)}%</td>
                        <td className="col-num">{ms(r.avgMs)}</td>
                        <td className="col-num">{ms(r.p95Ms)}</td>
                        <td className="col-num">{ms(r.maxMs)}</td>
                        {narrowable(q.group) && (
                          <td className="col-center">
                            <button
                              type="button"
                              className="stat-narrow"
                              title={`${r.key}만 남기고 ${groupLabels[nextGroup[q.group]]}별로 봅니다.`}
                              onClick={e => {
                                // 행 클릭(거래 로그 이동)과 구분한다.
                                e.stopPropagation();
                                this.narrow(r);
                              }}
                            >
                              이것만 보기
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!result.rows.length && <p className="muted">조건에 맞는 집계가 없습니다.</p>}
              {result.rows.length > size && this.pager(result.rows.length)}
          </section>
        )}
        {busy && !result && <p className="muted">통계를 불러오는 중…</p>}
      </div>
    );
  }
}

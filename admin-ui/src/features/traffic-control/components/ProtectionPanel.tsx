import * as React from 'react';
import {
  ProtectionSnapshot,
  ProtectionObservation,
  protectionLabels,
  validProtectionSnapshot
} from '../model/protection-observation';
interface Props {
  read?: () => Promise<ProtectionSnapshot>;
  environment: string;
  initialOpen?: boolean;
}
interface State {
  open: boolean;
  busy: boolean;
  error: string;
  data: ProtectionSnapshot | null;
  scope: string;
  status: string;
  query: string;
  selected: string | null;
}
const names = {
  NORMAL: '정상 처리',
  WARN: '주의',
  LIMIT: '처리량 제한',
  OPEN: '자동 차단',
  RECOVERING: '복구 중',
  UNKNOWN: '상태 미확인'
};
export class ProtectionPanel extends React.Component<Props, State> {
  state: State = {
    open: !!this.props.initialOpen,
    busy: false,
    error: '',
    data: null,
    scope: 'ALL',
    status: 'ALL',
    query: '',
    selected: null
  };
  private ticket = 0;
  private alive = false;
  componentDidMount() {
    this.alive = true;
    if (this.state.open) void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    this.ticket++;
  }
  componentDidUpdate(prev: Props) {
    if (prev.environment !== this.props.environment) {
      this.ticket++;
      this.setState({data: null, selected: null, error: '', busy: false}, () => {
        if (this.state.open) void this.load();
      });
    }
  }
  private load = async () => {
    const t = ++this.ticket;
    this.setState({busy: true, error: '', data: null, selected: null});
    try {
      if (!this.props.read) throw Error('UNAVAILABLE');
      const data = await this.props.read();
      if (!validProtectionSnapshot(data, this.props.environment)) throw Error('INVALID_OBSERVATION');
      if (this.alive && t === this.ticket) this.setState({busy: false, data});
    } catch {
      if (this.alive && t === this.ticket)
        this.setState({busy: false, error: '자동 통제 정보를 조회할 수 없습니다. 다시 조회하세요.'});
    }
  };
  private toggle = () => {
    if (this.state.open) {
      this.ticket++;
      this.setState({open: false, busy: false, data: null, selected: null});
    } else this.setState({open: true}, () => void this.load());
  };
  private display = (r: ProtectionObservation) => (r.fresh ? r.state : 'UNKNOWN');
  private date = (v: string | null) => {
    if (!v) return '미확인';
    const d = new Date(v);
    return Number.isFinite(d.getTime())
      ? d.toLocaleString('ko-KR', {hour12: false, timeZone: 'UTC'}) + ' UTC'
      : '미확인';
  };
  private duration = (r: ProtectionObservation) => {
    if (!r.fresh || !r.since || !r.observedAt) return '미확인';
    const n = Date.parse(r.observedAt) - Date.parse(r.since);
    if (!Number.isFinite(n) || n < 0) return '미확인';
    const secs = Math.floor(n / 1000);
    return `${Math.floor(secs / 60)}분 ${secs % 60}초`;
  };
  render() {
    const s = this.state;
    const list = (s.data?.records || []).filter(
      r =>
        (s.scope === 'ALL' || r.scope === s.scope) &&
        (s.status === 'ALL' || this.display(r) === s.status) &&
        (!s.query.trim() ||
          [r.id, r.target, ...(r.fresh ? [r.reason, ...r.affectedApis] : [])]
            .join(' ')
            .toLowerCase()
            .includes(s.query.trim().toLowerCase()))
    );
    const selected = list.find(r => r.id === s.selected);
    return (
      <section className="panel protection-panel" aria-label="자동 통제 현황">
        <div className="section-head protection-head">
          <div>
            <h3>자동 통제 현황</h3>
            <p>조회 시점의 업무별 보호 상태와 차단 원인 · 복구 정보</p>
          </div>
          <div className="protection-actions">
            {s.open && (
              <button disabled={s.busy} onClick={() => void this.load()}>
                새로 조회
              </button>
            )}
            <button aria-expanded={s.open} onClick={this.toggle}>
              {s.open ? '접기' : '통제 현황 보기'}
            </button>
          </div>
        </div>
        {s.open && (
          <div className="protection-content">
            {s.busy && <p role="status">통제 정보를 조회하고 있습니다.</p>}
            {s.error && (
              <p role="alert" className="protection-alert">
                {s.error}
              </p>
            )}
            {s.data && (
              <div>
                <p className="protection-meta">
                  환경: {s.data.environment} · 조회 기준 시각: {this.date(s.data.observedAt)}
                  {s.data.partial ? ' · 일부 관측 미확인 또는 조회 범위 제한' : ''}
                </p>
                <div className="protection-filters">
                  <label>
                    통제 범위
                    <select
                      aria-label="통제 범위"
                      value={s.scope}
                      onChange={e => this.setState({scope: e.target.value, selected: null})}
                    >
                      <option value="ALL">전체</option>
                      {Object.entries(protectionLabels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    자동 상태
                    <select
                      aria-label="자동 상태"
                      value={s.status}
                      onChange={e => this.setState({status: e.target.value, selected: null})}
                    >
                      <option value="ALL">전체</option>
                      {Object.entries(names).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    대상 검색
                    <input
                      aria-label="대상 검색"
                      value={s.query}
                      placeholder="대상 ID, API, 원인"
                      onChange={e => this.setState({query: e.target.value, selected: null})}
                    />
                  </label>
                </div>
                <p className="protection-meta">
                  현재 조회 {list.length}건 · 다음 복구 확인은 해제 예정 시각이 아닙니다. 승인된 회복 조건을 충족해야
                  단계적으로 재개하며 수동·보안 차단은 유지합니다.
                </p>
                {!list.length ? (
                  <p role="status">조건에 맞는 통제 정보가 없습니다.</p>
                ) : (
                  <div className="protection-table-wrap">
                    <table className="protection-table">
                      <thead>
                        <tr>
                          <th>범위 / 대상</th>
                          <th>자동 상태</th>
                          <th>별도 통제</th>
                          <th>원인</th>
                          <th>자원 사용</th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map(r => (
                          <tr key={r.id}>
                            <td>
                              <small>{protectionLabels[r.scope]}</small>
                              <button
                                className="protection-link"
                                aria-expanded={selected?.id === r.id}
                                onClick={() => this.setState({selected: selected?.id === r.id ? null : r.id})}
                              >
                                {r.target}
                              </button>
                            </td>
                            <td>
                              <span className={'protection-state ps-' + this.display(r).toLowerCase()}>
                                {names[this.display(r)]}
                              </span>
                            </td>
                            <td>
                              {!r.fresh
                                ? '미확인'
                                : r.manual || r.security
                                  ? [r.manual ? '수동 차단' : '', r.security ? '보안 차단' : '']
                                      .filter(Boolean)
                                      .join(' · ')
                                  : '없음'}
                            </td>
                            <td>{r.fresh ? r.reason : '현재 상태 미확인'}</td>
                            <td>{r.fresh ? r.resource : '미확인'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {selected && (
                  <div className="protection-detail" aria-label="통제 상세">
                    <div className="section-head">
                      <h4>{selected.target} · 통제 상세</h4>
                      <button onClick={() => this.setState({selected: null})}>상세 닫기</button>
                    </div>
                    <dl>
                      <dt>적용 정책 출처</dt>
                      <dd>{selected.fresh ? selected.policyOrigin : '미확인'}</dd>
                      <dt>적용 임계값</dt>
                      <dd>{selected.fresh ? selected.effectiveThreshold : '미확인'}</dd>
                      <dt>발생 시각 / 지속시간</dt>
                      <dd>
                        {selected.fresh ? this.date(selected.since) : '미확인'} / {this.duration(selected)}
                      </dd>
                      <dt>다음 복구 확인 (해제 아님)</dt>
                      <dd>{selected.fresh ? this.date(selected.nextProbe) : '미확인'}</dd>
                      <dt>영향받는 API</dt>
                      <dd>
                        {!selected.fresh || selected.affectedCount === null ? '미확인' : `${selected.affectedCount}개`}
                        {selected.fresh && selected.affectedApis.length ? ' · ' + selected.affectedApis.join(', ') : ''}
                      </dd>
                    </dl>
                    <h4>통제·복구 이력</h4>
                    {!selected.fresh && <p className="protection-meta">현재 상태와 별개인 이전 기록입니다.</p>}
                    {selected.history.length ? (
                      <ul>
                        {selected.history.map((h, i) => (
                          <li key={i}>
                            {this.date(h.at)} · {h.description}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>조회된 이력이 없습니다.</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    );
  }
}

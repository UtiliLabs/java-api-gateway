import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {
  ProtectionSnapshot,
  ProtectionObservation,
  protectionLabels,
  validProtectionSnapshot
} from '../model/protection-observation';
interface Props {
  /** 조회 포트. 연결되지 않았으면 오류로 알린다. */
  read?: () => Promise<ProtectionSnapshot>;
  environment: string;
}
interface State {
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
/**
 * 자동 통제 현황(읽기 전용, C261). 팝업 본문으로만 쓰며 열릴 때 한 번 조회한다.
 * 오래됐거나 확인되지 않은 관측은 정상으로 보이지 않고 '상태 미확인'으로 표시한다.
 * 통제를 바꾸는 버튼은 두지 않는다(변경은 호출량·부하 관리, 거래 차단 관리에서 한다).
 */
export class ProtectionPanel extends React.Component<Props, State> {
  state: State = {busy: false, error: '', data: null, scope: 'ALL', status: 'ALL', query: '', selected: null};
  /** 늦게 온 이전 조회 결과가 최신 결과를 덮지 않게 하는 순번. */
  private ticket = 0;
  private alive = false;
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    this.ticket++;
  }
  componentDidUpdate(prev: Props) {
    if (prev.environment !== this.props.environment) void this.load();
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
  private display = (r: ProtectionObservation) => (r.fresh ? r.state : 'UNKNOWN');
  private date = (v: string | null) => (v ? formatTimestamp(v) : '미확인');
  private duration = (r: ProtectionObservation) => {
    if (!r.fresh || !r.since || !r.observedAt) return '미확인';
    const n = Date.parse(r.observedAt) - Date.parse(r.since);
    if (!Number.isFinite(n) || n < 0) return '미확인';
    const secs = Math.floor(n / 1000);
    return `${Math.floor(secs / 60)}분 ${secs % 60}초`;
  };
  /** 자동 통제와 별개로 걸린 차단. 자동 상태가 정상이어도 이 차단은 유지된다. */
  private separate = (r: ProtectionObservation) =>
    !r.fresh ? '미확인' : [r.manual ? '수동 차단' : '', r.security ? '보안 차단' : ''].filter(Boolean).join(' · ') || '없음';
  private detail(r: ProtectionObservation) {
    const known = (v: string) => (r.fresh ? v : '미확인');
    return (
      <div className="protection-detail" aria-label="통제 상세">
        <div className="protection-bar">
          <h3>{r.target}</h3>
          <button onClick={() => this.setState({selected: null})}>목록으로</button>
        </div>
        <DetailFields
          fields={[
            ['통제 범위', protectionLabels[r.scope]],
            ['자동 상태', {status: names[this.display(r)]}],
            ['원인', known(r.reason)],
            ['별도 차단', this.separate(r)],
            ['자원 사용', known(r.resource)],
            ['적용 임계값', known(r.effectiveThreshold)],
            ['적용 정책 출처', known(r.policyOrigin)],
            ['발생 시각', known(this.date(r.since))],
            ['지속시간', this.duration(r)],
            ['다음 복구 확인', known(this.date(r.nextProbe))],
            [
              '영향받는 거래',
              // 팝업 안에서는 다른 화면으로 이동하지 않으므로 링크가 아닌 글자로 보인다.
              <span key="apis">
                {!r.fresh || r.affectedCount === null
                  ? '미확인'
                  : [`${r.affectedCount}개`, r.affectedApis.join(', ')].filter(Boolean).join(' · ')}
              </span>
            ]
          ]}
        />
        <p className="protection-note">다음 복구 확인은 해제 예정 시각이 아닙니다. 회복 조건을 충족해야 단계적으로 재개합니다.</p>
        <h3>통제·복구 이력</h3>
        {!r.fresh && <p className="protection-note">현재 상태와 별개인 이전 기록입니다.</p>}
        <DetailTable
          label="통제·복구 이력"
          columns={['발생일시', '내용']}
          rows={r.history.map(h => [h.at, h.description])}
          empty="조회된 이력이 없습니다."
        />
      </div>
    );
  }
  render() {
    const s = this.state;
    const word = s.query.trim().toLowerCase();
    const list = (s.data?.records || []).filter(
      r =>
        (s.scope === 'ALL' || r.scope === s.scope) &&
        (s.status === 'ALL' || this.display(r) === s.status) &&
        (!word ||
          [r.id, r.target, ...(r.fresh ? [r.reason, ...r.affectedApis] : [])].join(' ').toLowerCase().includes(word))
    );
    const selected = list.find(r => r.id === s.selected);
    if (selected) return this.detail(selected);
    return (
      <div className="protection-view">
        <div className="protection-bar">
          <div className="protection-filters">
            <label>
              통제 범위
              <select aria-label="통제 범위" value={s.scope} onChange={e => this.setState({scope: e.target.value})}>
                <option value="ALL">전체</option>
                <CodeOptions group="PROTECT_SCOPE" />
              </select>
            </label>
            <label>
              자동 상태
              <select aria-label="자동 상태" value={s.status} onChange={e => this.setState({status: e.target.value})}>
                <option value="ALL">전체</option>
                <CodeOptions group="PROTECT_STATE" />
              </select>
            </label>
            <label>
              대상 검색
              <input
                aria-label="대상 검색"
                value={s.query}
                placeholder="대상 ID, 거래, 원인"
                onChange={e => this.setState({query: e.target.value})}
              />
            </label>
          </div>
          <button disabled={s.busy} title={s.busy ? '조회하고 있습니다.' : undefined} onClick={() => void this.load()}>
            새로 조회
          </button>
        </div>
        {s.busy && <p role="status">통제 정보를 조회하고 있습니다.</p>}
        {s.error && (
          <p role="alert" className="error">
            {s.error}
          </p>
        )}
        {s.data && (
          <>
            <p className="protection-note">
              조회 결과 <b>{list.length}</b>건 · 기준 시각 {this.date(s.data.observedAt)}
              {s.data.partial ? ' · 일부 대상은 상태를 확인하지 못했습니다' : ''}
            </p>
            <DetailTable
              label="자동 통제 현황"
              columns={['통제 범위', '대상', '자동 상태', '별도 차단', '원인', '자원 사용']}
              rows={list.map(r => [
                protectionLabels[r.scope],
                <button key={r.id} className="text-link" onClick={() => this.setState({selected: r.id})}>
                  {r.target}
                </button>,
                {status: names[this.display(r)]},
                this.separate(r),
                r.fresh ? r.reason : '현재 상태 미확인',
                r.fresh ? r.resource : '미확인'
              ])}
              empty="조건에 맞는 통제 정보가 없습니다."
            />
          </>
        )}
      </div>
    );
  }
}
/** 목록 버튼 줄의 [자동 통제 현황]. 누를 때만 조회하며 팝업으로 보여 목록을 밀어내지 않는다. */
export class ProtectionButton extends React.Component<Props, {open: boolean}> {
  state = {open: false};
  render() {
    return (
      <>
        <button aria-haspopup="dialog" title="자동으로 제한·차단된 대상과 원인을 봅니다." onClick={() => this.setState({open: true})}>
          자동 통제 현황
        </button>
        {this.state.open && (
          <ReadDialog title="자동 통제 현황" onClose={() => this.setState({open: false})}>
            <ProtectionPanel {...this.props} />
          </ReadDialog>
        )}
      </>
    );
  }
}

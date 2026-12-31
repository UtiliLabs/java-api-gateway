import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {ConfirmDialog} from '../src/shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
import {Item, NodeSample, ack} from './design-model';
import {protocolName} from './messaging-model';

type Outcome = 'NOT_SENT' | 'UNKNOWN' | 'CONFIRMED' | 'FAILED';
type Example = {
  id: string;
  outcome: Outcome;
  source: string;
  proof: boolean;
  attempt: number;
  quarantine?: 'NOT_CONFIRMED' | 'CONFIRMED';
  result?: string;
};
const samples = (): Example[] => [
  {id: 'DEMO-001', outcome: 'NOT_SENT', source: '미완료', proof: true, attempt: 1},
  {id: 'DEMO-002', outcome: 'UNKNOWN', source: '미완료', proof: false, attempt: 1},
  {id: 'DEMO-003', outcome: 'CONFIRMED', source: '완료 미확인', proof: true, attempt: 1},
  {id: 'DEMO-004', outcome: 'FAILED', source: '미완료', proof: true, attempt: 1, quarantine: 'NOT_CONFIRMED'},
  {id: 'DEMO-005', outcome: 'FAILED', source: '완료 확인 가정', proof: true, attempt: 1, quarantine: 'CONFIRMED'}
];
interface Props {
  item: Item;
  nodes: NodeSample[];
  observed: boolean;
  environment: string;
  excluded: number;
  qaMode?: boolean;
}
interface State {
  sample: boolean;
  allowed: boolean;
  controlAllowed: boolean;
  readAllowed: boolean;
  safeControl: boolean;
  filter: string;
  selected: string;
  reason: string;
  rows: Example[];
  node: string;
  commands: Record<string, string>;
  message: string;
  dialog: null | {title: string; message: string; label: string; run: () => void; stamp: string};
}
/** UI 검토 전용. 가정 데이터는 실제 권위·복구 증거가 아니며 broker 명령을 호출하지 않는다. */
export class MessagingOperations extends React.Component<Props, State> {
  state: State = {
    sample: this.props.qaMode !== true,
    allowed: true,
    controlAllowed: true,
    readAllowed: true,
    safeControl: false,
    filter: 'ALL',
    selected: '',
    reason: '',
    rows: samples(),
    node: '',
    commands: {},
    message: '',
    dialog: null
  };
  // Snapshot only for the offline QA confirmation, never an authority token.
  private stamp = () =>
    JSON.stringify({
      qa: this.props.qaMode === true,
      item: this.props.item,
      nodes: this.props.nodes,
      observed: this.props.observed,
      environment: this.props.environment,
      excluded: this.props.excluded,
      sample: this.state.sample,
      allowed: this.state.allowed,
      controlAllowed: this.state.controlAllowed,
      readAllowed: this.state.readAllowed,
      safeControl: this.state.safeControl,
      selected: this.state.selected,
      reason: this.state.reason,
      node: this.state.node,
      rows: this.state.rows,
      commands: this.state.commands
    });
  private confirm = (title: string, message: string, label: string, run: () => void) => {
    if (this.props.qaMode === true) this.setState({dialog: {title, message, label, run, stamp: this.stamp()}});
  };
  private execute = () => {
    const d = this.state.dialog;
    if (!d) return;
    const valid = this.props.qaMode === true && d.stamp === this.stamp();
    this.setState({dialog: null}, () => {
      if (valid) d.run();
      else this.setState({message: '상태가 변경되었습니다. 다시 확인하세요.'});
    });
  };
  private change = (id: string, patch: Partial<Example>, message: string) =>
    this.setState(s => ({rows: s.rows.map(r => (r.id === id ? {...r, ...patch} : r)), message, reason: ''}));
  render() {
    const {item, nodes, observed, environment, excluded} = this.props,
      s = this.state,
      src = item.route === 'adapters',
      kafka = item.adapter?.protocol === 'KAFKA',
      n = nodes.find(x => x.id === s.node),
      ready = !!n && observed && n.state === '정상' && item.acks[n.id] === ack(n, item.rev),
      cmdKey = n ? `${n.id}:${n.boot}:${item.rev}` : '',
      command = s.commands[cmdKey] || '미확인',
      row = s.rows.find(x => x.id === s.selected),
      rows = s.sample && s.readAllowed ? s.rows.filter(r => s.filter === 'ALL' || r.outcome === s.filter) : [],
      base =
        this.props.qaMode === true &&
        s.sample &&
        item.enabled &&
        ready &&
        !excluded &&
        !item.candidate &&
        !!s.reason.trim(),
      canOperate = base && s.allowed && s.readAllowed,
      canControl = base && s.controlAllowed && s.safeControl,
      canRecover = canOperate && !!row && row.proof && !row.result;
    if (this.props.qaMode !== true)
      return (
        <section className="rv-panel msg-ops">
          <header className="rv-panel-head">
            <div>
              <h3>메시징 운영 및 실패 메시지</h3>
              <p>
                {item.id} · {protocolName(item.adapter?.protocol)} · {environment} · 적용 변경 버전 {item.rev}
              </p>
            </div>
            <span className="rv-status pending">서비스 미연결</span>
          </header>
          <div className="rv-grid three">
            {[
              src ? 'Consumer' : 'Producer',
              src ? (kafka ? 'Consumer Lag' : 'Queue Depth') : '송신 확인 대기',
              '확인 / 미확정'
            ].map(t => (
              <div className="rv-metric" key={t}>
                <span>{t}</span>
                <strong>미관측</strong>
              </div>
            ))}
          </div>
          <Feedback kind="warning">
            운영 서비스에 연결되지 않아 조회 및 실행할 수 없습니다. 미관측은 장애 없음 또는 0건을 의미하지 않습니다.
          </Feedback>
          <div className="rv-edit">
            <h3>실패·미확정 메시지 조회</h3>
            <div className="rv-toolbar">
              <label>
                결과 상태
                <select
                  aria-label="메시지 결과 상태"
                  value={s.filter}
                  onChange={e => this.setState({filter: e.target.value})}
                >
                  <option value="ALL">전체</option>
                  <CodeOptions group="MESSAGE_RESULT" />
                </select>
              </label>
              <div className="search-actions">
                <button disabled title="운영 서비스에 연결되지 않아 조회할 수 없습니다.">
                  조회
                </button>
              </div>
            </div>
            <div className="table-scroll">
              <table className="rv-table">
                <thead>
                  <tr>
                    <th>거래 UID</th>
                    <th>대상 송신 결과</th>
                    <th>원천 완료</th>
                    <th>시도</th>
                    <th>격리 결과</th>
                    <th>조치 상태</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={6}>조회할 수 없습니다.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="rv-actions">
              {[
                '결과 확인 요청',
                '재처리',
                ...(src ? ['원천 완료 복구'] : []),
                '신규 ' + (src ? '소비' : '송신') + ' 중지',
                'Drain 확인',
                '재시작',
                '재개'
              ].map(t => (
                <button key={t} disabled>
                  {t}
                </button>
              ))}
            </div>
          </div>
        </section>
      );
    return (
      <section className="rv-panel msg-ops">
        <header className="rv-panel-head">
          <div>
            <h3>메시징 운영 및 실패 메시지</h3>
            <p>
              {item.id} · {protocolName(item.adapter?.protocol)} · {environment} · 적용 변경 버전 {item.rev}
            </p>
          </div>
          <span className="rv-status pending">실제 Broker 미연결</span>
        </header>
        <div className="rv-grid three">
          {[
            src ? 'Consumer' : 'Producer',
            src ? (kafka ? 'Consumer Lag' : 'Queue Depth') : '송신 확인 대기',
            '확인 / 미확정'
          ].map(t => (
            <div className="rv-metric" key={t}>
              <span>{t}</span>
              <strong>미관측</strong>
            </div>
          ))}
        </div>
        {this.props.qaMode === true && (
        <div className="rv-toolbar">
          <label className="rv-check">
            <input
              type="checkbox"
              checked={s.sample}
              onChange={e =>
                this.setState({
                  sample: e.target.checked,
                  selected: '',
                  reason: '',
                  message: '',
                  rows: samples(),
                  commands: {},
                  node: '',
                  safeControl: false
                })
              }
            />
            검토용 가정 데이터 표시
          </label>
          <label className="rv-check">
            <input
              type="checkbox"
              checked={s.allowed}
              onChange={e => this.setState({allowed: e.target.checked, message: ''})}
            />
            검토용 재처리 권한 있음
          </label>
          <label className="rv-check">
            <input
              type="checkbox"
              checked={s.controlAllowed}
              onChange={e => this.setState({controlAllowed: e.target.checked})}
            />
            검토용 제어 권한 있음
          </label>
          <label className="rv-check">
            <input
              type="checkbox"
              checked={s.readAllowed}
              onChange={e => this.setState({readAllowed: e.target.checked, selected: '', reason: '', message: ''})}
            />
            검토용 실패 조회 권한 있음
          </label>
        </div>
        )}
        <div className="rv-grid two">
          <label>
            메시징 제어 노드
            <select
              aria-label="메시징 제어 노드"
              value={s.node}
              onChange={e => this.setState({node: e.target.value, reason: '', message: '', safeControl: false})}
            >
              <option value="">선택</option>
              {nodes.map(x => (
                <option key={x.id}>{x.id}</option>
              ))}
            </select>
          </label>
          <label>
            메시징 작업 사유
            <input
              aria-label="메시징 작업 사유"
              value={s.reason}
              onChange={e => this.setState({reason: e.target.value})}
            />
          </label>
        </div>
        <div className="rv-alert">
          {!ready
            ? '최신 적용 및 정상 노드 확인 필요'
            : excluded
              ? '제외 노드 종료 증거 미확인'
              : item.candidate
                ? '미적용 후보 확인 필요'
                : !item.enabled
                  ? '사용 중지 상태'
                  : !s.allowed
                    ? '권한 없음'
                    : !s.sample
                      ? '실제 상태 미관측 · 실행 차단'
                      : '가정 실행 · 다른 노드 및 업무 영향 확인 필요'}
        </div>
        {/* 제어 권한이 없으면 제어 확인·버튼이 보이지 않는다(04 U88). */}
        {s.controlAllowed && (
        <>
        <div className="rv-toolbar">
          <label className="rv-check">
            <input
              type="checkbox"
              checked={s.safeControl}
              disabled={!s.sample || !ready}
              onChange={e => this.setState({safeControl: e.target.checked})}
            />
            잔존 용량·공유 자원·종료 증거 확인 가정
          </label>
        </div>
        <div className="rv-actions">
          <span className="rv-status pending">{command}</span>
          {['신규 ' + (src ? '소비' : '송신') + ' 중지', 'Drain 확인', '재시작 검토', '재개 검토'].map((label, j) => (
            <button
              key={label}
              disabled={
                !canControl ||
                (j === 0
                  ? command !== '미확인' && command !== '재개 검토 완료'
                  : j === 1
                    ? command !== '신규 유입 중지 검토'
                    : j === 2
                      ? command !== 'Drain 검토 완료'
                      : command !== '재시작 검토 완료')
              }
              onClick={() =>
                this.confirm(
                  label,
                  `${item.id} / ${s.node}(기동 ${n?.boot}회차) · 변경 버전 ${item.rev} · ${s.reason} · 남은 용량·공유 자원·종료 증거를 확인합니다. 결과 불명 점유는 반환하지 않습니다.`,
                  label,
                  () =>
                    this.setState(x => ({
                      commands: {
                        ...x.commands,
                        [cmdKey]: ['신규 유입 중지 검토', 'Drain 검토 완료', '재시작 검토 완료', '재개 검토 완료'][j]
                      },
                      message: '제어 요청 확인 완료',
                      reason: ''
                    }))
                )
              }
            >
              {label}
            </button>
          ))}
        </div>
        </>
        )}
        <div className="rv-edit">
          <h3>실패·미확정 메시지 조회</h3>
          <div className="rv-toolbar">
            <label>
              결과 상태
              <select
                aria-label="메시지 결과 상태"
                value={s.filter}
                onChange={e => this.setState({filter: e.target.value, selected: '', message: ''})}
              >
                <option value="ALL">전체</option>
                <CodeOptions group="MESSAGE_RESULT" />
              </select>
            </label>
            <span className="rv-caption">
              {!s.readAllowed ? '조회 권한 없음' : s.sample ? `${rows.length}건 · 가정 데이터` : '실제 조회 미연결'}
            </span>
          </div>
          <div className="table-scroll">
            <table className="rv-table">
              <thead>
                <tr>
                  <th>거래 UID</th>
                  <th>대상 송신 결과</th>
                  <th>원천 완료</th>
                  <th>시도</th>
                  <th>격리 결과</th>
                  <th>조치 상태</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className={s.selected === r.id ? 'rv-selected' : ''}>
                    <td>
                      <button
                        className="text-link"
                        onClick={() => this.setState({selected: r.id, message: '', reason: ''})}
                      >
                        {r.id}
                      </button>
                    </td>
                    <td>{r.outcome}</td>
                    <td>{r.source}</td>
                    <td>{r.attempt}</td>
                    <td>
                      {r.quarantine === 'CONFIRMED' ? '확인 가정' : r.quarantine === 'NOT_CONFIRMED' ? '미확인' : '—'}
                    </td>
                    <td>{r.result || '검토 대기'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <p className="rv-caption">
              {!s.readAllowed
                ? '실패 조회 권한이 없습니다.'
                : s.sample
                  ? '검색 결과 없음'
                  : '실측 데이터 없음이 아니라 조회 미연결 상태입니다.'}
            </p>
          )}
          {row && s.sample && s.readAllowed && (
            <div className="rv-edit">
              <b>{row.id} 상세 · 원거래 UID 보존</b>
              <dl className="rv-policy-values">
                <dt>대상 결과</dt>
                <dd>{row.outcome}</dd>
                <dt>권위 증거 (가정)</dt>
                <dd>{row.proof ? '확보 가정' : '미확인'}</dd>
                <dt>원천 처리</dt>
                <dd>{row.source}</dd>
                {row.outcome === 'FAILED' && (
                  <div className="rv-fragment">
                    <dt>{kafka ? 'DLT' : 'DLQ'} 참조</dt>
                    <dd>{item.adapter?.channels.find(c => c.messaging?.deadLetter)?.messaging?.deadLetter || '미설정'}</dd>
                    <dt>격리 전송 결과</dt>
                    <dd>{row.quarantine === 'CONFIRMED' ? '확인 가정' : '미확인 · 원천 완료 금지'}</dd>
                  </div>
                )}
                <dt>Payload</dt>
                <dd>미표시 · 별도 민감 조회 권한 필요</dd>
              </dl>
              {row.outcome === 'UNKNOWN' && (
                <Feedback kind="warning">
                  대상 결과 불명: 자동 재송신, 원본 메시지 처리 확정(ACK/commit) 및 점유 반환 금지. 처리 결과 증거 확인 필요.
                </Feedback>
              )}
              {row.outcome === 'FAILED' && (
                <Feedback kind="warning">
                  확정 실패의 격리 처리는 승인된 DLQ/DLT와 확인 증거가 필요합니다. 격리 확인 전 원천 완료 금지. 재처리는
                  별도 권위 선점/승인 필요.
                </Feedback>
              )}
              {row.outcome === 'CONFIRMED' && (
                <Feedback kind="warning">대상 송신 재실행 금지. 원천 완료 확인·복구만 검토합니다.</Feedback>
              )}
              {/* 재처리 권한이 없으면 처리 버튼이 보이지 않는다(04 U88). */}
              {s.allowed && (
              <div className="rv-actions">
                <button
                  disabled={!canOperate || row.outcome !== 'UNKNOWN' || !!row.result}
                  onClick={() =>
                    this.confirm(
                      '결과 확인 요청',
                      `${row.id} · 원거래/대상 증거 조회만 요청하는 가정입니다. 재송신하지 않습니다. ${s.reason}`,
                      '확인 요청',
                      () =>
                        this.change(
                          row.id,
                          {result: '결과 확인 요청 검토'},
                          '결과 확인 요청 검토 완료 · 결과는 여전히 UNKNOWN'
                        )
                    )
                  }
                >
                  결과 확인 요청
                </button>
                <button
                  disabled={!canRecover || row.outcome !== 'NOT_SENT'}
                  onClick={() =>
                    this.confirm(
                      '안전 재처리 검토',
                      `${row.id} · 미송신 및 단독 선점 증거 확보 가정 · 원거래 UID 연결 · 새 시도 · ${s.reason}`,
                      '재처리 검토',
                      () =>
                        this.change(
                          row.id,
                          {result: '재처리 요청 검토'},
                          '재처리 요청 검토 완료 · 실제 송신/attempt 생성 없음'
                        )
                    )
                  }
                >
                  재처리 검토
                </button>
                {row.outcome === 'FAILED' && (
                  <button
                    disabled={!canRecover || !item.adapter?.channels.find(c => c.messaging?.deadLetter)?.messaging?.deadLetter || row.quarantine !== 'CONFIRMED'}
                    onClick={() =>
                      this.confirm(
                        '격리 메시지 재처리 검토',
                        `${row.id} · ${kafka ? 'DLT' : 'DLQ'} 확인 및 보호 payload·권위 선점·승인 조건 확인 가정 · 원거래 UID 연결 · ${s.reason}`,
                        '재처리 요청 검토',
                        () =>
                          this.change(
                            row.id,
                            {result: '격리 재처리 요청 검토'},
                            '격리 재처리 요청 검토 완료 · 실제 소비/송신 없음'
                          )
                      )
                    }
                  >
                    격리 재처리 검토
                  </button>
                )}
                <button
                  disabled={!src || !canRecover || row.outcome !== 'CONFIRMED'}
                  onClick={() =>
                    this.confirm(
                      '원천 완료 복구 검토',
                      `${row.id} · 대상 확인 증거와 현재 ${kafka ? 'partition 소유 epoch' : 'channel epoch'} 확인 가정 · 대상 재송신 금지 · ${s.reason}`,
                      '복구 검토',
                      () =>
                        this.change(
                          row.id,
                          {result: '원천 완료 복구 검토'},
                          '원본 메시지 처리 확정 복구 확인 완료'
                        )
                    )
                  }
                >
                  원천 완료 복구 검토
                </button>
              </div>
              )}
            </div>
          )}
        </div>
        {s.message && <Feedback kind="warning">{s.message}</Feedback>}
        {s.dialog && (
          <ConfirmDialog
            title={s.dialog.title}
            message={s.dialog.message}
            confirmLabel={s.dialog.label}
            onCancel={() => this.setState({dialog: null})}
            onConfirm={this.execute}
          />
        )}
      </section>
    );
  }
}

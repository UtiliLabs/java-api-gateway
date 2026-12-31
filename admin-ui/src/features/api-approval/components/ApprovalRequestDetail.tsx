import * as React from 'react';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {stateTone} from '../../../shared/ui/display-labels';
import {
  ApprovalDecision,
  ApprovalError,
  ApprovalPort,
  ApprovalRequestView,
  approvalErrorText,
  validateDecision
} from '../model/approval-request';

interface Props {
  port: ApprovalPort;
  id: string;
  /** 승인 관리 화면에서만 처리 영역을 표시한다. 거래 신청 내역은 조회 전용. */
  decidable: boolean;
  /** 처리 결과를 목록에 반영하기 위한 콜백(목록 재조회). */
  onDecided?: () => void;
  /** 승인 권한(04 U52). 없으면 승인 처리 영역이 보이지 않는다(04 U88). 서버가 처리 직전에 다시 판정한다. */
  canApprove: boolean;
  /** 로그인 ID. 본인이 신청한 건은 승인·반려할 수 없다(업무 분리). */
  user?: string;
  /** 시스템 관리자 자격(AP01)이면 본인 신청 건도 처리할 수 있다. */
  selfApproval?: boolean;
}
interface State {
  view: ApprovalRequestView | null;
  error: string;
  comment: string;
  pending: ApprovalDecision | null;
  busy: boolean;
  notice: string;
  /** 입력란 아래 표시할 처리 의견 오류. */
  commentError: string;
}
const tone = (v: string) => 'status ' + stateTone(v === '통과' ? '정상' : v === '실패' ? '실패' : v === '주의' ? '주의' : v);

/**
 * 거래 신청 승인 상세. 승인자가 판단에 필요한 정보를 위→아래 순서로 배치한다.
 * ① 신청 요약 ② 호출 경로(SRC → JAG → TGT) ③ 변경 내용(현재/변경 후) ④ 영향 범위 ⑤ 사전 검증 ⑥ 처리 이력 ⑦ 처리.
 * 승인/반려는 확인 대화상자를 거치며 반려 사유는 필수다. 실제 권한·자기 승인 금지·상태 경합은 서버가 판정한다.
 */
export class ApprovalRequestDetail extends React.Component<Props, State> {
  state: State = {view: null, error: '', comment: '', pending: null, busy: false, notice: '', commentError: ''};
  componentDidMount() {
    void this.load();
  }
  private load = async () => {
    try {
      this.setState({view: await this.props.port.read(this.props.id), error: ''});
    } catch (e) {
      this.setState({error: approvalErrorText[e instanceof ApprovalError ? e.code : 'UNAVAILABLE']});
    }
  };
  private commentRef = React.createRef<HTMLTextAreaElement>();
  /**
   * 처리 확인창을 연다. 입력 오류(반려 사유 누락 등)는 확인창 대신 입력란 아래에 표시하고 입력란으로 이동한다.
   * 서버가 결정 시점에 상태·권한·자기 승인을 다시 검증한다.
   */
  private ask = (decision: ApprovalDecision) => {
    const invalid = validateDecision(decision, this.state.comment);
    if (invalid) {
      this.setState({commentError: invalid, pending: null});
      this.commentRef.current?.focus();
      return;
    }
    this.setState({commentError: '', pending: decision});
  };
  private decide = async () => {
    const decision = this.state.pending;
    if (!decision) return;
    this.setState({busy: true});
    try {
      const view = await this.props.port.decide(this.props.id, decision, this.state.comment.trim());
      this.setState({view, pending: null, busy: false, comment: '', notice: `${decision} 처리했습니다.`, error: ''});
      this.props.onDecided?.();
    } catch (e) {
      this.setState({
        pending: null,
        busy: false,
        error: approvalErrorText[e instanceof ApprovalError ? e.code : 'UNAVAILABLE']
      });
    }
  };
  /** 처리 불가 이유: 본인 신청(업무 분리). 권한이 없으면 처리 영역 자체가 없다. */
  private blocked = () =>
    (!this.props.selfApproval && this.props.user && this.state.view?.requesterId === this.props.user ? '본인이 신청한 건은 승인·반려할 수 없습니다. 다른 승인 권한자가 처리합니다.' : '');
  render() {
    const v = this.state.view;
    if (!v) return this.state.error ? <Feedback kind="error">{this.state.error}</Feedback> : <p className="muted">불러오는 중…</p>;
    const failed = v.checks.filter(c => c.level === '실패').length;
    const warned = v.checks.filter(c => c.level === '주의').length;
    const open = v.state === '승인 대기';
    const invalid = this.state.pending ? validateDecision(this.state.pending, this.state.comment) : null;
    return (
      <div className="approval-detail">
        <section className="approval-summary" aria-label="신청 요약">
          <div className="approval-title">
            <span className="status neutral">{v.type}</span>
            <b>
              {v.api.name} <small>{v.api.id}</small>
            </b>
            <span className={'status ' + stateTone(v.state)}>{v.state}</span>
          </div>
          <p className="approval-reason">
            <span>신청 사유</span>
            {v.reason}
          </p>
          <DetailFields
            fields={[
              ['신청 ID', v.id],
              ['신청자', `${v.requester} (${v.requesterId})`],
              ['신청일시', formatTimestamp(v.requestedAt)],
              ['적용 환경', v.environment]
            ]}
          />
        </section>

        <h3>호출 경로</h3>
        <div className="route-flow" aria-label="호출 경로">
          <div className="route-node">
            <small>들어오는 곳 · SRC 통신 설정</small>
            <b>{v.source.id}</b>
            <span>{v.source.name}</span>
            <span className="muted">
              {v.source.protocol} · {v.source.location}
            </span>
          </div>
          <div className="route-arrow" aria-hidden="true">
            →
          </div>
          <div className="route-node route-api">
            <small>JAG 거래</small>
            <b>
              {v.api.method} {v.api.uri}
            </b>
            <span className="muted">인증 · {v.authentication}</span>
          </div>
          <div className="route-arrow" aria-hidden="true">
            →
          </div>
          <div className="route-node">
            <small>보내는 곳 · TGT 통신 설정</small>
            <b>{v.target.id}</b>
            <span>{v.target.name}</span>
            <span className="muted">
              {v.target.protocol} · {v.target.location}
            </span>
            <span className="muted">
              TGT Endpoint {v.target.path} · 제한 시간 {v.target.timeout}
            </span>
          </div>
        </div>

        <h3>
          변경 내용 <small className="muted">{v.changes.length}건</small>
        </h3>
        {v.clients.length > 0 && (
          <p className="muted">
            요청 Client: <b>{v.clients.join(', ')}</b>
            {v.scopes.length > 0 && <> · Scope: <b>{v.scopes.join(', ')}</b></>}
          </p>
        )}
        <div className="table-scroll">
          <table className="change-table">
            <thead>
              <tr>
                <th>항목</th>
                <th>현재</th>
                <th>변경 후</th>
              </tr>
            </thead>
            <tbody>
              {v.changes.map(c => (
                <tr key={c.field} className={c.before !== c.after ? 'changed' : ''}>
                  <td>{c.field}</td>
                  <td>{c.before || '—'}</td>
                  <td>
                    <b>{c.after || '—'}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>영향 범위</h3>
        <DetailFields
          fields={[
            ['사용 중인 Client', `${v.impact.clients}개`],
            ['최근 1일 호출', v.impact.dailyCalls],
            ['같은 TGT를 쓰는 거래', v.impact.relatedApis.length ? v.impact.relatedApis.join(', ') : '없음']
          ]}
        />

        <h3>
          사전 검증{' '}
          <small className="muted">
            {failed ? `실패 ${failed}건` : warned ? `주의 ${warned}건` : '모두 통과'}
          </small>
        </h3>
        <ul className="check-list">
          {v.checks.map(c => (
            <li key={c.name}>
              <span className={tone(c.level)}>{c.level}</span>
              <b>{c.name}</b>
              <span className="muted">{c.detail}</span>
            </li>
          ))}
        </ul>

        <h3>처리 이력</h3>
        <ol className="timeline">
          {v.history.map((h, i) => (
            <li key={i}>
              <time>{formatTimestamp(h.at)}</time>
              <b>{h.action}</b>
              <span>{h.actor}</span>
              {h.comment && <p className="muted">{h.comment}</p>}
            </li>
          ))}
        </ol>

        {this.state.notice && <Feedback kind="success">{this.state.notice}</Feedback>}
        {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.props.decidable && this.props.canApprove && open && (
          <section className="approval-action" aria-label="승인 처리">
            <h3>승인 처리</h3>
            {failed > 0 && <Feedback kind="warning">사전 검증 실패 {failed}건이 있어 승인할 수 없습니다. 반려 후 재신청을 요청하세요.</Feedback>}
            <label>
              처리 의견 <small className="muted">반려 시 필수</small>
              <textarea
                rows={3}
                maxLength={500}
                value={this.state.comment}
                placeholder="승인 조건이나 반려 사유를 입력하세요."
                ref={this.commentRef}
                aria-invalid={!!this.state.commentError}
                aria-describedby={this.state.commentError ? 'approval-comment-error' : undefined}
                onChange={e => this.setState({comment: e.target.value, commentError: ''})}
              />
            </label>
            {this.state.commentError && (
              <p id="approval-comment-error" className="field-error" role="alert">
                {this.state.commentError}
              </p>
            )}
            <div className="actions">
              <button disabled={!!this.blocked()} title={this.blocked() || undefined} onClick={() => this.ask('반려')}>
                반려
              </button>
              <button className="primary" disabled={failed > 0 || !!this.blocked()} title={this.blocked() || undefined} onClick={() => this.ask('승인')}>
                승인
              </button>
            </div>
            {this.blocked() && <p className="fine">{this.blocked()}</p>}
          </section>
        )}
        {this.props.decidable && this.props.canApprove && !open && (
          // 이미 결정된 신청도 같은 자리에 처리 버튼을 비활성으로 두고 이유를 보인다(버튼이 사라지면 권한 문제로 오해함).
          <section className="approval-action" aria-label="승인 처리">
            <h3>승인 처리</h3>
            <div className="actions">
              <button disabled title={`이미 '${v.state}'된 신청입니다. 처리 결과는 처리 이력에서 확인합니다.`}>
                반려
              </button>
              <button className="primary" disabled title={`이미 '${v.state}'된 신청입니다. 처리 결과는 처리 이력에서 확인합니다.`}>
                승인
              </button>
            </div>
            <p className="fine">이미 '{v.state}'된 신청이라 다시 처리할 수 없습니다. 바꾸려면 신청자가 새로 신청합니다.</p>
          </section>
        )}
        {this.state.pending && (
          <ConfirmDialog
            title={`${this.state.pending} 확인`}
            message={
              invalid ||
              `${v.id} · ${v.api.name}(${v.api.id}) ${v.type} 신청을 ${this.state.pending}합니다.` +
                (this.state.pending === '승인' ? ' 승인 후 설정 적용을 거쳐 운영에 반영됩니다.' : '')
            }
            confirmLabel={this.state.pending}
            confirmDisabled={!!invalid}
            busy={this.state.busy}
            onCancel={() => this.setState({pending: null})}
            onConfirm={() => void this.decide()}
          />
        )}
      </div>
    );
  }
}

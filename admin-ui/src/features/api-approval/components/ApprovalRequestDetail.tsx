import * as React from 'react';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {Section} from '../../../shared/ui/pages/Section';
import {ActionRow, ActionTable} from '../../../shared/ui/pages/ActionTable';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import type {DetailStatus} from '../../../shared/ui/pages/detail-view';
import {
  ApprovalDecision,
  ApprovalError,
  ApprovalPort,
  ApprovalRequestView,
  CheckLevel,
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
  /** 로그인 ID(처리자 기록용). 승인 권한이 있으면 본인 신청 건도 처리한다(04 U102). */
  user?: string;
}
interface State {
  view: ApprovalRequestView | null;
  error: string;
  /** 확인창에서 입력하는 처리 의견(반려면 반려 사유). */
  comment: string;
  pending: ApprovalDecision | '신청 취소' | null;
  busy: boolean;
  notice: string;
}
/** 사전 검증 결과 칩 색. 실패는 승인을 막고, 주의는 승인자가 판단한다. */
const checkStatus = (level: CheckLevel): DetailStatus => ({
  status: level,
  tone: level === '통과' ? 'good' : level === '실패' ? 'danger' : 'warning'
});

/**
 * 거래 신청 승인 상세(모든 상세 화면과 같은 표준 섹션).
 * 기본 정보 → 호출 경로 → 변경 내용 → 영향 범위 → 사전 검증 → 처리 이력 → 업무 조치(승인 관리에서만) 순서로 둔다.
 * 승인·반려 의견은 확인창에서 받으며 반려 사유는 필수다. 실제 권한·본인 신청 처리 정책·상태 경합은 서버가 판정한다.
 */
export class ApprovalRequestDetail extends React.Component<Props, State> {
  state: State = {view: null, error: '', comment: '', pending: null, busy: false, notice: ''};
  componentDidMount() {
    void this.load();
  }
  private load = async (error = '') => {
    try {
      this.setState({view: await this.props.port.read(this.props.id, !this.props.decidable), error});
    } catch (e) {
      this.setState({view: null, error: approvalErrorText[e instanceof ApprovalError ? e.code : 'UNAVAILABLE']});
    }
  };
  /** 처리 확인창을 연다. 의견 입력·검증은 확인창 안에서 하고, 서버가 결정 시점에 상태·권한·자기 승인을 다시 검증한다. */
  private ask = (decision: ApprovalDecision | '신청 취소') => this.setState({pending: decision, comment: '', notice: ''});
  private decide = async () => {
    const decision = this.state.pending;
    if (this.state.busy || !decision || validateDecision(decision, this.state.comment)) return;
    this.setState({busy: true});
    try {
      const {port, id} = this.props;
      const digest = this.state.view?.digest;
      const text = this.state.comment.trim();
      let view: ApprovalRequestView;
      if (decision === '신청 취소') {
        if (!port.withdraw || !digest || !this.state.view?.canWithdraw) throw new ApprovalError('FORBIDDEN');
        view = await port.withdraw(id, digest, text);
      } else {
        view = await port.decide(id, decision, text, digest);
      }
      this.setState({view, pending: null, busy: false, comment: '', notice: `${decision} 처리했습니다.`, error: ''});
      this.props.onDecided?.();
    } catch (e) {
      const code = e instanceof ApprovalError ? e.code : 'UNAVAILABLE';
      // 권한 회수 뒤에는 기존 신청 내용을 남기지 않는다. 경합 시 재조회만 하며 결정은 재전송하지 않는다.
      this.setState({pending: null, busy: false, comment: '', notice: '', view: null, error: approvalErrorText[code]});
      if (code === 'STATE_CHANGED') await this.load(approvalErrorText[code]);
    }
  };
  /** 처리 불가 이유: 이미 결정된 신청. 권한이 없으면 처리 영역 자체가 없다. */
  private blocked = (v: ApprovalRequestView) =>
    v.state !== '승인 대기'
      ? `이미 '${v.state}' 처리된 신청이라 다시 처리할 수 없습니다. 바꾸려면 신청자가 새로 신청합니다.`
      : '';
  /** 확인창 안의 의견 입력. 반려는 사유가 필수이고, 승인 의견은 선택이다. */
  private commentField(decision: ApprovalDecision | '신청 취소') {
    const reject = decision !== '승인';
    const invalid = validateDecision(decision, this.state.comment);
    const name = decision === '신청 취소' ? '신청 취소 사유' : reject ? '반려 사유' : '처리 의견';
    return (
      <div className="form-grid">
        <label className="wide">
          {name}
          <textarea
            aria-label={name}
            aria-required={reject}
            aria-invalid={!!invalid && !!this.state.comment}
            rows={3}
            maxLength={500}
            value={this.state.comment}
            placeholder={reject ? '예: 대상 서버 IP 확인 필요' : '승인 조건이 있으면 적습니다(선택).'}
            onChange={e => this.setState({comment: e.target.value})}
          />
          {invalid && this.state.comment ? (
            <span className="field-error" role="alert">
              {invalid}
            </span>
          ) : (
            reject && <small className="fine">사유를 1~500자로 적습니다.</small>
          )}
        </label>
      </div>
    );
  }
  render() {
    const v = this.state.view;
    if (!v) return this.state.error ? <Feedback kind="error">{this.state.error}</Feedback> : <p className="muted">불러오는 중…</p>;
    const failed = v.checks.filter(c => c.level === '실패').length;
    const warned = v.checks.filter(c => c.level === '주의').length;
    const pending = this.state.pending;
    const why = this.blocked(v);
    const rejectWhy = why || (this.props.user === v.requesterId ? '본인 신청은 거래 신청 내역에서 취소하세요.' : '');
    const approveWhy = why || v.approvalBlocked || (failed ? `사전 검증 실패 ${failed}건이 있어 승인할 수 없습니다. 반려해 다시 신청하도록 합니다.` : '');
    return (
      <>
        <Section title="기본 정보">
          <DetailFields
            fields={[
              ['신청 ID', v.id],
              ['승인 상태', {status: v.state}],
              ['신청 유형', v.type],
              ['적용 환경', v.environment],
              [v.menu && v.menu!=='apis' ? '설정 코드' : '거래 코드', v.api.id],
              [v.menu && v.menu!=='apis' ? '설정 이름' : '거래 이름', v.api.name],
              ['신청자', v.requester === v.requesterId ? v.requester : `${v.requester} (${v.requesterId})`],
              ['신청일시', formatTimestamp(v.requestedAt)],
              ...(v.clients.length
                ? ([
                    ['요청 Client', v.clients.join(', ')],
                    ['요청 Scope', v.scopes.join(', ') || '없음']
                  ] as const)
                : []),
              ['신청 사유', v.reason]
            ]}
          />
        </Section>
        {(!v.menu || v.menu==='apis') && <Section title="호출 경로">
          <DetailFields
            fields={[
              ['SRC 통신 설정', `${v.source.id} · ${v.source.name}`],
              ['수신 방식', `${v.source.protocol} · ${v.source.location}`],
              ['거래 경로', `${v.api.method} ${v.api.uri}`],
              ['인증 방식', v.authentication],
              ['TGT 통신 설정', `${v.target.id} · ${v.target.name}`],
              ['송신 방식', `${v.target.protocol} · ${v.target.location}`],
              ['TGT Endpoint', v.target.path],
              ['응답 제한 시간', v.target.timeout]
            ]}
          />
        </Section>}
        {!!v.members?.length && <Section title="묶음 변경 내용" caption={v.members.length + '건 · 함께 승인 및 적용'}>
          {v.members.map(member => <details key={member.menu + '/' + member.code}>
            <summary>{member.menu} · {member.code} · 변경 번호 {member.revision}</summary>
            <b>신청 당시 운영 설정</b><pre className="transfer-compare">{JSON.stringify(member.before ?? null,null,2)}</pre>
            <b>신청 설정</b><pre className="transfer-compare">{JSON.stringify(member.document,null,2)}</pre>
          </details>)}
        </Section>}
        {(!v.menu || v.menu==='apis') && <Section title="변경 내용" caption={`${v.changes.length}건`}>
          <DetailTable
            label="변경 내용"
            columns={['항목', '현재', '변경 후']}
            rows={v.changes.map(c => [c.field, c.before || '—', c.after || '—'])}
            empty="바뀌는 값이 없습니다."
          />
        </Section>}
        {(!v.menu || v.menu==='apis') && <Section title="영향 범위">
          <DetailFields
            fields={[
              ['사용 중인 Client', v.impact.clients == null ? '조회 권한 없음' : `${v.impact.clients}개`],
              ['최근 1일 호출', v.impact.dailyCalls],
              ['같은 TGT를 쓰는 거래', v.impact.relatedApis.length ? v.impact.relatedApis.join(', ') : '없음']
            ]}
          />
        </Section>}
        <Section title="사전 검증" caption={failed ? `실패 ${failed}건` : warned ? `주의 ${warned}건` : '모두 통과'}>
          <DetailTable
            label="사전 검증"
            columns={['검사', '결과', '내용']}
            rows={v.checks.map(c => [c.name, checkStatus(c.level), c.detail])}
          />
        </Section>
        <Section title="처리 이력">
          <DetailTable
            label="처리 이력"
            columns={['처리일시', '처리', '처리자', '의견']}
            rows={v.history.map(h => [formatTimestamp(h.at), h.action, h.actor, h.comment || '—'])}
          />
        </Section>
        {this.state.notice && <Feedback kind="success">{this.state.notice}</Feedback>}
        {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {!this.props.decidable && v.canWithdraw && this.props.port.withdraw && (
          <Section title="업무 조치">
            <ActionTable>
              <ActionRow name="신청 취소" blocked={[[ '신청 취소', why ]]}>
                <button className="danger" disabled={!!why} title={why || undefined} onClick={() => this.ask('신청 취소')}>
                  신청 취소
                </button>
              </ActionRow>
            </ActionTable>
          </Section>
        )}
        {this.props.decidable && (v.canApprove ?? this.props.canApprove) && (
          // 이미 결정된 신청도 같은 자리에 버튼을 비활성으로 두고 이유를 보인다(버튼이 사라지면 권한 문제로 오해한다).
          <Section title="업무 조치">
            <ActionTable>
              <ActionRow
                name="승인 처리"
                blocked={[
                  ['반려', rejectWhy],
                  ['승인', approveWhy]
                ]}
              >
                <button className="danger" disabled={!!rejectWhy} title={rejectWhy || undefined} onClick={() => this.ask('반려')}>
                  반려
                </button>
                <button className="primary" disabled={!!approveWhy} title={approveWhy || undefined} onClick={() => this.ask('승인')}>
                  승인
                </button>
              </ActionRow>
            </ActionTable>
          </Section>
        )}
        {pending && (
          <ConfirmDialog
            title={`${pending} 확인`}
            message={
              `${v.id} · ${v.api.name}(${v.api.id}) ${v.type} 신청을 ${pending}합니다.` +
              (pending === '승인' && v.type === '재처리' ? ' 원거래와 별도 ID로 처리되며 승인과 송신 결과는 구분됩니다.' : pending === '승인' ? ' 승인한 뒤 설정 적용을 거쳐 운영에 반영됩니다.' : '')
            }
            details={this.commentField(pending)}
            confirmLabel={pending}
            confirmDisabled={!!validateDecision(pending, this.state.comment)}
            busy={this.state.busy}
            onCancel={() => this.setState({pending: null, comment: ''})}
            onConfirm={() => void this.decide()}
          />
        )}
      </>
    );
  }
}

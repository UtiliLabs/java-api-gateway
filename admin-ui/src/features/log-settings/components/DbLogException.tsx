import * as React from 'react';
import type {LogDecision} from '../../../shared/api/contracts/db-policy';
import {PolicyPicker} from '../../../shared/ui/forms/PolicyPicker';
import {LogDecisionFields,decisionLabel} from './LogDecisionFields';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {CodeBookContext, type CodeBook} from '../../../shared/codes/code-book';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {LogModeField, LogCaptureField, LogIntegerField} from './LogPolicyFields';
import {DbLogError, modeLabel, captureLabel, retentionLabel} from '../model/db-policy';
import {
  DbExceptionPort,
  ExceptionSnapshot,
  ExceptionValues,
  ExceptionCommand,
  emptyException,
  effectiveException
} from '../model/db-exception';
interface Props {
  port: DbExceptionPort;
  id: string | null;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  onClose: () => void;
  onSaved: () => void;
  initialCopy?: boolean;
  /** 상세 아래 '등록 및 수정 정보' 섹션(서버 감사 값). */
  metadata?: React.ReactNode;
  syncItem?:(kind:string,code:string,revision:number)=>React.ReactNode;
}
interface State {
  decision?:LogDecision;
  snapshot: ExceptionSnapshot | null;
  values: ExceptionValues | null;
  mode: 'detail' | 'create' | 'copy' | 'edit';
  busy: boolean;
  confirm: boolean;
  error: string;
  message: string;
  uncertain: boolean;
}
const INHERIT = '공통 정책 따름';
const bytes = (n: number) => `${n.toLocaleString('ko-KR')} byte`;
/**
 * Adapter·거래별 DB 로그 예외 정책의 상세·등록·복사등록·수정 화면. 다른 메뉴와 같은 상세 틀과 수정 틀을 쓴다.
 * 비운 항목은 공통 정책(LOG-DEFAULT)을 따르며, 실제로 어떻게 저장되는지는 '실제 적용값'으로 함께 보인다.
 * 공통 정책 변경·적용·지난 기록 삭제는 이 화면의 책임이 아니다.
 */
export class DbLogException extends React.Component<Props, State> {
  static contextType = CodeBookContext;
  declare context: CodeBook;
  state: State = {
    snapshot: null,
    values: null,
    mode: this.props.id ? 'detail' : this.props.initialCopy ? 'copy' : 'create',
    busy: true,
    confirm: false,
    error: '',
    message: '',
    uncertain: false
  };
  private heading: HTMLHeadingElement | null = null;
  private alive = false;
  private locked = false;
  private initial: ExceptionValues | null = null;
  componentDidMount() {
    this.alive = true;
    this.heading?.focus();
    window.scrollTo(0, 0);
    void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
  }
  private dirty = (v: ExceptionValues | null) => JSON.stringify(v) !== JSON.stringify(this.initial);
  private load = async () => {
    if (this.locked) return;
    this.locked = true;
    this.setState({busy: true, error: ''});
    try {
      const snapshot = await this.props.port.read(this.props.id);
      const item = this.props.id ? snapshot.records.find(r => r.values.id === this.props.id) : null;
      if (this.props.id && !item) throw new DbLogError(409, '예외 정책을 찾지 못했습니다. 목록에서 다시 조회하세요.');
      const values = item ? {...item.values} : emptyException();
      if (this.alive) {
        this.initial = {...values};
        this.props.onGuard(false, false);
        this.setState({
          snapshot,
          values,
          mode: item ? 'detail' : this.props.initialCopy ? 'copy' : 'create',
          busy: false,
          confirm: false,
          uncertain: false,
          message: ''
        });
      }
    } catch (e) {
      if (this.alive) {
        this.props.onGuard(false, false);
        this.setState({snapshot: null, values: null, busy: false, error: e instanceof Error ? e.message : '조회하지 못했습니다.'});
      }
    } finally {
      this.locked = false;
    }
  };
  private begin = (mode: 'edit' | 'copy') => {
    const v = this.state.values;
    if (!v) return;
    // 복사등록은 ID·대상을 비운다(같은 대상에 예외 두 개를 만들지 않게 대상은 다시 고른다).
    const values = mode === 'copy' ? {...v, id: '', targetId: ''} : {...v};
    this.initial = {...values};
    this.setState({values, mode, confirm: false, error: '', message: ''}, () => {
      this.heading?.focus();
      window.scrollTo(0, 0);
    });
  };
  private change = (patch: Partial<ExceptionValues>) => {
    if (this.locked || this.state.confirm || !this.state.values) return;
    const values = {...this.state.values, ...patch};
    this.props.onGuard(this.dirty(values), false);
    this.setState({values, error: '', message: ''});
  };
  private cancel = () =>
    this.props.requestLeave(() => {
      this.props.onGuard(false, false);
      if (this.props.id) void this.load();
      else this.props.onClose();
    });
  private execute = async (save: boolean, prepare=false) => {
    const s = this.state.snapshot,
      v = this.state.values;
    if (!s || !v || this.locked || this.state.uncertain) return;
    this.locked = true;
    this.props.onGuard(this.dirty(v), true);
    this.setState({busy: true, error: '', message: ''});
    const command: ExceptionCommand = {
      ...(save && this.state.decision ? {decision:this.state.decision}:{}),
      revision: s.revision,
      commonRevision: s.common.revision,
      previousId: this.state.mode === 'edit' ? this.props.id : null,
      values: {...v}
    };
    try {
      if (prepare) {
        const decision=await this.props.port.prepare?.(command);
        if (this.alive) {
          this.props.onGuard(this.dirty(v),false);
          this.setState({decision,confirm:true,busy:false});
        }
      } else if (save) {
        await this.props.port.save(command);
        if (this.alive) {
          this.props.onGuard(false, false);
          this.props.onSaved();
        }
      } else {
        await this.props.port.validate(command);
        if (this.alive) {
          this.props.onGuard(this.dirty(v), false);
          this.setState({busy: false, message: '설정에 문제가 없습니다. 아직 저장하지 않았습니다.'});
        }
      }
    } catch (e) {
      if (this.alive) {
        const forbidden = e instanceof DbLogError && e.status === 403;
        // 409·503·통신 오류는 저장됐는지 알 수 없다: 저장 버튼을 없애고 다시 조회만 허용한다(자동 재저장 금지).
        const uncertain = !(e instanceof DbLogError) || e.status === 409 || e.status === 503;
        this.props.onGuard(!forbidden && this.dirty(v), false);
        this.setState({busy: false, confirm: false, uncertain, error: e instanceof Error ? e.message : '결과를 확인하지 못했습니다.'});
        if (forbidden) this.setState({snapshot: null, values: null});
      }
    } finally {
      this.locked = false;
    }
  };
  /** 적용 범위 코드의 표시 이름([공통 코드 관리] 값). */
  private scopeName = (kind: string) => this.context?.LOG_SCOPE?.find(c => c.code === kind)?.name || kind;
  /** 이 정책에 적은 값과 공통 정책을 합친 실제 저장 방식. 상세·입력 화면이 같은 표를 쓴다. */
  private applied(s: ExceptionSnapshot, v: ExceptionValues) {
    const e = effectiveException(v, s.common);
    const capture = (mode: string, c: keyof typeof captureLabel) => (mode === 'OFF' ? '미수집' : captureLabel[c]);
    return [
      ['요청 저장', v.requestMode === 'INHERIT' ? INHERIT : modeLabel[v.requestMode], modeLabel[e.request]],
      ['응답 저장', v.responseMode === 'INHERIT' ? INHERIT : modeLabel[v.responseMode], modeLabel[e.response]],
      ['요청 수집', v.requestCapture === 'INHERIT' ? INHERIT : captureLabel[v.requestCapture], capture(e.request, e.resolved.requestCapture)],
      ['응답 수집', v.responseCapture === 'INHERIT' ? INHERIT : captureLabel[v.responseCapture], capture(e.response, e.resolved.responseCapture)],
      ['상세 로그 보존', v.retentionDays === null ? INHERIT : `${v.retentionDays}일`, `${e.resolved.retentionDays}일`],
      ['최소 거래 이력 보존', INHERIT, retentionLabel(e.resolved.historyRetentionDays)],
      ['최대 수집', v.maxBytes === null ? INHERIT : bytes(v.maxBytes), bytes(e.resolved.maxBytes)],
      ['정리 시간 (KST)', INHERIT, e.resolved.cleanupTime]
    ] as const;
  }
  private detail(s: ExceptionSnapshot, v: ExceptionValues) {
    return (
      <>
        <Section title="기본 정보">
          <DetailFields
            fields={[
              ['정책 ID', v.id],
              ['적용 범위', this.scopeName(v.kind)],
              ['대상', s.targets.find(t => t.kind === v.kind && t.id === v.targetId)?.label || v.targetId]
            ]}
          />
        </Section>
        <Section title="기록 방식" caption="비운 항목은 공통 정책(LOG-DEFAULT)을 따릅니다.">
          <DetailTable label="기록 방식" columns={['항목', '이 정책', '실제 적용값']} rows={this.applied(s, v)} />
        </Section>
        {s.sync && this.props.syncItem && <Section title="변경·적용 처리">
          {this.props.syncItem('LOG',v.id,s.revision)}
        </Section>}
        {this.props.metadata}
      </>
    );
  }
  private form(s: ExceptionSnapshot, v: ExceptionValues, canSave: boolean) {
    const {mode, busy, confirm, uncertain} = this.state;
    const e = effectiveException(v, s.common);
    const fixed = mode === 'edit';
    return (
      <form
        id="db-exception-form"
        noValidate
        onSubmit={ev => {
          ev.preventDefault();
          if (!busy && !uncertain && canSave) void this.execute(false,true);
        }}
      >
        <RequiredNote text="저장 후 적용 상태를 확인하세요." />
        <fieldset disabled={busy || confirm || uncertain}>
          <FormSection title="기본 정보">
            <label>
              정책 ID
              <input value={v.id} aria-required={!fixed} disabled={fixed} onChange={ev => this.change({id: ev.target.value})} />
            </label>
            <label>
              적용 범위
              <select
                value={v.kind}
                aria-required={!fixed}
                disabled={fixed}
                onChange={ev => this.change({kind: ev.target.value as ExceptionValues['kind'], targetId: ''})}
              >
                <CodeOptions group="LOG_SCOPE" only={['ADAPTER', 'API']} />
              </select>
            </label>
            {this.props.port.search ? <PolicyPicker label="대상" required key={v.kind} search={this.props.port.search}
              direction={v.kind} disabled={fixed} value={v.targetId} change={targetId=>this.change({targetId})}/> : <label>
              대상
              <select value={v.targetId} aria-required={!fixed} disabled={fixed} onChange={ev => this.change({targetId: ev.target.value})}>
                <option value="">선택하세요</option>
                {s.targets
                  .filter(t => t.kind === v.kind)
                  .map(t => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
              </select>
            </label>}
          </FormSection>
          <FormSection title="기록 방식" note="상속을 고르거나 비워 두면 공통 정책(LOG-DEFAULT)을 따릅니다.">
            <LogModeField label="요청 저장" inherit value={v.requestMode} onChange={value => this.change({requestMode: value})} />
            <LogModeField label="응답 저장" inherit value={v.responseMode} onChange={value => this.change({responseMode: value})} />
            <LogCaptureField
              label="요청 수집"
              inherit
              value={v.requestCapture}
              disabled={e.request === 'OFF'}
              onChange={value => this.change({requestCapture: value})}
            />
            <LogCaptureField
              label="응답 수집"
              inherit
              value={v.responseCapture}
              disabled={e.response === 'OFF'}
              onChange={value => this.change({responseCapture: value})}
            />
            <LogIntegerField label="상세 로그 보존 (일)" value={v.retentionDays} onChange={value => this.change({retentionDays: value})} />
            <LogIntegerField label="최대 수집 (byte)" value={v.maxBytes} onChange={value => this.change({maxBytes: value})} />
          </FormSection>
        </fieldset>
        <Section title="실제 적용값" caption="입력한 값과 공통 정책을 합친 결과입니다.">
          <DetailTable label="실제 적용값" columns={['항목', '이 정책', '실제 적용값']} rows={this.applied(s, v)} />
        </Section>
      </form>
    );
  }
  render() {
    const {snapshot: s, values: v, mode, busy, confirm, error, message, uncertain} = this.state;
    const detail = mode === 'detail';
    const id = this.props.id || '';
    const title = {
      detail: `DB 예외 정책 · ${id}`,
      create: 'DB 예외 정책 등록',
      copy: 'DB 예외 정책 복사등록',
      edit: `DB 예외 정책 수정 · ${id}`
    }[mode];
    const allowed = !!s?.permissions.includes(mode === 'edit' ? 'proc.edit' : 'proc.create');
    const canSave = allowed && (mode !== 'edit' || this.dirty(v));
    return (
      <div className="db-exception">
        <RecordFrame
          title={title}
          label={detail ? 'DB 예외 정책 상세' : title}
          recordId={detail ? id : undefined}
          headingRef={node => {
            this.heading = node;
          }}
          actions={
            detail ? (
              <>
                <button type="button" disabled={busy} onClick={() => this.props.requestLeave(this.props.onClose)}>
                  목록으로
                </button>
                {s && v && !uncertain && s.permissions.includes('proc.create') && (
                  <button type="button" onClick={() => this.begin('copy')}>
                    복사등록
                  </button>
                )}
                {s && v && !uncertain && s.permissions.includes('proc.edit') && (
                  <button type="button" className="primary" onClick={() => this.begin('edit')}>
                    수정
                  </button>
                )}
              </>
            ) : s && v ? null : (
              <button type="button" disabled={busy} onClick={this.cancel}>
                취소
              </button>
            )
          }
          footer={
            !detail &&
            s &&
            v && (
              <CandidateActions
                formId="db-exception-form"
                busy={busy}
                confirm={confirm}
                uncertain={uncertain}
                canValidate={allowed && s.permissions.includes('proc.validate')}
                canSave={allowed}
                unchanged={allowed && !canSave}
                cancelLabel="취소"
                validateLabel="검증"
                saveLabel="저장"
                confirmTitle={`${title.split(' · ')[0]} 확인`}
                confirmMessage="저장 후 적용 상태를 확인하세요. 지난 로그는 바뀌지 않습니다."
                confirmDetails={this.state.decision && <LogDecisionFields value={this.state.decision}
                  change={decision=>this.setState({decision})}/>}
                confirmBlocked={!!this.state.decision && !this.state.decision.reason.trim()}
                confirmLabel={decisionLabel(this.state.decision)}
                recovery={
                  <button type="button" onClick={this.cancel}>
                    최신 내용 조회
                  </button>
                }
                onCancel={this.cancel}
                onValidate={() => void this.execute(false)}
                onContinue={() => this.setState({confirm: false})}
                onConfirm={() => void this.execute(true)}
              />
            )
          }
        >
          {error && <Feedback kind="error">{error}</Feedback>}
          {message && <Feedback kind="success">{message}</Feedback>}
          {!s || !v ? (
            busy ? (
              <p className="section-note" role="status">
                불러오는 중…
              </p>
            ) : (
              <button type="button" onClick={() => void this.load()}>
                다시 조회
              </button>
            )
          ) : detail ? (
            this.detail(s, v)
          ) : (
            this.form(s, v, canSave)
          )}
        </RecordFrame>
      </div>
    );
  }
}

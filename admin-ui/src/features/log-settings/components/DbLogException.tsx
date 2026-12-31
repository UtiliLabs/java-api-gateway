import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordHeader} from '../../../shared/ui/pages/RecordHeader';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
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
}
interface State {
  snapshot: ExceptionSnapshot | null;
  values: ExceptionValues | null;
  mode: 'detail' | 'create' | 'copy' | 'edit';
  busy: boolean;
  confirm: boolean;
  error: string;
  message: string;
  uncertain: boolean;
}
/** 예외 전용 입력 및 후보 조회. 공통 정책 변경/동기화/기존 기록 삭제는 이 컴포넌트의 책임이 아니다. */
export class DbLogException extends React.Component<Props, State> {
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
      const snapshot = await this.props.port.read();
      const item = this.props.id ? snapshot.records.find(r => r.values.id === this.props.id) : null;
      if (this.props.id && !item) throw new DbLogError(409, '예외 후보를 찾지 못했습니다. 목록에서 다시 조회하세요.');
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
        this.setState({snapshot: null, values: null, busy: false, error: e instanceof Error ? e.message : '조회 실패'});
      }
    } finally {
      this.locked = false;
    }
  };
  private begin = (mode: 'edit' | 'copy') => {
    const v = this.state.values;
    if (!v) return;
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
  private execute = async (save: boolean) => {
    const s = this.state.snapshot,
      v = this.state.values;
    if (!s || !v || this.locked || this.state.uncertain) return;
    this.locked = true;
    this.props.onGuard(this.dirty(v), true);
    this.setState({busy: true, error: '', message: ''});
    const command: ExceptionCommand = {
      revision: s.revision,
      commonRevision: s.common.revision,
      previousId: this.state.mode === 'edit' ? this.props.id : null,
      values: {...v}
    };
    try {
      if (save) {
        await this.props.port.save(command);
        if (this.alive) {
          this.props.onGuard(false, false);
          this.props.onSaved();
        }
      } else {
        await this.props.port.validate(command);
        if (this.alive) {
          this.props.onGuard(this.dirty(v), false);
          this.setState({busy: false, message: '설정 검증 완료 · 후보 저장 및 운영 적용은 수행하지 않았습니다.'});
        }
      }
    } catch (e) {
      if (this.alive) {
        const forbidden = e instanceof DbLogError && e.status === 403;
        const uncertain = !(e instanceof DbLogError) || e.status === 409 || e.status === 503;
        this.props.onGuard(!forbidden && this.dirty(v), false);
        this.setState({
          busy: false,
          confirm: false,
          uncertain,
          error: e instanceof Error ? e.message : '결과를 확인하지 못했습니다.'
        });
        if (forbidden) this.setState({snapshot: null, values: null});
      }
    } finally {
      this.locked = false;
    }
  };
  render() {
    const {snapshot: s, values: v, mode, busy, confirm, error, message, uncertain} = this.state;
    const detail = mode === 'detail';
    const title = {
      detail: 'DB 예외 정책 상세',
      create: 'DB 예외 정책 등록',
      copy: 'DB 예외 복사등록',
      edit: 'DB 예외 정책 수정'
    }[mode];
    const effective = s && v ? effectiveException(v, s.common) : null;
    const canSave = s?.permissions.includes(mode === 'edit' ? 'proc.edit' : 'proc.create');
    return (
      <section className="panel record-page db-exception" aria-label={title}>
        <RecordHeader
          eyebrow="로그 설정 관리 / DB 로그"
          title={title}
          description="변경 후보 · 운영 미적용"
          headingRef={node => {
            this.heading = node;
          }}
          actions={
            <button disabled={busy} onClick={() => this.props.requestLeave(this.props.onClose)}>
              목록으로
            </button>
          }
        />
        <div className="record-body">
          {error && <Feedback kind="error">{error}</Feedback>}
          {message && <Feedback kind="success">{message}</Feedback>}
          {!s || !v || !effective ? (
            <div>{busy ? '조회 중…' : <button onClick={() => void this.load()}>다시 조회</button>}</div>
          ) : (
            <div className="component-group">
              <section className="db-policy-summary">
                <h4>공통 정책 (읽기 전용)</h4>
                <dl className="db-policy-values">
                  <div>
                    <dt>현재 활성 저장 방식</dt>
                    <dd>{modeLabel[s.common.active.mode]}</dd>
                  </div>
                  <div>
                    <dt>후보 기준 저장 방식</dt>
                    <dd>{modeLabel[effective.resolved.mode]}</dd>
                  </div>
                  <div>
                    <dt>공통 정리 시간</dt>
                    <dd>{effective.resolved.cleanupTime} (KST)</dd>
                  </div>
                </dl>
              </section>
              <form
                noValidate
                onSubmit={e => {
                  e.preventDefault();
                  if (!busy && !uncertain && canSave) this.setState({confirm: true, error: ''});
                }}
              >
                <fieldset disabled={detail || busy || confirm || uncertain}>
                  <h3>기본 설정</h3>
                  <div className="form-grid">
                    <label>
                      정책 ID
                      <input
                        value={v.id}
                        aria-required={mode !== 'edit'}
                        disabled={mode === 'edit'}
                        onChange={e => this.change({id: e.target.value})}
                      />
                    </label>
                    <label>
                      적용 범위
                      <select
                        value={v.kind}
                        disabled={mode === 'edit'}
                        onChange={e => this.change({kind: e.target.value as ExceptionValues['kind'], targetId: ''})}
                      >
                        <CodeOptions group="LOG_SCOPE" by="name" only={['ADAPTER', 'API']} />
                      </select>
                    </label>
                    <label>
                      대상
                      <select
                        value={v.targetId}
                        aria-required={mode !== 'edit'}
                        disabled={mode === 'edit'}
                        onChange={e => this.change({targetId: e.target.value})}
                      >
                        <option value="">선택</option>
                        {s.targets
                          .filter(t => t.kind === v.kind)
                          .map(t => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                      </select>
                    </label>
                    <LogIntegerField
                      label="상세 로그 보존 (일, 빈 값은 상속)"
                      value={v.retentionDays}
                      onChange={value => this.change({retentionDays: value})}
                    />
                  </div>
                  <h3>전문 수집 및 적용값</h3>
                  <div className="form-grid">
                    {(['requestMode', 'responseMode'] as const).map((key, i) => (
                      <LogModeField
                        key={key}
                        label={i ? '응답 저장' : '요청 저장'}
                        inherit
                        value={v[key]}
                        onChange={value => this.change({[key]: value})}
                      />
                    ))}
                    {(['requestCapture', 'responseCapture'] as const).map((key, i) => (
                      <LogCaptureField
                        key={key}
                        label={i ? '응답 수집' : '요청 수집'}
                        inherit
                        value={v[key]}
                        disabled={(i ? effective.response : effective.request) === 'OFF'}
                        onChange={value => this.change({[key]: value})}
                      />
                    ))}
                    <LogIntegerField
                      label="최대 수집 (byte, 빈 값은 상속)"
                      value={v.maxBytes}
                      onChange={value => this.change({maxBytes: value})}
                    />
                  </div>
                </fieldset>
                <section className="db-policy-summary">
                  <h4>변경 후 적용값 미리보기</h4>
                  <dl className="db-policy-values">
                    <div>
                      <dt>요청 저장</dt>
                      <dd>
                        {modeLabel[effective.request]} ·{' '}
                        {effective.request === 'OFF' ? '미수집' : captureLabel[effective.resolved.requestCapture]}
                      </dd>
                    </div>
                    <div>
                      <dt>응답 저장</dt>
                      <dd>
                        {modeLabel[effective.response]} ·{' '}
                        {effective.response === 'OFF' ? '미수집' : captureLabel[effective.resolved.responseCapture]}
                      </dd>
                    </div>
                    <div>
                      <dt>상세 로그 보존</dt>
                      <dd>{effective.resolved.retentionDays}일 (최소 거래 이력 보존은 공통 정책 {retentionLabel(effective.resolved.historyRetentionDays)})</dd>
                    </div>
                    <div>
                      <dt>최대 수집</dt>
                      <dd>{effective.resolved.maxBytes} byte</dd>
                    </div>
                  </dl>
                  <p>공통 OFF/암호화 우선 · 금지 비밀 수집 불가 · 현재 운영 설정 및 과거 기록은 변경되지 않습니다.</p>
                </section>
                {detail && !uncertain ? (
                  <div className="record-actions">
                    {s.permissions.includes('proc.create') && (
                      <button type="button" onClick={() => this.begin('copy')}>
                        예외 복사등록
                      </button>
                    )}
                    {s.permissions.includes('proc.edit') && (
                      <button type="button" className="primary" onClick={() => this.begin('edit')}>
                        예외 수정
                      </button>
                    )}
                  </div>
                ) : (
                  <CandidateActions
                    busy={busy}
                    confirm={confirm}
                    uncertain={uncertain}
                    canValidate={!!canSave && s.permissions.includes('proc.validate')}
                    canSave={!!canSave && (mode !== 'edit' || this.dirty(v))}
                    cancelLabel="취소"
                    validateLabel="예외 설정 검증"
                    saveLabel="예외 후보 저장 확인"
                    confirmTitle="예외 후보를 저장할까요?"
                    confirmMessage="운영 적용이나 과거 로그 변경은 수행하지 않습니다."
                    confirmLabel="확인 · 예외 후보 저장"
                    recovery={
                      <div className="notice">
                        <p>자동 재저장하지 않습니다. 목록과 최신 후보를 확인하세요.</p>
                        <button type="button" onClick={this.cancel}>
                          최신 후보 확인
                        </button>
                      </div>
                    }
                    onCancel={this.cancel}
                    onValidate={() => void this.execute(false)}
                    onContinue={() => this.setState({confirm: false})}
                    onConfirm={() => void this.execute(true)}
                  />
                )}
              </form>
            </div>
          )}
        </div>
      </section>
    );
  }
}

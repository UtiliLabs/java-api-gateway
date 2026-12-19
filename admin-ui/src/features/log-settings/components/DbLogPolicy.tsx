import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import {LogModeField, LogCaptureField, LogIntegerField} from './LogPolicyFields';
import {
  DbLogCommand,
  DbLogError,
  DbLogPort,
  DbLogSnapshot,
  DbLogValues,
  modeLabel,
  captureLabel,
  effectiveMode,
  journalLimits
} from '../model/db-policy';
interface Props {
  onCopy?: () => void;
  port: DbLogPort;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
}
interface State {
  snapshot: DbLogSnapshot | null;
  values: DbLogValues | null;
  busy: boolean;
  editing: boolean;
  confirm: boolean;
  message: string;
  error: string;
  uncertain: boolean;
  attempted: DbLogValues | null;
}
const equal = (a: DbLogValues | null, b: DbLogValues | null) => JSON.stringify(a) === JSON.stringify(b);
/** 환경 공통 로그 상세·편집·후보 저장. 실효/현재 활성/후보를 분리하고 실제 동기화는 여기서 실행하지 않는다. */
export class DbLogPolicy extends React.Component<Props, State> {
  state: State = {
    snapshot: null,
    values: null,
    busy: true,
    editing: false,
    confirm: false,
    message: '',
    error: '',
    uncertain: false,
    attempted: null
  };
  private alive = false;
  private locked = false;
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
  }
  private load = async () => {
    if (this.locked) return;
    this.locked = true;
    this.setState({busy: true, error: ''});
    try {
      const snapshot = await this.props.port.read();
      if (this.alive) {
        this.props.onGuard(false, false);
        this.setState({snapshot, values: null, busy: false, editing: false, confirm: false, uncertain: false});
      }
    } catch (e) {
      if (this.alive)
        this.setState({snapshot: null, values: null, busy: false, error: e instanceof Error ? e.message : '조회 실패'});
    } finally {
      this.locked = false;
    }
  };
  private begin = () => {
    const s = this.state.snapshot;
    if (!s || !s.permissions.includes('proc.edit')) return;
    this.setState({
      values: {...(s.candidate || s.active)},
      editing: true,
      confirm: false,
      error: '',
      message: '',
      attempted: null
    });
  };
  private cancel = () =>
    this.props.requestLeave(() => {
      this.props.onGuard(false, false);
      this.setState({editing: false, values: null, confirm: false, error: '', message: ''});
    });
  private change = <K extends keyof DbLogValues>(key: K, value: DbLogValues[K]) => {
    const old = this.state.values;
    if (!old || this.locked || this.state.confirm) return;
    const values = {...old, [key]: value};
    const s = this.state.snapshot!;
    this.props.onGuard(!equal(values, s.candidate || s.active), false);
    this.setState({values, error: '', message: ''});
  };
  private execute = async (save: boolean) => {
    const s = this.state.snapshot,
      v = this.state.values;
    if (!s || !v || this.locked || this.state.uncertain) return;
    this.locked = true;
    this.props.onGuard(true, true);
    this.setState({busy: true, error: '', message: ''});
    const cmd: DbLogCommand = {revision: s.revision, values: {...v}};
    try {
      if (save) {
        const snapshot = await this.props.port.save(cmd);
        if (this.alive) {
          this.props.onGuard(false, false);
          this.setState({
            snapshot,
            values: null,
            editing: false,
            confirm: false,
            busy: false,
            attempted: null,
            message: '변경 후보를 저장했습니다. 현재 적용 설정은 변경되지 않았습니다.'
          });
        }
      } else {
        await this.props.port.validate(cmd);
        if (this.alive) {
          this.props.onGuard(!equal(v, s.candidate || s.active), false);
          this.setState({busy: false, message: '설정 검증 완료. 저장 및 운영 적용은 수행하지 않았습니다.'});
        }
      }
    } catch (e) {
      if (this.alive) {
        const unknown = !(e instanceof DbLogError) || e.status === 409 || e.status === 503;
        const error = !(e instanceof DbLogError)
          ? '저장 또는 검증 결과를 확인하지 못했습니다. 최신 설정을 조회하세요.'
          : e.message;
        const forbidden = e instanceof DbLogError && e.status === 403;
        this.props.onGuard(!forbidden && !equal(v, s.candidate || s.active), false);
        this.setState({busy: false, confirm: false, error, uncertain: unknown, attempted: unknown ? {...v} : null});
        if (forbidden) this.setState({editing: false, snapshot: null, values: null});
      }
    } finally {
      this.locked = false;
    }
  };
  private readValues = (v: DbLogValues): Array<[string, string]> => [
    ['저장 방식', modeLabel[v.mode]],
    ['요청 저장 / 적용값', `${modeLabel[v.requestMode]} / ${modeLabel[effectiveMode(v.mode, v.requestMode)]}`],
    ['응답 저장 / 적용값', `${modeLabel[v.responseMode]} / ${modeLabel[effectiveMode(v.mode, v.responseMode)]}`],
    ['요청 수집', effectiveMode(v.mode, v.requestMode) === 'OFF' ? '미수집' : captureLabel[v.requestCapture]],
    ['응답 수집', effectiveMode(v.mode, v.responseMode) === 'OFF' ? '미수집' : captureLabel[v.responseCapture]],
    ['보존 기간', `${v.retentionDays}일`],
    ['최대 수집', `${v.maxBytes} byte`],
    ['정리 시간', `${v.cleanupTime} (Asia/Seoul)`],
    ['DB 적재 주기 / 최대 건수', `${v.loadIntervalSec}초 / ${v.loadBatchRows.toLocaleString('ko-KR')}건`],
    ['적재 지연 경보', `${v.loadDelayWarnSec}초 초과`],
    ['저널 저장소 경고 / 위험', `${v.journalWarnPct}% / ${v.journalCriticalPct}% (위험 시 신규 거래 거절)`]
  ];
  private summary = (title: string, v: DbLogValues) => (
    <section className="db-policy-summary">
      <h4>{title}</h4>
      <DetailFields className="db-policy-values" fields={this.readValues(v)} />
    </section>
  );
  render() {
    const {snapshot: s, values: v, editing, busy, confirm, message, error, uncertain, attempted} = this.state;
    return (
      <section className="api-references db-policy" aria-label="DB 공통 정책">
        <h3>DB 공통 정책</h3>
        {error && <Feedback kind="error">{error}</Feedback>}
        {message && <Feedback kind="success">{message}</Feedback>}
        {!s ? (
          <div>{busy ? '조회 중…' : <button onClick={() => void this.load()}>다시 조회</button>}</div>
        ) : (
          <div className="component-group">
            <div className="db-policy-compare">
              {this.summary('현재 적용 설정', s.active)}
              {s.candidate ? (
                this.summary('저장 후보 · 미적용', s.candidate)
              ) : (
                <section className="db-policy-summary">
                  <h4>변경 후보</h4>
                  <p>저장된 후보가 없습니다.</p>
                </section>
              )}
            </div>
            {attempted && !editing && (
              <div className="component-group">
                <div className="notice">
                  이전 시도와 최신 저장 후보를 비교하세요. 동일한 값이라도 해당 요청의 성공을 확정하지 않습니다. 자동
                  재저장하지 않습니다.
                </div>
                {this.summary('이전 시도 값', attempted)}
              </div>
            )}
            {!editing ? (
              <div className="record-actions">
                {this.props.onCopy && <button onClick={this.props.onCopy}>예외 복사등록</button>}
                {s.permissions.includes('proc.edit') && (
                  <button className="primary" onClick={this.begin}>
                    공통 정책 수정
                  </button>
                )}
                <button disabled={busy} onClick={() => void this.load()}>
                  다시 조회
                </button>
              </div>
            ) : (
              v && (
                <section className="db-policy-editor">
                  <h4>공통 정책 수정</h4>
                  <p>정책 ID LOG-DEFAULT · 환경 공통 · 이전 로그는 변경되지 않습니다.</p>
                  <form
                    noValidate
                    onSubmit={e => {
                      e.preventDefault();
                      if (!busy && !uncertain && !equal(v, s.candidate || s.active))
                        this.setState({confirm: true, error: ''});
                    }}
                  >
                    <fieldset disabled={busy || confirm || uncertain}>
                      <div className="form-grid">
                        {(['mode', 'requestMode', 'responseMode'] as const).map((k, i) => (
                          <LogModeField
                            key={k}
                            label={['저장 방식', '요청 저장', '응답 저장'][i]}
                            required
                            value={v[k]}
                            onChange={value => this.change(k, value)}
                          />
                        ))}
                        {(['requestCapture', 'responseCapture'] as const).map((k, i) => (
                          <LogCaptureField
                            key={k}
                            label={i ? '응답 수집' : '요청 수집'}
                            value={v[k]}
                            disabled={effectiveMode(v.mode, i ? v.responseMode : v.requestMode) === 'OFF'}
                            onChange={value => this.change(k, value)}
                          />
                        ))}
                        <LogIntegerField
                          label="보존 기간 (일)"
                          required
                          value={v.retentionDays}
                          onChange={value => this.change('retentionDays', value ?? NaN)}
                        />
                        <LogIntegerField
                          label="최대 수집 (byte)"
                          required
                          value={v.maxBytes}
                          onChange={value => this.change('maxBytes', value ?? NaN)}
                        />
                        <label>
                          정리 시간 (KST)
                          <input
                            type="time"
                            aria-required="true"
                            value={v.cleanupTime}
                            onChange={e => this.change('cleanupTime', e.target.value)}
                          />
                        </label>
                      </div>
                      <h5 className="db-policy-subtitle">거래 기록 DB 적재 (저널)</h5>
                      <p className="db-policy-hint">
                        거래 기록은 각 인스턴스의 저널에 먼저 안전하게 기록된 뒤 묶음으로 DB에 적재됩니다. DB가 느리거나
                        멈춰도 기록은 사라지지 않고 적재만 늦어집니다. 저장소가 위험 임계를 넘으면 기록을 버리지 않고
                        신규 거래를 거절합니다.
                      </p>
                      <div className="form-grid">
                        {(
                          [
                            ['loadIntervalSec', 'DB 적재 주기 (초)'],
                            ['loadBatchRows', '1회 최대 적재 (건)'],
                            ['loadDelayWarnSec', '적재 지연 경보 (초)'],
                            ['journalWarnPct', '저널 경고 임계 (%)'],
                            ['journalCriticalPct', '저널 위험 임계 (%)']
                          ] as const
                        ).map(([k, label]) => (
                          <LogIntegerField
                            key={k}
                            label={`${label} · ${journalLimits[k][0]}~${journalLimits[k][1]}`}
                            required
                            value={v[k]}
                            onChange={value => this.change(k, value ?? NaN)}
                          />
                        ))}
                      </div>
                    </fieldset>
                    <div className="notice" role="status">
                      적용 저장: 요청 {modeLabel[effectiveMode(v.mode, v.requestMode)]} / 응답{' '}
                      {modeLabel[effectiveMode(v.mode, v.responseMode)]}.{' '}
                      {v.mode === 'OFF'
                        ? '새 일반 로그만 미생성됩니다. 필수 권위 상태와 과거 기록은 유지됩니다.'
                        : '금지된 비밀·본문의 수집은 허용되지 않습니다.'}
                    </div>
                    <CandidateActions
                      busy={busy}
                      confirm={confirm}
                      uncertain={uncertain}
                      canValidate={s.permissions.includes('proc.validate')}
                      canSave={!equal(v, s.candidate || s.active)}
                      cancelLabel="편집 취소"
                      validateLabel="설정 검증"
                      saveLabel="후보 저장 확인"
                      confirmTitle="변경 후보를 저장할까요?"
                      confirmMessage="현재 활성 설정과 과거 기록에는 영향이 없습니다."
                      confirmLabel="확인 · 후보 저장"
                      recovery={
                        <div className="record-actions">
                          <button type="button" onClick={() => this.props.requestLeave(() => void this.load())}>
                            최신 설정 조회
                          </button>
                        </div>
                      }
                      onCancel={this.cancel}
                      onValidate={() => void this.execute(false)}
                      onContinue={() => this.setState({confirm: false})}
                      onConfirm={() => void this.execute(true)}
                    />
                  </form>
                </section>
              )
            )}
          </div>
        )}
      </section>
    );
  }
}

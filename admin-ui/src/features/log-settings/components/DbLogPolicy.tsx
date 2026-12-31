import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import {LogModeField, LogCaptureField, LogIntegerField, RetentionField} from './LogPolicyFields';
import {
  DbLogCommand,
  DbLogError,
  DbLogPort,
  DbLogSnapshot,
  DbLogValues,
  modeLabel,
  captureLabel,
  effectiveMode,
  journalLimits,
  retentionLabel,
  retentionShortened,
  RetentionImpact
} from '../model/db-policy';
import type {RouteTo} from '../../../shared/ui/pages/detail-view';
interface Props {
  onCopy?: () => void;
  port: DbLogPort;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /** 연관 화면 이동(알림 설정·관리자 작업 이력). 없으면 링크 대신 메뉴 이름만 보인다. */
  route?: RouteTo;
}
interface State {
  /** 보존 단축 시 서버가 계산한 예상 삭제 대상(04 U84). */
  impact: RetentionImpact | null;
  /** 예상 삭제 대상을 확인했다는 체크. */
  ack: boolean;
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
    impact: null,
    ack: false,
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
    const cmd: DbLogCommand = {revision: s.revision, values: {...v}, ...(this.state.impact ? {previewDigest: this.state.impact.digest} : {})};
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
  /** 저장 확인 전: 보존이 짧아지면 예상 삭제 대상을 먼저 받아 확인 창에 보인다(04 U84). */
  private ask = async () => {
    const s = this.state.snapshot,
      v = this.state.values;
    if (!s || !v || this.locked) return;
    if (!retentionShortened(s.active, v)) return this.setState({confirm: true, impact: null, ack: false, error: ''});
    this.locked = true;
    this.setState({busy: true, error: ''});
    try {
      const impact = await this.props.port.previewRetention({revision: s.revision, values: {...v}});
      if (this.alive) this.setState({busy: false, confirm: true, impact, ack: false});
    } catch (e) {
      if (this.alive) this.setState({busy: false, error: e instanceof Error ? e.message : '삭제 대상을 계산하지 못했습니다.'});
    } finally {
      this.locked = false;
    }
  };
  private impactView = (i: RetentionImpact) => (
    <div className="retention-impact">
      <table className="data-table compact">
        <thead>
          <tr>
            <th>구분</th>
            <th>삭제 대상 기간</th>
            <th>예상 건수</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ['최소 거래 이력', i.history],
              ['상세 로그', i.detail]
            ] as const
          ).map(([name, x]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{x ? `${x.from} ~ ${x.to}` : '변경 없음'}</td>
              <td>{x ? `약 ${x.rows.toLocaleString('ko-KR')}건` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        적용 후 첫 정리({i.firstRun})부터 나눠 지웁니다(업무 부하가 높으면 미룸). 상세 로그를 지워도 최소 거래 이력·통계·거래 추적은
        남습니다. 감사 이력·비동기 처리 상태·결과 미확정 거래·중복 방지 기록은 지우지 않습니다.
      </p>
      <label className="inline-check">
        <input type="checkbox" checked={this.state.ack} onChange={e => this.setState({ack: e.target.checked})} />
        삭제 대상 기간과 건수를 확인했습니다
      </label>
    </div>
  );
  private cleanupView = (s: DbLogSnapshot) => {
    const c = s.cleanup,
      go = this.props.route;
    const link = (label: string, run: () => void) =>
      go ? (
        <button type="button" className="link" onClick={() => this.props.requestLeave(run)}>
          {label}
        </button>
      ) : (
        <span>{label}</span>
      );
    return (
      <section className="db-policy-summary db-policy-cleanup" aria-label="보존 정리 작업">
        <h4>보존 정리 작업</h4>
        <DetailFields
          className="db-policy-values"
          fields={[
            [
              '최근 정리',
              c?.lastRun
                ? `${c.lastRun.at} · ${c.lastRun.node} · ${c.lastRun.result} — 이력 ${c.lastRun.historyRows.toLocaleString('ko-KR')}건 · 상세 ${c.lastRun.detailRows.toLocaleString('ko-KR')}건 (${c.lastRun.batches}회 분할)`
                : '실행 기록 없음'
            ],
            ['다음 정리', c ? `${c.nextRun} (환경별 1회 · 여러 인스턴스가 있어도 한 곳만 실행)` : '확인 불가'],
            ['지우지 않는 데이터', '감사 이력 · 비동기 처리 상태 · 결과 미확정 거래 · 중복 방지 기록 (각 소유 정책으로 관리)'],
            ['법적 보존', '기관의 보존·파기 의무에 맞춰 위 두 보존 값을 정합니다. 예: 전자금융 거래기록 5년 → 최소 거래 이력 1,825일 이상']
          ]}
        />
        <p className="db-policy-links">
          {link('정리·보존 변경 기록 보기 (관리자 작업 이력)', () => go?.('admin-audit', false, [{label: '대상 ID', value: 'LOG-DEFAULT'}]))}
          {link('DB 저장 용량 경보 설정 (알림 설정 관리)', () => go?.('notifications', false, [{label: '이벤트', value: 'DB 저장 용량 임계'}]))}
        </p>
      </section>
    );
  };
  private readValues = (v: DbLogValues): Array<[string, string]> => [
    ['최소 거래 이력', '항상 기록 · 끌 수 없음 (거래 로그 목록·통계의 원천, 04 U81)'],
    ['상세 로그 저장 방식', modeLabel[v.mode]],
    ['요청 저장 / 적용값', `${modeLabel[v.requestMode]} / ${modeLabel[effectiveMode(v.mode, v.requestMode)]}`],
    ['응답 저장 / 적용값', `${modeLabel[v.responseMode]} / ${modeLabel[effectiveMode(v.mode, v.responseMode)]}`],
    ['요청 수집', effectiveMode(v.mode, v.requestMode) === 'OFF' ? '미수집' : captureLabel[v.requestCapture]],
    ['응답 수집', effectiveMode(v.mode, v.responseMode) === 'OFF' ? '미수집' : captureLabel[v.responseCapture]],
    ['최소 거래 이력 보존', retentionLabel(v.historyRetentionDays)],
    ['상세 로그 보존', retentionLabel(v.retentionDays)],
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
            {this.cleanupView(s)}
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
                      if (!busy && !uncertain && !equal(v, s.candidate || s.active)) void this.ask();
                    }}
                  >
                    <fieldset disabled={busy || confirm || uncertain}>
                      <div className="form-grid">
                        {(['mode', 'requestMode', 'responseMode'] as const).map((k, i) => (
                          <LogModeField
                            key={k}
                            label={['상세 로그 저장 방식', '요청 상세 저장', '응답 상세 저장'][i]}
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
                          label="최대 수집 (byte)"
                          required
                          value={v.maxBytes}
                          onChange={value => this.change('maxBytes', value ?? NaN)}
                        />
                      </div>
                      <h5 className="db-policy-subtitle">보존 · 정리</h5>
                      <p className="db-policy-hint">
                        최소 거래 이력과 상세 로그는 따로 보존합니다. 상세 로그가 지워진 거래도 거래 로그·통계에서 조회되며 상세 화면에
                        '보존 기간 만료'로 표시됩니다. 줄이면 저장 전에 지워질 기간과 예상 건수를 보여 드립니다.
                      </p>
                      <div className="retention-grid">
                        <RetentionField
                          label="최소 거래 이력 보존"
                          value={v.historyRetentionDays}
                          max={s.limits.maxHistoryRetentionDays}
                          allowUnlimited
                          presets={[[90, '90일'], [365, '1년'], [1825, '5년'], [3650, '10년']]}
                          hint={`1~${s.limits.maxHistoryRetentionDays.toLocaleString('ko-KR')}일 또는 무기한 · 거래 로그 목록·통계·추적의 원천`}
                          onChange={value => this.change('historyRetentionDays', value)}
                        />
                        <RetentionField
                          label="상세 로그 보존"
                          value={v.retentionDays}
                          max={s.limits.maxRetentionDays}
                          presets={[[7, '7일'], [30, '30일'], [90, '90일'], [180, '180일'], [365, '1년']]}
                          hint={`1~${s.limits.maxRetentionDays}일 · Header·Body·추출값·단계 진단 · 최소 거래 이력 보존보다 길 수 없음`}
                          onChange={value => this.change('retentionDays', value ?? NaN)}
                        />
                        <label>
                          정리 시간 (KST)
                          <input
                            type="time"
                            aria-required="true"
                            value={v.cleanupTime}
                            onChange={e => this.change('cleanupTime', e.target.value)}
                          />
                          <small className="muted">매일 이 시각에 환경별 1회 · 나눠 지움</small>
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
                        ? '상세 로그(Header·Body·추출값·단계 진단)만 저장하지 않습니다. 최소 거래 이력은 계속 기록되어 거래 로그에서 모든 실행을 조회합니다. 과거 기록은 유지됩니다.'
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
                      confirmMessage={
                        this.state.impact
                          ? '보존 기간이 짧아집니다. 승인·적용되면 아래 기간의 기록이 정리 시간에 삭제됩니다.'
                          : '현재 활성 설정과 과거 기록에는 영향이 없습니다.'
                      }
                      confirmDetails={this.state.impact ? this.impactView(this.state.impact) : undefined}
                      confirmBlocked={!!this.state.impact && !this.state.ack}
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

import type {LogDecision} from '../../../shared/api/contracts/db-policy';
import {LogDecisionFields,decisionLabel} from './LogDecisionFields';
import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {LogModeField, LogCaptureField, LogIntegerField, RetentionField} from './LogPolicyFields';
import {
  DbLogCommand,
  DbLogError,
  DbLogPort,
  DbLogSnapshot,
  DbLogValues,
  LogMode,
  modeLabel,
  captureLabel,
  effectiveMode,
  journalLimits,
  retentionLabel,
  retentionShortened,
  RetentionImpact
} from '../model/db-policy';
interface Props {
  /** 공통 정책을 바탕으로 예외 정책을 등록한다. 권한이 없으면 생략한다. */
  onCopy?: () => void;
  /** [목록으로]. 이탈 확인은 호출한 화면이 한다. */
  onClose: () => void;
  /** 상세 아래 '등록 및 수정 정보' 섹션(서버 감사 값). */
  metadata?: React.ReactNode;
  syncItem?:(kind:string,code:string,revision:number)=>React.ReactNode;
  port: DbLogPort;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
}
interface State {
  /** 보존 단축 시 서버가 계산한 예상 삭제 대상(04 U84). */
  impact: RetentionImpact | null;
  /** 예상 삭제 대상을 확인했다는 체크. */
  ack: boolean;
  decision?:LogDecision;
  snapshot: DbLogSnapshot | null;
  values: DbLogValues | null;
  busy: boolean;
  editing: boolean;
  confirm: boolean;
  message: string;
  error: string;
  uncertain: boolean;
  /** 결과를 확인하지 못한 저장 시도의 값. 다시 조회한 뒤 지금 값과 비교해 보인다(자동 재저장 안 함). */
  attempted: DbLogValues | null;
}
type Field = readonly [string, string];
const POLICY = 'LOG-DEFAULT';
const equal = (a: DbLogValues | null, b: DbLogValues | null) => JSON.stringify(a) === JSON.stringify(b);
const count = (n: number) => n.toLocaleString('ko-KR');
/** 방향별 저장 방식. 상위 방식 때문에 실제로 다르게 저장되면 실제 값을 덧붙인다. */
const ownMode = (common: LogMode, own: LogMode) => {
  const used = effectiveMode(common, own);
  return used === own ? modeLabel[own] : `${modeLabel[own]} (실제: ${modeLabel[used]})`;
};
/**
 * 공통 정책 값을 상세·수정·비교가 함께 쓰는 묶음으로 나눈다. 묶음 이름과 순서는 수정 화면의 입력 묶음과 같다.
 * 비교 표('변경 중인 내용')도 이 목록을 그대로 써서 상세에 보이는 이름과 다르게 부르지 않는다.
 */
const groups = (v: DbLogValues): readonly (readonly [string, readonly Field[]])[] => [
  [
    '기본 정보',
    [
      ['정책 ID', POLICY],
      ['적용 범위', '환경 공통'],
      ['상세 로그 저장 방식', modeLabel[v.mode]],
      ['최대 수집', `${count(v.maxBytes)} byte`],
      ['요청 상세 저장', ownMode(v.mode, v.requestMode)],
      ['응답 상세 저장', ownMode(v.mode, v.responseMode)],
      ['요청 수집', effectiveMode(v.mode, v.requestMode) === 'OFF' ? '미수집' : captureLabel[v.requestCapture]],
      ['응답 수집', effectiveMode(v.mode, v.responseMode) === 'OFF' ? '미수집' : captureLabel[v.responseCapture]]
    ]
  ],
  [
    '보존 · 정리',
    [
      ['최소 거래 이력 보존', retentionLabel(v.historyRetentionDays)],
      ['상세 로그 보존', retentionLabel(v.retentionDays)],
      ['정리 시간 (KST)', v.cleanupTime]
    ]
  ],
  [
    '거래 기록 DB 적재',
    [
      ['DB 적재 주기', `${v.loadIntervalSec}초`],
      ['1회 최대 적재', `${count(v.loadBatchRows)}건`],
      ['적재 지연 경보', `${v.loadDelayWarnSec}초`],
      ['저널 경고 임계', `${v.journalWarnPct}%`],
      ['저널 위험 임계', `${v.journalCriticalPct}%`]
    ]
  ]
];
/** 두 값에서 달라진 항목만 [항목, 앞 값, 뒤 값]으로 뽑는다. */
const differences = (before: DbLogValues, after: DbLogValues) => {
  const a = groups(before).flatMap(([, f]) => f),
    b = groups(after).flatMap(([, f]) => f);
  return a.flatMap(([label, value], i) => (value === b[i][1] ? [] : [[label, value, b[i][1]] as const]));
};
/**
 * 환경 공통 DB 로그 정책(LOG-DEFAULT)의 상세·수정 화면. 다른 메뉴와 같은 상세 틀(기본 정보 → 업무 내용 → 등록 및 수정 정보)과
 * 수정 틀(입력 묶음 + 머리 띠 오른쪽 실행 버튼)을 쓴다. 저장은 변경을 만들 뿐이고, 승인·적용은 [설정 변경 승인]·[설정 적용 관리]가 맡는다.
 */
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
  private heading: HTMLHeadingElement | null = null;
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
        this.setState({snapshot: null, values: null, busy: false, error: e instanceof Error ? e.message : '조회하지 못했습니다.'});
    } finally {
      this.locked = false;
    }
  };
  /** 수정 시작: 진행 중인 변경이 있으면 그 내용을 이어서 고친다. */
  private begin = () => {
    const s = this.state.snapshot;
    if (!s || !s.permissions.includes('proc.edit')) return;
    this.setState(
      {values: {...(s.candidate || s.active)}, editing: true, confirm: false, error: '', message: '', attempted: null},
      () => {
        this.heading?.focus();
        window.scrollTo(0, 0);
      }
    );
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
    const cmd: DbLogCommand = {...(this.state.decision && save ? {decision:this.state.decision}:{}),revision: s.revision, values: {...v}, ...(this.state.impact ? {previewDigest: this.state.impact.digest} : {})};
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
            message: snapshot.result ?? '저장했습니다. 적용 상태를 확인하세요.'
          });
        }
      } else {
        await this.props.port.validate(cmd);
        if (this.alive) {
          this.props.onGuard(!equal(v, s.candidate || s.active), false);
          this.setState({busy: false, message: '설정에 문제가 없습니다. 아직 저장하지 않았습니다.'});
        }
      }
    } catch (e) {
      if (this.alive) {
        // 409·503·통신 오류는 저장됐는지 알 수 없다: 저장 버튼을 없애고 다시 조회만 허용한다(자동 재저장 금지).
        const unknown = !(e instanceof DbLogError) || e.status === 409 || e.status === 503;
        const error = !(e instanceof DbLogError) ? '저장 또는 검증 결과를 확인하지 못했습니다. 최신 설정을 조회하세요.' : e.message;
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
    this.locked = true;
    this.setState({busy: true, error: '',decision:undefined});
    try {
      const command={revision:s.revision,values:{...v}};
      const decision=await this.props.port.prepare?.(command);
      const impact=retentionShortened(s.active,v)?await this.props.port.previewRetention(command):null;
      if (this.alive) this.setState({busy:false,confirm:true,impact,ack:false,decision});
    } catch (e) {
      if (this.alive) this.setState({busy: false, error: e instanceof Error ? e.message : '삭제 대상을 계산하지 못했습니다.'});
    } finally {
      this.locked = false;
    }
  };
  /** 보존 단축 확인 창의 예상 삭제 대상과 확인 체크. */
  private impactView = (i: RetentionImpact) => (
    <>
      <DetailTable
        label="예상 삭제 대상"
        columns={['구분', '삭제 대상 기간', '예상 건수']}
        rows={(
          [
            ['최소 거래 이력', i.history],
            ['상세 로그', i.detail]
          ] as const
        ).map(([name, x]) => [name, x ? `${x.from} ~ ${x.to}` : '변경 없음', x ? `약 ${count(x.rows)}건` : '—'])}
      />
      <p className="section-note">첫 정리({i.firstRun})부터 나눠 지웁니다. 상세 로그를 지워도 최소 거래 이력과 통계는 남습니다.</p>
      <label className="inline-check">
        <input type="checkbox" checked={this.state.ack} onChange={e => this.setState({ack: e.target.checked})} />
        삭제 대상 기간과 건수를 확인했습니다
      </label>
    </>
  );
  /** 상세: 진행 중인 변경 → 기본 정보 → 보존 · 정리(최근·다음 정리 포함) → 거래 기록 DB 적재 → 등록 및 수정 정보. */
  private detail(s: DbLogSnapshot) {
    const {attempted} = this.state;
    const c = s.cleanup;
    const saved = s.candidate || s.active;
    const pending = s.candidate ? differences(s.active, s.candidate) : [];
    const tried = attempted ? differences(saved, attempted) : [];
    return (
      <>
        {s.candidate && (
          <Section title="변경 중인 내용" caption="적용하기 전까지는 아래의 현재 설정으로 운영합니다.">
            <DetailTable label="변경 중인 내용" columns={['항목', '현재', '변경 후']} rows={pending} empty="바뀐 항목이 없습니다." />
          </Section>
        )}
        {attempted && (
          <Section title="저장하지 못한 값" caption="저장 결과를 확인하지 못했습니다. 지금 값과 비교한 뒤 필요하면 다시 수정하세요.">
            <DetailTable
              label="저장하지 못한 값"
              columns={['항목', '지금 저장된 값', '저장하려던 값']}
              rows={tried}
              empty="저장하려던 값이 지금 값과 같습니다. 같아도 그 요청이 성공했다는 뜻은 아닙니다."
            />
          </Section>
        )}
        {groups(s.active).map(([title, fields]) => (
          <Section key={title} title={title}>
            <DetailFields
              fields={
                title === '보존 · 정리'
                  ? [
                      ...fields,
                      [
                        '최근 정리',
                        c?.lastRun
                          ? `${c.lastRun.at} · ${c.lastRun.node} · ${c.lastRun.result} (최소 거래 이력 ${count(c.lastRun.historyRows)}건 · 상세 로그 ${count(c.lastRun.detailRows)}건 삭제)`
                          : '실행 기록 없음'
                      ],
                      ['다음 정리', c ? c.nextRun : '확인 불가']
                    ]
                  : fields
              }
            />
          </Section>
        ))}
        {s.sync && this.props.syncItem && <Section title="변경·적용 처리">
          {this.props.syncItem('LOG',s.id,s.revision)}
        </Section>}
        {this.props.metadata}
      </>
    );
  }
  /** 수정: 상세와 같은 이름·순서의 입력 묶음. 금지된 비밀·본문 수집과 범위 검사는 모델·서버가 다시 한다. */
  private form(s: DbLogSnapshot, v: DbLogValues) {
    const {busy, confirm, uncertain} = this.state;
    const request = effectiveMode(v.mode, v.requestMode),
      response = effectiveMode(v.mode, v.responseMode);
    return (
      <form
        id="db-policy-form"
        noValidate
        onSubmit={e => {
          e.preventDefault();
          if (!busy && !uncertain && !equal(v, s.candidate || s.active)) void this.ask();
        }}
      >
        <RequiredNote text={s.candidate ? '진행 중인 변경을 이어서 고칩니다.' : '저장 후 적용 상태를 확인하세요.'} />
        <fieldset disabled={busy || confirm || uncertain}>
          <FormSection
            title="기본 정보"
            note={`실제 저장: 요청 ${modeLabel[request]} · 응답 ${modeLabel[response]}${v.mode === 'OFF' ? ' · 최소 거래 이력은 계속 기록합니다.' : ''}`}
          >
            <label>
              정책 ID
              <input value={POLICY} disabled />
            </label>
            <label>
              적용 범위
              <input value="환경 공통" disabled />
            </label>
            <LogModeField label="상세 로그 저장 방식" required value={v.mode} onChange={value => this.change('mode', value)} />
            <LogIntegerField
              label="최대 수집 (byte)"
              required
              range={[1, s.limits.maxCaptureBytes]}
              value={v.maxBytes}
              onChange={value => this.change('maxBytes', value ?? NaN)}
            />
            <LogModeField label="요청 상세 저장" required value={v.requestMode} onChange={value => this.change('requestMode', value)} />
            <LogModeField label="응답 상세 저장" required value={v.responseMode} onChange={value => this.change('responseMode', value)} />
            <LogCaptureField
              label="요청 수집"
              value={v.requestCapture}
              disabled={request === 'OFF'}
              onChange={value => this.change('requestCapture', value)}
            />
            <LogCaptureField
              label="응답 수집"
              value={v.responseCapture}
              disabled={response === 'OFF'}
              onChange={value => this.change('responseCapture', value)}
            />
          </FormSection>
          <FormSection title="보존 · 정리">
            <RetentionField
              label="최소 거래 이력 보존"
              value={v.historyRetentionDays}
              max={s.limits.maxHistoryRetentionDays}
              allowUnlimited
              presets={[[90, '90일'], [365, '1년'], [1825, '5년'], [3650, '10년']]}
              hint={`1~${count(s.limits.maxHistoryRetentionDays)}일 또는 무기한`}
              onChange={value => this.change('historyRetentionDays', value)}
            />
            <RetentionField
              label="상세 로그 보존"
              value={v.retentionDays}
              max={s.limits.maxRetentionDays}
              presets={[[7, '7일'], [30, '30일'], [90, '90일'], [180, '180일'], [365, '1년']]}
              hint={`1~${s.limits.maxRetentionDays}일 · 최소 거래 이력 보존보다 길 수 없습니다.`}
              onChange={value => this.change('retentionDays', value ?? NaN)}
            />
            <label>
              정리 시간 (KST)
              <input className="time-minute" type="time" aria-required="true" value={v.cleanupTime} onChange={e => this.change('cleanupTime', e.target.value)} />
              <small className="fine">매일 이 시각에 한 번 실행합니다.</small>
            </label>
          </FormSection>
          <FormSection title="거래 기록 DB 적재" note="DB가 느리거나 멈춰도 거래 기록은 인스턴스 저널에 남습니다. 기록은 사라지지 않고 적재만 늦어집니다. 저널 사용률이 위험 임계를 넘으면 알림을 보냅니다.">
            {(
              [
                ['loadIntervalSec', 'DB 적재 주기 (초)'],
                ['loadBatchRows', '1회 최대 적재 (건)'],
                ['loadDelayWarnSec', '적재 지연 경보 (초)'],
                ['journalWarnPct', '저널 경고 임계 (%)'],
                ['journalCriticalPct', '저널 위험 임계 (%)']
              ] as const
            ).map(([k, label]) => (
              <LogIntegerField key={k} label={label} required range={journalLimits[k]} value={v[k]} onChange={value => this.change(k, value ?? NaN)} />
            ))}
          </FormSection>
        </fieldset>
      </form>
    );
  }
  render() {
    const {snapshot: s, values: v, editing, busy, confirm, message, error, uncertain} = this.state;
    const edit = editing && !!s && !!v;
    const title = edit ? `DB 공통 정책 수정 · ${POLICY}` : `DB 공통 정책 · ${POLICY}`;
    return (
      // db-policy: 검수 스크립트가 이 화면을 찾는 이름(모양은 공통 틀이 정한다).
      <div className="db-policy">
        <RecordFrame
          title={title}
          label={edit ? 'DB 공통 정책 수정' : 'DB 공통 정책 상세'}
          recordId={POLICY}
          headingRef={n => {
            this.heading = n;
          }}
          actions={
            edit ? null : (
              <>
                <button type="button" disabled={busy} onClick={this.props.onClose}>
                  목록으로
                </button>
                {s && this.props.onCopy && (
                  <button type="button" disabled={busy} onClick={this.props.onCopy}>
                    예외 복사등록
                  </button>
                )}
                {s?.permissions.includes('proc.edit') && (
                  <button type="button" className="primary" disabled={busy || uncertain} onClick={this.begin}>
                    수정
                  </button>
                )}
              </>
            )
          }
          footer={
            edit &&
            s &&
            v && (
              <CandidateActions
                formId="db-policy-form"
                busy={busy}
                confirm={confirm}
                uncertain={uncertain}
                canValidate={s.permissions.includes('proc.validate')}
                canSave
                unchanged={equal(v, s.candidate || s.active)}
                cancelLabel="취소"
                validateLabel="검증"
                saveLabel="저장"
                confirmTitle="DB 공통 정책 수정 확인"
                confirmMessage={
                  this.state.impact
                    ? '보존 기간이 짧아집니다. 적용되면 아래 기간의 기록이 정리 시간에 지워집니다.'
                    : '저장 후 적용 상태를 확인하세요. 지난 기록은 바뀌지 않습니다.'
                }
                confirmDetails={this.state.impact || this.state.decision ? <>
                  {this.state.impact && this.impactView(this.state.impact)}
                  {this.state.decision && <LogDecisionFields value={this.state.decision} change={decision=>this.setState({decision})}/>}
                </> : undefined}
                confirmBlocked={(!!this.state.impact && !this.state.ack) || (!!this.state.decision && !this.state.decision.reason.trim())}
                confirmLabel={decisionLabel(this.state.decision)}
                recovery={
                  <button type="button" onClick={() => this.props.requestLeave(() => void this.load())}>
                    최신 설정 조회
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
          {!s ? (
            busy ? (
              <p className="section-note" role="status">
                불러오는 중…
              </p>
            ) : (
              <button type="button" onClick={() => void this.load()}>
                다시 조회
              </button>
            )
          ) : edit ? (
            this.form(s, v!)
          ) : (
            this.detail(s)
          )}
        </RecordFrame>
      </div>
    );
  }
}

import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {FormField, FormSection} from '../../../shared/ui/forms/FormParts';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {UiPort} from '../../../shared/api/ui-port';
import {
  AccountError,
  AccountField,
  AccountProfile,
  AccountSession,
  FieldErrors,
  ProfileChange,
  accountMessage,
  validateProfile,
  validatePassword,
  validateReason
} from '../model/account';
type Mode = 'view' | 'profile' | 'password' | 'revoke';
type OptionalMode = 'keep' | 'set' | 'clear';
interface Props {
  port: UiPort;
  initialMode: 'view' | 'password';
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  onProfile: (p: AccountProfile) => void;
  onExpired: (notice: string) => void;
  onLogout: () => void;
}
interface State {
  profile: AccountProfile | null;
  sessions: readonly AccountSession[];
  loading: boolean;
  busy: boolean;
  mode: Mode;
  stage: boolean;
  name: string;
  email: string;
  phone: string;
  emailMode: OptionalMode;
  phoneMode: OptionalMode;
  current: string;
  next: string;
  confirmation: string;
  reason: string;
  target: AccountSession | null;
  fields: FieldErrors;
  error: string;
  notice: string;
}
const blank = {
  name: '',
  email: '',
  phone: '',
  emailMode: 'keep' as OptionalMode,
  phoneMode: 'keep' as OptionalMode,
  current: '',
  next: '',
  confirmation: '',
  reason: '',
  target: null,
  stage: false,
  fields: {},
  error: ''
};
/** 본인 프로필과 보안 조작. 실제 인증/보호 저장/세션 폐기는 주입 포트의 권위 응답으로만 확정한다. */
export class AccountPage extends React.Component<Props, State> {
  state: State = {...blank, profile: null, sessions: [], loading: true, busy: false, mode: 'view', notice: ''};
  private alive = false;
  private locked = false;
  private epoch = 0;
  componentDidMount() {
    this.alive = true;
    void this.load(this.props.initialMode);
  }
  componentWillUnmount() {
    this.alive = false;
    this.epoch++;
  }
  /** 조회는 항상 현재 세션만 사용하며 늦은 응답은 폐기한다. */
  private load = async (mode: 'view' | 'password' = 'view') => {
    const epoch = ++this.epoch;
    this.setState({loading: true, error: '', profile: null, sessions: []});
    try {
      const [profile, sessions] = await Promise.all([this.props.port.getProfile(), this.props.port.listSessions()]);
      if (this.alive && epoch === this.epoch) this.setState({profile, sessions, loading: false, mode});
    } catch (e) {
      if (this.alive && epoch === this.epoch) {
        if (e instanceof AccountError && e.code === 'AUTH') {
          this.props.onExpired('세션이 종료되었습니다. 다시 로그인하세요.');
          return;
        }
        this.setState({loading: false, error: accountMessage(e), profile: null, sessions: []});
      }
    }
  };
  /** 마스킹된 조회값을 수정값으로 재사용하지 않는다. 선택 항목은 유지·변경·삭제를 구분한다. */
  private profileChange = (): ProfileChange => ({
    name: this.state.name,
    ...(this.state.emailMode === 'keep'
      ? {}
      : {email: this.state.emailMode === 'clear' ? null : this.state.email.trim()}),
    ...(this.state.phoneMode === 'keep'
      ? {}
      : {phone: this.state.phoneMode === 'clear' ? null : this.state.phone.trim()})
  });
  private begin = (mode: Mode, target: AccountSession | null = null) => {
    this.props.onGuard(false, false);
    this.setState({...blank, mode, target, notice: ''});
  };
  private cancel = () => this.props.requestLeave(() => this.begin('view'));
  private setField = (key: AccountField, value: string) => {
    this.props.onGuard(true, false);
    this.setState(s => ({
      ...s,
      [key]: value,
      fields: {...s.fields, [key]: undefined},
      stage: s.mode === 'profile' ? s.stage : false,
      error: ''
    }));
  };
  private optional = (key: 'email' | 'phone', mode: OptionalMode) => {
    this.props.onGuard(true, false);
    this.setState(s => ({...s, [key + 'Mode']: mode, [key]: '', fields: {...s.fields, [key]: undefined}, error: ''}));
  };
  private reject = (fields: FieldErrors) => {
    this.setState({fields, error: '입력 항목을 확인하세요.'}, () => {
      const first = Object.keys(fields)[0];
      if (first) document.getElementById('account-' + first)?.focus();
    });
  };
  /** 최초 입력 검사와 실행 전 확인을 분리한다. 보호값은 실제 제출에서만 포트에 전달한다. */
  private submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (this.locked) return;
    const s = this.state;
    if (s.mode === 'profile' && !s.stage) {
      const fields = validateProfile(this.profileChange());
      if (Object.keys(fields).length) {
        this.reject(fields);
        return;
      }
      this.props.onGuard(true, false);
      this.setState({stage: true, error: '', fields: {}, current: ''}, () =>
        document.getElementById('account-current')?.focus()
      );
      return;
    }
    if (s.mode === 'password') {
      const fields = validatePassword({current: s.current, next: s.next, confirmation: s.confirmation});
      if (Object.keys(fields).length) {
        this.reject(fields);
        return;
      }
    }
    if (s.mode === 'revoke') {
      const fields = validateReason(s.reason);
      if (Object.keys(fields).length) {
        this.reject(fields);
        return;
      }
    }
    if (!s.current) {
      this.reject({current: '현재 비밀번호를 입력하세요.'});
      return;
    }
    if (!s.stage) {
      this.setState({stage: true, error: '', fields: {}});
      return;
    }
    void this.execute();
  };
  /** 단일 요청만 수행한다. 인증 입력은 제출 직후 폐기하고 오류 후 다시 입력한다. */
  private execute = async () => {
    if (this.locked) return;
    this.locked = true;
    const {mode, current, next, confirmation, target, reason} = this.state;
    const change = this.profileChange();
    this.props.onGuard(true, true);
    this.setState({busy: true, error: '', fields: {}, current: '', next: '', confirmation: ''});
    try {
      if (mode === 'profile') {
        const profile = await this.props.port.updateProfile(change, current);
        if (!this.alive) return;
        this.props.onProfile(profile);
        this.props.onGuard(false, false);
        this.setState({...blank, mode: 'view', busy: false, profile, notice: '내 정보가 변경되었습니다.'});
        await this.load();
      } else if (mode === 'password') {
        await this.props.port.changePassword({current, next, confirmation});
        if (this.alive) {
          this.props.onGuard(false, false);
          this.props.onExpired('비밀번호가 변경되었습니다. 새 비밀번호로 로그인하세요.');
        }
      } else if (mode === 'revoke' && target) {
        await this.props.port.revokeSession(target.id, reason.trim(), current);
        if (this.alive) {
          this.props.onGuard(false, false);
          this.setState({...blank, mode: 'view', busy: false, notice: '선택한 접속 세션이 종료되었습니다.'});
          await this.load();
        }
      }
    } catch (e) {
      if (this.alive) {
        if (e instanceof AccountError && e.code === 'AUTH') {
          this.props.onGuard(false, false);
          this.props.onExpired('세션이 종료되었습니다. 다시 로그인하세요.');
          return;
        }
        if (e instanceof AccountError && e.code === 'FORBIDDEN') {
          this.props.onGuard(false, false);
          this.setState({...blank, mode: 'view', busy: false, profile: null, sessions: [], error: accountMessage(e)});
          return;
        }
        if (!(e instanceof AccountError) || e.code === 'CONFLICT' || e.code === 'UNAVAILABLE') {
          this.props.onGuard(false, false);
          this.setState({...blank, mode: 'view', busy: false, profile: null, sessions: [], error: accountMessage(e)});
          return;
        }
        this.props.onGuard(true, false);
        this.setState({
          busy: false,
          stage: mode === 'profile' && !Object.keys(e.fields).some(k => k !== 'current'),
          fields: e.fields,
          error: accountMessage(e)
        });
      }
    } finally {
      this.locked = false;
    }
  };
  private format = (value: string) =>
    value ? new Date(value).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', hour12: false}) : '—';
  private field = (key: AccountField, label: string, required: boolean, type = 'text', maxLength?: number) => (
    <label htmlFor={'account-' + key}>
      {label}
      <input
        id={'account-' + key}
        name={'account-' + key}
        type={type}
        autoComplete={
          key === 'current' ? 'current-password' : key === 'next' || key === 'confirmation' ? 'new-password' : 'off'
        }
        required={required}
        maxLength={maxLength}
        disabled={this.state.busy}
        aria-invalid={!!this.state.fields[key]}
        aria-describedby={this.state.fields[key] ? 'error-' + key : undefined}
        value={this.state[key]}
        onChange={e => this.setField(key, e.target.value)}
      />
      {this.state.fields[key] && (
        <span className="field-error" id={'error-' + key}>
          {this.state.fields[key]}
        </span>
      )}
    </label>
  );
  /** 선택 항목(이메일·전화번호): 기존 값 유지·새 값 입력·삭제를 고르고, 새 값이면 같은 줄에서 입력한다. */
  private optionalField = (key: 'email' | 'phone', label: string) => {
    const mode = key === 'email' ? this.state.emailMode : this.state.phoneMode;
    const error = this.state.fields[key];
    return (
      <FormField name={label}>
        <div className="form-line">
          <select
            id={'account-mode-' + key}
            aria-label={`${label} 변경 방법`}
            value={mode}
            onChange={e => this.optional(key, e.target.value as OptionalMode)}
            disabled={this.state.busy}
          >
            <option value="keep">기존 값 유지</option>
            <option value="set">새 값 입력</option>
            <option value="clear">삭제</option>
          </select>
          {mode === 'set' && (
            <input
              id={'account-' + key}
              name={'account-' + key}
              aria-label={label}
              type={key === 'email' ? 'email' : 'tel'}
              autoComplete="off"
              required
              maxLength={key === 'email' ? 254 : 32}
              disabled={this.state.busy}
              aria-invalid={!!error}
              aria-describedby={error ? 'error-' + key : undefined}
              value={this.state[key]}
              onChange={e => this.setField(key, e.target.value)}
            />
          )}
        </div>
        {error && (
          <span className="field-error" id={'error-' + key}>
            {error}
          </span>
        )}
      </FormField>
    );
  };
  render() {
    const s = this.state,
      p = s.profile;
    if (s.loading)
      return (
        <section className="panel empty" role="status">
          계정 정보를 조회하는 중입니다…
        </section>
      );
    if (!p)
      return (
        <section className="panel account-panel">
          <Feedback kind="error">{s.error}</Feedback>
          <button onClick={() => void this.load(this.props.initialMode)}>다시 조회</button>
        </section>
      );
    const action = s.mode === 'profile' ? '저장' : s.mode === 'password' ? '비밀번호 변경' : '세션 종료';
    return (
      <div className="account-workspace">
        {s.notice && <Feedback kind="success">{s.notice}</Feedback>}
        {s.mode === 'view' ? (
          <RecordFrame
            label="내 계정"
            recordId={p.id}
            title={`${p.displayName} · ${p.id}`}
            actions={
              <>
                <button onClick={() => this.begin('password')}>비밀번호 변경</button>
                <button className="primary" onClick={() => this.begin('profile')}>
                  정보 수정
                </button>
              </>
            }
          >
            {/* 개인정보(이메일·전화번호)는 서버가 가린 값으로만 보인다. */}
            <Section title="기본 정보">
              <DetailFields
                fields={[
                  ['계정 ID', p.id],
                  ['직원명', p.displayName],
                  ['사번', p.employeeNo],
                  ['조직', p.organization],
                  ['이메일', p.email],
                  ['전화번호', p.phone],
                  ['권한 그룹', p.role],
                  ['상태', {status: p.status}]
                ]}
              />
            </Section>
            <Section title="로그인 · 비밀번호">
              <DetailFields
                fields={[
                  ['마지막 로그인', this.format(p.lastLogin)],
                  ['MFA 상태', p.mfaEnabled ? '등록' : '미등록'],
                  ['비밀번호 변경일', this.format(p.passwordChanged)],
                  ['만료 예정일', this.format(p.passwordExpires)]
                ]}
              />
            </Section>
            <Section title="접속 세션" caption={`${s.sessions.length}개`} action={<button onClick={() => void this.load()}>새로고침</button>}>
              <DetailTable
                label="접속 세션"
                columns={['기기', '접속 시각', '마지막 활동', '상태', '관리']}
                rows={s.sessions.map(item => [
                  item.device,
                  this.format(item.connectedAt),
                  this.format(item.lastActive),
                  {status: item.current ? '현재 세션' : '접속 중', tone: item.current ? 'good' : 'neutral'},
                  <button key={item.id} onClick={() => (item.current ? this.props.onLogout() : this.begin('revoke', item))}>
                    {item.current ? '로그아웃' : '세션 종료'}
                  </button>
                ])}
                empty="접속 세션이 없습니다."
              />
            </Section>
          </RecordFrame>
        ) : (
          <RecordFrame
            label={s.mode === 'profile' ? '내 정보 수정' : s.mode === 'password' ? '비밀번호 변경' : '접속 세션 종료'}
            title={s.mode === 'profile' ? '내 정보 수정' : s.mode === 'password' ? '비밀번호 변경' : '접속 세션 종료'}
            actions={
              <button disabled={s.busy} onClick={this.cancel}>
                취소
              </button>
            }
            footer={
              <>
                <button type="button" disabled={s.busy} onClick={this.cancel}>
                  취소
                </button>
                <div className="grow" />
                {s.stage && (
                  <button
                    type="button"
                    disabled={s.busy}
                    onClick={() => this.setState({stage: false, current: '', next: '', confirmation: '', error: '', fields: {}})}
                  >
                    계속 편집
                  </button>
                )}
                {/* 1단계 [다음]에서 입력을 검사하고, 2단계에서 한 번 더 확인한 뒤 실행한다. */}
                <button className="primary" type="submit" form="account-form" disabled={s.busy}>
                  {s.busy ? '처리 중…' : s.stage ? action : '다음'}
                </button>
              </>
            }
          >
            <form id="account-form" onSubmit={this.submit} noValidate>
              {s.mode === 'profile' && !s.stage ? (
                <FormSection title="기본 정보" note="본인 정보만 바꿀 수 있습니다. 권한 그룹은 관리자가 바꿉니다.">
                  <label>
                    계정 ID
                    <input disabled value={p.id} />
                  </label>
                  <label>
                    권한 그룹
                    <input disabled value={p.role} />
                  </label>
                  {this.field('name', '직원명', true, 'text', 80)}
                  {this.optionalField('email', '이메일')}
                  {this.optionalField('phone', '전화번호')}
                </FormSection>
              ) : s.mode === 'profile' ? (
                <>
                  <Section title="바꿀 내용">
                    <DetailFields
                      fields={[
                        ['직원명', s.name],
                        ['이메일', s.emailMode === 'keep' ? '기존 값 유지' : s.emailMode === 'clear' ? '삭제' : s.email],
                        ['전화번호', s.phoneMode === 'keep' ? '기존 값 유지' : s.phoneMode === 'clear' ? '삭제' : s.phone]
                      ]}
                    />
                  </Section>
                  <FormSection title="본인 확인" note="바꿀 내용을 확인하고 현재 비밀번호를 입력하세요.">
                    {this.field('current', '현재 비밀번호', true, 'password')}
                  </FormSection>
                </>
              ) : s.mode === 'password' ? (
                <FormSection title="비밀번호" note="바꾸면 모든 접속 세션이 종료되고 새 비밀번호로 다시 로그인합니다.">
                  {this.field('current', '현재 비밀번호', true, 'password')}
                  {this.field('next', '새 비밀번호', true, 'password')}
                  {this.field('confirmation', '새 비밀번호 확인', true, 'password')}
                </FormSection>
              ) : (
                <>
                  <Section title="종료할 세션">
                    <DetailFields
                      fields={[
                        ['기기', s.target?.device || '—'],
                        ['접속 시각', this.format(s.target?.connectedAt || '')]
                      ]}
                    />
                  </Section>
                  <FormSection title="종료 정보">
                    {this.field('reason', '종료 사유', true, 'text', 500)}
                    {this.field('current', '현재 비밀번호', true, 'password')}
                  </FormSection>
                </>
              )}
            </form>
            {s.stage && s.mode === 'password' && (
              <Feedback kind="warning">비밀번호를 바꾸고 모든 접속 세션을 종료합니다. 맞으면 [비밀번호 변경]을 누르세요.</Feedback>
            )}
            {s.stage && s.mode === 'revoke' && <Feedback kind="warning">선택한 접속 세션을 종료합니다. 맞으면 [세션 종료]를 누르세요.</Feedback>}
            {s.error && <Feedback kind="error">{s.error}</Feedback>}
          </RecordFrame>
        )}
      </div>
    );
  }
}

import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {AccountOverview} from '../components/AccountOverview';
import type {AccountFormHooks} from '../components/AccountFormFrame';
import {MfaReplaceForm} from '../components/MfaReplaceForm';
import {PasswordForm} from '../components/PasswordForm';
import {ProfileForm} from '../components/ProfileForm';
import {SessionEndForm} from '../components/SessionEndForm';
import {AccountError, accountMessage, type AccountPort, type AccountProfile, type AccountSession} from '../model/account';

type Mode = 'view' | 'profile' | 'password' | 'mfa' | 'session';
interface Props {
  port: AccountPort;
  initialMode: 'view' | 'password';
  onGuard: (dirty: boolean, saving: boolean) => void;
  /** 수정 화면을 떠날 때 저장하지 않은 입력을 버릴지 확인한다. */
  requestLeave: (action: () => void) => void;
  onProfile: (p: AccountProfile) => void;
  /** 모든 접속이 끝났다. 안내를 보이며 로그인 화면으로 간다. */
  onExpired: (notice: string) => void;
  onLogout: () => void;
}
interface State {
  profile: AccountProfile | null;
  sessions: readonly AccountSession[];
  loading: boolean;
  mode: Mode;
  target: AccountSession | null;
  error: string;
  notice: string;
}

/**
 * 내 계정. 로그인한 본인의 정보와 접속만 다루며 대상 계정을 고르지 않는다.
 * 정보 수정은 조회 화면 자리에서 하고, 보여 줄 기존 값이 없는 한 번짜리 작업(비밀번호·추가 인증·세션 종료)만 팝업으로 한다(04 U124).
 * 이 화면은 전환, 변경 뒤 다시 조회, 세션 종료 처리를 맡는다.
 */
export class AccountPage extends React.Component<Props, State> {
  state: State = {profile: null, sessions: [], loading: true, mode: 'view', target: null, error: '', notice: ''};
  private alive = false;
  private epoch = 0;
  componentDidMount() {
    this.alive = true;
    void this.load(this.props.initialMode);
  }
  componentWillUnmount() {
    this.alive = false;
    this.epoch++;
  }
  /** 본인 정보와 접속을 함께 읽는다. 늦게 온 응답은 버린다. */
  private load = async (mode: Mode = 'view', notice = '') => {
    const epoch = ++this.epoch;
    this.setState({loading: true, error: '', notice, profile: null, sessions: [], target: null});
    try {
      const [profile, sessions] = await Promise.all([this.props.port.profile(), this.props.port.sessions()]);
      if (this.alive && epoch === this.epoch) this.setState({profile, sessions, loading: false, mode});
    } catch (e) {
      if (this.alive && epoch === this.epoch && !this.failed(e)) this.close(accountMessage(e));
    }
  };
  private open = (mode: Mode, target: AccountSession | null = null) => {
    this.props.onGuard(false, false);
    this.setState({mode, target, notice: ''});
  };
  /** 조회 내용을 지우고 오류만 보인다. 다시 조회해야 계속할 수 있다. */
  private close = (error: string) => {
    this.props.onGuard(false, false);
    this.setState({loading: false, mode: 'view', target: null, profile: null, sessions: [], notice: '', error});
  };
  /** 입력을 고쳐서 해결할 수 없는 오류만 맡는다. */
  private failed = (e: unknown) => {
    const code = e instanceof AccountError ? e.code : 'UNKNOWN';
    if (code === 'REAUTH' || code === 'VALIDATION') return false;
    if (code === 'AUTH') {
      this.props.onGuard(false, false);
      this.props.onExpired(accountMessage(new AccountError('AUTH')));
    } else this.close(accountMessage(e));
    return true;
  };
  /** 변경을 마쳤다. 입력 보호를 풀고 바뀐 내용을 다시 읽는다. */
  private finished = async (notice: string) => {
    if (!this.alive) return;
    this.props.onGuard(false, false);
    await this.load('view', notice);
  };
  private ended = (notice: string) => {
    if (!this.alive) return;
    this.props.onGuard(false, false);
    this.props.onExpired(notice);
  };

  private form(profile: AccountProfile) {
    const {port} = this.props;
    const {mode, target} = this.state;
    const hooks: AccountFormHooks = {
      onGuard: this.props.onGuard,
      onCancel: () => this.open('view'),
      onFailed: this.failed
    };
    switch (mode) {
      case 'profile':
        return (
          <ProfileForm
            {...hooks}
            onCancel={() => this.props.requestLeave(hooks.onCancel)}
            profile={profile}
            onSave={async (change, password) => {
              const saved = await port.update(change, password, profile.revision);
              if (this.alive) this.props.onProfile(saved);
              await this.finished('내 정보가 변경되었습니다.');
            }}
          />
        );
      case 'password':
        return (
          <PasswordForm
            {...hooks}
            onChange={async change => {
              await port.changePassword(change);
              this.ended('비밀번호가 변경되었습니다. 새 비밀번호로 로그인하세요.');
            }}
          />
        );
      case 'mfa':
        return <MfaReplaceForm enrolled={profile.mfaEnabled} {...hooks} port={port} onDone={() => this.ended('추가 인증을 설정했습니다. 새 인증 앱의 코드로 로그인하세요.')} />;
      case 'session':
        return target && (
          <SessionEndForm
            {...hooks}
            target={target}
            onEnd={async (reason, password) => {
              await port.revokeSession(target.id, reason, password);
              await this.finished('선택한 접속 세션이 종료되었습니다.');
            }}
          />
        );
      default:
        return null;
    }
  }
  render() {
    const {profile, sessions, loading, error, notice} = this.state;
    if (loading)
      return (
        <section className="panel empty" role="status">
          계정 정보를 조회하는 중입니다…
        </section>
      );
    if (!profile)
      return (
        <section className="panel account-panel">
          <Feedback kind="error">{error}</Feedback>
          <button onClick={() => void this.load(this.props.initialMode)}>다시 조회</button>
        </section>
      );
    return (
      <div className="account-workspace">
        {notice && <Feedback kind="success">{notice}</Feedback>}
        {this.state.mode !== 'profile' && (
          <AccountOverview
            profile={profile}
            sessions={sessions}
            onEdit={() => this.open('profile')}
            onPassword={() => this.open('password')}
            onMfa={() => this.open('mfa')}
            onReload={() => void this.load()}
            onLogout={this.props.onLogout}
            onEnd={item => this.open('session', item)}
          />
        )}
        {this.form(profile)}
      </div>
    );
  }
}

import * as React from 'react';
import type {FieldErrors} from '../../../shared/api/account-contract';
import {SignInError, type SignInStep} from '../../../shared/api/contracts/sign-in';
import type {Session, UiPort} from '../../../shared/api/ui-port';
import {resolvePurpose} from '../../../shared/config/product-identity';
import {messageText} from '../../../shared/messages/catalog';
import {ProductBrand} from '../../../shared/ui/ProductBrand';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecoveryCodeList} from '../../../shared/ui/forms/RecoveryCodeList';
import {CredentialStep} from '../components/CredentialStep';
import {FlowArt, GateMark} from '../components/LoginArt';
import {MfaStep} from '../components/MfaStep';
import {PasswordStep} from '../components/PasswordStep';

interface Props {
  port: UiPort;
  notice?: string;
  /** 일회용 설정 링크의 값. 있으면 비밀번호 설정부터 시작한다. */
  consumeSetup?: () => string | undefined;
  onLogin: (session: Session) => void;
}
/** 지금 보이는 단계. 처음과 설정 링크를 빼면 모두 서버가 정한 단계다. */
type View = {readonly stage: 'START'} | {readonly stage: 'SETUP'; readonly token: string} | Exclude<SignInStep, {stage: 'AUTHENTICATED'}>;
interface State {
  view: View;
  id: string;
  busy: boolean;
  error: string;
  fields: FieldErrors;
  notice: string;
}
const START: View = {stage: 'START'};
const titles: Record<View['stage'], readonly [title: string, guide: string]> = {
  START: ['로그인', '발급받은 운영 계정으로 접속하세요.'],
  MFA: ['추가 인증', '인증 앱에 표시된 코드를 입력하세요.'],
  ENROLL: ['추가 인증 등록', '로그인할 때 쓸 인증 앱을 등록합니다.'],
  RECOVERY_CODES: ['복구 코드 보관', '인증 앱을 쓸 수 없을 때 한 번씩 쓰는 코드입니다. 이 화면에서만 볼 수 있습니다.'],
  CHANGE_PASSWORD: ['비밀번호 변경', '처음 로그인했거나 비밀번호가 만료되어 새로 정해야 합니다.'],
  SETUP: ['비밀번호 설정', '받은 링크로 새 비밀번호를 정합니다.']
};

/**
 * 운영 콘솔 로그인. 비밀번호 확인 → 최초·만료 변경 → 추가 인증(최초 등록 포함) 순서는 서버가 정하고, 이 화면은 받은 단계만 보인다.
 * 비밀번호와 코드는 단계별 입력 칸에만 두며 제출하면 지운다. 인증이 끝나기 전에는 업무 화면을 그리지 않는다.
 */
export class LoginPage extends React.Component<Props, State> {
  private initialState(): State {
    const token = this.props.consumeSetup?.();
    return {
    view: token ? {stage: 'SETUP', token} : START,
    // 검토 포트만 입력 편의값을 준다. 제품 소스와 번들에는 계정이나 비밀번호를 두지 않는다.
    id: this.props.port.signInPrefill?.id ?? '',
    busy: false,
    error: token === '' ? '설정 링크 형식을 확인한 뒤 다시 열어 주세요.' : '',
    fields: {},
    notice: this.props.notice ?? ''
    };
  }
  state: State = this.initialState();
  private alive = false;
  componentDidMount() {
    this.alive = true;
  }
  componentWillUnmount() {
    this.alive = false;
  }

  /** 단계 하나를 처리하고 서버가 정한 다음 단계로 간다. work가 안내 문구를 돌려주면 처음부터 다시 로그인한다. */
  private run = async (work: () => Promise<SignInStep | string>) => {
    if (this.state.busy) return;
    this.setState({busy: true, error: '', fields: {}, notice: ''});
    try {
      const next = await work();
      if (!this.alive) return;
      if (typeof next === 'string') this.setState({view: START, busy: false, notice: next});
      else if (next.stage === 'AUTHENTICATED') this.props.onLogin(next.session);
      else this.setState({view: next, busy: false});
    } catch (e) {
      if (!this.alive) return;
      const failure = e instanceof SignInError ? e : new SignInError(messageText({}, 'UI.SERVER_UNREACHABLE'));
      this.setState(s => ({busy: false, error: failure.message, fields: failure.fields, view: failure.restart ? START : s.view}));
    }
  };
  /** 남은 인증 단계를 버리고 처음으로 돌아간다. 제한 세션은 곧 만료되므로 서버 응답이 실패해도 화면은 돌아간다. */
  private cancel = async () => {
    if (this.state.busy) return;
    // 취소 응답의 쿠키 정리가 다음 로그인 응답보다 늦어지지 않게 한다.
    this.setState({busy: true});
    try {
      await this.props.port.signIn.signOut();
    } catch {
      // 제한 세션은 만료되며 다음 로그인은 새 인증 절차로 시작한다.
    } finally {
      if (this.alive) this.setState({view: START, busy: false, error: '', fields: {}, notice: ''});
    }
  };

  private step() {
    const {signIn} = this.props.port;
    const {view, busy, fields, id} = this.state;
    switch (view.stage) {
      case 'START':
        return (
          <CredentialStep
            id={id}
            prefill={this.props.port.signInPrefill?.password}
            busy={busy}
            onId={next => this.setState({id: next})}
            onSubmit={password => void this.run(() => signIn.start(id.trim(), password))}
          />
        );
      case 'MFA':
      case 'ENROLL':
        return (
          <MfaStep
            enrollment={view.stage === 'ENROLL' ? view.enrollment : undefined}
            busy={busy}
            onSubmit={(code, recovery) => void this.run(() => signIn.verify(code, recovery))}
            onCancel={this.cancel}
          />
        );
      case 'CHANGE_PASSWORD':
      case 'SETUP':
        return (
          <PasswordStep
            askCurrent={view.stage === 'CHANGE_PASSWORD'}
            busy={busy}
            errors={fields}
            onSubmit={change =>
              void this.run(async () => {
                if (view.stage === 'SETUP') await signIn.setup(view.token, change.next, change.confirmation);
                else await signIn.changePassword(change);
                return '비밀번호를 저장했습니다. 새 비밀번호로 로그인하세요.';
              })
            }
            onCancel={this.cancel}
          />
        );
      case 'RECOVERY_CODES':
        return (
          <RecoveryCodeList codes={view.recoveryCodes}>
            {kept => (
              <button type="button" className="primary login-button" disabled={!kept} onClick={() => this.props.onLogin(view.session)}>
                운영 콘솔 열기
              </button>
            )}
          </RecoveryCodeList>
        );
    }
  }

  render() {
    const {view, error, notice} = this.state;
    const [title, guide] = titles[view.stage];
    return (
      // 화면 전체가 연계 흐름이고 로그인 카드가 게이트웨이 자리에 놓인다(좌우 반 나눔 대신 한 장면).
      <main className="login-layout">
        <FlowArt />
        <header className="login-top">
          <div className="brand-mark">
            <ProductBrand purpose={resolvePurpose(this.props.port.purpose)} badge="Console" />
          </div>
        </header>
        <span className="login-edge src" aria-hidden="true">
          SRC
        </span>
        <span className="login-edge tgt" aria-hidden="true">
          TGT
        </span>
        <section className="login-card" aria-labelledby="login-title">
          {/* 심볼 옆에 제목·안내를 두 줄로(위아래로 쌓는 것보다 한 덩어리로 읽힌다). */}
          <div className="login-head">
            <GateMark />
            <div>
              <h2 id="login-title">{title}</h2>
              <p className="muted">{guide}</p>
            </div>
          </div>
          {notice && <Feedback kind="success">{notice}</Feedback>}
          {error && <Feedback kind="error">{error}</Feedback>}
          {this.step()}
        </section>
        {/* 배경 흐름 그림(SRC → JAG → TGT)과 짝을 이루는 짧은 영문 한 줄. 긴 소개 문장은 두지 않는다(04 U95). */}
        <section className="brand-copy" aria-label="제품 소개">
          <h1>Every flow, in one view.</h1>
          <p>Route, secure and trace enterprise integrations from a single console.</p>
        </section>
        <footer className="login-foot">© UtiliLabs · Java Application Gateway</footer>
      </main>
    );
  }
}

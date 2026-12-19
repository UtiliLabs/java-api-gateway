import {messageText} from '../../../shared/messages/catalog';
import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {Session, UiPort} from '../../../shared/api/ui-port';
import {resolvePurpose} from '../../../shared/config/product-identity';
import {ProductBrand} from '../../../shared/ui/ProductBrand';
interface Props {
  port: UiPort;
  notice?: string;
  onLogin: (session: Session) => void;
}
interface State {
  id: string;
  password: string;
  busy: boolean;
  error: string;
}
/** 운영 콘솔 로그인 진입점. 비밀번호는 화면 상태에만 두고 제출 직후 제거한다. */
export class LoginPage extends React.Component<Props, State> {
  // 검토 포트만 입력 편의값을 주입한다. 운영 소스·번들에는 어떤 계정/비밀번호 리터럴도 두지 않는다(REQUIREMENTS §2.3).
  state: State = {
    id: this.props.port.signInPrefill?.id ?? '',
    password: this.props.port.signInPrefill?.password ?? '',
    busy: false,
    error: ''
  };
  private submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (this.state.busy) return;
    const {id, password} = this.state;
    this.setState({busy: true, error: '', password: ''});
    try {
      this.props.onLogin(await this.props.port.signIn(id.trim(), password));
    } catch (e) {
      this.setState({busy: false, error: messageText({}, 'UI.LOGIN_FAILED')});
    }
  };
  render() {
    return (
      <main className="login-layout">
        <section className="login-brand">
          <div className="brand-mark">
            <ProductBrand purpose={resolvePurpose(this.props.port.purpose)} badge="CONSOLE" />
          </div>
          <div className="login-art" aria-hidden="true">
            <div className="orbit o1" />
            <div className="orbit o2" />
            <div className="orbit o3" />
            <div className="art-core">JAG</div>
          </div>
          <div className="brand-copy">
            <div className="eyebrow">UTILILABS · JAVA API GATEWAY</div>
            <h1>
              하나의 연결,
              <br />
              명확한 운영.
            </h1>
            <p>
              API 연계부터 인증, 거래 추적, 인스턴스 운영까지
              <br />
              게이트웨이의 모든 흐름을 한곳에서 보고 제어합니다.
            </p>
          </div>
          <div className="brand-footer">UtiliLabs · Java API Gateway</div>
        </section>
        <section className="login-side">
          <form className="login-card" onSubmit={this.submit}>
            <span className="eyebrow blue">OPERATIONS CONSOLE</span>
            <h2>로그인</h2>
            <p className="muted">발급받은 운영 계정으로 접속하세요.</p>
            {this.props.notice && <Feedback kind="success">{this.props.notice}</Feedback>}
            <label>
              아이디
              <input
                name="username"
                autoComplete="username"
                required
                value={this.state.id}
                onChange={e => this.setState({id: e.target.value})}
                placeholder="아이디 입력"
              />
            </label>
            <label>
              비밀번호
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={this.state.password}
                onChange={e => this.setState({password: e.target.value})}
                placeholder="비밀번호 입력"
              />
            </label>
            {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
            <button className="primary login-button" disabled={this.state.busy} type="submit">
              {this.state.busy ? '확인 중…' : '로그인'}
            </button>
            <p className="fine login-copyright">© UtiliLabs · Java API Gateway</p>
          </form>
        </section>
      </main>
    );
  }
}

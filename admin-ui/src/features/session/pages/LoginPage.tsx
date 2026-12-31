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
        <form className="login-card" onSubmit={this.submit}>
          {/* 심볼 옆에 제목·안내를 두 줄로(위아래로 쌓는 것보다 한 덩어리로 읽힌다). */}
          <div className="login-head">
            <GateMark />
            <div>
              <h2>로그인</h2>
              <p className="muted">발급받은 운영 계정으로 접속하세요.</p>
            </div>
          </div>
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
          <p className="login-help">계정이 잠겼거나 비밀번호를 잊었다면 시스템 관리자에게 초기화를 요청하세요.</p>
        </form>
        {/* 문구는 화면의 흐름(SRC → JAG → TGT)과 짝: 제품이 실제로 해 주는 일(거래가 어디서 와서 어디로 가는지 보임)을 말한다. */}
        <section className="brand-copy" aria-label="제품 소개">
          <h1>
            어디서 들어와 어디로 나가는지,
            <br />
            모든 흐름이 보입니다.
          </h1>
          <p>거래 등록부터 인증·호출량 제어, 거래 추적, 인스턴스 반영까지 게이트웨이 운영을 이 콘솔 하나로 처리합니다.</p>
        </section>
        <footer className="login-foot">© UtiliLabs · Java Application Gateway</footer>
      </main>
    );
  }
}

/**
 * 로그인 배경 그림(장식, 읽기 도구에서 숨김): 왼쪽 여러 SRC에서 들어온 선이 화면 가운데(로그인 카드 = 게이트웨이)로 모였다가
 * 오른쪽 TGT로 흩어진다. 화면 비율이 달라도 가운데가 카드 뒤에 오도록 slice로 채우고, 가장자리는 CSS 마스크로 흐린다.
 */
const sources = [70, 160, 250, 340, 430, 520, 610, 700, 800];
const targets = [120, 230, 340, 450, 560, 670, 780];
const inbound = (y: number) => `M-40 ${y} C 360 ${y}, 520 450, 800 450`;
const outbound = (y: number) => `M800 450 C 1080 450, 1240 ${y}, 1640 ${y}`;
/** SRC에서 게이트웨이를 지나 TGT까지 이어진 한 길(색이 바뀌지 않고 통과함을 보인다). */
const through = (from: number, to: number) => inbound(from) + outbound(to).replace('M800 450', '');
/** [SRC 줄, TGT 줄, 통과 시간(초)]. 여섯 흐름이 서로 다른 길·속도로 지나간다. */
const routes: readonly (readonly [number, number, number])[] = [
  [0, 4, 8.5],
  [2, 1, 7.2],
  [3, 6, 9.1],
  [5, 0, 7.8],
  [6, 3, 8.8],
  [8, 2, 7.5]
];
/** 네 갈래 반짝임(원점 중심, 반지름 11). */
const STAR = 'M0 -11 C 1.3 -3, 3 -1.3, 11 0 C 3 1.3, 1.3 3, 0 11 C -1.3 3, -3 1.3, -11 0 C -3 -1.3, -1.3 -3, 0 -11 Z';
function FlowArt() {
  return (
    <svg className="login-flow" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g className="flow-lines">
        {sources.map(y => (
          <path key={'i' + y} d={inbound(y)} />
        ))}
        {targets.map(y => (
          <path key={'o' + y} d={outbound(y)} />
        ))}
      </g>
      {/* 흐름마다 색 하나: 들어온 길과 나가는 길이 같은 색으로 은은히 이어지고, 같은 색 원과 별이 그 길을 따라 지나간다
          (무엇이 어디로 가는지 눈으로 따라감). 시작 시각을 음수로 엇갈려 처음부터 흐르는 중으로 보인다(움직임 줄이기면 길만 남음). */}
      <g className="flow-packets">
        {routes.map(([from, to, dur], i) => {
          const d = through(sources[from], targets[to]);
          const begin = (i * 1.37) % dur;
          const move = (shift: number) => <animateMotion path={d} dur={`${dur}s`} begin={`-${begin + shift}s`} repeatCount="indefinite" />;
          return (
            <g key={from} className={`flow-c${i + 1}`}>
              <path className="lane" d={d} />
              <g className="mark">
                <circle className="halo" r="13" />
                <circle className="dot" r="5.5" />
                {move(0)}
              </g>
              <g className="mark">
                <path className="star" d={STAR} />
                {move(dur / 2)}
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** 제품 심볼: 여러 SRC 세 갈래가 관문 하나를 지나 한 길로 대상(점)에 닿는다. 글자 로고 대신 카드 머리에 작게 둔다. */
function GateMark() {
  return (
    <span className="login-mark" aria-hidden="true">
      <svg viewBox="0 0 44 44" focusable="false">
        <path d="M8 12.5 C 15 12.5, 15.5 22, 21 22 M8 22 H21 M8 31.5 C 15 31.5, 15.5 22, 21 22" />
        <path d="M26 22 H33" />
        <rect x="20.5" y="14" width="5.5" height="16" rx="2.75" />
        <circle cx="35.5" cy="22" r="2.6" />
      </svg>
    </span>
  );
}

import {messageText} from '../../../shared/messages/catalog';
import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {PortUnavailableError,Session,UiPort} from '../../../shared/api/ui-port';
interface Props {port:UiPort;notice?:string;onLogin:(session:Session)=>void}
interface State {id:string;password:string;busy:boolean;error:string}
/** 관리자 로그인 진입점. 비밀번호는 화면 상태에만 두고 제출 직후 제거한다. */
export class LoginPage extends React.Component<Props,State>{
  state:State={id:this.props.port.reviewCredentials?.id??'',password:this.props.port.reviewCredentials?.password??'',busy:false,error:''};
  /** 자격 실패와 포트 미연결을 구분한다. 미연결은 내부 오류 원문 없이 안전한 사유만 표시한다. */
  private submit=async(e:React.FormEvent)=>{e.preventDefault();if(this.state.busy)return;const {id,password}=this.state;this.setState({busy:true,error:'',password:''});try{this.props.onLogin(await this.props.port.signIn(id.trim(),password));}catch(e){this.setState({busy:false,error:e instanceof PortUnavailableError?e.message:messageText({},'UI.LOGIN_FAILED')});}};
  render(){return <main className="login-layout"><section className="login-brand"><div className="brand-mark">JAG <span>{this.props.port.gatewayPurpose??'Gate Way'}</span></div><div className="login-art" aria-hidden="true"><div className="orbit o1"/><div className="orbit o2"/><div className="orbit o3"/><div className="art-core">JAG</div></div><div className="brand-copy"><div className="eyebrow">UTILILABS · JAVA API GATEWAY</div><h1>하나의 연결,<br/>명확한 운영.</h1><p>API 연계, 인증 정책, 거래 추적과 시스템 운영을<br/>하나의 관리자 화면에서 관리합니다.</p></div><div className="brand-footer">UtiliLabs · Java API Gateway</div></section><section className="login-side"><form className="login-card" onSubmit={this.submit}><span className="eyebrow blue">관리자 콘솔</span><h2>관리자 로그인</h2><p className="muted">관리자 계정으로 로그인하세요.</p>{this.props.notice&&<Feedback kind="success">{this.props.notice}</Feedback>}<label>아이디<input name="username" autoComplete="username" required value={this.state.id} onChange={e=>this.setState({id:e.target.value})} placeholder="아이디 입력"/></label><label>비밀번호<input name="password" type="password" autoComplete="current-password" required value={this.state.password} onChange={e=>this.setState({password:e.target.value})} placeholder="비밀번호 입력"/></label>{this.state.error&&<Feedback kind="error">{this.state.error}</Feedback>}<button className="primary login-button" disabled={this.state.busy} type="submit">{this.state.busy?'확인 중…':'로그인'}</button><p className="fine login-copyright">© UtiliLabs · Java API Gateway</p></form></section></main>}
}

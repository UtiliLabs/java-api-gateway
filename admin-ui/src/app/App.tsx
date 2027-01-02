import {type CodeBook} from '../shared/codes/code-book';
import {codesForModules, effectiveModules, menuEnabled} from '../shared/config/feature-modules';
import {messageText} from '../shared/messages/catalog';
import * as React from 'react';
import type {Session, UiPort} from '../shared/api/ui-port';
import {LoginPage} from '../features/session/pages/LoginPage';
import {productName, resolvePurpose} from '../shared/config/product-identity';
import {Workspace} from './shell/Workspace';
import {SessionCatalogs} from './shell/session-catalogs';
import {createNavigation} from './router/workspace-navigation';
import {sessionScopedReset, type WorkspaceState as State, type ReviewDesign} from './shell/workspace-state';
export type {ReviewDesign, ReviewViewProps} from './shell/workspace-state';

/** 공통 세션·라우팅 조립. 업무 데이터는 UiPort 이외의 경로로 접근하지 않는다. */
interface Props {
  port: UiPort;
  reviewDesign?: ReviewDesign;
  /** 화면을 열 때 서버에 남아 있던 로그인. */
  initialSession?: Session | null;
  /** 비밀번호 설정 링크의 값. 있으면 로그인 상태와 관계없이 설정 화면부터 연다. */
  consumeSetup?: () => string | undefined;
}
export class App extends React.Component<Props, State> {
  state: State = {
    design: false,
    messages: {},
    codes: {},
    session: this.props.initialSession ?? null,
    id: 'dashboard',
    error: '',
    confirmation: null,
    leaving: false,
    logoutFailed: false,
    loginNotice: '',
    menuNodes: null,
    menuError: '',
    dataRevision: 0
  };
  private catalogs = new SessionCatalogs(this.props.port, () => this.state, this.setState.bind(this), () => this.forceUpdate());
  private dirty = false;
  private saving = false;
  componentDidMount() {
    // 브라우저 탭에서도 용도별 게이트웨이를 구분한다(표시 전용).
    document.title = `${productName(resolvePurpose(this.props.port.purpose))} · 관리자`;
    window.addEventListener('beforeunload', this.beforeUnload);
    document.addEventListener('visibilitychange', this.recheck);
    window.addEventListener('pageshow', this.restore);
    window.addEventListener('pagehide', this.hide);
    this.props.port.signIn.onEnded(this.sessionEnded);
    if (this.state.session) this.loadCatalogs();
  }
  componentWillUnmount() {
    this.catalogs.clear();
    window.removeEventListener('beforeunload', this.beforeUnload);
    document.removeEventListener('visibilitychange', this.recheck);
    window.removeEventListener('pageshow', this.restore);
    window.removeEventListener('pagehide', this.hide);
  }
  /** 뒤로 가기 캐시로 복귀할 때 이전 보호 화면을 먼저 노출하지 않는다. */
  private hide = (event: PageTransitionEvent) => {
    if (event.persisted) document.documentElement.hidden = true;
  };
  private restore = (event: PageTransitionEvent) => {
    if (event.persisted) location.reload();
  };
  /** 로그인한 뒤 메뉴·공통 코드·문구를 읽는다. */
  private loadCatalogs = () => {
    void this.catalogs.reloadMenu();
    void this.catalogs.reloadMessages();
  };
  private checking = false;
  /**
   * 이 탭으로 돌아올 때 로그인 상태를 다시 확인한다. 다른 탭에서 로그아웃했거나 계정이 바뀌었으면 보호 화면을 지우고,
   * 권한만 바뀌었으면 메뉴와 버튼을 새 권한으로 다시 그린다. 연결 실패는 다음 업무 요청이 알린다.
   */
  private recheck = async () => {
    const held = this.state.session;
    if (document.visibilityState !== 'visible' || !held || this.saving || this.checking) return;
    this.checking = true;
    try {
      const now = await this.props.port.signIn.current();
      if (this.state.session !== held || this.saving || this.state.leaving) return;
      if (now?.name !== held.name) this.expire(messageText(this.state.messages, now ? 'UI.SESSION_CHANGED' : 'UI.SESSION_ENDED'));
      else if (JSON.stringify([now.environment, now.group, now.role, now.permissions, now.modules]) !==
               JSON.stringify([held.environment, held.group, held.role, held.permissions, held.modules])) {
        // 기존 상세와 폼은 저장 당시의 권한을 보관하므로 새 권한으로 다시 열도록 한다.
        this.guard(false, false);
        this.setState({
          ...sessionScopedReset, session: now, id: 'dashboard', menuNodes: null, confirmation: null,
          error: '', design: false, dataRevision: this.state.dataRevision + 1
        }, this.loadCatalogs);
      } else {
        if (now.displayName !== held.displayName) this.setState({session: now});
        void this.catalogs.reloadMessages();
      }
    } catch {
      /* 다음 요청이 같은 문제를 안내한다 */
    } finally {
      this.checking = false;
    }
  };
  /** 저장 중 이동을 차단하고 미저장 입력은 브라우저 종료 시에도 보호한다. */
  private beforeUnload = (e: BeforeUnloadEvent) => {
    if (this.dirty || this.saving) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  private guard = (dirty: boolean, saving: boolean) => {
    this.dirty = dirty;
    this.saving = saving;
    if (!saving && this.ended) this.sessionEnded();
  };
  private ended = false;
  /** 서버가 세션이 끝났다고 답했다. 저장 중이거나 한 번만 보이는 값을 보관하는 중이면 그 화면이 끝난 뒤에 로그인으로 보낸다. */
  private sessionEnded = () => {
    this.ended = this.saving;
    if (!this.ended) this.expire(messageText(this.state.messages, 'UI.SESSION_ENDED'));
  };
  /** 페이지 이탈·취소·로그아웃을 단일 확인 정책으로 처리한다. */
  private requestLeave = (run: () => void, logout = false) => {
    if (this.saving || this.state.leaving || this.state.confirmation) return;
    if (this.dirty || logout) {
      this.setState({
        confirmation: {
          title: messageText(this.state.messages, logout ? 'UI.LOGOUT_TITLE' : 'UI.LEAVE_TITLE'),
          message: messageText(
            this.state.messages,
            this.dirty ? (logout ? 'UI.LOGOUT_DIRTY' : 'UI.LEAVE_DIRTY') : 'UI.LOGOUT_CONFIRM'
          ),
          label: logout ? '로그아웃' : '변경 취소',
          run
        }
      });
      return;
    }
    run();
  };
  /** 메뉴가 이 설치에서 쓸 수 있는 기능인가: 켜진 기능 모듈(04 U71)과 통계 수집 여부를 함께 본다. */
  private featureOn = (id: string) =>
    menuEnabled(id, effectiveModules(this.state.session?.modules)) && (id !== 'statistics' || !!this.props.port.statistics?.enabled());
  /** 꺼진 기능 모듈의 선택 값을 뺀 공통 코드. 화면의 모든 CodeOptions가 이 값을 쓴다. */
  private moduleCodes(): CodeBook {
    const key = this.state.session?.modules?.join(',') ?? '*';
    if (this.codeCache?.src !== this.state.codes || this.codeCache.key !== key)
      this.codeCache = {src: this.state.codes, key, out: codesForModules(this.state.codes, effectiveModules(this.state.session?.modules))};
    return this.codeCache.out;
  }
  private codeCache?: {src: CodeBook; key: string; out: CodeBook};
  private navigation = createNavigation(() => this.state, this.setState.bind(this), this.guard, this.requestLeave, this.featureOn);
  private logout = () => this.requestLeave(() => void this.signOut(), true);
  /** 비밀번호 변경 또는 권위 세션 종료 후 보호 화면과 입력을 모두 폐기한다. */
  private expire = (loginNotice: string) => {
    this.ended = false;
    if (!this.state.session) return;
    this.catalogs.clear();
    this.codeCache = undefined;
    this.guard(false, false);
    this.setState({
      design: false,
      messages: {},
      codes: {},
      session: null,
      id: 'dashboard',
      error: '',
      confirmation: null,
      leaving: false,
      logoutFailed: false,
      loginNotice,
      menuNodes: null,
      menuError: '',
      // 열린 입력·상세·조치·이동 조건·안내를 모두 버린다. 다음 계정이 이전 세션의 편집 화면이나 대상 ID를 이어받지 않게 한다.
      ...sessionScopedReset
    });
  };
  /** 로그아웃 결과가 불확실하면 보호 화면을 제거하고 재시도만 허용한다. */
  private signOut = async () => {
    if (this.state.leaving) return;
    this.setState({leaving: true, error: ''});
    try {
      await this.props.port.signIn.signOut();
      this.expire('');
    } catch {
      this.setState({error: messageText(this.state.messages, 'UI.LOGOUT_UNKNOWN'), leaving: false, logoutFailed: true});
    }
  };
  render() {
    const session = this.state.session;
    if (!session)
      return (
        <LoginPage
          port={this.props.port}
          notice={this.state.loginNotice}
          consumeSetup={this.props.consumeSetup}
          onLogin={session =>
            this.setState(
              // 새 세션은 빈 화면에서 시작한다(이전 세션의 입력 화면·상세·조건이 남아 있어도 열지 않는다).
              {session, id: 'dashboard', error: '', loginNotice: '', menuNodes: null, menuError: '', ...sessionScopedReset},
              this.loadCatalogs
            )
          }
        />
      );
    if (this.state.logoutFailed || this.state.leaving)
      return (
        <main className="session-lock">
          <section className="panel record-body">
            <h2>로그아웃</h2>
            <p>{this.state.leaving ? '세션을 종료하고 있습니다.' : this.state.error}</p>
            <button className="primary" disabled={this.state.leaving} onClick={() => void this.signOut()}>
              다시 시도
            </button>
          </section>
        </main>
      );
    return (
      <Workspace
        state={this.state} session={session} port={this.props.port} reviewDesign={this.props.reviewDesign}
        codes={this.moduleCodes()} navigation={this.navigation} featureOn={this.featureOn}
        guard={this.guard} requestLeave={this.requestLeave} logout={this.logout} expire={this.expire}
        dismiss={run => this.setState({confirmation: null}, run)}
        rememberChannels={dashboardSelection => this.setState({dashboardSelection})}
        onProfile={displayName => this.setState({session: {...session, displayName}})}
        openAccount={accountForm => this.requestLeave(() => this.setState({accountForm}))}
        reloadMenu={this.catalogs.reloadMenu} reloadMessages={this.catalogs.reloadMessages}
      />
    );
  }
}

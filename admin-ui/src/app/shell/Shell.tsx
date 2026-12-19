import * as React from 'react';
import {Session} from '../../shared/api/ui-port';
import {productName} from '../../shared/config/product-identity';
import {ProductBrand} from '../../shared/ui/ProductBrand';
import {screen, Screen} from '../router/catalog';
import {MenuNode, childrenOf} from '../../features/menu-management/model/menu-contract';
import {ScreenHelpPanel, HelpMode} from '../help/ScreenHelpPanel';
import {WorkBell} from './WorkBell';
import type {WorkItem, WorkPort} from '../../shared/api/work-port';
interface Props {
  qaMode?: boolean;
  nodes: readonly MenuNode[];
  session: Session;
  /** 실효 제품 용도. 예: GateWay, MCI */
  purpose: string;
  current: Screen;
  route: (id: string) => void;
  logout: () => void;
  /** 메뉴 조회 권한(04 U52). 권한 없는 메뉴와, 보이는 하위 메뉴가 없는 묶음은 숨긴다. */
  canView?: (screenId: string) => boolean;
  /** 처리할 일(알림 종). */
  work?: WorkPort;
  /** 바뀌면 처리할 일을 다시 읽는다(화면 이동·저장 후). */
  workPulse?: number;
  /** 처리할 일 항목의 상세로 이동한다. */
  openWork?: (item: WorkItem) => void;
  children?: React.ReactNode;
}
/** 공통 관리자 Shell. 메뉴 표시와 서버 인가를 혼동하지 않는다. */
export class Shell extends React.Component<Props, {collapsed: boolean; expanded: string[]; profile: boolean; help: HelpMode | null}> {
  state = {
    collapsed: typeof window !== 'undefined' && window.innerWidth <= 550,
    expanded: this.props.qaMode ? this.props.nodes.filter(n => n.kind === 'group').map(n => n.id) : [],
    profile: false,
    help: null
  };
  private menuInitialized = this.props.nodes.length > 0;
  private narrow = typeof window !== 'undefined' && window.innerWidth <= 550;
  componentDidMount() {
    window.addEventListener('resize', this.resize);
  }
  private ancestors = () => {
    const id =
      this.props.current.id === 'log-settings-file'
          ? 'log-settings'
          : this.props.current.id;
    let n = this.props.nodes.find(x => x.route === id);
    const parents: string[] = [];
    while (n?.parent && !parents.includes(n.parent)) {
      parents.push(n.parent);
      n = this.props.nodes.find(x => x.id === n!.parent);
    }
    return parents;
  };
  componentDidUpdate(prev: Props) {
    if (!this.menuInitialized && this.props.nodes.length) {
      this.menuInitialized = true;
      this.setState({
        expanded: this.props.qaMode ? this.props.nodes.filter(n => n.kind === 'group').map(n => n.id) : this.ancestors()
      });
    } else if (!this.props.qaMode && prev.current.id !== this.props.current.id) {
      this.setState(s => ({expanded: [...new Set([...s.expanded, ...this.ancestors()])]}));
    }
  }
  componentWillUnmount() {
    window.removeEventListener('resize', this.resize);
  }
  /** 화면 크기 경계를 넘을 때 열린 사이드바가 본문을 가리지 않도록 조정한다. */
  private resize = () => {
    const narrow = window.innerWidth <= 550;
    if (narrow !== this.narrow) {
      this.narrow = narrow;
      this.setState({collapsed: narrow});
    }
  };
  /**
   * 지금 본문이 목록·상세·등록/수정 중 무엇인지 화면 구조로 판정해 도움말 첫 탭을 고른다.
   * 저장(submit) 버튼이 있는 양식이면 등록·수정, [목록으로]가 있으면 상세, 그 밖은 목록이다.
   */
  private helpMode = (): HelpMode => {
    const main = document.querySelector('main');
    if (!main) return 'list';
    if (main.querySelector('form:not(.search-conditions) button[type=submit], .record-footer button[type=submit]')) return 'form';
    if ([...main.querySelectorAll('button')].some(b => b.textContent?.trim() === '목록으로')) return 'detail';
    return 'list';
  };
  private toggle = (key: string) =>
    this.setState(s => ({
      expanded: s.expanded.includes(key) ? s.expanded.filter(x => x !== key) : [...s.expanded, key]
    }));
  private item = (s: Screen) => (
    <button
      key={s.id}
      className={
        'nav-item ' +
        (this.props.current.id === s.id ||
        (s.id === 'log-settings' && this.props.current.id === 'log-settings-file')
          ? 'active'
          : '')
      }
      aria-current={
        this.props.current.id === s.id ||
        (s.id === 'log-settings' && this.props.current.id === 'log-settings-file')
          ? 'page'
          : undefined
      }
      onClick={() => {
        this.props.route(s.id);
        if (window.innerWidth <= 550) this.setState({collapsed: true});
      }}
    >
      {s.title}
    </button>
  );
  /** 탐색 그룹은 route가 없으며 숨김 부모의 자식은 탐색에서만 제외한다. */
  /** 이 메뉴 노드(또는 하위)에 볼 수 있는 화면이 있는가. */
  private viewable = (n: MenuNode): boolean =>
    n.kind === 'screen' && n.route
      ? !this.props.canView || this.props.canView(n.route)
      : childrenOf(this.props.nodes, n.id).some(c => c.visible && this.viewable(c));
  private tree = (parent: string | null, depth = 0): React.ReactNode =>
    childrenOf(this.props.nodes, parent)
      .filter(n => n.visible && this.viewable(n))
      .map(n => {
        if (n.kind === 'screen' && n.route) {
          const s = screen(n.route);
          return this.item({...s, title: n.name});
        }
        const expanded = this.state.expanded.includes(n.id);
        return (
          <div key={n.id} className={depth === 0 ? 'nav-group' : 'nav-section'}>
            <button
              className={depth === 0 ? 'nav-parent' : 'nav-sub'}
              aria-expanded={expanded}
              onClick={() => this.toggle(n.id)}
            >
              {n.name}
              <span className="nav-caret" aria-hidden="true" />
            </button>
            {expanded && this.tree(n.id, depth + 1)}
          </div>
        );
      });
  render() {
    return (
      <div
        className={
          'shell ' +
          (this.state.collapsed ? 'nav-collapsed ' : '') +
          (this.props.current.id === 'dashboard' ? 'dashboard-shell' : '')
        }
      >
        <aside className="sidebar">
          <button className="brand-mark side-brand" onClick={() => this.props.route('dashboard')}>
            <ProductBrand purpose={this.props.purpose} badge="Console" />
          </button>
          <nav aria-label="주 메뉴">{this.tree(null)}</nav>
          <div className="sidebar-footer">UtiliLabs · {productName(this.props.purpose)}</div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="top-left">
              <button
                className="icon-button"
                aria-label={this.state.collapsed ? '메뉴 펼치기' : '메뉴 접기'}
                onClick={() => this.setState(s => ({collapsed: !s.collapsed}))}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.7" />
                </svg>
              </button>
              {/* 현재 위치는 상단 한 곳에만 표시한다(메뉴 그룹 / 구분 / 화면). 화면 제목과 중복된 경로 표시는 두지 않는다. */}
              <nav className="breadcrumb" aria-label="현재 위치">
                {[this.props.current.group, this.props.current.section, this.props.current.title]
                  .filter((v, i, all) => !!v && all.indexOf(v) === i)
                  .map((v, i, all) =>
                    i === all.length - 1 ? (
                      <b key={v} aria-current="page">
                        {v}
                      </b>
                    ) : (
                      <span key={v}>
                        {v}
                        <span aria-hidden="true"> / </span>
                      </span>
                    )
                  )}
              </nav>
            </div>
            <div className="top-right">
              <WorkBell port={this.props.work} pulse={this.props.workPulse || 0} open={item => this.props.openWork?.(item)} />
              <button
                type="button"
                className="help-button"
                aria-haspopup="dialog"
                aria-expanded={this.state.help !== null}
                title="이 화면의 용도·값의 의미·버튼·입력 항목과 이어서 할 일을 봅니다."
                onClick={() => this.setState({help: this.helpMode(), profile: false})}
              >
                <span aria-hidden="true">?</span>
                도움말
              </button>
              {/* 지금 접속한 환경. 운영에서 개발로 착각하고 바꾸는 사고를 막기 위해 항상 보이고, 운영은 경고색으로 표시한다. */}
              <span
                className={'env-badge' + (this.props.session.environment === '운영' ? ' env-prod' : '')}
                title="지금 접속한 환경입니다. 여기서 바꾼 설정은 이 환경에만 적용됩니다."
              >
                {this.props.session.environment} 환경
              </span>
              <button
                className="account"
                aria-expanded={this.state.profile}
                onClick={() => this.setState(s => ({profile: !s.profile}))}
              >
                <span className="avatar">{this.props.session.name.slice(0, 1).toUpperCase()}</span>
                <span className="account-identity">
                  <b>{this.props.session.name}</b>
                  <small>{this.props.session.role}</small>
                </span>
                <span aria-hidden="true">⌄</span>
              </button>
              {this.state.profile && (
                <div className="account-menu">
                  <b>
                    {this.props.session.name}
                    {this.props.session.displayName && ` · ${this.props.session.displayName}`}
                  </b>
                  <small>{this.props.session.role}</small>
                  <button
                    onClick={() => {
                      this.setState({profile: false});
                      this.props.route('my-account');
                    }}
                  >
                    내 계정
                  </button>
                  <button
                    onClick={() => {
                      this.setState({profile: false});
                      this.props.route('my-password');
                    }}
                  >
                    비밀번호 변경
                  </button>
                  <button
                    onClick={() => {
                      this.setState({profile: false});
                      this.props.logout();
                    }}
                  >
                    로그아웃
                  </button>
                </div>
              )}
            </div>
          </header>
          <main className="content" id="main">
            {this.props.children}
          </main>
          <footer className="page-footer">UtiliLabs · Java API Gateway</footer>
          {this.state.help && (
            <ScreenHelpPanel
              current={this.props.current}
              mode={this.state.help}
              route={this.props.route}
              close={() => this.setState({help: null})}
            />
          )}
        </div>
      </div>
    );
  }
}

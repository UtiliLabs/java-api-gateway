import * as React from 'react';
import {Session} from '../../shared/api/ui-port';
import {productName} from '../../shared/config/product-identity';
import {ProductBrand} from '../../shared/ui/ProductBrand';
import {menuAliases, navOwner, screen, Screen, screenTabs} from '../router/catalog';
import {MenuNode, childrenOf} from '../../features/menu-management/model/menu-contract';
import {ScreenHelpPanel, HelpMode} from '../help/ScreenHelpPanel';
import {WorkBell} from './WorkBell';
import type {WorkItem, WorkPort} from '../../shared/api/work-port';
interface Props {
  qaMode?: boolean;
  nodes: readonly MenuNode[];
  session: Session;
  /** 실효 제품 용도. 예: Gateway, MCI */
  purpose: string;
  current: Screen;
  route: (id: string) => void;
  logout: () => void;
  /** 메뉴 조회 권한(04 U52). 권한 없는 메뉴와, 보이는 하위 메뉴가 없는 묶음은 숨긴다. */
  canView?: (screenId: string) => boolean;
  /** 탭 화면 하나를 열 수 있는가(메뉴 검색 결과에 탭을 보일지). 없으면 canView를 쓴다. */
  canOpen?: (screenId: string) => boolean;
  /** 처리할 일(알림 종). */
  work?: WorkPort;
  /** 바뀌면 처리할 일을 다시 읽는다(화면 이동·저장 후). */
  workPulse?: number;
  /** 처리할 일 항목의 상세로 이동한다. */
  openWork?: (item: WorkItem) => void;
  children?: React.ReactNode;
}
/** 공통 관리자 Shell. 메뉴 표시와 서버 인가를 혼동하지 않는다. */
/** 메뉴 검색 결과 한 줄. */
interface MenuHit {
  route: string;
  title: string;
  path: string;
  /** 관련어로 찾았으면 그 말(예: '동기화'). */
  alias?: string;
  rank: number;
}
/** 검색 비교용 정규화: 대소문자·공백·가운뎃점 차이를 없앤다. */
const norm = (v: string) => v.toLowerCase().replace(/[\s·]/g, '');
export class Shell extends React.Component<
  Props,
  {collapsed: boolean; expanded: string[]; profile: boolean; help: HelpMode | null; query: string}
> {
  state = {
    query: '',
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
    // 탭 하위 화면(파일 로그·처리 단계 거래)은 상위 메뉴 위치를 연다(04 U76).
    const id = navOwner(this.props.current.id);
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
        (navOwner(this.props.current.id) === s.id ? 'active' : '')
      }
      aria-current={
        navOwner(this.props.current.id) === s.id ? 'page' : undefined
      }
      onClick={() => {
        this.props.route(s.id);
        if (window.innerWidth <= 550) this.setState({collapsed: true});
      }}
    >
      {s.title}
    </button>
  );
  /**
   * 메뉴 검색(04 U88 B). 보이는 메뉴(권한·표시·기능 모듈 반영)와 그 탭 화면 중에서 이름 또는 관련어(catalog `menuAliases`)에
   * 검색어가 들어 있는 것을 찾는다. 이름 일치 → 관련어 일치 순으로 보이고, 관련어로 찾은 줄은 어떤 말로 찾았는지 함께 보인다.
   */
  private hits = (query: string): MenuHit[] => {
    const q = norm(query);
    if (!q) return [];
    const out: MenuHit[] = [];
    const walk = (parent: string | null, path: string[]) => {
      for (const n of childrenOf(this.props.nodes, parent).filter(x => x.visible && this.viewable(x))) {
        if (n.kind === 'screen' && n.route) {
          // 메뉴 자체 + 그 메뉴 안의 탭(적용 이력·설정 변경 승인·파일 로그)을 후보로 둔다.
          const tabs = screenTabs[n.route]?.filter(([id]) => id !== n.route && (this.props.canOpen ?? this.props.canView ?? (() => true))(id)) ?? [];
          const entries: [string, string][] = [[n.route, n.name], ...tabs.map(([id, label]) => [id, `${n.name} › ${label}`] as [string, string])];
          for (const [route, title] of entries) {
            const t = norm(title);
            const alias = t.includes(q) ? undefined : menuAliases[route]?.find(a => norm(a).includes(q));
            if (!t.includes(q) && !alias) continue;
            out.push({route, title, path: path.join(' › '), alias, rank: t.startsWith(q) ? 0 : t.includes(q) ? 1 : norm(alias!) === q ? 2 : 3});
          }
        } else walk(n.id, [...path, n.name]);
      }
    };
    walk(null, []);
    return out.sort((a, b) => a.rank - b.rank).slice(0, 12);
  };
  private go = (route: string) => {
    this.setState({query: ''});
    this.props.route(route);
    if (window.innerWidth <= 550) this.setState({collapsed: true});
  };
  private searchKey = (e: React.KeyboardEvent<HTMLInputElement>, hits: readonly MenuHit[]) => {
    if (e.key === 'Escape') this.setState({query: ''});
    else if (e.key === 'Enter' && hits[0]) this.go(hits[0].route);
    else if (e.key === 'ArrowDown' && hits[0]) {
      e.preventDefault();
      (e.currentTarget.closest('.menu-search')?.querySelector('.menu-hits button') as HTMLButtonElement | null)?.focus();
    }
  };
  /** 결과 목록 안에서 위·아래 화살표로 이동하고 Esc로 검색 칸에 돌아간다. */
  private hitKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.closest('.menu-search');
    const all = [...(box?.querySelectorAll<HTMLButtonElement>('.menu-hits button') ?? [])];
    const i = all.indexOf(e.currentTarget);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = all[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (next) next.focus();
      else if (e.key === 'ArrowUp') box?.querySelector<HTMLInputElement>('input')?.focus();
    } else if (e.key === 'Escape') {
      this.setState({query: ''});
      box?.querySelector<HTMLInputElement>('input')?.focus();
    }
  };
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
    const hits = this.hits(this.state.query);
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
          <div className="menu-search" role="search">
            <input
              type="search"
              aria-label="메뉴 검색"
              placeholder="메뉴 검색 (예: 동기화, 버튼 권한)"
              value={this.state.query}
              onChange={e => this.setState({query: e.target.value})}
              onKeyDown={e => this.searchKey(e, hits)}
            />
            {this.state.query.trim() && (
              <div className="menu-hits" aria-label="메뉴 검색 결과" aria-live="polite">
                {hits.length ? (
                  hits.map(h => (
                    <button key={h.route} type="button" onClick={() => this.go(h.route)} onKeyDown={this.hitKey}>
                      <span className="menu-hit-title">{h.title}</span>
                      <small>
                        {h.path}
                        {h.alias ? ` · '${h.alias}'(으)로 찾음` : ''}
                      </small>
                    </button>
                  ))
                ) : (
                  <p className="menu-hit-empty">'{this.state.query.trim()}'에 맞는 메뉴가 없습니다. 다른 말로 찾아 보세요.</p>
                )}
              </div>
            )}
          </div>
          <nav aria-label="주 메뉴" hidden={!!this.state.query.trim()}>
            {this.tree(null)}
          </nav>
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
          <footer className="page-footer">UtiliLabs · Java Application Gateway</footer>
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

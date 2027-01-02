import * as React from 'react';
import {CodeBookContext} from '../../shared/codes/code-book';
import {WorkInbox, WorkItem, WorkKind, WorkPort, workKinds} from '../../shared/api/work-port';

/**
 * 상단 바 알림(종, 04 U61). 처리할 일 건수를 배지로 보이고, 누르면 종류별 목록과 [검토하기]·[사유 확인]·[결과 확인]으로
 * 해당 상세를 바로 연다. 목록은 서버가 권한으로 계산한 값이며, 이동한 화면이 다시 권한을 판정한다.
 * 실패는 숨기지 않고 목록 안에 사유를 보인다(조용한 실패 금지). 포트가 없으면 비활성 + 사유.
 */
interface Props {
  port?: WorkPort;
  /** 바뀌면 다시 읽는다(화면 이동·저장·승인 처리 후). */
  pulse: number;
  open: (item: WorkItem) => void;
}
interface State {
  inbox: WorkInbox | null;
  error: string;
  expanded: boolean;
}
const order: readonly WorkKind[] = ['approve', 'rejected', 'apply'];

export function WorkBell(props: Props) {
  const seconds = Number(React.useContext(CodeBookContext).LIST_PAGE_POLICY?.find(c => c.code === 'BELL_SECONDS')?.name);
  // 코드 로딩 중이거나 설정이 잘못되면 수동 조회만 허용한다.
  const interval = Number.isInteger(seconds) && seconds >= 10 && seconds <= 3600 ? seconds * 1000 : 0;
  return <WorkBellPanel {...props} interval={interval} />;
}

class WorkBellPanel extends React.Component<Props & {interval: number}, State> {
  state: State = {inbox: null, error: '', expanded: false};
  private timer = 0;
  private alive = false;
  private seq = 0;
  private root = React.createRef<HTMLDivElement>();
  private button = React.createRef<HTMLButtonElement>();

  componentDidMount() {
    this.alive = true;
    void this.load();
    this.schedule();
    document.addEventListener('mousedown', this.outside);
  }
  private schedule() {
    window.clearInterval(this.timer);
    if (!this.props.interval) return;
    this.timer = window.setInterval(() => {
      // 탭이 가려져 있으면 읽지 않는다(서버 부하·불필요한 요청 방지). 돌아오면 다음 주기에 읽는다.
      if (document.visibilityState === 'visible') void this.load();
    }, this.props.interval);
  }
  componentDidUpdate(prev: Readonly<Props & {interval: number}>) {
    if (prev.interval !== this.props.interval) this.schedule();
    if (prev.pulse !== this.props.pulse) void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    window.clearInterval(this.timer);
    document.removeEventListener('mousedown', this.outside);
  }
  /** 늦게 도착한 이전 응답은 버린다(순서 역전 방지). */
  private load = async () => {
    if (!this.props.port) return;
    const n = ++this.seq;
    try {
      const inbox = await this.props.port.list();
      if (this.alive && n === this.seq) this.setState({inbox, error: ''});
    } catch {
      if (this.alive && n === this.seq) this.setState({error: '처리할 일을 불러오지 못했습니다. 잠시 후 다시 시도하세요.'});
    }
  };
  private outside = (e: MouseEvent) => {
    if (this.state.expanded && this.root.current && !this.root.current.contains(e.target as Node)) this.setState({expanded: false});
  };
  private toggle = () => {
    const expanded = !this.state.expanded;
    this.setState({expanded});
    // 열 때 최신으로 다시 읽는다(주기 사이에 생긴 신청 반영).
    if (expanded) void this.load();
  };
  private key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && this.state.expanded) {
      e.stopPropagation();
      this.setState({expanded: false}, () => this.button.current?.focus());
    }
  };
  private go = (item: WorkItem) => {
    this.setState({expanded: false});
    this.props.open(item);
  };
  render() {
    const {port} = this.props;
    const {inbox, error, expanded} = this.state;
    const total = inbox?.total || 0;
    if (!port)
      return (
        <span className="work-bell" title="알림 서비스에 연결되지 않아 사용할 수 없습니다.">
          <button type="button" className="bell-button" disabled aria-label="처리할 일 (연결되지 않음)">
            <BellIcon />
          </button>
        </span>
      );
    const label = total ? `처리할 일 ${total}건` : '처리할 일 없음';
    return (
      <div className="work-bell" ref={this.root} onKeyDown={this.key}>
        <button
          ref={this.button}
          type="button"
          className={'bell-button' + (total ? ' has-work' : '')}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          aria-label={label}
          title={label}
          onClick={this.toggle}
        >
          <BellIcon />
          {total > 0 && (
            <span className="bell-count" aria-hidden="true">
              {total > 99 ? '99+' : total}
            </span>
          )}
        </button>
        {expanded && (
          <div className="work-panel" role="dialog" aria-label="처리할 일">
            <div className="work-head">
              <b>처리할 일</b>
              <span className="muted">{inbox ? `${total}건 · ${inbox.checkedAt} 기준` : ''}</span>
            </div>
            {error && (
              <p className="work-error" role="alert">
                {error}
              </p>
            )}
            {!error && inbox && !inbox.items.length && <p className="work-empty">지금 처리할 일이 없습니다.</p>}
            {inbox &&
              order.map(kind => {
                const list = inbox.items.filter(i => i.kind === kind);
                if (!list.length) return null;
                return (
                  <section key={kind} className={'work-group k-' + kind} aria-label={workKinds[kind].label}>
                    <h3>
                      {workKinds[kind].label} <span>{inbox.counts[kind]}</span>
                    </h3>
                    <ul>
                      {list.map(item => (
                        <li key={item.id}>
                          <div className="work-text">
                            <b>{item.title}</b>
                            <small>
                              {item.detail} · {item.at}
                            </small>
                          </div>
                          <button type="button" className="secondary work-go" onClick={() => this.go(item)} aria-label={`${workKinds[kind].action}: ${item.title}`}>
                            {workKinds[kind].action}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            {inbox && inbox.items.length < total && (
              <p className="work-more muted">최근 항목만 보입니다. 전체는 [승인 관리]·[설정 적용 관리 › 적용 이력]에서 확인하세요.</p>
            )}
          </div>
        )}
      </div>
    );
  }
}

/** 종 아이콘(선 1.6px, 글자색 상속). */
function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M10 2.75a4.75 4.75 0 0 0-4.75 4.75v2.6c0 .62-.2 1.22-.58 1.71L3.6 13.2c-.4.53-.03 1.3.64 1.3h11.52c.67 0 1.04-.77.64-1.3l-1.07-1.39a2.8 2.8 0 0 1-.58-1.71V7.5A4.75 4.75 0 0 0 10 2.75Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M8.1 16.6a2 2 0 0 0 3.8 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

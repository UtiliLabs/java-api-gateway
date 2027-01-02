import {navOwner} from '../router/catalog';
import {CodeBookContext, type CodeBook} from '../../shared/codes/code-book';
import {ProtectionButton} from '../../features/traffic-control/components/ProtectionPanel';
import {Feedback} from '../../shared/ui/feedback/Feedback';
import {Session, UiPort} from '../../shared/api/ui-port';
import {screen, tabFamily, tabParent} from '../router/catalog';
import {Shell} from './Shell';
import {ConfirmDialog} from '../../shared/ui/dialogs/ConfirmDialog';
import {resolvePurpose} from '../../shared/config/product-identity';
import {Permissions} from '../router/permissions';
import {RecordLinkContext, type RecordLinker} from '../../shared/ui/pages/record-links';
import type {ReviewDesign, WorkspaceState} from './workspace-state';
import type {createNavigation} from '../router/workspace-navigation';
import {bindRecordActions} from '../router/record-bindings';
import {MenuContent} from '../router/MenuContent';

/** 받침 유무에 따른 '로/으로'(ㄹ 받침은 '로'). */
const toParticle = (word: string) => {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 !== 0 && c % 28 !== 8 ? '으로' : '로';
};
/** 세션을 확인한 뒤에만 조립하는 업무 영역이다. 상태 변경은 입력별 콜백으로 제한한다. */
export interface WorkspaceProps {
  state: Readonly<WorkspaceState>;
  session: Session;
  port: UiPort;
  reviewDesign?: ReviewDesign;
  navigation: ReturnType<typeof createNavigation>;
  codes: CodeBook;
  featureOn: (id: string) => boolean;
  guard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (run: () => void) => void;
  logout: () => void;
  expire: (notice: string) => void;
  dismiss: (run?: () => void) => void;
  rememberChannels: (selection: WorkspaceState['dashboardSelection']) => void;
  onProfile: (name: string) => void;
  openAccount: (form: NonNullable<WorkspaceState["accountForm"]>) => void;
  reloadMenu: () => Promise<void>;
  reloadMessages: () => Promise<void>;
}

/** 화면 골격과 권한이 확인된 메뉴 본문을 결합한다. */
export function Workspace(props: WorkspaceProps) {
  const {state, session, port, reviewDesign, navigation, codes, featureOn, guard, requestLeave, logout, dismiss, reloadMenu} = props;
  const bindings = bindRecordActions(port, reviewDesign, navigation, guard, requestLeave);
/** 상세 안의 등록 ID·연결 값을 눌렀을 때의 이동. 조회 권한이 없거나 꺼진 기능이면 링크를 만들지 않는다(04 U88). */
const recordLinker = (perms: Permissions): RecordLinker => to =>
  perms.can(to.route, 'view') && featureOn(to.route) ? () => navigation.route(to.route, to.conditions, to.openId) : undefined;
  const account = state.id === 'my-account' || state.id === 'my-password';
  const current = account
    ? {id: 'my-account', title: '내 계정', group: '계정', section: '', columns: [], editable: false}
    : screen(state.id);
  const c = state.confirmation;
  const design = port.review ? reviewDesign : undefined;
  const canDesign = !!design?.supports(current.id);
  const integrated = !!design?.integrated?.(current.id);

  const DesignView = design?.View;
  // 실효 권한(04 U52): 메뉴 표시·버튼 활성의 단일 판정기. 서버가 내려준 권한 키만 쓴다(역할 이름으로 판단하지 않는다).
  const perms = new Permissions(session.permissions);
  const canVisit = (id: string) => id === 'my-account' || id === 'my-password' || (perms.can(id, 'view') && featureOn(id));
  const forbidden = !canVisit(current.id);
  const operations = canDesign && !integrated && current.id==='instances' && perms.can(current.id,'operate');
  const showing = canDesign && (integrated || (state.design && (current.id!=='instances' || operations)));
  // 자동 통제 현황은 목록의 버튼 줄에서 팝업으로 연다(한 건을 보는 상세에는 섞지 않는다).
  const protection = ['adapters', 'traffic-control', 'service-controls'].includes(current.id) && (
    <ProtectionButton
      key={current.id}
      environment={session.environment}
      read={port.readProtection ? () => port.readProtection!() : undefined}
    />
  );
  const preferences = port.tablePreferences
    ? {
        port: port.tablePreferences,
        account: session.name,
        environment: session.environment,
        role: session.role,
        columnDefaults: state.menuNodes?.find(n=>n.route===navOwner(current.id))?.columnDefaults,
        screen: current.id
      }
    : undefined;
  return (
    <CodeBookContext.Provider value={codes}>
    <RecordLinkContext.Provider value={recordLinker(perms)}>
    <div>
      <div
        ref={node => {
          if (node) node.inert = !!c || state.leaving;
        }}
      >
        <Shell
          purpose={resolvePurpose(port.purpose)}
          nodes={state.menuNodes || []}
          canView={id => tabFamily(id).some(t => perms.can(t, 'view') && featureOn(t))}
          canOpen={id => perms.can(id, 'view') && featureOn(id)}
          session={session}
          current={current}
          route={navigation.route}
          logout={logout}
          work={port.work}
          workPulse={(state.navigationRevision || 0) + state.dataRevision}
          openWork={item => navigation.route(item.screen, undefined, item.recordId)}
        >
          <div className={'page-heading ' + (current.id === 'dashboard' ? 'dashboard-heading' : '')}>
            <div>
              {/* 화면 이름은 상단 경로(…/ 메뉴 이름)가 보이므로 큰 제목은 화면 낭독기용으로만 둔다(04 U95).
                  탭 화면은 메뉴 이름을 제목으로 쓴다(예: 적용 이력 탭 → 설정 적용 관리). */}
              <h1 className="sr-only">{tabParent[current.id] ? screen(tabParent[current.id]).title : current.title}</h1>
              {state.returnTo && canVisit(state.returnTo.id) && (
                <button
                  className="return-link"
                  title={`링크를 누른 ${state.returnTo.label} 화면으로 돌아갑니다(넘겨받은 조건과 스크롤 위치 유지).`}
                  onClick={() => navigation.goBack()}
                >
                  ← {state.returnTo.label}
                  {toParticle(state.returnTo.label)} 복귀
                </button>
              )}
            </div>
          </div>
          {forbidden ? (
            // 메뉴에서는 숨겨지지만 링크·주소로 들어온 경우: 내용 대신 필요한 권한을 안내한다(서버도 거부한다).
            <section className="panel" role="alert">
              <Feedback kind="warning">현재 이 화면을 사용할 수 없습니다. 이용 가능한 메뉴를 선택하세요.</Feedback>
              <button onClick={() => navigation.route('my-account')}>내 계정으로 이동</button>
            </section>
          ) : (
          <>
          {/* 같은 업무 대상의 하위 업무는 화면 안 탭으로 전환한다(페이지 제목 옆 모드 전환 버튼을 두지 않는다). */}
          {DesignView && (
            <DesignView
              permissions={perms}
              user={session.name}
              preferences={preferences}
              navigationRevision={state.navigationRevision}
              id={current.id}
              active={showing}
              selectedRow={integrated ? undefined : state.operationRow}
              openId={state.openId}
              initialConditions={state.linkConditions}
              intent={integrated ? undefined : state.operationIntent}
              onExit={navigation.closeOperation}
              listAction={protection || undefined}
              workbook={port.workbook}
              excel={port.excel}
              route={navigation.route}
              onGuard={guard}
              requestLeave={requestLeave}
            />
          )}
          {!integrated && (
            <div hidden={showing}>
              {' '}
              {state.error && <Feedback kind="error">{state.error}</Feedback>}
              {state.menuError && (
                <Feedback kind="error">
                  {state.menuError} <button onClick={() => void reloadMenu()}>메뉴 다시 조회</button>
                </Feedback>
              )}
              <MenuContent context={props} current={current} account={account} permissions={perms}
                preferences={preferences} bindings={bindings} protection={operations
                  ? <button type="button" onClick={()=>navigation.openOperation()}>운영 조치</button>
                  : protection || undefined} />
            </div>
          )}
          </>
          )}
        </Shell>
      </div>
      {c && (
        <ConfirmDialog
          messages={state.messages}
          title={c.title}
          message={c.message}
          confirmLabel={c.label}
          onCancel={() => dismiss()}
          onConfirm={() => dismiss(c.run)}
        />
      )}
    </div>
    </RecordLinkContext.Provider>
    </CodeBookContext.Provider>
  );
}

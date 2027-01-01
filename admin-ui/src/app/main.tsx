import type {ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider} from 'antd';
import {openSession} from '../features/session/api/session-api';
import {AdminHttp} from '../shared/api/http/admin-http';
import {antdTheme, applyTheme, resolveTheme} from '../shared/config/ui-theme';
import {messageText} from '../shared/messages/catalog';
import {App} from './App';
import {serverPort} from './server-port';
import '../styles/theme.css';

/** 실제 제품 진입점. 검토 대역을 import하지 않으며, 서버가 준 표시 값과 로그인 상태를 읽은 뒤 첫 화면을 그린다. */
const node = document.getElementById('root');
if (!node) throw new Error('관리자 화면 루트가 없습니다.');
const root = createRoot(node);
const SETUP = '#setup=';

/** 비밀번호 설정 링크의 값을 꺼낸다. 주소에 남아 방문 기록·화면 공유로 새지 않게 바로 지운다. */
function takeSetupToken(): string | undefined {
  if (!location.hash.startsWith(SETUP)) return undefined;
  const fragment = location.hash.slice(SETUP.length);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const token = decodeURIComponent(fragment);
    return token.length > 0 && token.length <= 512 ? token : '';
  } catch {
    return '';
  }
}
/** 기업 CI 색을 첫 그리기 전에 적용한다: 서버 표시 설정 → 빌드 설정 → 기본값(04 U51). */
function render(theme: Parameters<typeof resolveTheme>[0], content: ReactNode) {
  root.render(<ConfigProvider theme={antdTheme(applyTheme(resolveTheme(theme)))}>{content}</ConfigProvider>);
}
async function start() {
  const http = new AdminHttp();
  let setupToken = takeSetupToken();
  // 로그인 화면으로 처음 전달한 뒤에는 로그아웃해도 같은 링크를 다시 열지 않는다.
  const consumeSetup = () => {
    const value = setupToken;
    setupToken = undefined;
    return value;
  };
  try {
    const {brand, session} = await openSession(http);
    const port = await serverPort(http, {brand, session: setupToken === undefined ? session : null});
    render(port.theme, <App port={port} initialSession={setupToken === undefined ? session : null} consumeSetup={consumeSetup} />);
  } catch {
    render(
      undefined,
      <main className="session-lock">
        <section className="panel record-body">
          <h2>운영 콘솔을 열지 못했습니다</h2>
          <p>{messageText({}, 'UI.SERVER_UNREACHABLE')}</p>
          <button className="primary" onClick={() => void start()}>
            다시 시도
          </button>
        </section>
      </main>
    );
  }
}
// 콘솔을 연 탭에 설정 링크를 붙여 넣으면 주소 조각만 바뀐다. 다시 읽어 설정 화면부터 연다.
window.addEventListener('hashchange', () => location.hash.startsWith(SETUP) && location.reload());
void start();

import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider} from 'antd';
import {App} from './App';
import {unconnectedPort} from '../shared/api/ui-port';
import {antdTheme, applyTheme, resolveTheme} from '../shared/config/ui-theme';
import '../styles/theme.css';
/** 실제 제품 진입점. 검토 대역을 import하지 않으며 서버 미연결 시 인증을 거부한다. */
const node = document.getElementById('root');
if (!node) throw new Error('관리자 화면 루트가 없습니다.');
// 기업 CI 색: 서버 표시 설정 → 빌드 설정 → 기본값 순으로 정하고 화면 첫 그리기 전에 적용한다(04 U51).
const theme = applyTheme(resolveTheme(unconnectedPort.theme));
createRoot(node).render(
  <ConfigProvider theme={antdTheme(theme)}>
    <App port={unconnectedPort} />
  </ConfigProvider>
);

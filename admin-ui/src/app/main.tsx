import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider} from 'antd';
import {App} from './App';
import {unconnectedPort} from '../shared/api/ui-port';
import '../styles/theme.css';
/** 실제 제품 진입점. 검토 대역을 import하지 않으며 서버 미연결 시 인증을 거부한다. */
const node=document.getElementById('root');
if(!node)throw new Error('관리자 화면 루트가 없습니다.');
createRoot(node).render(<ConfigProvider theme={{token:{colorPrimary:'#2761ad',colorText:'#24384b',borderRadius:7,controlHeight:36}}}><App port={unconnectedPort}/></ConfigProvider>);

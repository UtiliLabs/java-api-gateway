import {CodeBookContext,newChannelVisible} from '../../../shared/codes/code-book';
import * as React from 'react';
import {idAdvice} from '../../../shared/config/id-standards';
import type {Adapter, Channel, Connector, TraceOption} from '../../../shared/api/contracts/adapter-management';
import {Section} from '../../../shared/ui/pages/Section';
import {HttpChannelFields, newEndpoint} from './endpoints/HttpChannelFields';

function createChannel(server: boolean): Channel {
  const common = {key: '', name: '', enabled: false};
  return server ? {...common, function: 'SERVER', host: '', port: 0, scheme: '', clientCertificate: '',
    httpVersion: 'HTTP1', maxBodyBytes: 1048576, maxHeaderBytes: 8192, allowedNetworks: []}
    : {...common, function: 'CLIENT', balance: 'ROUND_ROBIN', connectMillis: 3000, readMillis: 10000,
      totalMillis: 30000, poolWaitMillis: 500, connectionsPerServer: 16, endpoints: [newEndpoint()]};
}

interface Props {
  code: string; setCode: (value: string) => void; document: Adapter; update: (next: Adapter) => void;
  existing?: Adapter; traceOptions: TraceOption[]; connectors: Connector[]; status: boolean;
}

/** 수신 설정을 먼저 묶어 보여 준다. 기존 통신 설정 키를 편집해서 다른 거래의 참조를 바꿀 수 없다. */
export function AdapterForm({code, setCode, document: doc, existing, connectors, traceOptions, status, update}: Props) {
  const channels = doc.channels;
  const visible = newChannelVisible(React.useContext(CodeBookContext));
  const change = (rows: Channel[]) => update({...doc,channels:rows});
  const add = (server: boolean) => change([...channels,{...createChannel(server),dashboardDefault:visible}].sort((a,b) =>
    Number(a.function === 'CLIENT') - Number(b.function === 'CLIENT')));
  return <>
    <Section title="기본 정보">
      <div className="form-grid">
        <label>Adapter ID<input readOnly={!!existing} required aria-required minLength={2} maxLength={64}
          value={code} placeholder="ADH-ACC-0001" onChange={e => setCode(e.target.value)}/>
          <small>{idAdvice('adapters', code, 'ADH')}</small></label>
        <label>Adapter 이름<input required aria-required maxLength={200} value={doc.name}
          onChange={e => update({...doc,name: e.target.value})}/></label>
        {status && <label><input type="checkbox" checked={doc.enabled} onChange={e => update({...doc,enabled: e.target.checked})}/> 사용</label>}
      </div>
    </Section>
    <Section title="통신 설정">
      <div className="toolbar-action-group">
        <button type="button" disabled={channels.length >= 16 || !connectors.length}
          title={!connectors.length ? '업무 노드의 공통 HTTPS Connector가 필요합니다.' : '최대 16개'}
          onClick={() => add(true)}>＋ Server 추가</button>
        <button type="button" disabled={channels.length >= 16} title="최대 16개" onClick={() => add(false)}>＋ Client 추가</button>
      </div>
      {!connectors.length && <p className="section-note">현재 선택할 수 있는 공통 HTTPS 수신 주소가 없습니다.</p>}
    </Section>
    {channels.map((c,i) => {
      const replace = (next: Channel) => change(channels.map((row,j) => j === i ? next : row));
      const original = existing?.channels.some(v => v.key === c.key);
      return <Section key={i} title={(c.function === 'SERVER' ? 'Server' : 'Client') + ' · ' + (c.name || '신규 통신 설정')}>
        <div className="form-grid">
          <label>통신 설정 ID<input required aria-required maxLength={64} readOnly={original} value={c.key}
            onChange={e => replace({...c,key: e.target.value})}/></label>
          <label>통신 설정 이름<input required aria-required maxLength={200} value={c.name}
            onChange={e => replace({...c,name: e.target.value})}/></label>
          {(status || !original) && <label><input type="checkbox" checked={c.enabled}
            onChange={e => replace({...c,enabled: e.target.checked})}/> 통신 설정 사용</label>}
          <label title="적용 후 사용 중인 통신 설정만 대시보드 첫 화면에 표시합니다.">
            <input type="checkbox" checked={c.dashboardDefault ?? !doc.dashboardHidden?.includes(c.key)}
              onChange={e => replace({...c,dashboardDefault:e.target.checked})}/> 대시보드 기본 표시
          </label>
          {(status || !original) && <div><button type="button" className="danger"
            onClick={() => change(channels.filter((_,j) => j !== i))}>통신 설정 삭제</button></div>}
          <HttpChannelFields traceOptions={traceOptions} allowOffline={!!original && (!doc.enabled || !c.enabled)} channel={c} connectors={connectors} status={status || !original} update={replace}/>
        </div>
      </Section>;
    })}
  </>;
}

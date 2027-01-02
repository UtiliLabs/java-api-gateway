import * as React from 'react';
import {TraceFields} from './TraceFields';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import type {Channel, Connector, Endpoint, Receiver, Sender, TraceOption} from '../../../../shared/api/contracts/adapter-management';

const address = (v: Connector) => v.host + ':' + v.port + ' · ' + v.scheme + ' · ' + v.clientCertificate;

/** 신규 대상에만 UUID를 발급한다. 순서나 주소 수정으로 대상의 식별자를 바꾸지 않는다. */
export const newEndpoint = (): Endpoint => ({id: crypto.randomUUID(), enabled: true, base: '', priority: 1, weight: 1});

/** 수신은 서버가 제공한 Connector에서만 고르고 송신은 통신 설정별 한도와 대상을 따로 관리한다. */
export function HttpChannelFields({channel: c, connectors, traceOptions, update, status, allowOffline}: {
  channel: Channel; connectors: Connector[]; traceOptions: TraceOption[]; update: (next: Channel) => void; status: boolean; allowOffline: boolean;
}) {
  if (c.function === 'SERVER') {
    const change = (fields: Partial<Receiver>) => update({...c, ...fields});
    const selected = connectors.findIndex(r => address(r) === address(c));
    return <>
      <label>업무 Connector
        <select required={!allowOffline} aria-required={!allowOffline} value={selected < 0 ? '' : selected}
          onChange={e => change(connectors[Number(e.target.value)])}>
          <option value="" disabled>{c.host ? address(c) + ' · 현재 사용 불가' : 'HTTPS 수신 주소 선택'}</option>
          {connectors.map((v,i) => <option key={address(v)} value={i}>{address(v)}</option>)}
        </select>
        {!connectors.length && <small>업무 노드에 공통으로 등록된 HTTPS 수신 주소가 없습니다.</small>}
      </label>
      <label>HTTP 버전<select required aria-required value={c.httpVersion} onChange={e => change({httpVersion: e.target.value})}>
        <CodeOptions group="HTTP_VERSION"/></select></label>
      <label>본문 상한 (B)<input type="number" min={0} max={Number.MAX_SAFE_INTEGER} required aria-required
        value={c.maxBodyBytes || (c.maxBodyBytes === 0 ? 0 : '')} onChange={e => change({maxBodyBytes: e.target.valueAsNumber})}/></label>
      <label>헤더 상한 (B)<input type="number" min={1} max={2147483647} required aria-required
        value={c.maxHeaderBytes || ''} onChange={e => change({maxHeaderBytes: e.target.valueAsNumber})}/></label>
      <label className="wide">허용 IP · CIDR
        <textarea rows={3} placeholder="한 줄에 하나씩 입력합니다. 비우면 IP 제한을 적용하지 않습니다."
          value={c.allowedNetworks.join('\n')} onChange={e => change({allowedNetworks: e.target.value.split('\n')})}/>
      </label>
      <TraceFields options={traceOptions} value={c.traceBindings ?? []} onChange={traceBindings => change({traceBindings})}/>
    </>;
  }
  const change = (fields: Partial<Sender>) => update({...c, ...fields});
  const patch = (id: string, fields: Partial<Endpoint>) =>
    change({endpoints: c.endpoints.map(v => v.id === id ? {...v, ...fields} : v)});
  return <>
    <label>분배 방식<select required aria-required value={c.balance} onChange={e => change({balance: e.target.value})}>
      <CodeOptions group="TARGET_BALANCE"/></select></label>
    {([['connectMillis','연결 제한 시간 (ms)'],['readMillis','응답 제한 시간 (ms)'],['totalMillis','전체 제한 시간 (ms)'],
      ['poolWaitMillis','연결 대기 시간 (ms)'],['connectionsPerServer','서버별 최대 연결 수']] as const).map(([k,label]) =>
      <label key={k}>{label}<input type="number" required aria-required min={1} max={2147483647}
        value={c[k] || ''} onChange={e => change({[k]: e.target.valueAsNumber})}/></label>)}
    <div className="wide"><button type="button" disabled={c.endpoints.length >= 16} title="통신 설정당 최대 16대"
      onClick={() => change({endpoints: [...c.endpoints,newEndpoint()]})}>＋ 대상 서버 추가</button></div>
    {c.endpoints.map((ep,i) => <React.Fragment key={ep.id}>
      <label className="wide">대상 서버 {i+1}
        <input type="url" required aria-required maxLength={2048} placeholder="https://…" value={ep.base}
          onChange={e => patch(ep.id,{base: e.target.value})}/>
      </label>
      <label>우선순위<input type="number" min={0} required aria-required max={2147483647} value={Number.isNaN(ep.priority) ? '' : ep.priority}
        onChange={e => patch(ep.id,{priority: e.target.valueAsNumber})}/></label>
      <label>가중치<input type="number" min={1} required aria-required max={2147483647} value={ep.weight || ''}
        onChange={e => patch(ep.id,{weight: e.target.valueAsNumber})}/></label>
      {status && <label><input type="checkbox" checked={ep.enabled} onChange={e => patch(ep.id,{enabled: e.target.checked})}/> 대상 서버 사용</label>}
      {status && <div><button type="button" className="danger"
        onClick={() => change({endpoints: c.endpoints.filter(v => v.id !== ep.id)})}>대상 서버 삭제</button></div>}
    </React.Fragment>)}
  </>;
}

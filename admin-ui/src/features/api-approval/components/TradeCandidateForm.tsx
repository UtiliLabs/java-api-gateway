import {channelOptions} from '../../../shared/ui/forms/channel-options';
import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {idStandards, idAdvice} from '../../../shared/config/id-standards';
import type {Trade, TradePort, ChannelRef, ChannelChoice} from '../../../shared/api/contracts/trade-candidate';
import {PolicyPicker} from '../../../shared/ui/forms/PolicyPicker';
import {TradeScopePicker} from './TradeScopePicker';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

const key = (ref: ChannelRef) => JSON.stringify([ref.adapter, ref.channel]);
const value = (ref: ChannelRef): ChannelRef => ({adapter: ref.adapter, channel: ref.channel});

/** 검색 결과가 바뀌어도 이미 고른 통신 설정은 유지한다. 선택에는 서버에서 받은 식별자만 사용한다. */
function ChannelPicker({port, trade, change}: {port: TradePort; trade: Trade; change: (patch: Partial<Trade>) => void}) {
  const [keyword, search] = React.useState('');
  const [rows, setRows] = React.useState<ChannelChoice[]>([]);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    let current = true;
    setRows([]);
    setError('');
    const timer = window.setTimeout(() => void port.channels(keyword).then(result => {
      if (current) setRows(result);
    }, () => {if (current) setError('통신 설정을 조회하지 못했습니다. 거래 작성 권한을 확인하세요.');}), 250);
    return () => {current = false; window.clearTimeout(timer);};
  }, [keyword, port]);
  const channels = channelOptions(rows);
  const choices = (type: ChannelChoice['function'], selected: ChannelRef[]) => {
    const found = new Map<string, ChannelRef>(selected.map(r => [key(r), r]));
    channels[type].forEach(r => found.set(key(r), value(r)));
    return found;
  };
  const src = choices('SERVER', trade.sources);
  const tgt = choices('CLIENT', trade.target.adapter ? [trade.target] : []);
  const options = (map: Map<string, ChannelRef>) => Array.from(map, ([id,r]) =>
    <option key={id} value={id}>{r.adapter} · {r.channel}</option>);
  return <>
    <label className="wide">통신 설정 검색
      <input type="search" maxLength={97} value={keyword} onChange={e => search(e.target.value)} placeholder="Adapter ID 또는 통신 설정 키"/>
      {channels.notice && <small>{channels.notice}</small>}
    </label>
    {error && <Feedback kind="error">{error}</Feedback>}
    <label>SRC 통신 설정
      <select multiple required aria-required value={trade.sources.map(key)}
        onChange={e => change({sources: Array.from(e.target.selectedOptions, o => src.get(o.value)!)})}>{options(src)}</select>
      <small>여러 수신 설정은 Ctrl 또는 Shift 키로 선택하세요.</small>
    </label>
    <label>TGT 통신 설정
      <select required aria-required value={trade.target.adapter ? key(trade.target) : ''}
        onChange={e => change({target: tgt.get(e.target.value)!})}>
        <option value="" disabled>송신 설정 선택</option>{options(tgt)}
      </select>
    </label>
  </>;
}

interface Props {
  port: TradePort; code: string; locked: boolean; canAssign: boolean; canStatus: boolean; trade: Trade;
  setCode: (code: string) => void; change: (patch: Partial<Trade>) => void;
}

/** 운영본을 직접 변경하지 않는 거래 신청 입력 영역이다. */
export function TradeCandidateForm({port, code, locked, canAssign, canStatus, trade: t, setCode, change}: Props) {
  const standard = idStandards.apis;
  return <>
    <Section title="기본 정보">
      <div className="form-grid">
        <label>거래 코드<input required aria-required value={code} readOnly={locked} minLength={2} maxLength={64}
          placeholder={standard.example} onChange={e => setCode(e.target.value)}/><small>{idAdvice('apis', code) || standard.format}</small></label>
        <label>거래 이름<input required aria-required maxLength={200} value={t.name} onChange={e => change({name: e.target.value})}/></label>
        <label>전송 유형<select required aria-required value={t.transfer} onChange={e => change({transfer: e.target.value})}>
          <CodeOptions group="API_TRANSFER"/></select></label>
        {canStatus && <label className="check-field">적용 후 사용<input type="checkbox" checked={t.enabled} onChange={e => change({enabled: e.target.checked})}/></label>}
      </div>
    </Section>
    <Section title="호출 경로">
      <div className="form-grid">
        <TradeScopePicker port={port} selected={t.requiredScope} change={requiredScope => change({requiredScope})}/>
        <PolicyPicker label="요청 검증 ID" direction="REQUEST" search={port.validations}
          value={t.requestValidation} change={code=>change({requestValidation:code||null})}/>
        <PolicyPicker label="응답 검증 ID" direction="RESPONSE" search={port.validations}
          value={t.responseValidation} change={code=>change({responseValidation:code||null})}/>
        {canAssign ? <>
          <PolicyPicker label="요청 값 설정 ID" direction="REQUEST" search={port.assignments}
            value={t.requestAssignment} change={code=>change({requestAssignment:code||null})}/>
          <PolicyPicker label="응답 값 설정 ID" direction="RESPONSE" search={port.assignments}
            value={t.responseAssignment} change={code=>change({responseAssignment:code||null})}/>
        </> : (t.requestAssignment || t.responseAssignment) && <>
          <label>요청 값 설정 ID<input disabled title="기존 연결 유지 · 변경하려면 값 설정 연결과 정책 조회 권한이 필요합니다." value={t.requestAssignment || '미지정'}/></label>
          <label>응답 값 설정 ID<input disabled title="기존 연결 유지 · 변경하려면 값 설정 연결과 정책 조회 권한이 필요합니다." value={t.responseAssignment || '미지정'}/></label>
        </>}
        <ChannelPicker port={port} trade={t} change={change}/>
        <label>HTTP Method<select multiple required aria-required value={t.methods}
          onChange={e => change({methods: Array.from(e.target.selectedOptions, o => o.value)})}><CodeOptions group="HTTP_METHOD"/></select></label>
        <label>SRC Endpoint<input required aria-required maxLength={2048} value={t.inboundPath} onChange={e => change({inboundPath: e.target.value})}/></label>
        <label>TGT Endpoint<input maxLength={2048} value={t.targetPath ?? ''} placeholder="비우면 수신 경로 유지" onChange={e => change({targetPath: e.target.value || null})}/></label>
        {([['timeoutMillis','응답 제한 시간 (ms)'],['requestBytes','요청 한도 (B)'],['responseBytes','응답 한도 (B)']] as const).map(([k,label]) =>
          <label key={k}>{label}<input type="number" required aria-required min={k === 'timeoutMillis' ? 1 : 0}
            max={k === 'timeoutMillis' ? 2147483647 : Number.MAX_SAFE_INTEGER} value={Number.isNaN(t[k]) ? '' : t[k]}
            onChange={e => change({[k]: e.target.valueAsNumber})}/></label>)}
      </div>
    </Section>
  </>;
}

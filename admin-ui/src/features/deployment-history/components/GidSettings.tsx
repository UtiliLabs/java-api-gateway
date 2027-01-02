import {useState} from 'react';
import type {InstanceSettingsPort,InstanceStatus} from '../../../shared/api/contracts/instance-settings';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

/** 발급하지 않고 조합 결과만 표시한다. 서버가 저장 시 동일한 토큰과 코드 소유권을 검증한다. */
function preview(code:string,format:string) {
  if (!/^[A-Z0-9]{1,32}$/.test(code)) return;
  const tokens=format.match(/[A-Z0-9._-]+|\{(?:yyyyMMddHHmmssSSS|yyMMddHHmmssSSS|CODE|SEQ:[2-9])\}/g);
  if (!tokens || tokens.join('')!==format) return;
  let times=0,codes=0,sequences=0,width=0;
  const value=tokens.map(token=>{
    if (token==='{CODE}') {codes++;return code;}
    if (token.startsWith('{y')) {times++;return '20261213002955123'.slice(2-token.length);}
    if (token.startsWith('{SEQ:')) {sequences++;width=Number(token[5]);return '1'.padStart(width,'0');}
    return token;
  }).join('');
  if (times===1 && codes===1 && sequences===1 && value.length<=100)
    return {value,limit:Math.min(10000,10**(width-1))};
}

interface Props {
  detail:InstanceStatus;
  port:InstanceSettingsPort;
  disabled:boolean;
  uncertain:(key:string)=>void;
  saved:()=>void;
}

/** 업무 노드의 발급 정책 변경과 상태 보고를 구별한다. 저장 결과가 불명확하면 재요청 대신 결과 조회로 보낸다. */
export function GidSettings({detail,port,disabled,uncertain,saved}:Props) {
  const current=detail.gid;
  const [editing,open]=useState(false);
  const [code,setCode]=useState(current.code);
  const [format,setFormat]=useState(current.format);
  const [reason,explain]=useState('');
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const sample=preview(code,format);
  const save=async()=>{
    if (!sample || !reason.trim() || busy || disabled) return;
    const key=crypto.randomUUID();
    wait(true);
    try {
      await port.configureGid(detail,code,format,reason.trim(),key);
      open(false);
      saved();
    } catch(e) {
      if (e instanceof ApiFailure && (!e.status || e.status>=500)) {open(false);uncertain(key);}
      else fail(e instanceof ApiFailure?e.summary:e instanceof Error?e.message:'발급 설정을 확인하세요.');
    } finally {wait(false);}
  };
  return <Section title="GID 발급 설정" caption={current.applied?'반영 확인':'반영 미확인'}
    action={detail.allowed && <button disabled={disabled || !detail.row.managed}
      title={detail.row.managed?'':'관리 대상으로 복원한 후 변경할 수 있습니다.'}
      onClick={()=>{setCode(current.code);setFormat(current.format);explain('');fail('');open(true);}}>발급 설정 변경</button>}>
    <DetailFields fields={[[ '거래 ID 서버 코드',current.transactionCode],['GID 발급 코드',current.code],['발급 형식',current.format]]}/>
    {editing && <ConfirmDialog title="GID 발급 설정 변경" message={detail.row.name+' · 반영 후 새로 발급하는 GID에만 적용합니다.'}
      confirmLabel="저장" busy={busy} confirmDisabled={!sample || !reason.trim() || (current.code===code && current.format===format)}
      onConfirm={()=>void save()} onCancel={()=>open(false)} details={<>
        <div className="form-grid">
          <label className="wide">발급 코드<input aria-required="true" value={code} maxLength={32} disabled={busy}
            onChange={e=>{fail('');setCode(e.target.value);}}/></label>
          <label className="wide">발급 형식<textarea rows={2} aria-required="true" value={format} maxLength={256} disabled={busy}
            onChange={e=>{fail('');setFormat(e.target.value);}}/></label>
          <div className="wide" aria-live="polite">{sample?<><strong>{sample.value.length}자리 · 밀리초당 최대 {sample.limit.toLocaleString('ko-KR')}건</strong>
            <p style={{overflowWrap:'anywhere'}}>{sample.value}</p></>:'대문자·숫자 코드와 시각·코드·순번 조합을 확인하세요. 결과는 최대 100자리입니다.'}</div>
          <label className="wide">사유<input aria-required="true" value={reason} maxLength={500} disabled={busy} onChange={e=>explain(e.target.value)}/></label>
        </div>
        {error && <Feedback kind="error">{error}</Feedback>}
      </>}/>}
  </Section>;
}

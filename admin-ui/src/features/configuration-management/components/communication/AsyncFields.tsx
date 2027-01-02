import {useCallback} from 'react';
import type {ProcessingPolicy,ProcessingPort} from '../../../../shared/api/contracts/communication';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {CountInput as Count} from '../../../../shared/ui/forms/CountInput';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';
import {Section} from '../../../../shared/ui/pages/Section';

type Async=Extract<ProcessingPolicy,{kind:'ASYNC'}>;
interface Props {
  doc:Async;disabled:boolean;port:ProcessingPort;settings:Record<string,number>;
  change:(next:Async)=>void;
}

/** 작업 실행과 결과 재전달의 시도 한도를 별도 필드로 관리한다. */
export function AsyncFields({doc:d,disabled,port,settings,change}:Props) {
  const cb=d.callback;
  const pick={disabled,search:port.options};
  const profiles=useCallback((_ref:string,keyword:string)=>port.profiles(cb?.adapter??'',cb?.channel??'',keyword),
    [port,cb?.adapter,cb?.channel]);
  const set=(patch:Partial<Async>)=>change({...d,...patch});
  function callback(fields:Partial<NonNullable<Async['callback']>>) {
    if (cb) set({callback:{...cb,...fields}});
  }
  return <>
    <Section title="비동기 접수">
      <fieldset className="form-grid" disabled={disabled}>
        <Count label="큐 상한(건)" value={d.maxJobs} set={maxJobs=>set({maxJobs})}/>
        <Count label="동시 작업(건)" max={d.maxJobs} value={d.concurrency} set={concurrency=>set({concurrency})}/>
        <Count label="본문 상한(byte)" max={Number.MAX_SAFE_INTEGER} value={d.maxBodyBytes} set={maxBodyBytes=>set({maxBodyBytes})}/>
        <Count label="작업 기한(ms)" min={1000} max={86400000} value={d.jobTtlMs} set={jobTtlMs=>set({jobTtlMs})}/>
        <Count label="재시도(회)" min={0} max={5} value={d.retries}
          set={retries=>set({retries,backoffMs:retries?d.backoffMs??settings.BACKOFF_MS:null})}/>
        {!!d.retries && <Count label="최초 대기(ms)" min={100} max={60000} value={d.backoffMs} set={backoffMs=>set({backoffMs})}/>}
        <label>멱등 키 헤더<select value={d.idempotencyHeader??''} onChange={e=>set({idempotencyHeader:e.target.value||null,idempotencyItem:null})}>
          <option value="">요청 항목에서 선택</option><CodeOptions group="IDEMPOTENCY_KEY"/></select></label>
        {!d.idempotencyHeader && <PolicyPicker {...pick} label="멱등 항목" direction="ITEM" required
          value={d.idempotencyItem} change={value=>set({idempotencyItem:value||null})}/>}
      </fieldset>
    </Section>
    <Section title="결과 전달">
      <fieldset className="form-grid" disabled={disabled}>
        <label>결과 조회<select value={d.polling?'Y':'N'} onChange={e=>set({polling:e.target.value==='Y'})}>
          <CodeOptions group="USE_YN"/></select></label>
        <Count label="결과 보존(ms)" min={60000} max={2592000000} value={d.resultTtlMs} set={resultTtlMs=>set({resultTtlMs})}/>
        <label>Callback<select value={cb?'Y':'N'} onChange={e=>set({callback:e.target.value==='Y'?
          {adapter:'',channel:'',path:'',authentication:'',retries:settings.RETRIES,backoffMs:settings.RETRIES?settings.BACKOFF_MS:null}:null})}>
          <CodeOptions group="USE_YN"/></select></label>
        {cb && <>
          <PolicyPicker {...pick} label="Callback Adapter" direction="ADAPTER" required value={cb.adapter}
            change={adapter=>callback({adapter,channel:'',authentication:''})}/>
          <PolicyPicker {...pick} key={cb.adapter} label="송신 통신 설정" direction={cb.adapter?'CHANNEL:'+cb.adapter:''}
            required value={cb.channel} change={channel=>callback({channel,authentication:''})}/>
          <label>Callback 경로<input required aria-required maxLength={2048} placeholder="/callbacks/orders" value={cb.path}
            onChange={e=>callback({path:e.target.value})}/></label>
          <PolicyPicker disabled={disabled} key={JSON.stringify([cb.adapter,cb.channel])} label="인증 프로필" required
            direction={cb.channel?'PROFILE':''} search={profiles} value={cb.authentication}
            change={authentication=>callback({authentication})}/>
          <Count label="전달 기한(ms)" max={Math.min(d.resultTtlMs??2147483647,2147483647)} value={cb.deadlineMs}
            set={deadlineMs=>callback({deadlineMs})}/>
          <Count label="전달 재시도(회)" min={0} max={5} value={cb.retries}
            set={retries=>callback({retries,backoffMs:retries?cb.backoffMs??settings.BACKOFF_MS:null})}/>
          {!!cb.retries && <Count label="전달 최초 대기(ms)" min={100} max={60000} value={cb.backoffMs}
            set={backoffMs=>callback({backoffMs})}/>}
        </>}
      </fieldset>
    </Section>
  </>;
}

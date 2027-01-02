import {CountInput as Count} from '../../../../shared/ui/forms/CountInput';
import type {Limits} from '../../../../shared/api/contracts/traffic';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {Section} from '../../../../shared/ui/pages/Section';

interface Props {limits:Limits;disabled:boolean;change:(limits:Limits)=>void}
/** 지속 한도와 이동 구간 상한을 나누고 대기·할당량을 끌 때 숨은 값을 지운다. */
export function LimitFields({limits:v,disabled,change}:Props) {
  const patch=(fields:Partial<Limits>)=>change({...v,...fields});
  const r=v.recovery;
  const recover=(fields:Partial<typeof r>)=>patch({recovery:{...r,...fields}});
  const quota=v.daily!=null || v.monthly!=null;
  return <>
    <Section title="호출량 한도">
      <fieldset className="form-grid" disabled={disabled}>
        <Count label="기간당 허용 단위" value={v.rate} set={rate=>patch({rate})}/>
        <label>기준 기간<select required aria-required value={v.periodMs===1000?'SECOND':v.periodMs===60000?'MINUTE':''}
          onChange={e=>patch({periodMs:e.target.value==='SECOND'?1000:e.target.value==='MINUTE'?60000:undefined})}>
          <option value="">선택하세요</option><CodeOptions group="TRAFFIC_PERIOD"/></select></label>
        <Count label="순간 허용 단위" value={v.burst} min={v.cost||1} set={burst=>patch({burst})}/>
        <Count label="요청 비용" value={v.cost} set={cost=>patch({cost})}/>
        <Count optional label="최근 1초 상한(건)" value={v.rollingSecond} set={rollingSecond=>patch({rollingSecond})}/>
        <Count optional label="최근 60초 상한(건)" value={v.rollingMinute} set={rollingMinute=>patch({rollingMinute})}/>
        <Count optional label="일 할당량(단위)" value={v.daily} max={Number.MAX_SAFE_INTEGER}
          set={daily=>patch({daily,zone:daily==null && v.monthly==null?null:v.zone})}/>
        <Count optional label="월 할당량(단위)" value={v.monthly} max={Number.MAX_SAFE_INTEGER}
          set={monthly=>patch({monthly,zone:monthly==null && v.daily==null?null:v.zone})}/>
        {quota && <label>기준 시간대<select required aria-required value={v.zone??''} onChange={e=>patch({zone:e.target.value})}>
          <option value="">선택하세요</option><CodeOptions group="TIME_ZONE" by="name"/></select></label>}
      </fieldset>
    </Section>
    <Section title="동시 처리와 대기">
      <fieldset className="form-grid" disabled={disabled}>
        <Count label="최대 동시 처리" value={v.concurrency} set={concurrency=>patch({concurrency})}/>
        <label>초과 처리<select required aria-required value={v.overflow}
          onChange={e=>patch({overflow:e.target.value,queue:null,waitMs:null})}>
          <option value="">선택하세요</option><CodeOptions group="OVERFLOW_ACTION"/></select></label>
        {v.overflow==='WAIT' && <>
          <Count label="대기열 상한(건)" value={v.queue} set={queue=>patch({queue})}/>
          <Count label="대기 제한(ms)" value={v.waitMs} set={waitMs=>patch({waitMs})}/>
        </>}
      </fieldset>
    </Section>
    <Section title="요청·응답 크기">
      <fieldset className="form-grid" disabled={disabled}>
        <Count label="요청 상한(byte)" value={v.requestBytes} max={Number.MAX_SAFE_INTEGER} set={requestBytes=>patch({requestBytes})}/>
        <Count label="응답 상한(byte)" value={v.responseBytes} max={Number.MAX_SAFE_INTEGER} set={responseBytes=>patch({responseBytes})}/>
        <Count label="헤더 상한(byte)" value={v.headerBytes} set={headerBytes=>patch({headerBytes})}/>
        <Count label="헤더 개수" value={v.headerCount} set={headerCount=>patch({headerCount})}/>
      </fieldset>
    </Section>
    <Section title="부하와 회복">
      <fieldset className="form-grid" disabled={disabled}>
        <Count label="회복률(%)" min={0} max={98} value={r.recover} set={value=>recover({recover:value})}/>
        <Count label="경고율(%)" min={(r.recover??0)+1} max={99} value={r.warning} set={warning=>recover({warning})}/>
        <Count label="위험률(%)" min={(r.warning??1)+1} max={100} value={r.danger} set={danger=>recover({danger})}/>
        <Count label="연속 관측 수" value={r.consecutive} set={consecutive=>recover({consecutive})}/>
        <Count label="최소 표본" value={r.minSamples} set={minSamples=>recover({minSamples})}/>
        <Count label="회복 대기(ms)" value={r.cooldownMs} set={cooldownMs=>recover({cooldownMs})}/>
        <label>대상 큐 신뢰<select value={r.trustTargetQueue?'Y':'N'}
          onChange={e=>recover({trustTargetQueue:e.target.value==='Y'})}><CodeOptions group="USE_YN"/></select></label>
      </fieldset>
    </Section>
  </>;
}

import type {ProcessingPolicy,ProcessingPort} from '../../../../shared/api/contracts/communication';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {CountInput as Count} from '../../../../shared/ui/forms/CountInput';
import {Section} from '../../../../shared/ui/pages/Section';
import {AsyncFields} from './AsyncFields';

interface Props {
  doc:ProcessingPolicy;disabled:boolean;port:ProcessingPort;settings:Record<string,number>;
  change:(next:ProcessingPolicy)=>void;
}

/** 한도와 횟수를 별도 단위로 입력한다. 재시도를 끄면 최초 대기도 함께 해제한다. */
export function ProcessingFields({doc:d,disabled,port,settings,change}:Props) {
  if (d.kind==='ASYNC') return <AsyncFields doc={d} disabled={disabled} port={port} settings={settings} change={change}/>;
  return <Section title={d.kind==='TIMEOUT' && d.systemDefault?'시스템 기본 타임아웃':'정책 설정'}>
    <fieldset className="form-grid" disabled={disabled}>
      {d.kind==='TIMEOUT' && <>
        <Count label="전체 기한(ms)" value={d.overallMs} set={overallMs=>change({...d,overallMs})}/>
        <Count label="풀 대기(ms)" value={d.leaseMs} max={d.overallMs} set={leaseMs=>change({...d,leaseMs})}/>
        <Count label="연결(ms)" value={d.connectMs} max={d.overallMs} set={connectMs=>change({...d,connectMs})}/>
        <Count label="TLS(ms)" value={d.tlsMs} max={d.overallMs} set={tlsMs=>change({...d,tlsMs})}/>
        <Count label="응답 헤더(ms)" value={d.headerMs} max={d.overallMs} set={headerMs=>change({...d,headerMs})}/>
        <Count label="유휴(ms)" value={d.idleMs} max={d.overallMs} set={idleMs=>change({...d,idleMs})}/>
      </>}
      {d.kind==='CB' && <>
        <Count label="관측 창(건)" value={d.windowCalls} set={windowCalls=>change({...d,windowCalls})}/>
        <Count label="최소 표본(건)" value={d.minCalls} max={d.windowCalls} set={minCalls=>change({...d,minCalls})}/>
        <Count label="실패율(%)" value={d.failurePercent} max={100} set={failurePercent=>change({...d,failurePercent})}/>
        <Count label="느린 호출률(%)" value={d.slowPercent} max={100} set={slowPercent=>change({...d,slowPercent})}/>
        <Count label="느린 호출(ms)" value={d.slowMs} set={slowMs=>change({...d,slowMs})}/>
        <Count label="차단 시간(ms)" value={d.openMs} set={openMs=>change({...d,openMs})}/>
        <Count label="회복 탐색(건)" value={d.probeCalls} set={probeCalls=>change({...d,probeCalls})}/>
      </>}
      {d.kind==='HEALTH' && <>
        <label>확인 방식<select required aria-required value={d.mode} onChange={e=>{
          const mode=e.target.value;
          change(mode==='NONE'||!mode?{kind:d.kind,name:d.name,enabled:d.enabled,mode}:
            {...d,mode,method:null,path:null,statuses:null});
        }}><option value="">선택하세요</option><CodeOptions group="HTTP_HEALTH"/></select></label>
        {d.mode && d.mode!=='NONE' && <>
          <Count label="점검 주기(ms)" value={d.intervalMs} set={intervalMs=>change({...d,intervalMs})}/>
          <Count label="점검 제한(ms)" value={d.timeoutMs} max={d.intervalMs} set={timeoutMs=>change({...d,timeoutMs})}/>
          <Count label="연속 실패(회)" value={d.failures} set={failures=>change({...d,failures})}/>
          <Count label="연속 성공(회)" value={d.successes} set={successes=>change({...d,successes})}/>
        </>}
        {d.mode==='HTTP' && <>
          <label>HTTP 메서드<select required aria-required value={d.method??''} onChange={e=>change({...d,method:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="HTTP_METHOD" only={['GET','HEAD']}/></select></label>
          <label>점검 경로<input required aria-required maxLength={2048} value={d.path??''} placeholder="/health"
            onChange={e=>change({...d,path:e.target.value})}/></label>
          <label>정상 코드<input required aria-required placeholder="200,204" pattern="[1-5][0-9]{2}(,[1-5][0-9]{2})*"
            defaultValue={d.statuses?.join(',')??''} onChange={e=>change({...d,statuses:e.target.value.split(',').map(Number)})}/></label>
        </>}
      </>}
      {d.kind==='RETRY' && <>
        <Count label="전체 기한(ms)" value={d.deadlineMs} set={deadlineMs=>change({...d,deadlineMs})}/>
        <Count label="재시도(회)" min={0} max={5} value={d.retries}
          set={retries=>change({...d,retries,backoffMs:retries?d.backoffMs??settings.BACKOFF_MS:null})}/>
        {!!d.retries && <Count label="최초 대기(ms)" min={100} max={60000} value={d.backoffMs} set={backoffMs=>change({...d,backoffMs})}/>}
      </>}
    </fieldset>
  </Section>;
}

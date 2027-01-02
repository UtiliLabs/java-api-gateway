import {useEffect,useRef,useState} from 'react';
import type {AlertRulePort,EventDefinition,RuleInput,Observation,TrialResult} from '../../../shared/api/contracts/alert-rule';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';

interface Props {
  port:AlertRulePort;item:RuleInput;editing:boolean;event:EventDefinition;disabled:boolean;failure:(error:unknown)=>void;
}
const actions:Record<string,string>={
  NONE:'발송 조건 미충족',OPEN:'최초 발생 알림',SUPPRESSED:'중복 억제',REPEAT:'지속 반복 알림',
  RECOVERY:'복구 알림',CLOSED:'복구 알림 미사용',UNOBSERVED:'미관측 · 이전 상태 유지',STALE:'중복 또는 이전 관측',DISABLED:'규칙 미사용'
};

/** 직전 가상 사건을 이어서 억제와 회복을 확인한다. 문서를 바꾸면 이전 시험 상태를 폐기한다. */
export function AlertTrial({port,item,editing,event,disabled,failure}:Props) {
  const {code,revision,document:doc}=item;
  const [value,enter]=useState('');
  const [probe,select]=useState('');
  const [sequence,append]=useState<string[]>([]);
  const [missing,mark]=useState(false);
  const [elapsed,tick]=useState('0');
  const [busy,work]=useState(false);
  const [result,show]=useState<TrialResult>();
  const token=useRef(0);
  const reset=()=>{token.current++;show(undefined);append([]);enter('');select('');tick('0');mark(false);work(false);};
  useEffect(()=>{reset();return ()=>{token.current++;};},[code,revision,doc,editing]);
  const health=event.unit==='PROBE';
  const transition=event.unit==='EVENT';
  const ready=code && (health?probe:transition||!missing?value:true) && elapsed!=='' && Number.isSafeInteger(Number(elapsed)) && Number(elapsed)>=0;
  async function run() {
    const request=++token.current;
    work(true);
    try {
      const previous=result?.result.next;
      const time=previous?.observedAt?Date.parse(previous.observedAt)+Number(elapsed)*1000:Date.now();
      if(!Number.isFinite(new Date(time).getTime()))throw Error('경과 시간을 확인하세요.');
      const probes=health?[...sequence,probe]:undefined;
      const sample:Observation={observedAt:new Date(time).toISOString(),event:doc.event,unit:event.unit,
        metric:doc.metric,windowMs:doc.windowMs,probes,signal:transition?value:missing?'MISSING':undefined,
        value:!transition&&!health&&!missing?Number(value):undefined};
      const data=await port.sample(item,editing,sample,previous);
      if(request!==token.current)return;
      if(result && (data.digest!==result.digest || data.generation!==result.generation)) {
        reset();failure(Error('시험 기준이 변경되었습니다. 처음부터 다시 시험하세요.'));return;
      }
      // 연속 실패 판정에 필요한 최근 실패만 유지한다. 미관측을 계속 시험해도 입력이 무한히 늘어나지 않는다.
      if(probes && data.result.action!=='STALE') {
        if(probe==='SUCCESS')append([]);
        else if(probe==='FAILURE')append(probes.slice(-(doc.threshold??1)));
      }
      show(data);tick('1');
    } catch(error) {if(request===token.current)failure(error);}
    finally {if(request===token.current)work(false);}
  }
  return <Section title="조건 시험" caption="가상 관측 · 실제 발송 없음"
    action={<><button type="button" disabled={disabled||busy} onClick={reset}>초기화</button>
      <button type="button" disabled={disabled||busy||!ready} title={!ready?'규칙 ID와 관측값을 확인하세요.':undefined}
        onClick={()=>void run()}>{result?'다음 관측':'조건 시험'}</button></>}>
    <fieldset className="form-grid" disabled={disabled||busy}>
      {health?<label>검사 결과<select value={probe} onChange={e=>select(e.target.value)}>
        <option value="">선택하세요</option><CodeOptions group="ALERT_PROBE"/></select></label>
      :transition?<label>사건 상태<select value={value} onChange={e=>enter(e.target.value)}>
        <option value="">선택하세요</option><CodeOptions group="ALERT_SIGNAL"/></select></label>
      :<><label>관측값<input type="number" disabled={missing} min={0} value={value} onChange={e=>enter(e.target.value)}/></label>
        <label>미관측<input type="checkbox" checked={missing} onChange={e=>mark(e.target.checked)}/></label></>}
      {result && <label>직전 관측 후 경과 (초)<input type="number" min={0} value={elapsed} onChange={e=>tick(e.target.value)}/></label>}
    </fieldset>
    {result && <DetailFields fields={[['직전 시험 결과',actions[result.result.action]??result.result.action],
      ['관측 시각',new Date(result.result.next.observedAt).toLocaleString('ko-KR')],['기준 설정 버전',String(result.generation)]]}/>}
  </Section>;
}

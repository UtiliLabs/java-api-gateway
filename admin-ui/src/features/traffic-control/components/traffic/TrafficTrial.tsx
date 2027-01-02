import {useContext,useEffect,useRef,useState} from 'react';
import type {TrafficInput,TrafficPort,TrafficResult,TrafficSample} from '../../../../shared/api/contracts/traffic';
import {CodeBookContext} from '../../../../shared/codes/code-book';
import {DetailFields} from '../../../../shared/ui/pages/DetailFields';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';
import {Section} from '../../../../shared/ui/pages/Section';

interface Props {item:TrafficInput;port:TrafficPort;disabled:boolean;failure:(error:unknown)=>void}

/** 동시 도착만 가정한다. 입력을 바꾼 다음 도착한 응답은 새 시험 결과에 사용하지 않는다. */
export function TrafficTrial({item,port,disabled,failure}:Props) {
  const {document:doc,code,revision}=item;
  const [input,set]=useState<Partial<TrafficSample>>({});
  const [output,show]=useState<TrafficResult>();
  const [busy,work]=useState(false);
  const token=useRef(0);
  const limit=Number(useContext(CodeBookContext).TRAFFIC_POLICY?.find(field=>field.code==='SAMPLE_CALLS')?.name);
  useEffect(()=>{
    show(undefined);work(false);
    return ()=>{token.current++;};
  },[doc,code,revision,input,port]);
  const trade=doc.scope==='API'?doc.target:input.trade;
  const client=doc.scope==='CLIENT'||doc.scope==='SUBJECT'?doc.target:input.client;
  const {calls,expectedAllowed,expectedQueued}=input;
  const ready=!!(code && trade && client && calls && calls>0 && calls<=limit && expectedAllowed!=null &&
    expectedQueued!=null && expectedAllowed>=0 && expectedQueued>=0 && expectedAllowed+expectedQueued<=calls);
  async function run() {
    if (!ready || !trade || !client || !calls || expectedAllowed==null || expectedQueued==null) return;
    const seq=++token.current;
    show(undefined);work(true);
    try {
      const result=await port.sample(item,{trade,client,calls,expectedAllowed,expectedQueued});
      if (seq===token.current) show(result);
    } catch (error) {if (seq===token.current) failure(error);}
    finally {if (seq===token.current) work(false);}
  }
  function count(label:string,key:'calls'|'expectedAllowed'|'expectedQueued') {
    return <label>{label}<input type="number" min={key==='calls'?1:0} max={key==='calls'?limit:calls}
      value={input[key]??''} onChange={e=>set({...input,[key]:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>;
  }
  return <Section title="동시 요청 모의 시험" caption="이 정책과 연결 그룹 · 초기 잔여량 기준 · 실제 송신 없음"
    action={<button type="button" disabled={disabled||busy||!ready} title={!ready?'설정과 시험 입력을 확인하세요.':undefined}
      onClick={()=>void run()}>예상 결과 비교</button>}>
    <fieldset className="form-grid" disabled={disabled||busy}>
      <PolicyPicker label="거래" direction="API" value={trade} search={port.options} required
        disabled={disabled||busy||doc.scope==='API'} change={trade=>set({...input,trade})}/>
      <PolicyPicker label="Client" direction="CLIENT" value={client} search={port.options} required
        disabled={disabled||busy||doc.scope==='CLIENT'||doc.scope==='SUBJECT'} change={client=>set({...input,client})}/>
      {count('동시 요청(건)','calls')}{count('예상 허가(건)','expectedAllowed')}{count('예상 대기(건)','expectedQueued')}
    </fieldset>
    {output && <DetailFields fields={[
      ['예상 결과와 비교',output.expected?'일치':'불일치'],['허가',output.allowed+'건'],['대기',output.queued+'건'],
      ['거절',output.rejected+'건'],['거절 응답',output.rejectionStatus?'HTTP '+output.rejectionStatus:'없음'],
      ['기준 설정 버전',String(output.generation)]
    ]}/>}
  </Section>;
}

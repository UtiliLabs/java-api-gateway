import {useEffect,useRef,useState} from 'react';
import type {AssignmentInput,AssignmentPort,TrialResult} from '../../../../shared/api/contracts/assignment';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {Section} from '../../../../shared/ui/pages/Section';

interface Props {item:AssignmentInput;port:AssignmentPort;disabled:boolean;failure:(e:unknown)=>void}

/** 가상 전문은 저장하지 않는다. 시험 후 규칙이나 입력이 변경되면 이전 비교 결과를 폐기한다. */
export function AssignmentTrialPanel({item,port,disabled,failure}:Props) {
  const [sample,set]=useState({headers:'',body:'',charset:''});
  const [ids,update]=useState({tid:'',gid:'',uid:''});
  const [result,show]=useState<TrialResult>();
  const [busy,work]=useState(false);
  const token=useRef(0);
  const {code,revision,document:doc}=item;
  useEffect(()=>{
    show(undefined);work(false);
    return ()=>{token.current++;};
  },[sample,ids,doc,code,revision,port]);
  const uses=(source:string)=>doc.rules.some(r=>r.source===source);
  const reason=!code||!doc.name||!doc.direction||!doc.base?'정책 기본 정보를 입력하세요.':
    sample.body&&!sample.charset?'본문 문자셋을 선택하세요.':undefined;
  async function run() {
    const next=++token.current;
    work(true);show(undefined);
    try {
      const data=await port.sample(item,{sample,...ids});
      if (token.current===next) show(data);
    } catch (e) {if (token.current===next) failure(e);}
    finally {if (token.current===next) work(false);}
  }
  return <Section title="값 설정 시험" action={<button type="button" disabled={busy||disabled||!!reason}
    title={reason} onClick={()=>void run()}>가상 전문 시험</button>}>
    <fieldset className="form-grid" disabled={disabled||busy}>
      <label>원본 헤더<textarea placeholder="Content-Type: application/json" value={sample.headers}
        onChange={e=>set({...sample,headers:e.target.value})}/></label>
      <label>원본 본문<textarea value={sample.body} onChange={e=>set({...sample,body:e.target.value})}/></label>
      <label>문자셋<select value={sample.charset} onChange={e=>set({...sample,charset:e.target.value})}>
        <option value="">선택하세요</option><CodeOptions group="EXTRACT_ENCODING" only={['UTF_8','MS949','EUC_KR','US_ASCII']}/></select></label>
      {uses('TRACE_ID') && <label>시험 TID<input value={ids.tid} onChange={e=>update({...ids,tid:e.target.value})}/></label>}
      {uses('GID') && <label>시험 GID<input value={ids.gid} onChange={e=>update({...ids,gid:e.target.value})}/></label>}
      {uses('UID') && <label>시험 UID<input value={ids.uid} onChange={e=>update({...ids,uid:e.target.value})}/></label>}
    </fieldset>
    {result && (result.masked?<p>보호 항목이 포함되어 결과 원문을 표시하지 않습니다.</p>:
      <fieldset className="form-grid">
        <label>전달 헤더<textarea readOnly value={Object.entries(result.headers).flatMap(([name,values])=>
          values.map(v=>name+': '+v)).join('\n')}/></label>
        <label>전달 본문<textarea readOnly value={result.changed?result.body??'':sample.body}/></label>
      </fieldset>)}
  </Section>;
}

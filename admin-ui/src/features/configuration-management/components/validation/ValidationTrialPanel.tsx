import {useEffect,useRef,useState} from 'react';
import type {ValidationInput,ValidationPort,TrialResult} from '../../../../shared/api/contracts/validation';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {DetailTable} from '../../../../shared/ui/pages/DetailTable';
import {Section} from '../../../../shared/ui/pages/Section';
import {TablePagination} from '../../../../shared/ui/tables/TablePagination';
import {defaultPageSize,serverPageCap} from '../../../../shared/ui/tables/table-preferences';

interface Props {item:ValidationInput;port:ValidationPort;disabled:boolean;failure:(e:unknown)=>void}

/** 추출 항목과 규칙 목록은 서로 독립적으로 페이지를 이동한다. */
function Results({label,columns,rows}:{label:string;columns:string[];rows:string[][]}) {
  const [page,move]=useState(1);
  const size=Math.min(defaultPageSize,serverPageCap);
  const pages=Math.ceil(rows.length/size);
  return <>
    <DetailTable label={label} columns={columns} rows={rows.slice((page-1)*size,page*size)}/>
    {pages>1 && <TablePagination page={page} pages={pages} total={rows.length} size={size} onChange={move}/>}
  </>;
}

/** 설정 또는 전문이 달라진 후 도착한 응답을 폐기한다. 샘플을 저장 요청에 합치지 않는다. */
export function ValidationTrialPanel({item,port,disabled,failure}:Props) {
  const [sample,set]=useState({headers:'',body:'',charset:''});
  const [params,update]=useState({protocol:'',method:'',path:'',status:'',expectedPass:true});
  const [result,show]=useState<TrialResult>();
  const [busy,work]=useState(false);
  const token=useRef(0);
  const {code,revision,document:doc}=item;
  useEffect(()=>{
    show(undefined);work(false);
    return ()=>{token.current++;};
  },[sample,params,doc,code,revision,port]);
  const http=params.protocol==='HTTP'||params.protocol==='HTTPS';
  const request=doc.direction==='REQUEST';
  const run=async()=>{
    const id=++token.current;
    show(undefined);work(true);
    try {
      const response=await port.sample(item,{sample,protocol:params.protocol,expectedPass:params.expectedPass,
        ...(!http?{}:request?{method:params.method,path:params.path}:{status:Number(params.status)})});
      if (token.current===id) show(response);
    } catch(e) {if(token.current===id) failure(e);}
    finally {if(token.current===id) work(false);}
  };
  const problem=!doc.direction||!params.protocol?'방향과 프로토콜을 선택하세요.':
    http && (request?(!params.method||!params.path):!params.status)?'요청 경로와 메서드 또는 응답 상태를 입력하세요.':
    !sample.headers&&!sample.body?'샘플 전문을 입력하세요.':sample.body&&!sample.charset?'문자셋을 선택하세요.':undefined;
  return <Section title="샘플 시험">
    <details><summary>가상 입력</summary>
      <fieldset className="form-grid" disabled={disabled||busy}>
        <label>시험 프로토콜<select value={params.protocol} onChange={e=>update({...params,protocol:e.target.value})}>
          <option value="">선택하세요</option><CodeOptions group="PROTOCOL" only={['HTTP','HTTPS','TCP','KAFKA','RABBITMQ']}/></select></label>
        {http && (request?<><label>HTTP Method<select value={params.method} onChange={e=>update({...params,method:e.target.value})}>
          <option value="">선택하세요</option><CodeOptions group="HTTP_METHOD"/></select></label>
          <label>요청 경로<input value={params.path} onChange={e=>update({...params,path:e.target.value})}/></label></>:
          <label>응답 상태<input type="number" min={100} max={599} value={params.status} onChange={e=>update({...params,status:e.target.value})}/></label>)}
        <label>문자셋<select value={sample.charset} onChange={e=>set({...sample,charset:e.target.value})}>
          <option value="">선택하세요</option><CodeOptions group="EXTRACT_ENCODING" only={['UTF_8','MS949','EUC_KR','US_ASCII']}/></select></label>
        <label>헤더 · 메시지 속성<textarea placeholder="이름: 값" maxLength={16384-sample.body.length}
          value={sample.headers} onChange={e=>set({...sample,headers:e.target.value})}/></label>
        <label>본문<textarea maxLength={16384-sample.headers.length} value={sample.body} onChange={e=>set({...sample,body:e.target.value})}/></label>
        <label className="check-field">거부 예상<input type="checkbox" checked={!params.expectedPass}
            onChange={e=>update({...params,expectedPass:!e.target.checked})}/></label>
        <div className="action-buttons">
          <button type="button" disabled={!!problem} title={problem} onClick={()=>void run()}>{busy?'판정 중':'샘플 시험'}</button>
        </div>
      </fieldset>
      {result && <>
        <p role="status"><strong>{result.action}</strong> · 예상 {result.expected?'일치':'불일치'} · {result.elapsedMicros} μs
          {result.invalidItem && ' · 추출 실패 '+result.invalidItem}
          {result.failure && ' · '+result.failure.code+' '+result.failure.message}</p>
        <Results label="추출 결과" columns={['항목 ID','판정','추출값']} rows={result.items.map(v=>[v.item,v.state,v.value??'—'])}/>
        <Results label="검증 결과" columns={['순서','판정','적용 조건','CEL 조건식','비용']}
          rows={result.rules.map((r,i)=>[String(r.position),result.states[i],r.when||'—',r.expression,String(r.cost)])}/>
      </>}
    </details>
  </Section>;
}

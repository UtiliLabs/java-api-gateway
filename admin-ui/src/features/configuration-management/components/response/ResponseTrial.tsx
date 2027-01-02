import {useEffect,useRef,useState} from 'react';
import type {ResponseInput,ResponsePort} from '../../../../shared/api/contracts/response-policy';
import {Section} from '../../../../shared/ui/pages/Section';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {DetailFields} from '../../../../shared/ui/pages/DetailFields';

interface Props {item:ResponseInput;port:ResponsePort;disabled:boolean;failure:(e:unknown)=>void}

/** 정책은 입력값으로 시험하고 메시지는 권한과 변경 번호를 확인한 등록본만 미리 본다. */
export function ResponseTrial({item,port,disabled,failure}:Props) {
  const {code,revision,document:doc}=item;
  const [sample,update]=useState({tid:'',stage:'',original:'',status:0});
  const [rows,show]=useState<[string,string][]>([]);
  const [busy,work]=useState(false);
  const token=useRef(0);
  useEffect(()=>{
    show([]);work(false);
    return ()=>{token.current++;};
  },[sample,doc,code,revision,port]);
  const message=doc.kind==='MESSAGE';
  if (message && revision==null) return null;
  const status=sample.stage==='TARGET'?Number(sample.original):sample.status;
  const blocked=message?!sample.tid:!code||!sample.original||!sample.stage||!Number.isInteger(status)||status<100||status>599;
  async function run() {
    const key=++token.current;
    work(true);show([]);
    try {
      if (message && revision!=null) {
        const data=await port.preview(code,revision,sample.tid);
        if (token.current===key) show([['등록본 미리보기',data.body]]);
      } else {
        const result=await port.sample(item,{...sample,status});
        if (token.current===key) show([['판정',result.matched?'매핑 일치':'원본 전달'],['최종 코드',String(result.status)],
          ['내부 코드',result.internal??'—'],['메시지',result.message??'—'],
          ['응답 헤더 정책',result.headerPolicy??'유지'],['본문',result.body??'유지']]);
      }
    } catch (error) {if (token.current===key) failure(error);}
    finally {if (token.current===key) work(false);}
  }
  return <Section title={message?'등록본 미리보기':'응답 시험'} action={<button type="button" disabled={disabled||busy||blocked}
    title={blocked?'시험 입력을 확인하세요.':undefined} onClick={()=>void run()}>{message?'미리보기':'가상 응답 확인'}</button>}>
    <fieldset className="form-grid" disabled={disabled||busy}>
      {!message && <>
        <label>오류 발생 위치<select value={sample.stage} onChange={e=>update({...sample,stage:e.target.value,original:'',status:0})}>
          <option value="">선택하세요</option><CodeOptions group="ERROR_STAGE"/></select></label>
        <label>원본 코드<input value={sample.original} onChange={e=>update({...sample,original:e.target.value})}/></label>
        {sample.stage==='GATEWAY' && <label>HTTP 상태<input type="number" value={sample.status||''} min={400} max={599}
          onChange={e=>update({...sample,status:Number(e.target.value)})}/></label>}
      </>}
      <label>시험 TID<input value={sample.tid} onChange={e=>update({...sample,tid:e.target.value})}/></label>
    </fieldset>
    {rows.length>0 && <DetailFields fields={rows}/>}
  </Section>;
}

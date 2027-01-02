import {useEffect,useRef,useState} from 'react';
import type {GidInput,GidPort,SampleResult,ValueInput,ValueItemPort} from '../../../shared/api/contracts/value-item';
import {codeName} from '../../../shared/codes/built-in-codes';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {TablePagination} from '../../../shared/ui/tables/TablePagination';
import {defaultPageSize,serverPageCap} from '../../../shared/ui/tables/table-preferences';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {Section} from '../../../shared/ui/pages/Section';

type Props = {disabled:boolean;failure:(error:unknown)=>void} & (
  {gid:true;item:GidInput;port:GidPort} | {gid?:false;item:ValueInput;port:ValueItemPort}
);

/** 편집 문서와 시험 입력을 분리한다. 입력이 바뀐 뒤 도착한 결과는 이전 문서에만 속한다. */
export function ValueSamplePanel(props:Props) {
  const {item,port,disabled,failure}=props;
  const [sample,set]=useState({headers:'',body:'',charset:''});
  const [page,pageTo]=useState(1);
  const [result,show]=useState<SampleResult>();
  const generation=useRef(0);
  const [busy,work]=useState(false);
  const code=props.gid?undefined:props.item.code;
  const {document:doc,revision}=item;
  useEffect(()=>{
    show(undefined);
    work(false);
    return ()=>{generation.current++;};
  },[code,doc,revision,sample,port]);
  const run=async()=>{
    const request=++generation.current;
    show(undefined);
    pageTo(1);
    work(true);
    try {
      const data=await (props.gid?props.port.sample(props.item,sample):props.port.sample(props.item,sample));
      if (request===generation.current) show(data);
    } catch (error) {
      if (request===generation.current) failure(error);
    } finally {
      if (request===generation.current) work(false);
    }
  };
  const size=Math.min(defaultPageSize,serverPageCap);
  const pages=Math.ceil((result?.candidates.length??0)/size);
  const rows=result?.candidates.slice((page-1)*size,page*size)??[];
  const needsEncoding=!!sample.body && !sample.charset;
  return <Section title="추출 시험" caption="외부 송신 없음">
    <details><summary>가상 입력</summary>
      <div className="form-grid">
        <fieldset className="form-grid wide" disabled={busy || disabled}>
          <label>Header<textarea value={sample.headers} placeholder="X-Order-Id: 001" autoComplete="off"
            onChange={e=>set({...sample,headers:e.target.value})}/></label>
          <label>Body<textarea value={sample.body} autoComplete="off" onChange={e=>set({...sample,body:e.target.value})}/></label>
          <label>본문 문자셋<select value={sample.charset} aria-required={!!sample.body}
            onChange={e=>set({...sample,charset:e.target.value})}>
            <option value="">선택하세요</option>
            <CodeOptions group="EXTRACT_ENCODING" only={['UTF_8','MS949','EUC_KR','US_ASCII']}/>
          </select></label>
          <div className="action-buttons">
            <button type="button" disabled={needsEncoding} title={needsEncoding?'본문 문자셋을 선택하세요.':undefined}
              onClick={()=>void run()}>{busy?'추출 중':'샘플 시험'}</button>
          </div>
        </fieldset>
        {result && <div className="wide">
          {result.requiredMissing && <Feedback kind="warning">필수 항목을 추출하지 못했습니다.</Feedback>}
          {props.gid && <>
            <DetailTable label="GID 시험 결과" columns={['순서','항목 ID','판정','추출값','선택']}
              rows={rows.map(row=>[String(row.order),props.item.document.entries[row.order-1]?.item??'—',
                row.state,row.value??'—',row.selected?'선택':'—'])}/>
            {!result.candidates.some(row=>row.selected) && <p>유효한 GID가 없어 실제 요청에서는 JAG가 발급합니다.</p>}
          </>}
          {!props.gid && <DetailTable label="추출 시험 결과" columns={['순서','출처','타입','판정','추출값','선택']}
            rows={rows.map(row=>[String(row.order),codeName('EXTRACT_SOURCE',props.item.document.selectors[row.order-1]?.format??''),
              codeName('VALUE_TYPE',props.item.document.valueType),row.state,
              row.value??'—',row.selected?'선택':'—'])}/>}
          {pages>1 && <TablePagination page={page} pages={pages} total={result.candidates.length} size={size} onChange={pageTo}/>}
        </div>}
      </div>
    </details>
  </Section>;
}

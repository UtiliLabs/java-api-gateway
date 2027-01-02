import type {ValueLocation} from '../../../shared/api/contracts/value-item';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {Section} from '../../../shared/ui/pages/Section';

interface Props {
  rows:ValueLocation[];editing:boolean;disabled:boolean;change:(rows:ValueLocation[])=>void;
}

/** 순서가 추출 우선순위다. 출처를 바꾸면 이전 출처의 숨겨진 위치 정보는 제출하지 않는다. */
export function ValueLocations({rows,editing,disabled,change}:Props) {
  const update=(i:number,patch:Partial<ValueLocation>)=>change(rows.map((row,index)=>i===index?{...row,...patch}:row));
  const move=(i:number,step:number)=>{
    const next=rows.slice();
    next.splice(i+step,0,...next.splice(i,1));
    change(next);
  };
  return <Section title="추출 위치" caption={rows.length+'개'} action={editing &&
    <button type="button" disabled={disabled} onClick={()=>change([...rows,
      {format:'HEADER',location:'',charset:null,offset:0,length:0}])}>＋ 위치 추가</button>}>
    {rows.map((row,i)=><fieldset key={i} className="form-grid" disabled={!editing || disabled}>
      <label>{i+1}. 출처<select value={row.format} onChange={e=>{
        const format=e.target.value as ValueLocation['format'];
        update(i,{format,namespace:null,unit:format==='FIXED'?'BYTE':null,
          delimited:format==='DELIMITED'?{delimiter:'',index:1}:null,
          location:format==='FIXED'||format==='DELIMITED'?null:'',charset:null,offset:0,length:0});
      }}><CodeOptions group="EXTRACT_SOURCE" only={['HEADER','JSON','XML','FIXED','DELIMITED','TEXT','IDENTITY']}/></select></label>
      {['FIXED','DELIMITED','TEXT'].includes(row.format) &&
        <label>문자셋<select required aria-required="true" value={row.charset??''} onChange={e=>update(i,{charset:e.target.value})}>
          <option value="">선택하세요</option><CodeOptions group="EXTRACT_ENCODING" only={['UTF_8','MS949','EUC_KR','US_ASCII']}/>
        </select></label>}
      {row.format==='FIXED' && <>
        <label>길이 단위<select value={row.unit??'BYTE'} onChange={e=>update(i,{unit:e.target.value as ValueLocation['unit']})}>
          <CodeOptions group="LENGTH_UNIT"/>
        </select></label>
        <label>시작 위치 (0부터)<input type="number" required aria-required="true" min={0} value={row.offset}
          onChange={e=>update(i,{offset:Number(e.target.value)})}/></label>
        <label>길이<input type="number" required aria-required="true" min={1} value={row.length||''}
          onChange={e=>update(i,{length:Number(e.target.value)})}/></label>
      </>}
      {row.delimited && <DelimitedFields value={row.delimited} change={delimited=>update(i,{delimited})}/>}
      {row.location!==null && <label>{row.format==='HEADER'?'Header 이름':row.format==='TEXT'?'TEXT 패턴':row.format==='IDENTITY'?'인증 정보':row.format+' 경로'}
        <input required aria-required="true" value={row.location} placeholder={row.format==='HEADER'?'X-Order-Id':
          row.format==='TEXT'?'order=([0-9]+)':row.format==='IDENTITY'?'client_id 또는 claim.sub':'/order/id'}
          onChange={e=>update(i,{location:e.target.value})}/></label>}
      {row.format==='XML' && <label>XML Namespace
        <input value={row.namespace??''} placeholder="urn:order" onChange={e=>update(i,{namespace:e.target.value})}/>
      </label>}
      <label>누락 처리<select value={row.missing??'NEXT'} onChange={e=>update(i,{missing:e.target.value})}>
        <CodeOptions group="MISSING_ACTION"/>
      </select></label>
      <label>다중값 처리<select value={row.multiple??'ERROR'} onChange={e=>update(i,{multiple:e.target.value})}>
        <CodeOptions group="MULTIPLE_ACTION" only={['ERROR']}/>
      </select></label>
      {editing && <div className="action-buttons">
        <button type="button" disabled={!i} title={!i?'첫 위치입니다.':undefined} onClick={()=>move(i,-1)}>위로</button>
        <button type="button" disabled={i===rows.length-1} title={i===rows.length-1?'마지막 위치입니다.':undefined} onClick={()=>move(i,1)}>아래로</button>
        <button type="button" disabled={rows.length===1} title={rows.length===1?'추출 위치가 하나 이상 필요합니다.':undefined}
          onClick={()=>change(rows.filter((_,index)=>index!==i))}>삭제</button>
      </div>}
    </fieldset>)}
  </Section>;
}

type Fields=NonNullable<ValueLocation['delimited']>;

/** 순번은 운영자가 보는 필드 순서다. 선택 기호가 없으면 따옴표와 이스케이프를 해석하지 않는다. */
function DelimitedFields({value,change}:{value:Fields;change:(next:Fields)=>void}) {
  return <>
    <label>구분자<input required aria-required="true" maxLength={1} value={value.delimiter}
      onChange={e=>change({...value,delimiter:e.target.value})}/></label>
    <label>필드 순번 (1부터)<input type="number" required aria-required="true" min={1} value={value.index||''}
      onChange={e=>change({...value,index:Number(e.target.value)})}/></label>
    <label>따옴표<input maxLength={1} value={value.quote??''} onChange={e=>change({...value,quote:e.target.value})}/></label>
    <label>이스케이프<input maxLength={1} value={value.escape??''} onChange={e=>change({...value,escape:e.target.value})}/></label>
  </>;
}

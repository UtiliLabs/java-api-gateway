import {useEffect,useState} from 'react';
import type {OptionSearch,PolicyOption} from '../../api/contracts/validation';
import {ReferencePicker} from './ReferencePicker';

interface Props {
  label:string;direction:string;search:OptionSearch;value?:string|null;required?:boolean;multiple?:boolean;
  disabled?:boolean;change:(value:string)=>void;
}

// 같은 화면의 여러 조건이 동시에 열릴 때 진행 중인 동일 검색만 공유한다. 완료 후 권한이나 결과를 보관하지 않는다.
const pending=new WeakMap<OptionSearch,Map<string,Promise<PolicyOption[]>>>();
function options(search:OptionSearch,direction:string,keyword:string) {
  const calls=pending.get(search)??new Map<string,Promise<PolicyOption[]>>();
  pending.set(search,calls);
  const key=JSON.stringify([direction,keyword]);
  const request=calls.get(key)??search(direction,keyword).finally(()=>calls.delete(key));
  calls.set(key,request);
  return request;
}

/** 방향을 변경하거나 늦게 도착한 검색 결과가 현재 선택을 덮지 않는다. */
export function PolicyPicker({label,direction,search,value,change,required,multiple,disabled}:Props) {
  const [term,find]=useState('');
  const [rows,show]=useState<PolicyOption[]>([]);
  const [error,fail]=useState(false);
  useEffect(()=>{
    show([]);fail(false);
    if (!direction || disabled) return;
    let live=true;
    const timer=window.setTimeout(()=>void options(search,direction,term).then(
      result=>{if(live) show(result);},()=>{if(live) fail(true);}
    ),250);
    return ()=>{live=false;window.clearTimeout(timer);};
  },[search,direction,term,disabled]);
  return <div className="form-field" role="group" aria-label={label}>
    <span className="form-name" aria-required={required}>{label}</span>
    <div className="form-control">
    <ReferencePicker label={label} value={value??''} disabled={!direction||disabled} required={required}
      multiple={multiple} options={rows.map(row=>row.code)} describe={code=>rows.find(row=>row.code===code)?.name??''}
      onSearch={find} onChange={change}/>
    {error && <small role="alert">항목을 조회하지 못했습니다. 검색어를 변경해 다시 시도하세요.</small>}
    </div>
  </div>;
}

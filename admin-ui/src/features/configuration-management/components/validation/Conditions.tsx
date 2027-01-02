import type {Condition,Term,OptionSearch} from '../../../../shared/api/contracts/validation';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';

interface Lookup {direction:string;search:OptionSearch;disabled:boolean}
export const term=():Term=>({item:'',op:'',value:null});

/** 유형 변경은 해당 유형에서 쓸 수 있는 입력만 만든다. */
export function condition(kind:Condition['kind']):Condition {
  switch (kind) {
    case 'REQUIRED':return {kind};
    case 'TYPE':return {kind,type:''};
    case 'ALLOWED':return {kind,values:[]};
    case 'REGEX':return {kind,pattern:''};
    case 'COMPOSITE':return {kind,logic:'',terms:[term(),term()]};
    case 'EXACT_LENGTH':return {kind,length:1,unit:''};
    case 'LENGTH':return {kind,min:0,max:1,unit:''};
    case 'CEL':return {kind,expression:'',references:[]};
  }
}

/** 빈 값 비교에는 비교 문자열을 전송하지 않는다. */
export function Compare({value,change,label,...lookup}:Lookup&{value:Term;label:string;change:(v:Term)=>void}) {
  const unary=(op:string)=>op==='EMPTY'||op==='NOT_EMPTY';
  return <>
    <PolicyPicker {...lookup} label={label} required value={value.item} change={item=>change({...value,item})}/>
    <label>비교 연산<select required aria-required value={value.op} onChange={e=>{
      const op=e.target.value;
      change({...value,op,value:unary(op)?null:value.value});
    }}><option value="">선택하세요</option><CodeOptions group="COMPARE_OP"/></select></label>
    {!unary(value.op) && <label>비교값<input required aria-required maxLength={128} value={value.value??''}
      onChange={e=>change({...value,value:e.target.value})}/></label>}
  </>;
}

/** 허용값은 줄마다 한 값이다. 쉼표와 선행 0을 그대로 유지한다. */
export function Conditions({value:v,change,...lookup}:Lookup&{value:Condition;change:(c:Condition)=>void}) {
  switch (v.kind) {
    case 'REQUIRED':return null;
    case 'TYPE':return <label>데이터 타입<select required aria-required value={v.type}
      onChange={e=>change({...v,type:e.target.value})}><option value="">선택하세요</option><CodeOptions group="VALIDATION_TYPE"/></select></label>;
    case 'ALLOWED':return <label>허용값<textarea required aria-required placeholder="한 줄에 한 값" value={v.values.join('\n')}
      onChange={e=>change({...v,values:e.target.value.split('\n')})}/></label>;
    case 'REGEX':return <label>정규식<input required aria-required maxLength={256} value={v.pattern}
      onChange={e=>change({...v,pattern:e.target.value})}/></label>;
    case 'EXACT_LENGTH':
    case 'LENGTH':return <>
      {v.kind==='LENGTH' && <label>최소 길이<input type="number" min={0} max={v.max} required aria-required value={v.min}
        onChange={e=>change({...v,min:Number(e.target.value)})}/></label>}
      <label>{v.kind==='LENGTH'?'최대 길이':'정확한 길이'}<input type="number" min={1} max={65536} required aria-required
        value={v.kind==='LENGTH'?v.max:v.length} onChange={e=>change(v.kind==='LENGTH'?
          {...v,max:Number(e.target.value)}:{...v,length:Number(e.target.value)})}/></label>
      <label>길이 단위<select required aria-required value={v.unit} onChange={e=>change({...v,unit:e.target.value})}>
        <option value="">선택하세요</option><CodeOptions group="LENGTH_UNIT"/></select></label>
    </>;
    case 'CEL':return <>
      <PolicyPicker {...lookup} label="참조 항목" multiple value={v.references.join(', ')}
        change={s=>change({...v,references:s.split(',').map(id=>id.trim()).filter(Boolean)})}/>
      <label className="wide">CEL 조건식<textarea required aria-required maxLength={2000} value={v.expression}
        onChange={e=>change({...v,expression:e.target.value})}/></label>
    </>;
    case 'COMPOSITE':return <>
      <label>결합 방식<select required aria-required value={v.logic} onChange={e=>change({...v,logic:e.target.value})}>
        <option value="">선택하세요</option><CodeOptions group="LOGIC_OP"/></select></label>
      {v.terms.map((t,i)=><div key={i} className="wide form-grid">
        <Compare {...lookup} label={'비교 항목 '+(i+1)} value={t} change={x=>change({...v,terms:v.terms.map((row,n)=>n===i?x:row)})}/>
        {!lookup.disabled && v.terms.length>2 && <div className="action-buttons"><button type="button"
          onClick={()=>change({...v,terms:v.terms.filter((_,n)=>n!==i)})}>비교 삭제</button></div>}
      </div>)}
      {!lookup.disabled && v.terms.length<5 && <div className="action-buttons"><button type="button"
        onClick={()=>change({...v,terms:[...v.terms,term()]})}>＋ 비교 추가</button></div>}
    </>;
  }
}

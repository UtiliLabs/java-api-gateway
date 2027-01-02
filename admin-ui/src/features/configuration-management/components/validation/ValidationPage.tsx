import {useContext} from 'react';
import type {Condition,Rule,ValidationDocument,ValidationPort} from '../../../../shared/api/contracts/validation';
import {CodeBookContext} from '../../../../shared/codes/code-book';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {Section} from '../../../../shared/ui/pages/Section';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';
import {PolicyRecord,type PolicyProps} from '../PolicyRecord';
import {Compare,Conditions,condition,term} from './Conditions';
import {ValidationTrialPanel} from './ValidationTrialPanel';

const rule=():Rule=>({item:'',commands:[],condition:condition('REQUIRED'),errorCode:'',message:''});

/** 표시한 순서가 실행 순서다. 명령코드·적용 조건·검사 조건을 별도로 편집한다. */
export function ValidationPage(props:PolicyProps<ValidationPort>) {
  const cost=useContext(CodeBookContext).VALIDATION_POLICY?.find(item=>item.code==='DEFAULT_COST');
  const initial:ValidationDocument={name:'',enabled:false,direction:'',costLimit:Number(cost?.name)||0,rules:[rule()]};
  const search=props.port.options;
  return <PolicyRecord<ValidationDocument> {...props} title="값 검증 관리" subject="규칙" kind="CEL" initial={initial}
    invalid={doc=>doc.rules.some(r=>!r.item)?'검사 항목을 선택하세요.':
      !doc.commandItem && doc.rules.some(r=>r.commands.length)?'명령코드 항목을 선택하세요.':undefined}
    fields={(doc,update,editing,disabled)=><>
      <PolicyPicker direction={doc.direction} search={search} label="명령코드 항목" disabled={!editing||disabled}
        value={doc.commandItem} change={commandItem=>update({commandItem:commandItem||null})}/>
      <label>비용 한도<input type="number" required aria-required min={1} max={10000} value={doc.costLimit||''}
        onChange={e=>update({costLimit:Number(e.target.value)})}/></label>
    </>}
    sections={({rules,direction,commandItem},update,editing,disabled)=>{
      const lookup={direction,search,disabled:!editing||disabled};
      const move=(i:number,to:number)=>update({rules:rules.map((r,n)=>n===i?rules[to]:n===to?rules[i]:r)});
      return <Section title="검증 조건" caption={rules.length+'건'} action={editing && <button type="button" disabled={disabled}
        onClick={()=>update({rules:[...rules,rule()]})}>＋ 조건 추가</button>}>
        {rules.map((r,i)=>{
          const patch=(fields:Partial<Rule>)=>update({rules:rules.map((row,n)=>n===i?{...r,...fields}:row)});
          return <fieldset key={i} className="form-grid" disabled={lookup.disabled}>
            <PolicyPicker {...lookup} label={(i+1)+'. 검사 항목'} required value={r.item} change={item=>patch({item})}/>
            <label>검사 유형<select required aria-required value={r.condition.kind}
              onChange={e=>patch({condition:condition(e.target.value as Condition['kind'])})}>
              <CodeOptions group="CONDITION_KIND"/></select></label>
            {(commandItem||r.commands.length>0) && <label>적용 명령코드<input value={r.commands.join(',')} placeholder="전체 · 쉼표로 구분"
              onChange={e=>patch({commands:e.target.value?e.target.value.split(',').map(word=>word.trim()):[]})}/></label>}
            <Conditions {...lookup} value={r.condition} change={condition=>patch({condition})}/>
            <label>오류 코드<input required aria-required value={r.errorCode} maxLength={32}
              onChange={e=>patch({errorCode:e.target.value})}/></label>
            <label>메시지<input required aria-required maxLength={200} value={r.message} onChange={e=>patch({message:e.target.value})}/></label>
            {(editing||r.when) && <label className="check-field">적용 조건
              <input type="checkbox" checked={!!r.when} onChange={e=>patch({when:e.target.checked?term():null})}/></label>}
              {editing && rules.length>1 && <div className="action-buttons">
                <button type="button" disabled={!i} onClick={()=>move(i,i-1)}>위로</button>
                <button type="button" disabled={i===rules.length-1} onClick={()=>move(i,i+1)}>아래로</button>
                <button type="button" onClick={()=>update({rules:rules.filter((_,n)=>n!==i)})}>조건 삭제</button>
            </div>}
            {r.when && <Compare {...lookup} label="적용 조건 항목" value={r.when} change={when=>patch({when})}/>}
          </fieldset>;
        })}
      </Section>;
    }}
    trial={(item,disabled,failure)=><ValidationTrialPanel item={item} port={props.port} disabled={disabled} failure={failure}/>}/>;
}

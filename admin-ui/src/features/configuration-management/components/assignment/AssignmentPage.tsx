import type {AssignmentDocument,AssignmentPort,Rule} from '../../../../shared/api/contracts/assignment';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {Section} from '../../../../shared/ui/pages/Section';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';
import {PolicyRecord,type PolicyProps} from '../PolicyRecord';
import {Compare,term} from '../validation/Conditions';
import {AssignmentTrialPanel} from './AssignmentTrialPanel';

const rule=():Rule=>({target:'',selector:'',action:'',source:'NONE',conflict:'KEEP'});
const needsValue=(action:string)=>action==='ADD'||action==='SET';

/** 전달 순서가 실행 순서다. 대상·동작이 바뀌면 더 이상 보이지 않는 입력도 제거한다. */
export function AssignmentPage(props:PolicyProps<AssignmentPort>) {
  const initial:AssignmentDocument={name:'',enabled:false,direction:'',base:'',rules:[rule()]};
  return <PolicyRecord<AssignmentDocument> {...props} title="값 설정 관리" subject="정책" kind="FORWARD" initial={initial}
    invalid={doc=>doc.rules.some(r=>r.source==='ITEM'&&!r.item)?'추출 항목을 선택하세요.':undefined}
    fields={(doc,update)=><label>기본 전달 방식<select required aria-required value={doc.base}
      onChange={e=>update({base:e.target.value})}>
      <option value="">선택하세요</option><CodeOptions group="FORWARD_BASE"/></select></label>}
    sections={({rules,direction},update,editing,disabled)=>{
      const lookup={direction,search:props.port.options,disabled:!editing||disabled};
      const move=(i:number,to:number)=>update({rules:rules.map((r,n)=>n===i?rules[to]:n===to?rules[i]:r)});
      return <Section title="전달 규칙" caption={rules.length+'건'} action={editing && <button type="button" disabled={disabled}
        onClick={()=>update({rules:[...rules,rule()]})}>＋ 규칙 추가</button>}>
        {rules.map((r,i)=>{
          const patch=(fields:Partial<Rule>)=>update({rules:rules.map((row,n)=>n===i?{...r,...fields}:row)});
          const header=r.target==='HEADER';
          return <fieldset key={i} className="form-grid" disabled={lookup.disabled}>
            <label>{i+1}. 대상 위치<select required aria-required value={r.target}
              onChange={e=>patch({...rule(),target:e.target.value,item:null,fixed:null,rename:null})}>
              <option value="">선택하세요</option><CodeOptions group="ASSIGN_TARGET"/></select></label>
            {r.target && <>
              <label>{header?'헤더명':'JSON 경로'}<input required aria-required value={r.selector}
                placeholder={header?'X-Global-Id':'$.data.id'} onChange={e=>patch({selector:e.target.value})}/></label>
              <label>동작<select required aria-required value={r.action}
                onChange={e=>patch({action:e.target.value,rename:null,item:null,fixed:null,source:needsValue(e.target.value)?'':'NONE',conflict:'KEEP'})}>
                <option value="">선택하세요</option>{header?<CodeOptions group="HEADER_ACTION"/>:<CodeOptions group="BODY_ACTION"/>}
              </select></label>
            </>}
            {r.action==='RENAME' && <label>새 헤더명<input required aria-required value={r.rename??''}
              onChange={e=>patch({rename:e.target.value})}/></label>}
            {needsValue(r.action) && <label>값 출처<select required aria-required value={r.source}
              onChange={e=>patch({source:e.target.value,item:null,fixed:null})}>
              <option value="">선택하세요</option><CodeOptions group="ASSIGN_SOURCE" only={['ITEM','TRACE_ID','UID','GID','FIXED']}/></select></label>}
            {r.source==='FIXED' && <label>고정값<input required aria-required autoComplete="off"
              placeholder="기관 코드 등 일반 업무값" value={r.fixed??''} onChange={e=>patch({fixed:e.target.value})}/>
              <small>비밀번호·토큰은 송신 인증에서 설정하세요.</small></label>}
            {r.source==='ITEM' && <PolicyPicker {...lookup} label="추출 항목" required value={r.item} change={item=>patch({item})}/>}
            {(needsValue(r.action)||r.action==='RENAME') && <label>충돌 처리<select required aria-required
              value={r.conflict} onChange={e=>patch({conflict:e.target.value})}><CodeOptions group="ASSIGN_CONFLICT"/></select></label>}
            {(editing||r.when) && <label className="check-field">적용 조건
              <input type="checkbox" checked={!!r.when} onChange={e=>patch({when:e.target.checked?term():null})}/></label>}
            {editing && rules.length>1 && <div className="action-buttons">
              <button type="button" disabled={!i} onClick={()=>move(i,i-1)}>위로</button>
              <button type="button" disabled={i===rules.length-1} onClick={()=>move(i,i+1)}>아래로</button>
              <button type="button" onClick={()=>update({rules:rules.filter((_,n)=>n!==i)})}>규칙 삭제</button>
            </div>}
            {r.when && <Compare {...lookup} label="적용 조건 항목" value={r.when} change={when=>patch({when})}/>}
          </fieldset>;
        })}
      </Section>;
    }}
    trial={(item,disabled,failure)=><AssignmentTrialPanel item={item} port={props.port} disabled={disabled} failure={failure}/>}/>;
}

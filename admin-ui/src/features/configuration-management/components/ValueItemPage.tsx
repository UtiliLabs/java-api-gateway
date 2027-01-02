import {useContext} from 'react';
import type {ValueDocument,ValueItemPort} from '../../../shared/api/contracts/value-item';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {Section} from '../../../shared/ui/pages/Section';
import {PolicyRecord,type PolicyProps} from './PolicyRecord';
import {ValueLocations} from './ValueLocations';
import {ValueSamplePanel} from './ValueSamplePanel';

const empty:ValueDocument={name:'',direction:'',valueType:'',enabled:false,secret:false,maxLength:0,purposes:[],
  selectors:[{format:'HEADER',location:'',charset:null,offset:0,length:0}]};

/** 추출 항목은 용도와 위치를 함께 편집하고 가상 입력으로 선택 결과를 확인한다. */
export function ValueItemPage(props:PolicyProps<ValueItemPort>) {
  const purposes=useContext(CodeBookContext).VALUE_PURPOSE??[];
  return <PolicyRecord<ValueDocument> {...props} title="값 추출 관리" subject="항목" kind="VALUE_ITEM" initial={empty}
    invalid={doc=>!doc.purposes.length?'허용 용도를 선택하세요.':undefined}
    fields={(doc,update)=><>
          <label>타입<select required aria-required="true" value={doc.valueType} onChange={e=>update({valueType:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="VALUE_TYPE"/></select></label>
          <label>필수 여부<select required aria-required="true" value={doc.required??''} onChange={e=>update({required:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="VALUE_REQUIRED"/></select></label>
          <label>거래별 재정의<select required aria-required="true" value={doc.override??''} onChange={e=>update({override:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="OVERRIDE_RULE"/></select></label>
          <label>최대 문자 수<input type="number" min={1} required aria-required="true" value={doc.maxLength||''}
            onChange={e=>update({maxLength:Number(e.target.value)})}/></label>
          <label>민감도<select value={doc.secret?'PROTECTED':'NORMAL'} onChange={e=>update({secret:e.target.value==='PROTECTED'})}>
            <CodeOptions group="VALUE_SENSITIVITY"/></select></label>
    </>}
    sections={(doc,update,editing,disabled)=><>
      <Section title="허용 용도">
        <div className="action-buttons">{purposes.map(p=><label className="inline-check" key={p.code}>
          <input type="checkbox" disabled={!editing || disabled} checked={doc.purposes.includes(p.code)}
            onChange={e=>update({purposes:e.target.checked?[...doc.purposes,p.code]:doc.purposes.filter(code=>code!==p.code)})}/>{p.name}
        </label>)}</div>
      </Section>
      <ValueLocations rows={doc.selectors} editing={editing} disabled={disabled} change={selectors=>update({selectors})}/>
    </>}
    trial={(item,disabled,failure)=><ValueSamplePanel port={props.port} item={item} disabled={disabled} failure={failure}/>}/>;
}

import {useMemo} from 'react';
import type {ResponseSetting,ResponsePort,Mapping,ErrorMessage,CodePolicy} from '../../../../shared/api/contracts/response-policy';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {Section} from '../../../../shared/ui/pages/Section';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';
import {PolicyRecord,type PolicyProps} from '../PolicyRecord';
import {ResponseTrial} from './ResponseTrial';

const row=():Mapping=>({stage:'',original:'',status:0,internal:'',message:''});
function initial(kind:ResponseSetting['kind']):ResponseSetting {
  return kind==='CODE'?{name:'',kind,enabled:false,scope:'',mappings:[row()]}:
    {name:'',kind,enabled:false,internal:'',language:'',status:0,template:'',variables:[]};
}

/** 등록한 유형을 고정해 메시지와 정책이 같은 ID를 쓰더라도 서로 덮어쓰지 않는다. */
export function ResponsePage({type,...props}:PolicyProps<ResponsePort>&{type?:ResponseSetting['kind']}) {
  const {port}=props;
  const bound=useMemo(()=>({...port,read:(code:string)=>port.read(type??'CODE',code)}),[port,type]);
  return <PolicyRecord<ResponseSetting> {...props} port={bound} title="응답 코드 관리" subject="정책"
    initial={initial(type??'CODE')} kind={doc=>doc.kind==='CODE'?'RESPONSE':'MESSAGE'} hideDescription
    readTrial={doc=>doc.kind==='MESSAGE'}
    copyFields={doc=>doc.kind==='CODE'?{...doc,scope:'',trade:null,adapter:null,channel:null}:doc}
    restore={type==='CODE'?doc=>doc.kind==='CODE'?{...doc,mappings:doc.mappings.map(entry=>({...entry,
      status:entry.stage==='TARGET'?Number(entry.original):entry.status,messageId:null,headerPolicy:null}))}:doc:undefined}
    fields={(doc,update,editing,disabled,replace)=>{
      const lookup={search:port.options,disabled:!editing||disabled};
      return <>
        <label>정책 유형<select required aria-required value={doc.kind} disabled={!!type}
          onChange={e=>replace({...initial(e.target.value as ResponseSetting['kind']),name:doc.name})}>
          <CodeOptions group="RESPONSE_POLICY_KIND"/></select></label>
        {doc.kind==='CODE' && <>
          <label>적용 범위<select required aria-required value={doc.scope}
            onChange={e=>update({scope:e.target.value,trade:null,adapter:null,channel:null})}>
            <option value="">선택하세요</option><CodeOptions group="POLICY_SCOPE" only={['SYSTEM','ADAPTER','API','TGT']}/>
          </select></label>
          {(doc.scope==='API'||doc.scope==='TGT') && <PolicyPicker {...lookup} label="거래 코드" required direction="API"
            value={doc.trade} change={trade=>update({trade})}/>}
          {(doc.scope==='ADAPTER'||doc.scope==='TGT') && <PolicyPicker {...lookup} label="송신 Adapter" required direction="ADAPTER"
            value={doc.adapter} change={adapter=>update({adapter,channel:null})}/>}
          {doc.scope==='TGT' && <PolicyPicker {...lookup} label="송신 통신 설정" required
            direction={doc.adapter?'CHANNEL:'+doc.adapter:''} value={doc.channel} change={channel=>update({channel})}/>}
        </>}
      </>;
    }}
    sections={(doc,update,editing,disabled)=>doc.kind==='MESSAGE'?
      <MessageFields doc={doc} update={update} disabled={!editing||disabled}/>:
      <MappingFields doc={doc} update={update} port={port} editing={editing} disabled={disabled}/>}
    trial={(item,disabled,failure)=><ResponseTrial item={item} port={port} disabled={disabled} failure={failure}/>}/>;
}

function MessageFields({doc,update,disabled}:{doc:ErrorMessage;update:(patch:Partial<ErrorMessage>)=>void;disabled:boolean}) {
  return <Section title="오류 메시지"><fieldset className="form-grid" disabled={disabled}>
    <label>내부 코드<input required aria-required value={doc.internal} onChange={e=>update({internal:e.target.value})}/></label>
    <label>언어<select required aria-required value={doc.language} onChange={e=>update({language:e.target.value})}>
      <option value="">선택하세요</option><CodeOptions group="LANGUAGE"/></select></label>
    <label>HTTP 상태<input required aria-required type="number" min={400} max={599} value={doc.status||''}
      onChange={e=>update({status:Number(e.target.value)})}/></label>
    <label>허용 변수<input placeholder="tid, code, status" value={doc.variables.join(',')}
      onChange={e=>update({variables:e.target.value?e.target.value.split(',').map(v=>v.trim()):[]})}/></label>
    <label>메시지 템플릿<textarea required aria-required maxLength={1000} value={doc.template}
      onChange={e=>update({template:e.target.value})}/></label>
  </fieldset></Section>;
}

function MappingFields({doc,update,port,editing,disabled}:{doc:CodePolicy;update:(patch:Partial<CodePolicy>)=>void;
  port:ResponsePort;editing:boolean;disabled:boolean}) {
  const lookup={search:port.options,disabled:!editing||disabled};
  const rows=doc.mappings;
  return <Section title="코드 매핑" caption={rows.length+'건'} action={editing &&
    <button type="button" disabled={disabled} onClick={()=>update({mappings:[...rows,row()]})}>＋ 매핑 추가</button>}>
    {rows.map((r,i)=>{
      const patch=(fields:Partial<Mapping>)=>update({mappings:rows.map((entry,n)=>n===i?{...entry,...fields}:entry)});
      return <fieldset key={i} className="form-grid" disabled={lookup.disabled}>
        <label>{i+1}. 오류 발생 위치<select required aria-required value={r.stage}
          onChange={e=>patch({stage:e.target.value,original:''})}>
          <option value="">선택하세요</option><CodeOptions group="ERROR_STAGE"/></select></label>
        <label>원본 코드<input required aria-required value={r.original} placeholder={r.stage==='GATEWAY'?'내부 오류 코드':'HTTP 상태'}
          onChange={e=>patch({original:e.target.value})}/></label>
        <label>최종 코드<input required aria-required type="number" min={r.stage==='GATEWAY'?400:100} max={599} value={r.status||''}
          onChange={e=>patch({status:Number(e.target.value),messageId:null})}/></label>
        <label>내부 코드<input required aria-required value={r.internal} onChange={e=>patch({internal:e.target.value,messageId:null})}/></label>
        <label>메시지<input required aria-required maxLength={1000} value={r.message} onChange={e=>patch({message:e.target.value})}/></label>
        {r.status>=400 && <PolicyPicker {...lookup} label="오류 본문 교체" direction="MESSAGE"
          value={r.messageId} change={messageId=>patch({messageId:messageId||null})}/>}
        <PolicyPicker {...lookup} label="응답 헤더 정책" direction="HEADER"
          value={r.headerPolicy} change={headerPolicy=>patch({headerPolicy:headerPolicy||null})}/>
        {editing && rows.length>1 && <div className="action-buttons"><button type="button"
          onClick={()=>update({mappings:rows.filter((_,n)=>n!==i)})}>매핑 삭제</button></div>}
      </fieldset>;
    })}
  </Section>;
}

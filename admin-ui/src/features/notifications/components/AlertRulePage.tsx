import {useContext,useEffect,useState} from 'react';
import type {AlertRulePort,Rule,EventDefinition} from '../../../shared/api/contracts/alert-rule';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {PolicyPicker} from '../../../shared/ui/forms/PolicyPicker';
import {Section} from '../../../shared/ui/pages/Section';
import {PolicyRecord,type PolicyProps} from '../../configuration-management/components/PolicyRecord';
import {AlertTrial} from './AlertTrial';

const unitNames:Record<string,string>={PERCENT:'%',MILLISECOND:'ms',COUNT:'건',DAY:'일',MINUTE:'분',PROBE:'회'};

/** 감시 범위와 입력 단위는 서버가 지원하는 사건에 맞춘다. 화면에서만 시간 단위를 변환한다. */
export function AlertRulePage({operate,...props}:PolicyProps<AlertRulePort>&{operate:boolean}) {
  const {port}=props;
  const book=useContext(CodeBookContext);
  const [events,set]=useState<EventDefinition[]>();
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let live=true;
    void port.events().then(rows=>{if(live)set(rows);},()=>{if(live)fail(true);});
    return ()=>{live=false;};
  },[port]);
  const preset=(code:string)=>book.ALERT_DEFAULTS?.find(row=>row.code===code)?.name;
  const minutes=(key:string)=>Number(preset(key))*60000;
  const repeat=Number(preset('REPEAT_SECONDS'))*1000;
  if(failed || events?.length===0 || !['REPEAT','REPEAT_SECONDS','RECOVERY','SUPPRESS_MINUTES','WINDOW_MINUTES','SEVERITY'].every(preset))
    return <p role="alert">알림 이벤트와 규칙 기본값을 불러올 수 없습니다. 공통 코드 설정을 확인하세요.</p>;
  if(!events)return <p role="status">알림 이벤트를 불러오는 중입니다.</p>;
  const initial:Rule={name:'',enabled:false,event:'',scope:'',group:'',severity:preset('SEVERITY')??'',
    suppressionMs:minutes('SUPPRESS_MINUTES'),repeatIntervalMs:preset('REPEAT')==='Y'?repeat:null,recovery:preset('RECOVERY')==='Y'};
  const definition=(doc:Rule)=>events.find(row=>row.event===doc.event);
  return <PolicyRecord<Rule> {...props} title="알림 설정 관리" subject="규칙" kind="ALERT_RULE" hideDescription
    initial={initial} copyFields={doc=>({...doc,group:'',target:null,channel:null})}
    invalid={doc=>!definition(doc)||!doc.group||!doc.scope||(doc.scope!=='ALL'&&!doc.target)?'이벤트와 수신 그룹, 감시 대상을 선택하세요.':undefined}
    fields={(doc,update,editing,disabled)=>{
      const event=definition(doc);
      const lookup={search:port.options,disabled:!editing||disabled};
      return <>
        <label>이벤트<select required aria-required value={doc.event} onChange={e=>{
          const next=events.find(row=>row.event===e.target.value);
          update({event:e.target.value,scope:next?.scopes.length===1?next.scopes[0]:'',target:null,channel:null,
            threshold:null,metric:null,windowMs:next?.window?minutes('WINDOW_MINUTES'):null});
        }}><option value="">선택하세요</option><CodeOptions group="ALERT_EVENT" only={events.map(row=>row.event)}/></select></label>
        <PolicyPicker {...lookup} required direction="GROUP" label="수신 그룹" value={doc.group} change={group=>update({group})}/>
        <label>심각도<select required aria-required value={doc.severity} onChange={e=>update({severity:e.target.value})}>
          <CodeOptions group="ALERT_SEVERITY"/></select></label>
        {event && <label>대상 유형<select required aria-required value={doc.scope}
          onChange={e=>update({scope:e.target.value,target:null,channel:null})}>
          <option value="">선택하세요</option><CodeOptions group="ALERT_SCOPE" only={event.scopes}/></select></label>}
        {doc.scope==='API' && <PolicyPicker {...lookup} required direction="API" label="거래" value={doc.target} change={target=>update({target})}/>}
        {doc.scope==='CHANNEL' && <PolicyPicker {...lookup} required direction={doc.event==='HEALTH_FAIL'?'HEALTH':'CHANNEL'}
          label="통신 설정" value={doc.target&&doc.channel?doc.target+'/'+doc.channel:''}
          change={value=>{const [target,channel]=value.split('/');update({target,channel});}}/>}
      </>;
    }}
    sections={(doc,update,editing,disabled)=>{
      const event=definition(doc);
      return <Section title="발송 조건"><fieldset className="form-grid" disabled={!editing||disabled}>
        {doc.event==='RESOURCE_LOW' && <label>자원 지표<select required aria-required value={doc.metric??''}
          onChange={e=>update({metric:e.target.value})}><option value="">선택하세요</option><CodeOptions group="ALERT_METRIC"/></select></label>}
        {event && event.unit!=='EVENT' && <label>임계값 ({unitNames[event.unit]} {event.lower?'이하':'이상'})
          <input type="number" required aria-required min={1} max={event.unit==='PERCENT'?100:undefined} value={doc.threshold??''}
            onChange={e=>update({threshold:e.target.value?Number(e.target.value):null})}/></label>}
        {event?.window && <label>측정 기간 (분)<input type="number" required aria-required min={1} max={60}
          value={doc.windowMs==null?'':doc.windowMs/60000} onChange={e=>update({windowMs:e.target.value?Number(e.target.value)*60000:null})}/></label>}
        <label>중복 억제 (분)<input type="number" required aria-required min={1} max={1440}
          value={doc.suppressionMs==null?'':doc.suppressionMs/60000}
          onChange={e=>update({suppressionMs:e.target.value?Number(e.target.value)*60000:undefined})}/></label>
        <label>복구 알림<select value={doc.recovery?'Y':'N'} onChange={e=>update({recovery:e.target.value==='Y'})}>
          <CodeOptions group="USE_YN"/></select></label>
        <label>지속 반복<select value={doc.repeatIntervalMs==null?'N':'Y'} onChange={e=>update({repeatIntervalMs:e.target.value==='Y'?repeat:null})}>
          <CodeOptions group="USE_YN"/></select></label>
        {doc.repeatIntervalMs!=null && <label>반복 주기 (초)<input type="number" required aria-required min={60} max={86400}
          value={doc.repeatIntervalMs/1000||''} onChange={e=>update({repeatIntervalMs:Number(e.target.value)*1000})}/></label>}
        <label>메시지<input maxLength={500} value={doc.message??''} onChange={e=>update({message:e.target.value||null})}/></label>
      </fieldset></Section>;
    }}
    readTrial={()=>operate}
    trial={(input,disabled,failure,editing,applied)=>{
      const event=definition(input.document);
      return event && operate && (editing||applied) && <AlertTrial port={port} item={input} event={event}
        disabled={disabled} editing={editing} failure={failure}/>;
    }}/>
}

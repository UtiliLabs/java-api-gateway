import {useContext,useMemo} from 'react';
import type {TrafficDocument,TrafficKind,TrafficPort} from '../../../../shared/api/contracts/traffic';
import {CodeBookContext} from '../../../../shared/codes/code-book';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {PolicyPicker} from '../../../../shared/ui/forms/PolicyPicker';
import {PolicyRecord,type PolicyProps} from '../../../configuration-management/components/PolicyRecord';
import {TrafficTrial} from './TrafficTrial';
import {LimitFields} from './LimitFields';

/** 공유 그룹도 같은 관리 메뉴에서 등록하되 기존 정책을 그룹으로 덮어쓰지는 않는다. */
export function TrafficPage({type,...props}:PolicyProps<TrafficPort>&{type?:TrafficKind}) {
  const {port}=props;
  const book=useContext(CodeBookContext);
  const cost=book.TRAFFIC_POLICY?.find(item=>item.code==='DEFAULT_COST');
  const bound=useMemo(()=>({...port,read:(code:string)=>port.read(type??'POLICY',code)}),[port,type]);
  const initial:TrafficDocument={name:'',enabled:false,scope:'',limits:{
    cost:cost?Number(cost.name):undefined,overflow:'',recovery:{trustTargetQueue:false}
  }};
  return <PolicyRecord<TrafficDocument> {...props} port={bound} title="호출량·부하 관리" subject="정책"
    initial={initial} kind={doc=>doc.scope==='CAPACITY_GROUP'?'CAPACITY_GROUP':'TRAFFIC'} hideDescription
    copyFields={doc=>({...doc,target:null,group:null})}
    fields={(doc,update,editing,disabled)=>{
      const lookup={search:port.options,disabled:!editing||disabled};
      const group=doc.scope==='CAPACITY_GROUP';
      return <>
        <label>적용 범위<select required aria-required value={doc.scope} disabled={type==='GROUP'}
          onChange={e=>update({scope:e.target.value,target:null,group:null})}>
          <option value="">선택하세요</option><CodeOptions group="TRAFFIC_SCOPE"
            disabled={type==='POLICY'?['CAPACITY_GROUP']:undefined}/></select></label>
        {doc.scope && !group && doc.scope!=='GLOBAL' && <PolicyPicker {...lookup} required key={doc.scope}
          label={doc.scope==='SUBJECT'?'사용자별 제한 대상 Client':'적용 대상'} direction={doc.scope}
          value={doc.target} change={value=>update({target:value||null})}/>}
        {(doc.scope==='ADAPTER'||doc.scope==='API') && <PolicyPicker {...lookup} label="공유 용량 그룹"
          direction="CAPACITY_GROUP" value={doc.group} change={value=>update({group:value||null})}/>}
      </>;
    }}
    sections={(doc,update,editing,disabled)=><LimitFields limits={doc.limits} disabled={!editing||disabled}
      change={limits=>update({limits})}/>}
    trial={(item,disabled,failure)=><TrafficTrial item={item} port={port} disabled={disabled} failure={failure}/>}/>;
}

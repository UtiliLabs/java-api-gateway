import {useContext,useMemo} from 'react';
import type {ProcessingKind,ProcessingPolicy,ProcessingPort} from '../../../../shared/api/contracts/communication';
import {CodeBookContext} from '../../../../shared/codes/code-book';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import {PolicyRecord,type PolicyProps} from '../PolicyRecord';
import {ProcessingFields} from './ProcessingFields';

type Defaults=Record<string,number>;
/** 기존 정책에는 신규 기본값을 적용하지 않는다. 입력 중 유형 변경 시 다른 유형의 전용 값은 버린다. */
function initial(kind:ProcessingKind,settings:Defaults):ProcessingPolicy {
  const base={name:'',enabled:false};
  const retry={retries:settings.RETRIES,backoffMs:settings.RETRIES?settings.BACKOFF_MS:null};
  switch (kind) {
    case 'TIMEOUT': return {...base,kind,systemDefault:false};
    case 'CB': return {...base,kind};
    case 'HEALTH': return {...base,kind,mode:''};
    case 'RETRY': return {...base,kind,...retry};
    case 'ASYNC': return {...base,kind,...retry,jobTtlMs:settings.JOB_TTL_MS,resultTtlMs:settings.RESULT_TTL_MS,polling:true};
  }
}

/** 코드 그룹에서 선택한 유형과 동일한 승인 본문만 보낸다. */
export function ProcessingPage({type,...props}:PolicyProps<ProcessingPort>&{type?:ProcessingKind}) {
  const {port}=props;
  const book=useContext(CodeBookContext);
  const settings=Object.fromEntries((book.ASYNC_DEFAULTS??[]).map(row=>[row.code,Number(row.name)]));
  const first=type??book.COMM_POLICY_TYPE?.[0]?.code as ProcessingKind|undefined;
  const bound=useMemo(()=>({...port,read:(code:string)=>port.read(type??'TIMEOUT',code)}),[port,type]);
  if (!first) return <p role="alert">사용 가능한 정책 유형이 없습니다. 공통 코드 설정을 확인하세요.</p>;
  return <PolicyRecord<ProcessingPolicy> {...props} port={bound} title="통신·비동기 관리" subject="정책"
    initial={initial(first,settings)} kind={doc=>doc.kind} hideDescription
    fixedStatus={doc=>doc.kind==='TIMEOUT' && doc.systemDefault}
    copyFields={doc=>doc.kind==='TIMEOUT'?{...doc,systemDefault:false}:doc.kind==='ASYNC'?{...doc,callback:null}:doc}
    fields={(doc,_update,_editing,_disabled,replace)=>
      <label>유형<select required aria-required value={doc.kind} disabled={!!type}
        onChange={e=>replace({...initial(e.target.value as ProcessingKind,settings),name:doc.name})}>
        <CodeOptions group="COMM_POLICY_TYPE"/></select></label>}
    sections={(doc,_update,editing,disabled,replace)=><ProcessingFields doc={doc} change={replace}
      disabled={disabled||!editing} port={port} settings={settings}/>}/>;
}

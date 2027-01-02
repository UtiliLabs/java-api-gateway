import {useState} from 'react';
import type {PolicyValidation} from '../../../shared/api/contracts/oauth-policy';
import {ApiFailure} from '../../../shared/api/http/admin-http';

interface Actions<T> {
  guard:(dirty:boolean,busy:boolean)=>void;
  close:(message?:string)=>void;
  editing:boolean;
  clear:()=>void;
  check:()=>Promise<T>;
  save:(validation:T,reason:string,id:string)=>Promise<Receipt>;
  remove?:(reason:string,id:string)=>Promise<Receipt>;
  result:(id:string)=>Promise<boolean>;
}
type Receipt={deployment?:string;items:{changed:boolean}[]}|{message:string};

/** 설정 검증과 저장 사이의 입력 변경, 권한 회수, 응답 유실 시 자동 재전송을 막는다. */
export function useConfigurationChange<T extends object=PolicyValidation>(actions:Actions<T>) {
  const {guard,close,editing}=actions;
  const [error,fail]=useState('');
  const [busy,work]=useState(false);
  const [unknown,track]=useState('');
  const [confirm,ask]=useState<T|'delete'>();
  const [reason,explain]=useState('');
  const failure=(e:unknown)=>{
    if (e instanceof ApiFailure && [401,403].includes(e.status)) actions.clear();
    fail(e instanceof ApiFailure?[e.summary,...e.fields.map(f=>f.path+' · '+f.message)].join(' '):'요청 결과를 확인하지 못했습니다.');
  };
  const check=async()=>{
    if (busy || unknown || !editing) return;
    fail('');work(true);guard(true,true);
    try {const validation=await actions.check();ask(()=>validation);}
    catch(e) {failure(e);}
    finally {work(false);guard(true,false);}
  };
  const save=async()=>{
    if (!confirm || busy || unknown || !reason.trim()) return;
    const removal=editing?undefined:actions.remove;
    if (confirm==='delete' && !removal) return;
    const key=crypto.randomUUID();
    work(true);guard(true,true);fail('');
    try {
      let result;
      if (confirm==='delete') {
        if (!removal) return;
        result=await removal(reason.trim(),key);
      } else result=await actions.save(confirm,reason.trim(),key);
      guard(false,false);
      close('message' in result?result.message:result.deployment?'적용 요청을 접수했습니다. 적용 ID '+result.deployment:
        result.items.some(i=>i.changed)?'설정을 변경했습니다.':'운영 설정과 같습니다.');
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) track(key);
      failure(e);guard(editing,false);
    } finally {work(false);ask(undefined);explain('');}
  };
  const result=async()=>{
    work(true);fail('');
    try {
      if (await actions.result(unknown)) {guard(false,false);close('처리 결과를 확인했습니다. 적용 이력을 확인하세요.');}
      else fail('아직 처리 여부를 확인할 수 없습니다. 잠시 후 다시 조회하세요.');
    } catch(e) {failure(e);}
    finally {work(false);}
  };
  const changed=()=>{ask(undefined);explain('');fail('');guard(true,false);};
  return {error,fail,busy,unknown,confirm,ask,reason,explain,failure,check,save,result,changed};
}

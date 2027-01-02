import {useEffect,useState} from 'react';
import type {PendingDeploymentPort,PendingGroup} from '../../../shared/api/contracts/pending-deployment';
import {usePendingDeployment} from './usePendingDeployment';

const empty:readonly never[]=[];

interface Props {
  port:PendingDeploymentPort;
  menu:string;
  kind:string;
  code:string;
  revision:number;
  title:(menu:string)=>string;
  result?:(job:string)=>void;
}

/** 상세에서 본 버전만 선택한다. 실행 직전의 권한·대상 기동·참조 재검사는 전체 적용과 같은 경로에서 한다. */
export function ItemSync({port,menu,kind,code,revision,title,result}:Props) {
  const [group,select]=useState<PendingGroup>();
  const [loading,wait]=useState(true);
  const [error,fail]=useState(false);
  const [sequence,refresh]=useState(0);
  const reload=async()=>{select(undefined);refresh(n=>n+1);};
  const operation=usePendingDeployment({port,rows:empty,loading,title,reload,result,single:true});
  useEffect(()=>{
    let live=true;
    wait(true);fail(false);select(undefined);
    void port.item(menu,kind,code,revision).then(rows=>{
      if (live && rows.length===1 && rows[0].executable) select(rows[0]);
    },()=>{if(live) fail(true);}).finally(()=>{if(live) wait(false);});
    return ()=>{live=false;};
  },[menu,kind,code,revision,port,sequence]);
  const why=loading?'적용 상태 확인 중':error?'상태 조회 실패':!group?'승인 대기·진행 중이거나 동기화할 변경이 없습니다.':undefined;
  return <>
    <button disabled={operation.locked || !group} title={why}
      onClick={()=>group && void operation.previewScope?.({all:false,cancel:false,selected:[{id:group.id,digest:group.digest}]})}>동기화</button>
    {error && <button onClick={()=>void reload()}>상태 다시 조회</button>}
    {operation.feedback}
  </>;
}

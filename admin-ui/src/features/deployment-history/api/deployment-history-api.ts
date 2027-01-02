import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import {idInName,type ListSource} from '../../../shared/api/http/list-http';
import type {DeploymentHistoryPort,DeploymentRecord} from '../../../shared/api/contracts/deployment-history';
import type {DeploymentState} from '../../../shared/api/contracts/deployment-display';
import {codeName} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {resultSummary} from '../model/deployment-display';

/** 상세와 같은 판정값을 사용한다. 대상이 없는 실패 작업도 완료로 표시하지 않는다. */
export function deploymentRow(r:DeploymentRecord) {
  return [r.id,r.changes,String(r.version ?? '—'),r.owner,formatTimestamp(r.requested),
    r.scheduled && ['SCHEDULED','CANCELLED'].includes(r.state)?codeName('DEPLOY_STATE',r.state)+' · '+formatTimestamp(r.scheduled):
      r.total ? resultSummary(r.total,r.done,r.failed,r.pending,r.unknown) : '대상 없음',
    ...[r.total,r.done,r.failed,r.pending,r.unknown].map(String),codeName('DEPLOY_STATE',r.state)];
}

/** 원격 페이지 조회와 보고서 내보내기가 검색·정렬 계약을 공유한다. */
export const deploymentList:ListSource<DeploymentRecord> = {
  path:'deployments',identity:'id',
  fields:{
    '적용 ID':{key:'id'},'변경 대상 및 주요 내용':{key:'changes'},'설정 버전':{key:'version'},
    '적용 요청자':{key:'owner',value:idInName,sortable:false},요청일시:{key:'requested'},
    '전체 대상':{key:'total',searchable:false},'적용 완료':{key:'done',searchable:false},
    실패:{key:'failed',searchable:false},대기:{key:'pending',searchable:false},미확인:{key:'unknown'},
    '현재 적용 상태':{key:'state',code:'DEPLOY_STATE'}
  },
  item:r=>({row:deploymentRow(r),audit:{storedAt:new Date(r.requested).toISOString()}})
};

interface Detail {
  row:DeploymentRecord;
  current:number;
  rollbackTo?:number;
  retryOf?:string;
  retryable:boolean;
  retryAllowed:boolean;withdrawAllowed:boolean;
  restorable:boolean;
  resync:boolean;
  mode:'ALL'|'ROLLING';
  nodes:{id:string;boot:string;canViewInstance:boolean;state:DeploymentState;observed?:string;durationMs?:number;reason?:string}[];
}

/** 서버에서 확인한 기동 ID와 완료 시각만 실제 적용 증거로 쓴다. */
export function deploymentHistoryApi(http:AdminHttp,environment:()=>string):DeploymentHistoryPort {
  return {
    async cancel(id,reason,requestId) {
      await http.send('POST',route`deployments/${id}/cancel`,{reason},{requestId});
    },
    async read(id) {
      const {row:r,current,rollbackTo,retryOf,retryable,retryAllowed,withdrawAllowed,restorable,nodes,mode,resync}=await http.get<Detail>(route`deployments/${id}/history`);
      const version=String(r.version ?? '—');
      return {record:r,current,retryable,retryAllowed,withdrawAllowed,restorable,evidence:{
        id:r.id,version,mode,minimum:r.minimum,cancelled:r.state==='CANCELLED',
        scheduledAt:['SCHEDULED','CANCELLED'].includes(r.state)?r.scheduled:undefined,environment:environment(),sample:false,changes:r.changes,
        kind:resync?'NODE_RESYNC':retryOf?'RETRY':rollbackTo!=null?'ROLLBACK':'APPLY',retryOf,rollbackTo:rollbackTo!=null?String(rollbackTo):undefined,
        requestedBy:r.owner,requestedAt:new Date(r.requested).toISOString(),
        fromVersion:resync||retryOf?version:r.version!=null?String(r.version-1):undefined,
        targets:nodes.map(({id,boot,canViewInstance})=>({id,boot,canViewInstance})),
        results:nodes.map((n,index)=>({...n,order:mode==='ROLLING'?index+1:undefined,targetVersion:version,verified:n.state!=='UNKNOWN',
          actualVersion:n.state==='APPLIED'?version:undefined,
          appliedAt:n.state==='APPLIED' && n.observed?new Date(n.observed).toISOString():undefined}))
      }};
    },
    retryTargets:id=>http.get(route`deployments/${id}/retry`),
    async retry(id,expected,reason,requestId) {
      const receipt=await http.send<{deployment:string}>('POST',route`deployments/${id}/retry`,
        {expected,reason},{requestId});
      if (!receipt?.deployment) throw Error('재적용 결과를 다시 확인하세요.');
      return receipt.deployment;
    },
    impact:id=>http.get(route`deployments/${id}/rollback`),
    async restore({source,current,target,targets},reason,password,requestId) {
      const receipt=await http.send<{deployment:string}>('POST',route`deployments/${source}/rollback`,
        {current,target,targets,checked:true,reason,password},{requestId});
      if (!receipt?.deployment) throw Error('적용 결과를 다시 확인하세요.');
      return receipt.deployment;
    },
    async result(requestId) {
      return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;
    }
  };
}

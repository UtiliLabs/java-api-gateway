import type {DeploymentHistoryPort,RetryPreview} from '../src/shared/api/contracts/deployment-history';
import type {DeploymentEvidence} from '../src/shared/api/contracts/deployment-display';
import {ApiFailure} from '../src/shared/api/http/admin-http';
import {RecordPortError,type RecordPort} from '../src/shared/api/record-port';
import type {Row} from '../src/shared/api/ui-port';
import {latestAppliedVersion,retryBlocked,rollbackBlocked} from '../src/features/deployment-history/model/deployment-display';
import {incompleteRelease,unappliedNodes} from './deployment-fixture';

const menu='deployment-history';
const states:Record<string,string>={
  '예약':'SCHEDULED','예약 취소':'CANCELLED','부분 적용':'PARTIAL','전체 적용 완료':'APPLIED',
  '롤백 완료':'ROLLED_BACK','적용 실패':'FAILED','상태 미확인':'UNKNOWN','적용 진행 중':'RUNNING'
};

/** 검토 HTML도 운영 상세와 같은 조치 창을 쓴다. 모든 변경은 검토 세션의 표본에만 기록한다. */
export function reviewDeploymentHistory(records:RecordPort,history:()=>readonly Row[],instances:()=>readonly Row[],
  evidence:()=>readonly DeploymentEvidence[],session:()=>void,can:(key:string)=>boolean,visible:(name:string)=>boolean):DeploymentHistoryPort {
  const lookup=(id:string)=>{
    session();
    if (!can(menu+':view')) throw new ApiFailure(403,'UI.ACCESS','조회 권한이 없습니다.');
    const row=history().find(r=>r[0]===id), item=evidence().find(e=>e.id===id);
    if (!row || !item) throw new ApiFailure(409,'UI.STALE','적용 이력을 다시 확인하세요.');
    return {row,item,current:latestAppliedVersion(history())};
  };
  const online=()=>instances().filter(r=>r[6]!=='관리 전용' && r[2]!=='장애');
  const preview=(id:string):RetryPreview=>{
    const {row,current}=lookup(id);
    const names=unappliedNodes(row,history()).filter(visible);
    const active=new Set(online().map(r=>r[0]));
    if (retryBlocked(row,history()) || !can(menu+':sync') || !names.length)
      throw new ApiFailure(409,'UI.STALE','현재 운영 버전의 실패 대상을 다시 확인하세요.');
    return {generation:current,targets:names.filter(name=>active.has(name)).map(name=>({name,boot:'1'})),
      offline:names.filter(name=>!active.has(name))};
  };
  const act=async(id:string,action:string,input:Record<string,string>,reason:string,password='')=>{
    try {
      const receipt=await records.act(menu,id,action,input,reason,password);
      return receipt.result?.[0]?.[1]??'';
    } catch (error) {
      if (error instanceof RecordPortError) throw new ApiFailure(error.status,'UI.ACTION',error.message);
      throw error;
    }
  };
  return {
    async read(id) {
      const {row,item,current}=lookup(id);
      const count=(state:string)=>item.results.filter(n=>n.state===state).length;
      const retryAllowed=can(menu+':sync') && item.targets.some(t=>visible(t.id));
      // 검토 자료의 예약 대상은 거래 설정이다. 운영 응답에서는 변경 묶음 전체를 서버가 판정한다.
      const withdrawAllowed=states[row[5]]==='SCHEDULED' && can(menu+':sync') && can('apis:view') && can('apis:sync');
      return {current,retryAllowed,withdrawAllowed,restorable:!rollbackBlocked(row,history()) && !incompleteRelease(row,history()),
        retryable:retryAllowed && !retryBlocked(row,history()) && unappliedNodes(row,history()).some(visible),
        evidence:{...item,targets:item.targets.map(t=>({...t,canViewInstance:visible(t.id)}))},
        record:{id,version:Number(item.version),owner:item.requestedBy,requested:item.requestedAt,scheduled:item.scheduledAt,
          state:states[row[5]]??'UNKNOWN',changes:item.changes,total:item.targets.length,done:count('APPLIED'),
          failed:count('FAILED'),pending:count('PENDING'),unknown:count('UNKNOWN')}};
    },
    async retryTargets(id){return preview(id);},
    async retry(id,expected,reason) {
      const now=preview(id);
      if (now.generation!==expected.generation || expected.targets.some(t=>!now.targets.some(n=>t.name===n.name && t.boot===n.boot)))
        throw new ApiFailure(409,'UI.STALE','재적용 대상을 다시 확인하세요.');
      return act(id,'retry-failed',Object.fromEntries(expected.targets.map(t=>['retry:'+t.name,t.boot])),reason);
    },
    async cancel(id,reason){
      if (!(await this.read(id)).withdrawAllowed) throw new ApiFailure(403,'UI.ACTION','예약 취소 권한을 확인하세요.');
      await act(id,'cancel',{},reason);
    },
    async impact(id){
      const {current,item}=lookup(id);
      if (incompleteRelease(lookup(id).row,history())) throw new ApiFailure(409,'UI.STALE','모든 서버의 적용을 확인하세요.');
      const changes=evidence().filter(e=>!e.scheduledAt && !e.retryOf && Number(e.version)>Number(item.version) && Number(e.version)<=current)
        .map(e=>({menu,code:e.id+' · '+e.changes,removed:false}));
      return {source:id,current,target:Number(item.version),changes,hidden:0,
        affectedTrades:new Set(changes.flatMap(c=>c.code.match(/TRX-[A-Z0-9-]+/g)??[])).size,
        targets:online().map(r=>({name:r[0],boot:'1'}))};
    },
    async restore(impact,reason,password) {
      return act(impact.source,'rollback',{expectedVersion:String(impact.current),targetVersion:String(impact.target),
        expectedTargets:JSON.stringify(impact.targets.map(n=>[n.name,n.boot]))},reason,password);
    },
    async result(){return false;}
  };
}

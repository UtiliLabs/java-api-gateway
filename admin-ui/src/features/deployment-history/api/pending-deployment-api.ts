import type {PendingDeploymentPort,DeploymentPreview,PendingGroup} from '../../../shared/api/contracts/pending-deployment';
import type {Row} from '../../../shared/api/ui-port';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import {listParams,type ListSource} from '../../../shared/api/http/list-http';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

const groups=new WeakMap<Row,PendingGroup>();

/** 묶음 전체의 식별자를 한 행에 유지한다. 현재 행 문자열에서 실행 대상을 추측하지 않는다. */
export function pendingList(title:(id:string)=>string):ListSource<PendingGroup> {
  return {
    path:'deployments/pending',identity:'id',
    fields:{'신청 ID':{key:'id'},'설정 ID':{key:'code'},이름:{key:'name'},'변경 사유':{key:'reason'},승인일시:{key:'approved'}},
    item:group=>{
      const rows=group.entries;
      const row=[group.id,[...new Set(rows.map(r=>title(r.menu)))].join(', '),
        rows.map(r=>r.code).join(', '),rows.map(r=>r.name).join(', '),
        group.system?'시스템 승인':group.skipped?'결재 생략':'승인 완료',group.reason,formatTimestamp(group.approved),
        group.failure==='NO_TARGET'?'대상 없음':group.failure?'준비 실패':'적용 대기'];
      groups.set(row,group);
      return {row};
    }
  };
}

/** 공통 목록 검색 조건 중 페이지 범위와 정렬을 제외한 전체 결과를 계획에 사용한다. */
export function pendingDeploymentApi(http:AdminHttp,source:ListSource<PendingGroup>):PendingDeploymentPort {
  return {
    item:(menu,kind,code,revision)=>http.get<readonly PendingGroup[]>('deployments/pending/item',
      new URLSearchParams({menu,kind,code,revision:String(revision)})),
    menus:()=>http.get<readonly string[]>('deployments/pending/menus'),
    group:row=>groups.get(row),
    filters(query) {
      const params=listParams(source.fields,query);
      const filters:Record<string,string[]>={};
      params.forEach((value,key)=>{
        if (!['page','size','sort'].includes(key)) (filters[key]??=[]).push(value);
      });
      return filters;
    },
    async preview(scope) {
      const plan=await http.send<DeploymentPreview>('POST','deployments/pending/preview',scope,{recorded:false});
      if (!plan?.evidence) throw Error('적용 계획을 확인할 수 없습니다.');
      return plan;
    },
    execute:(scope,plan,reason,requestId,mode,schedule,minimum)=>http.send<{deployment?:string;approval?:string;cancelled:boolean}>(
      'POST','deployments/pending/execute',{scope,expected:plan.evidence,reason,mode,schedule,minimum},{requestId}),
    async result(id) {
      return (await http.get<{done:boolean}>(route`changes/${id}`)).done;
    }
  };
}

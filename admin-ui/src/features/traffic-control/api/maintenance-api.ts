import type {MaintenancePort,MaintenanceDetails,MaintenanceImpact,MaintenanceInput,Previous} from '../../../shared/api/contracts/maintenance';
import type {ListSource} from '../../../shared/api/http/list-http';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import {codeName,codeOf} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

interface ControlRow {
  id:string;target:string;type:string;state:string;start:string;end?:string;createdAt:string;createdBy:string;updatedAt?:string;updatedBy?:string;
}

/** 점검 예약과 저장 자료를 한 행씩 보여준다. 즉시 통제에는 종료 시각이 없을 수 있다. */
export const controlList:ListSource<ControlRow>={
  path:'service-controls',identity:'id',
  fields:{'통제 ID':{key:'id'},'대상':{key:'target'},'유형':{key:'type',code:'CONTROL_TYPE'},
    '시작일시':{key:'start'},'종료일시':{key:'end'},'상태':{key:'state',code:'CONTROL_STATE'},
    '수정자':{key:'updatedBy'},'수정일시':{key:'updatedAt'},'등록자':{key:'createdBy'},'등록일시':{key:'createdAt'}},
  item:r=>({row:[r.id,r.target,codeName('CONTROL_TYPE',r.type),formatTimestamp(r.start),
    r.end?formatTimestamp(r.end):'—',codeName('CONTROL_STATE',r.state)],audit:{createdByName:r.createdBy,createdAt:r.createdAt,
        updatedByName:r.updatedBy??null,updatedAt:r.updatedAt??null}})
};

type Settings=Pick<MaintenanceDetails,'response'|'reason'|'zone'>;

/** 절대 시각을 예약에 지정한 시간대의 벽시계로 돌린다. 브라우저 시간대에 의존하지 않는다. */
function localTime(at:string,zone:string) {
  const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  return formatter.format(new Date(at)).replace(' ','T');
}

const reservationPath=(previous?:Previous)=>previous?
  route`service-controls/maintenance/${previous.id}/revisions/${String(previous.revision)}`:'service-controls/maintenance';

/** 저장했던 버전과 재검증 결과가 일치할 때만 예약을 요청한다. 비밀번호는 재요청에 사용하지 않는다. */
export function maintenanceApi(http:AdminHttp):MaintenancePort {
  return {
    targets:(kind,text,size)=>http.get('service-controls/maintenance/targets',
      new URLSearchParams({kind,text,size:String(size)})),
    async preview(input,previous) {
      const result=await http.send<MaintenanceImpact>('POST',reservationPath(previous)+'/preview',input,{recorded:false});
      if (!result) throw Error('예약 내용을 확인하지 못했습니다.');
      return result;
    },
    async reserve(draft,validationId,password,previous) {
      const result=await http.send<{controlGroup:string}>('POST',reservationPath(previous),{draft,validationId,password});
      if (!result?.controlGroup) throw Error('예약 결과를 확인하지 못했습니다.');
      return result.controlGroup;
    },
    async read(id,draft) {
      if (draft) {
        const {source,deletable}=await http.get<{source:{document:Settings;version:string;revision:number};deletable:boolean}>(
          route`service-controls/maintenance/drafts/${id}`);
        return {...source.document,zone:codeName('TIME_ZONE',source.document.zone),version:source.version,
          revision:source.revision,deletable,cancellable:false};
      }
      const r=await http.get<Settings & {status:{revision:number;selection:MaintenanceInput['selection'];period:{zone:string;start:string;end:string}};cancellable:boolean;editable:boolean}>(
        route`service-controls/maintenance/${id}`);
      const {zone,start,end}=r.status.period;
      return {zone,previous:r.editable?{selection:r.status.selection,zone:codeOf('TIME_ZONE',zone),
        start:localTime(start,zone),end:localTime(end,zone),reason:r.reason,response:r.response}:undefined,revision:r.status.revision,reason:r.reason,response:r.response,
        cancellable:r.cancellable,deletable:false};
    },
    async inspect(id,version) {
      const result=await http.send<MaintenanceImpact>('POST',route`service-controls/maintenance/drafts/${id}/preview`,version,{recorded:false});
      if (!result) throw Error('영향 범위를 확인하지 못했습니다.');
      return result;
    },
    async schedule(id,version,validationId,password) {
      const receipt=await http.send<{controlGroup:string}>('POST',route`service-controls/maintenance/drafts/${id}/schedule`,
        {version,validationId,password});
      if (!receipt?.controlGroup) throw Error('예약 결과를 확인하지 못했습니다.');
      return receipt.controlGroup;
    },
    async cancel(id,revision,reason,password) {
      await http.send('POST',route`service-controls/maintenance/${id}/cancel`,{revision,reason,password});
    },
    async remove(id,version,reason) {
      await http.send('POST',route`service-controls/maintenance/drafts/${id}/delete`,{version,reason});
    }
  };
}

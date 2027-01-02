import type {TrafficPort,TrafficResult} from '../../../shared/api/contracts/traffic';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName,codeOf} from '../../../shared/codes/built-in-codes';
import {commands} from '../../configuration-management/api/value-item-api';

interface Row {
  objectId:string;code:string;name:string;scope:string;target?:string;tps?:number;overflow:string;enabled:string;
}
const path='traffic-policies';

/** 엄격 상한 미지정은 0건 또는 무제한으로 표시하지 않는다. */
export const trafficList:ListSource<Row>={
  path,identity:'policyCode',fields:{
    '정책 ID':{key:'code'},'정책 이름':{key:'name'},'적용 범위':{key:'scope',value:text=>text.includes(' · ')?text.slice(text.indexOf(' · ')+3):codeOf('TRAFFIC_SCOPE',text)},
    'TPS 한도':{key:'tps'},'초과 처리':{key:'overflow',code:'OVERFLOW_ACTION'},'사용 여부':{key:'enabled',code:'USE_YN'}
  },
  item:r=>({row:Object.assign([r.code,r.name,codeName('TRAFFIC_SCOPE',r.scope)+(r.target?' · '+r.target:''),
    r.tps==null?'—':String(r.tps),codeName('OVERFLOW_ACTION',r.overflow),codeName('USE_YN',r.enabled)],
    {objectId:r.objectId,trafficKind:r.scope==='CAPACITY_GROUP'?'GROUP' as const:'POLICY' as const})})
};

/** 저장한 후보와 실제 적용한 설정이 다를 수 있으므로 삭제 직전에도 운영 세대를 확인한다. */
export function trafficApi(http:AdminHttp):TrafficPort {
  return {
    read:(kind,code)=>http.get(route`traffic-policies/${kind}/${code}`),
    options:(scope,keyword)=>http.get(path+'/options',new URLSearchParams({scope,keyword})),
    async sample(item,sample) {
      const result=await http.send<TrafficResult>('POST',path+'/sample',{item,sample},{recorded:false});
      if (!result?.digest) throw Error('모의 시험 결과를 확인하세요.');
      return result;
    },
    ...commands(http,path),
    async retire(item,reason,requestId) {
      const kind=item.document.scope==='CAPACITY_GROUP'?'GROUP':'POLICY';
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`traffic-policies/${kind}/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

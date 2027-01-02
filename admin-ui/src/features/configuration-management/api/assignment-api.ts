import type {AssignmentPort,TrialResult} from '../../../shared/api/contracts/assignment';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {commands} from './value-item-api';

interface Row {
  objectId:string;code:string;name:string;direction:string;targets:string;conditions:number;enabled:string;state:string;
}
const path='value-assignments';

/** 한 정책의 두 목적지를 함께 표시하며 검색은 지정한 목적지가 하나라도 있으면 일치한다. */
export const assignmentList:ListSource<Row>={
  path,identity:'ruleCode',fields:{
    '정책 ID':{key:'code'},'정책 이름':{key:'name'},'방향':{key:'direction',code:'VALUE_DIRECTION'},
    '대상 위치':{key:'target',code:'ASSIGN_TARGET',sortable:false},'규칙 수':{key:'conditions'},
    '사용 여부':{key:'enabled',code:'USE_YN'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:Object.assign([r.code,r.name,codeName('VALUE_DIRECTION',r.direction),
    r.targets.split(',').map(t=>codeName('ASSIGN_TARGET',t)).join(', '),String(r.conditions),
    codeName('USE_YN',r.enabled),codeName('APPLY_STATE',r.state)],{objectId:r.objectId})})
};

/** 실제 서버에서 같은 세대로 검사한 응답만 표시한다. */
export function assignmentApi(http:AdminHttp):AssignmentPort {
  return {
    read:code=>http.get(route`value-assignments/${code}`),
    options:(direction,keyword)=>http.get(path+'/options/items',new URLSearchParams({direction,keyword})),
    async sample(item,sample) {
      const result=await http.send<TrialResult>('POST',path+'/sample',{item,sample},{recorded:false});
      if (!result?.digest || !result.headers)
        throw Error('값 설정 시험 결과를 확인하세요.');
      return result;
    },
    ...commands(http,path),
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`value-assignments/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

import type {ProcessingKind,ProcessingPort} from '../../../shared/api/contracts/communication';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {commands} from './value-item-api';

interface Row {
  objectId:string;kind:ProcessingKind;code:string;name:string;summary:string;enabled:string;state:string;
}
const path='processing-policies';

/** 정책 유형과 ID를 함께 유지한다. */
export const processingList:ListSource<Row>={
  path,identity:'policyCode',fields:{
    '정책 ID':{key:'code'},'정책 이름':{key:'name'},'유형':{key:'kind',code:'COMM_POLICY_TYPE'},
    '주요 설정':{key:'summary'},'사용 여부':{key:'enabled',code:'USE_YN'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:Object.assign([r.code,r.name,codeName('COMM_POLICY_TYPE',r.kind),r.summary,
    codeName('USE_YN',r.enabled),codeName('APPLY_STATE',r.state)],{objectId:r.objectId,processingKind:r.kind})})
};

/** 단건 정책도 파일 저장과 같은 변경 번호 및 조회 세대를 다시 확인한다. */
export function processingApi(http:AdminHttp):ProcessingPort {
  return {
    read:(kind,code)=>http.get(route`processing-policies/${kind}/${code}`),
    options:(ref,keyword)=>http.get(path+'/options',new URLSearchParams({ref,keyword})),
    profiles:(adapter,channel,keyword)=>http.get(path+'/options',new URLSearchParams({ref:'PROFILE',adapter,channel,keyword})),
    ...commands(http,path),
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`processing-policies/${item.document.kind}/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

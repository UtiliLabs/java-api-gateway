import type {ResponsePort,Trial} from '../../../shared/api/contracts/response-policy';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {commands} from './value-item-api';

interface Row {
  objectId:string;kind:'CODE'|'MESSAGE';code:string;name:string;original:string;status:string;message:string;enabled:string;
}
const path='response-policies';

/** 같은 업무 ID라도 저장 유형이 다르면 상세와 수정 요청을 분리한다. */
export const responsePolicyList:ListSource<Row>={
  path,identity:'policyCode',fields:{
    '정책 ID':{key:'code'},'정책 이름':{key:'name'},'원본 코드':{key:'original',sortable:false},'최종 코드':{key:'status',sortable:false},
    '메시지':{key:'message'},'사용 여부':{key:'enabled',code:'USE_YN'}
  },
  item:r=>({row:Object.assign([r.code,r.name,r.original,r.status,r.message,codeName('USE_YN',r.enabled)],
    {objectId:r.objectId,responseKind:r.kind})})
};

/** 참조 종류는 고정된 서버 목록에서만 읽는다. 채널은 선택한 Adapter의 하위 목록이다. */
export function responsePolicyApi(http:AdminHttp):ResponsePort {
  return {
    read:(kind,code)=>http.get(route`response-policies/${kind}/${code}`),
    options:(ref,keyword)=>{
      const params=ref.startsWith('CHANNEL:')?{ref:'CHANNEL',adapter:ref.slice(8),keyword}:{ref,keyword,adapter:''};
      return http.get(path+'/options',new URLSearchParams(params));
    },
    async sample(item,sample) {
      const result=await http.send<Trial>('POST',path+'/sample',{item,...sample},{recorded:false});
      if (!result?.digest) throw Error('응답 시험 결과를 확인하세요.');
      return result;
    },
    async preview(code,revision,tid) {
      const result=await http.send<{body:string}>('POST',route`response-policies/messages/${code}/preview`,
        {revision,tid},{recorded:false});
      if (!result?.body) throw Error('메시지를 확인하세요.');
      return result;
    },
    ...commands(http,path),
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`response-policies/${item.document.kind}/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

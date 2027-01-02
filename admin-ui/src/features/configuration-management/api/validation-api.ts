import type {ValidationPort,TrialResult} from '../../../shared/api/contracts/validation';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {commands} from './value-item-api';

interface Row {objectId:string;code:string;name:string;direction:string;validation:string;enabled:string}
const path='value-validation-rules';

/** 검증 상태와 승인·동기화 상태를 구별한다. */
export const validationList:ListSource<Row>={
  path,identity:'ruleCode',fields:{
    '규칙 ID':{key:'code'},'규칙 이름':{key:'name'},'방향':{key:'direction',code:'VALUE_DIRECTION'},
    '검증 상태':{key:'validation',code:'VALIDATION_STATE'},'사용 여부':{key:'enabled',code:'USE_YN'}
  },
  item:r=>({row:Object.assign([r.code,r.name,codeName('VALUE_DIRECTION',r.direction),
    codeName('VALIDATION_STATE',r.validation),codeName('USE_YN',r.enabled)],{objectId:r.objectId})})
};

/** 실제 서버에서 같은 세대로 검사한 응답만 표시한다. */
export function validationApi(http:AdminHttp):ValidationPort {
  return {
    read:code=>http.get(route`value-validation-rules/${code}`),
    options:(direction,keyword)=>http.get(path+'/options/items',new URLSearchParams({direction,keyword})),
    async sample(item,sample) {
      const result=await http.send<TrialResult>('POST',path+'/sample',{item,sample},{recorded:false});
      if (!result?.digest || result.states.length!==item.document.rules.length || result.rules.length!==result.states.length)
        throw Error('검증 결과를 확인하세요.');
      return result;
    },
    ...commands(http,path),
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`value-validation-rules/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

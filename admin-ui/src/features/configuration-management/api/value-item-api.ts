import type {ValueItemPort,ValueEvidence} from '../../../shared/api/contracts/value-item';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';

interface ValueRow {objectId:string;code:string;name:string;direction:string;locations:number;enabled:string}
interface Receipt {pendingApproval:boolean;approval:string;deployment?:string}
const path='value-extraction-items';

/** 화면·보고서·편집 양식의 검색 필드와 코드 표시를 일치시킨다. */
export const valueItemList:ListSource<ValueRow>={
  path,identity:'itemCode',fields:{
    '항목 ID':{key:'code'},'항목 이름':{key:'name'},'방향':{key:'direction',code:'VALUE_DIRECTION'},
    '추출 위치 수':{key:'locations'},'사용 여부':{key:'enabled',code:'USE_YN'}
  },
  item:r=>({row:Object.assign([r.code,r.name,codeName('VALUE_DIRECTION',r.direction),String(r.locations),
    codeName('USE_YN',r.enabled)],{objectId:r.objectId})})
};

/** 검증만 수행한 요청은 저장 요청과 구분하고 응답을 잃은 저장은 요청 ID로 조회한다. */
export function valueItemApi(http:AdminHttp):ValueItemPort {
  return {
    read:code=>http.get(route`value-extraction-items/${code}`),
    async check(input) {
      const result=await http.send<ValueEvidence>('POST',path+'/validate',input,{recorded:false});
      if (result?.checks.length!==1) throw Error('검증 결과를 확인하세요.');
      return result;
    },
    async save(input,evidence,reason,immediate,requestId) {
      const result=await http.send<Receipt>('POST',path,{...input,evidence,reason,immediate},{revision:input.revision,requestId});
      if (!result?.approval) throw Error('저장 결과를 확인하세요.');
      return {message:result.pendingApproval?'승인을 신청했습니다. 신청 ID '+result.approval:
        result.deployment?'동기화를 요청했습니다. 적용 ID '+result.deployment:'승인되었습니다. 설정 적용 대기를 확인하세요.'};
    },
    async result(requestId) {return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;}
  };
}

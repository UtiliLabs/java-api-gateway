import type {GidPort,ValueItemPort,ValueEvidence,SampleResult} from '../../../shared/api/contracts/value-item';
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
    async sample(item,sample) {
      const result=await http.send<SampleResult>('POST',path+'/sample',{item,sample},{recorded:false});
      if (!result?.digest || result.candidates.length!==item.document.selectors.length) throw Error('추출 결과를 확인하세요.');
      return result;
    },
    ...commands(http,path),
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`value-extraction-items/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

/** 편집과 시험을 분리하고 설정의 저장 증거·요청 ID 처리는 같은 경로를 사용한다. */
export function commands(http:AdminHttp,endpoint:string):Pick<GidPort,'check'|'save'|'result'> & Pick<ValueItemPort,'check'|'save'|'result'> & Pick<import('../../../shared/api/contracts/validation').ValidationPort,'check'|'save'|'result'> {
  return {
    async check(input) {
      const result=await http.send<ValueEvidence>('POST',endpoint+'/validate',input,{recorded:false});
      if (result?.checks.length!==1) throw Error('검증 결과를 확인하세요.');
      return result;
    },
    async save(input,evidence,reason,immediate,requestId) {
      const result=await http.send<Receipt>('POST',endpoint,{...input,evidence,reason,immediate},{revision:input.revision,requestId});
      if (!result?.approval) throw Error('저장 결과를 확인하세요.');
      return {message:result.pendingApproval?'승인을 신청했습니다. 신청 ID '+result.approval:
        result.deployment?'동기화를 요청했습니다. 적용 ID '+result.deployment:'승인되었습니다. 설정 적용 대기를 확인하세요.'};
    },
    async result(requestId) {return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;}
  };
}

/** 고정된 환경 공통 객체만 조회·변경한다. */
export function gidOrderApi(http:AdminHttp):GidPort {
  return {
    read:()=>http.get('gid-order'),...commands(http,'gid-order'),
    async sample(item,sample) {
      const result=await http.send<SampleResult>('POST','gid-order/sample',{item,sample},{recorded:false});
      if (!result || result.candidates.length!==item.document.entries.length) throw Error('시험 결과를 확인하세요.');
      return result;
    }
  };
}

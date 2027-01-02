import type {ScopePort,ScopeReceipt} from '../../../shared/api/contracts/scope';
import type {PolicyValidation} from '../../../shared/api/contracts/oauth-policy';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';

interface ScopeRow {
  objectId:string;server:string;code:string;name:string;description?:string;trades:number;enabled:string;state:string;
}

/** 서버별로 같은 Scope ID가 있어도 내부 객체를 기준으로 정확히 한 행을 연다. */
export const scopeList:ListSource<ScopeRow>={
  path:'scopes',identity:'objectId',fields:{
    'Scope ID':{key:'code'},'Scope 이름':{key:'name'},'인증 서버':{key:'server'},'사용 거래 수':{key:'trades'},
    '사용 여부':{key:'enabled',code:'USE_YN'},'적용 상태':{key:'state',code:'APPLY_STATE'},'설명':{key:'description'}
  },
  item:r=>({row:Object.assign([r.code,r.name,r.server,String(r.trades),codeName('USE_YN',r.enabled),
    codeName('APPLY_STATE',r.state),r.description??''],{objectId:r.objectId})})
};

/** 응답이 유실되면 같은 변경 요청을 자동으로 다시 보내지 않는다. */
export function scopeApi(http:AdminHttp):ScopePort {
  const receipt=(result?:ScopeReceipt)=>{
    if (!result) throw Error('처리 결과를 확인하세요.');
    return result;
  };
  return {
    options:()=>http.get('scopes/options'),
    read:id=>http.get(route`scopes/${id}`),
    async check(input) {
      const result=await http.send<PolicyValidation>('POST','scopes/validate',input,{recorded:false});
      if (!result) throw Error('검증 결과가 없습니다.');
      return result;
    },
    async save(input,validation,reason,requestId) {
      return receipt(await http.send<ScopeReceipt>(input.objectId?'PATCH':'POST',
        input.objectId?route`scopes/${input.objectId}`:'scopes',{...input,validation,reason},{revision:input.revision,requestId}));
    },
    async remove(id,revision,generation,reason,requestId) {
      return receipt(await http.send<ScopeReceipt>('DELETE',route`scopes/${id}`,{generation,reason},{revision,requestId}));
    },
    async result(requestId) {return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;}
  };
}

import type {PolicyPort,PolicyValidation} from '../../../shared/api/contracts/oauth-policy';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';

interface PolicyRow {
  code:string;name:string;type:string;enabled:string;state:string;issuer?:string;format?:string;seconds?:number;
}

/** 목록과 보고서·수정 양식의 검색 항목을 한 번만 정의한다. */
export const policyList:ListSource<PolicyRow>={
  path:'auth-policies',identity:'code',fields:{
    '정책 ID':{key:'code'},'정책 이름':{key:'name'},'유형':{key:'type',code:'AUTH_POLICY_TYPE'},
    '사용 여부':{key:'enabled',code:'USE_YN'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:[r.code,r.name,codeName('AUTH_POLICY_TYPE',r.type),
    r.issuer??[r.format,r.seconds+'초'].join(' · '),codeName('USE_YN',r.enabled),codeName('APPLY_STATE',r.state)]})
};

/** 단건 검증 결과와 변경 번호는 서버가 발급한다. 저장 응답 유실 시 원래 요청 결과만 확인한다. */
export function policyApi(http:AdminHttp):PolicyPort {
  return {
    read:(kind,id)=>http.get(route`auth-policies/${kind}/${id}`),
    options:()=>http.get('auth-policies/options'),
    async validate(kind,id,document,revision) {
      const valid=await http.send<PolicyValidation>('POST',route`auth-policies/${kind}/${id}/validate`,
        {revision,document},{recorded:false});
      if (!valid) throw Error('정책 검증 결과를 확인하지 못했습니다.');
      return valid;
    },
    async save(kind,id,document,revision,validation,reason,requestId) {
      const result=await http.send<{deployment?:string}>(revision===undefined?'POST':'PATCH',
        route`auth-policies/${kind}/${id}`,{document,revision,validation,reason},{revision,requestId});
      if (!result) throw Error('요청 결과를 확인하세요.');
      return result;
    },
    async result(requestId) {
      return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;
    }
  };
}

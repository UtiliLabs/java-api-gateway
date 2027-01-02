import type {ClientPort} from '../../../shared/api/contracts/client-registration';
import type {PolicyValidation} from '../../../shared/api/contracts/oauth-policy';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';

interface ClientRow {
  code:string;name:string;system:string;channel:string;ip?:string;enabled:string;block:string;state:string;
}

/** 사용 여부와 별도 긴급 차단을 하나의 상태로 합치지 않는다. */
export const clientList:ListSource<ClientRow>={
  path:'clients',identity:'code',fields:{
    'Client ID':{key:'code'},'Client 이름':{key:'name'},'시스템':{key:'system',code:'SYSTEM_CODE'},
    '채널':{key:'channel',code:'CHANNEL'},'IP':{key:'ip'},'사용 여부':{key:'enabled',code:'USE_YN'},
    '긴급 차단':{key:'block',code:'CLIENT_BLOCK'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:[r.code,r.name,codeName('SYSTEM_CODE',r.system),codeName('CHANNEL',r.channel),r.ip??'',
    codeName('USE_YN',r.enabled),codeName('CLIENT_BLOCK',r.block),codeName('APPLY_STATE',r.state)]})
};

/** 조회와 설정 변경만 전송한다. Secret 발급과 긴급 차단 요청을 만들지 않는다. */
export function clientApi(http:AdminHttp):ClientPort {
  return {
    options:()=>http.get('clients/form/options'),
    read:id=>http.get(route`clients/${id}`),
    async check(input) {
      const validation=await http.send<PolicyValidation>('POST','clients/validate',input,{recorded:false});
      if (!validation) throw Error('검증 결과가 없습니다.');
      return validation;
    },
    async save(input,validation,reason,requestId) {
      const receipt=await http.send<Awaited<ReturnType<ClientPort['save']>>>(input.revision==null?'POST':'PATCH',
        input.revision==null?'clients':route`clients/${input.code}`,{...input,validation,reason},{revision:input.revision,requestId});
      if (!receipt) throw Error('저장 결과가 없습니다.');
      return receipt;
    },
    async result(requestId) {return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;}
  };
}

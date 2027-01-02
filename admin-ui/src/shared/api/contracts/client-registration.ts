import type {PolicyValidation} from './oauth-policy';

/** 인증 서버와 연결한 기본 발급 조건이다. 자격 증명 원문과 거래별 권한은 실을 수 없다. */
export interface Registration {
  serverId:string; server:string; type:string; method:string; grants:string[]; system:string; channel:string;
  networks:string[]; scopes:string[]; audiences:string[]; accessPolicy?:string; identityProvider?:string;
  redirects:string[]; virtualUse:string;
}
/** 인증서 전용 호출자의 문서는 편집 대상에서 제외한다. */
export interface ClientDocument {name:string;enabled:boolean;certificates:string[];registration:Registration}
export interface ClientInput {code:string;revision?:number;document:ClientDocument}
export interface ClientDetail {document:ClientDocument;revision:number;edit:boolean;status:boolean}
/** 사용 가능한 발급 원천의 동일 세대 참조다. */
export interface ClientOptions {
  create:boolean;
  issuers:{id:string;code:string;name:string;grants:string[];policy:string;scopes:string[]}[];
  policies:{code:string;name:string;audiences:string[];refresh:boolean}[];
  providers:string[];certificates:string[];
}
/** 변경 확인 창에 표시한 문서·세대와 저장 시점의 권한을 다시 대조한다. */
export interface ClientPort {
  options():Promise<ClientOptions>;
  read(code:string):Promise<ClientDetail>;
  check(input:ClientInput):Promise<PolicyValidation>;
  save(input:ClientInput,validation:PolicyValidation,reason:string,requestId:string):Promise<{
    deployment?:string;items:{changed:boolean}[];
  }>;
  result(requestId:string):Promise<boolean>;
}

/** 정책 저장 유형이다. 목록 공통 코드와 실제 저장 유형을 분리한다. */
export type PolicyKind='AUTH_SERVER'|'ACCESS_POLICY';
/** Client 자격증명과 사용자 토큰을 담지 않는 설정 문서다. */
export interface FailureLimit {window:number;attempts:number;lock:number}
/** 회전과 재사용 감지는 항상 적용한다. */
export interface Refresh {absolute:number;idle:number;renewals:number}
/** 검증을 거쳐 서버에 전달할 정책이다. */
export interface PolicyDocument {
  name:string;
  enabled:boolean;
  server?:{issuer:string;grants:string[];defaultPolicy:string;signingKey?:string;failures:FailureLimit};
  access?:{format:string;algorithm?:string;seconds:number;skew:number;audiences:string[];refresh?:Refresh};
}
/** 읽기 시점의 권한과 변경 근거다. */
export interface PolicyDetail {
  code:string;
  document:PolicyDocument;
  revision:number;
  edit:boolean;
  status:boolean;
  impact:{generation:number;trades:string[];more:boolean};
}
/** 동일 환경에서 권한이 확인된 참조만 포함한다. */
interface Option {code:string;name:string;format?:string;algorithm?:string}
export interface PolicyChoices {policies:Option[];keys:Option[];create:boolean;defaults:{failures:FailureLimit;seconds:number;skew:number;absolute:number;idle:number}}
/** 입력 변경 또는 운영 세대 변경 시 재사용하지 않는다. */
export interface PolicyValidation {digest:string;generation:number}
/** 적용 작업 접수와 실제 노드의 발급 준비 상태를 구분한다. */
export interface PolicyPort {
  read(kind:PolicyKind,id:string):Promise<PolicyDetail>;
  options():Promise<PolicyChoices>;
  validate(kind:PolicyKind,id:string,document:PolicyDocument,revision?:number):Promise<PolicyValidation>;
  save(kind:PolicyKind,id:string,document:PolicyDocument,revision:number|undefined,validation:PolicyValidation,
       reason:string,requestId:string):Promise<{deployment?:string}>;
  result(requestId:string):Promise<boolean>;
}

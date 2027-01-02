import type {PolicyValidation} from './oauth-policy';

/** 동일 발급 서버에 연결할 수 있는 업무 거래와 Scope 정의다. 실제 Client 권한은 별도로 관리한다. */
export interface ScopeDocument {
  server:string;scope:string;name:string;description?:string;enabled:boolean;trades:string[];
}
interface Option {code:string;name:string}
/** 수정하던 객체의 내부 ID와 변경 번호는 복사등록 시 이어받지 않는다. */
export interface ScopeInput {objectId?:string;revision?:number;document:ScopeDocument}
export interface ScopeDetail {
  document:ScopeDocument;revision:number;edit:boolean;status:boolean;remove:boolean;available:Option[];
  impact:{generation:number;trades:string[];more:boolean};
}
export interface ScopeOptions {servers:Option[];create:boolean}
export interface ScopeReceipt {deployment?:string;items:{changed:boolean}[]}
/** 연결 권한과 버전 재확인은 항상 서버에서 실행한다. */
export interface ScopePort {
  options():Promise<ScopeOptions>;
  read(id:string):Promise<ScopeDetail>;
  check(input:ScopeInput):Promise<PolicyValidation>;
  save(input:ScopeInput,validation:PolicyValidation,reason:string,requestId:string):Promise<ScopeReceipt>;
  remove(id:string,revision:number,generation:number,reason:string,requestId:string):Promise<ScopeReceipt>;
  result(requestId:string):Promise<boolean>;
}

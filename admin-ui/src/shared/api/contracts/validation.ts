import type {SampleInput,ValueDetail,ValueEvidence} from './value-item';

/** 화면은 활성 방향과 객체 권한이 일치하는 코드만 후보로 제공한다. */
export interface PolicyOption {code:string;name:string}
export type OptionSearch=(direction:string,keyword:string)=>Promise<PolicyOption[]>;
export interface Term {item:string;op:string;value?:string|null}
export type Condition={kind:'REQUIRED'}|{kind:'TYPE';type:string}|{kind:'ALLOWED';values:string[]}
  |{kind:'REGEX';pattern:string}|{kind:'COMPOSITE';logic:string;terms:Term[]}
  |{kind:'EXACT_LENGTH';length:number;unit:string}|{kind:'LENGTH';min:number;max:number;unit:string}
  |{kind:'CEL';expression:string;references:string[]};
export interface Rule {
  item:string;commands:string[];when?:Term|null;condition:Condition;errorCode:string;message:string;
}
export interface ValidationDocument {
  name:string;direction:string;enabled:boolean;description?:string|null;commandItem?:string|null;costLimit:number;rules:Rule[];
}
export interface ValidationInput {code:string;revision?:number;document:ValidationDocument}
export type ValidationDetail=Omit<ValueDetail,'document'>&ValidationInput;
export interface ValidationTrial {
  sample:SampleInput;protocol:string;method?:string;path?:string;status?:number;expectedPass:boolean;
}
export interface TrialResult {
  digest:string;items:{item:string;state:string;value?:string}[];
  rules:{position:number;when?:string;expression:string;cost:number}[];states:string[];
  failure?:{position:number;code:string;message:string};invalidItem?:string;
  passed:boolean;expected:boolean;action:string;elapsedMicros:number;
}
/**  변경 검증·가상 전문·승인 신청은 서로의 성공을 대신하지 않는다. */
export interface ValidationPort {
  options:OptionSearch;
  read(code:string):Promise<ValidationDetail>;
  sample(item:ValidationInput,sample:ValidationTrial):Promise<TrialResult>;
  check(input:ValidationInput):Promise<ValueEvidence>;
  save(input:ValidationInput,evidence:ValueEvidence,reason:string,immediate:boolean,id:string):Promise<{message:string}>;
  retire(item:ValidationDetail,reason:string,id:string):Promise<{message:string}>;
  result(id:string):Promise<boolean>;
}

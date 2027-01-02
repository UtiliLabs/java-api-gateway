import type {SampleInput,ValueDetail,ValueEvidence} from './value-item';

import type {Term,OptionSearch} from './validation';

/** 한 방향에 적용할 전달 규칙이다. 동작 때문에 불필요해지는 필드는 초기화한다. */
export interface Rule {
  target:string;selector:string;action:string;rename?:string|null;source:string;item?:string|null;fixed?:string|null;
  conflict:string;when?:Term|null;
}
export interface AssignmentDocument {
  name:string;direction:string;enabled:boolean;description?:string|null;base:string;rules:Rule[];
}
export interface AssignmentInput {code:string;revision?:number;document:AssignmentDocument}
export type AssignmentDetail=Omit<ValueDetail,'document'>&AssignmentInput;
export interface AssignmentTrial {sample:SampleInput;tid:string;gid:string;uid:string}
export interface TrialResult {
  digest:string;headers:Record<string,string[]>;body?:string|null;changed:boolean;masked:boolean;
}
/**  변경 검증·가상 전문·승인 신청은 서로의 성공을 대신하지 않는다. */
export interface AssignmentPort {
  options:OptionSearch;
  read(code:string):Promise<AssignmentDetail>;
  sample(item:AssignmentInput,sample:AssignmentTrial):Promise<TrialResult>;
  check(input:AssignmentInput):Promise<ValueEvidence>;
  save(input:AssignmentInput,evidence:ValueEvidence,reason:string,immediate:boolean,id:string):Promise<{message:string}>;
  retire(item:AssignmentDetail,reason:string,id:string):Promise<{message:string}>;
  result(id:string):Promise<boolean>;
}

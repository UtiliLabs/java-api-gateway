import type {ValueDetail,ValueEvidence} from './value-item';
import type {OptionSearch} from './validation';

/** 상태 변경과 오류 본문·헤더 교체는 각각 별도로 선택한다. */
export interface Mapping {
  stage:string;original:string;status:number;internal:string;message:string;messageId?:string|null;headerPolicy?:string|null;
}
interface Base {name:string;enabled:boolean}
export interface CodePolicy extends Base {
  kind:'CODE';scope:string;trade?:string|null;adapter?:string|null;channel?:string|null;mappings:Mapping[];
}
export interface ErrorMessage extends Base {
  kind:'MESSAGE';internal:string;language:string;status:number;template:string;variables:string[];
}
export type ResponseSetting=CodePolicy|ErrorMessage;
export interface ResponseInput {code:string;revision?:number;document:ResponseSetting}
type Detail=Omit<ValueDetail,'document'>&ResponseInput;
export interface Sample {stage:string;original:string;status:number;tid:string}
export interface Trial {
  digest:string;matched:boolean;status:number;internal?:string;message?:string;headerPolicy?:string;body?:string;
}

/** 승인 경로와 분리된 가상 판정 및 읽기 전용 메시지 미리보기다. */
export interface ResponsePort {
  read(kind:ResponseSetting['kind'],code:string):Promise<Detail>;
  options:OptionSearch;
  sample(item:ResponseInput,sample:Sample):Promise<Trial>;
  preview(code:string,revision:number,tid:string):Promise<{body:string}>;
  check(input:ResponseInput):Promise<ValueEvidence>;
  save(input:ResponseInput,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(key:string):Promise<boolean>;
  retire(item:Detail,reason:string,key:string):Promise<{message:string}>;
}

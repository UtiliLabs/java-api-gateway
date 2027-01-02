import type {ValueDetail,ValueEvidence} from './value-item';
import type {OptionSearch} from './validation';

/** 빈 숫자는 입력 중 또는 선택 한도 해제를 뜻한다. 사용 가능한 값으로 0을 대신 보내지 않는다. */
export type TrafficKind='POLICY'|'GROUP';
export interface Recovery {
  recover?:number;warning?:number;danger?:number;consecutive?:number;minSamples?:number;
  cooldownMs?:number;trustTargetQueue:boolean;
}
export interface Limits {
  periodMs?:number;rate?:number;burst?:number;cost?:number;rollingSecond?:number|null;rollingMinute?:number|null;
  daily?:number|null;monthly?:number|null;zone?:string|null;concurrency?:number;overflow:string;queue?:number|null;
  waitMs?:number|null;requestBytes?:number;responseBytes?:number;headerBytes?:number;headerCount?:number;recovery:Recovery;
}
export interface TrafficDocument {
  name:string;enabled:boolean;scope:string;target?:string|null;group?:string|null;limits:Limits;
}
export interface TrafficInput {code:string;revision?:number;document:TrafficDocument}
type Detail=Omit<ValueDetail,'document'>&TrafficInput;

export interface TrafficSample {trade:string;client:string;calls:number;expectedAllowed:number;expectedQueued:number}
export interface TrafficResult {
  allowed:number;queued:number;rejected:number;rejectionStatus?:number|null;expected:boolean;generation:number;digest:string;
}

/** 호출량과 그룹의 개별 조회·저장·반영은 공통 설정 권한을 사용한다. */
export interface TrafficPort {
  read(kind:TrafficKind,code:string):Promise<Detail>;
  options:OptionSearch;
  sample(item:TrafficInput,sample:TrafficSample):Promise<TrafficResult>;
  check(input:TrafficInput):Promise<ValueEvidence>;
  save(input:TrafficInput,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(key:string):Promise<boolean>;
  retire(item:Detail,reason:string,key:string):Promise<{message:string}>;
}

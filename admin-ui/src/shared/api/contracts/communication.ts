import type {ValueDetail,ValueEvidence} from './value-item';
import type {OptionSearch} from './validation';

export type ProcessingKind='TIMEOUT'|'HEALTH'|'CB'|'RETRY'|'ASYNC';
interface FailureSchedule {retries?:number;backoffMs?:number|null}
interface Callback extends FailureSchedule {
  adapter:string;channel:string;path:string;authentication:string;deadlineMs?:number;
}
/** 화면에서 유형을 변경하면 해당 유형의 필드만 전송한다. */
export type ProcessingPolicy={name:string;enabled:boolean}&(
  | {kind:'TIMEOUT';systemDefault:boolean;leaseMs?:number;connectMs?:number;tlsMs?:number;headerMs?:number;idleMs?:number;overallMs?:number}
  | {kind:'HEALTH';mode:string;intervalMs?:number;timeoutMs?:number;failures?:number;successes?:number;
     path?:string|null;method?:string|null;statuses?:number[]|null}
  | {kind:'CB';windowCalls?:number;minCalls?:number;failurePercent?:number;slowPercent?:number;slowMs?:number;openMs?:number;probeCalls?:number}
  | ({kind:'RETRY';deadlineMs?:number}&FailureSchedule)
  | ({kind:'ASYNC';maxJobs?:number;concurrency?:number;maxBodyBytes?:number;jobTtlMs?:number;resultTtlMs?:number;
      polling:boolean;callback?:Callback|null;idempotencyHeader?:string|null;idempotencyItem?:string|null}&FailureSchedule)
);
export interface ProcessingInput {code:string;revision?:number;document:ProcessingPolicy}
type Detail=Omit<ValueDetail,'document'>&ProcessingInput;

/** 각 설정 종류별 권한과 승인 경로를 서버가 결정한다. */
export interface ProcessingPort {
  read(kind:ProcessingKind,code:string):Promise<Detail>;
  options:OptionSearch;
  profiles:(adapter:string,channel:string,keyword:string)=>ReturnType<OptionSearch>;
  check(input:ProcessingInput):Promise<ValueEvidence>;
  save(input:ProcessingInput,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(key:string):Promise<boolean>;
  retire(item:Detail,reason:string,key:string):Promise<{message:string}>;
}

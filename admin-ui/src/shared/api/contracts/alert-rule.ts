import type {ValueDetail,ValueEvidence} from './value-item';
import type {OptionSearch} from './validation';

/** 수신 그룹은 ID로만 연결한다. 시간은 저장 경계에서 밀리초로 통일한다. */
export interface Rule {
  name:string;enabled:boolean;event:string;group:string;severity:string;scope:string;
  target?:string|null;channel?:string|null;metric?:string|null;threshold?:number|null;windowMs?:number|null;
  suppressionMs?:number;repeatIntervalMs?:number|null;recovery:boolean;message?:string|null;
}
export interface EventDefinition {event:string;unit:string;window:boolean;lower:boolean;scopes:string[]}
export interface RuleInput {code:string;revision?:number;document:Rule}
type Detail=Omit<ValueDetail,'document'>&RuleInput;
export interface TrialState {observedAt:string;openedAt?:string;lastNotice?:string}
export interface Observation {
  observedAt:string;event:string;unit:string;metric?:string|null;windowMs?:number|null;
  value?:number;signal?:string;probes?:string[];
}
export interface TrialResult {generation:number;digest:string;result:{action:string;next:TrialState}}

/** 무송신 시험은 승인본 또는 검증한 입력과 같은 근거에서만 가능하다. */
export interface AlertRulePort {
  read(code:string):Promise<Detail>;
  events():Promise<EventDefinition[]>;
  options:OptionSearch;
  sample(input:RuleInput,editing:boolean,sample:Observation,previous?:TrialState):Promise<TrialResult>;
  check(input:RuleInput):Promise<ValueEvidence>;
  save(input:RuleInput,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(key:string):Promise<boolean>;
  retire(item:Detail,reason:string,key:string):Promise<{message:string}>;
}

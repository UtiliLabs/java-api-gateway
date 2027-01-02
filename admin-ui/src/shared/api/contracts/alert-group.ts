import type {ValueDetail,ValueEvidence} from './value-item';

/** 수신 그룹 편집 화면만 보호 입력을 받을 수 있다. 목록과 상세에는 주소를 포함하지 않는다. */
export interface ChannelEdit {
  code:string;name:string;transport:string;revision?:number;replacement?:{address:string;credential?:string};
}
export interface Member {id:string;login:string;enabled:boolean}
export interface RecipientGroup {name:string;enabled:boolean;owner:string;members:Member[];channels:ChannelEdit[]}
export interface GroupInput {code:string;revision?:number;document:RecipientGroup}
export type GroupDetail=Omit<ValueDetail,'document'>&GroupInput&{syncTarget?:{code:string;revision:number}|null};

/** 그룹과 하위 채널을 한 번에 검증하고 저장한다. */
export interface AlertGroupPort {
  read(code:string):Promise<GroupDetail>;
  members(keyword:string):Promise<Member[]>;
  check(input:GroupInput):Promise<ValueEvidence>;
  save(input:GroupInput,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(key:string):Promise<boolean>;
  retire(item:GroupDetail,reason:string,key:string):Promise<{message:string}>;
}

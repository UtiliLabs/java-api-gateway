/** 편집 자료는 신청·실행 상태가 없으며 저장한 버전으로만 예약 전환한다. */
export interface MaintenanceDetails {
  version?:string;
  revision:number;
  reason:string;
  zone:string;
  response:{mode:'DEFAULT'|'CUSTOM';status?:number;body?:string;contentType?:string;charset?:string};
  deletable:boolean;
  cancellable:boolean;
  previous?:MaintenanceInput;
}
/** 실제 예약에 앞서 조회한 운영 세대와 그 시점에 볼 수 있는 영향 범위다. */
export interface MaintenanceImpact {
  preview:{impact:{generation:number;trades:string[];targets:{code:string;name:string;reference:{channel?:string;endpoint?:string}}[]};period:{start:string;end:string;zone:string}};
  overlapping:boolean;
  validationId:string;
}
/** 목록 상태로 조회 경로만 선택하고 서버가 최신 대상과 권한을 확인한다. */
export interface MaintenancePort {
  targets(kind:string,text:string,size:number):Promise<{global:boolean;items:ControlChoice[];more:boolean}>;
  preview(input:MaintenanceInput,previous?:Previous):Promise<MaintenanceImpact>;
  reserve(input:MaintenanceInput,validationId:string,password:string,previous?:Previous):Promise<string>;
  read(id:string,draft:boolean):Promise<MaintenanceDetails>;
  inspect(id:string,version:string):Promise<MaintenanceImpact>;
  schedule(id:string,version:string,validationId:string,password:string):Promise<string>;
  cancel(id:string,revision:number,reason:string,password:string):Promise<void>;
  remove(id:string,version:string,reason:string):Promise<void>;
}

/** ID에는 대상 주소 대신 등록 객체와 해당 통신 설정의 내부 키만 쓴다. */
export interface ControlReference {object:string;channel?:string;endpoint?:string}
export interface ControlChoice {reference:ControlReference;code:string;name:string}
export interface Previous {id:string;revision:number}
export interface MaintenanceInput {
  selection:{kind:string;targets:ControlReference[]};
  start:string;end:string;zone:string;reason:string;response:MaintenanceDetails['response'];
}

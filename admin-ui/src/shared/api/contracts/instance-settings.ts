/** 실제 하트비트와 설정 적재 결과다. 관측되지 않은 세대·시각을 운영값으로 대체하지 않는다. */
export interface InstanceRow {
  name:string;
  managed:boolean;
  address?:string;
  state:string;
  match:string;
  role:string;
  environment:string;
  generation?:number;
  target:number;
  operating:number;
  heartbeat?:string;
  applied?:string;
  software:string;
  servicePort?:number;
  managementPort?:number;
}

/** 현재 인스턴스에 대한 관리 명령의 근거다. */
export interface InstanceStatus {
  row:InstanceRow;
  gid:{transactionCode:string;code:string;format:string;revision:number;applied:boolean};
  evidence:{boot?:string;generation:number;digest:string;observed?:number;observedDigest?:string};
  allowed:boolean;
  resyncAllowed:boolean;
  domains:readonly {menu:string;name:string}[];
  blocked?:string;
  membershipBlock?:string;
  /** 최근 배정은 기동이 다를 수 있다. 현재 기동의 재적재 작업과 구별한다. */
  application?:{job:string;boot:string;generation?:number;requested:string};
  lastJob?:string;
  lastState?:string;
}

/** 다른 노드에 대한 명령과 설정 자체의 변경은 별도 포트에서 처리한다. */
export interface InstanceSettingsPort {
  read(name:string):Promise<InstanceStatus>;
  reload(detail:InstanceStatus,reason:string,id:string,menu?:string):Promise<string|undefined>;
  configureGid(detail:InstanceStatus,code:string,format:string,reason:string,id:string):Promise<void>;
  membership(detail:InstanceStatus,retired:boolean,reason:string,id:string):Promise<void>;
  result(requestId:string):Promise<boolean>;
}

/** 실제 하트비트와 설정 적재 결과다. 관측되지 않은 세대·시각을 운영값으로 대체하지 않는다. */
export interface InstanceRow {
  name:string;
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
  evidence:{boot?:string;generation:number;digest:string;observed?:number;observedDigest?:string};
  allowed:boolean;
  blocked?:string;
  lastJob?:string;
  lastState?:string;
}

/** 다른 노드에 대한 명령과 설정 자체의 변경은 별도 포트에서 처리한다. */
export interface InstanceSettingsPort {
  read(name:string):Promise<InstanceStatus>;
  reload(detail:InstanceStatus,reason:string,id:string):Promise<string|undefined>;
  result(requestId:string):Promise<boolean>;
}

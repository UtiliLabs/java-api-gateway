import type {DeploymentEvidence} from './deployment-display';

/** 목록과 상세가 함께 쓰는 서버 판정이다. 목표 세대와 실제 운영 세대를 구분한다. */
export interface DeploymentRecord {
  id:string;
  version:number|null;
  state:string;
  requested:string;
  scheduled?:string;
  minimum?:number;
  owner:string;
  changes:string;
  total:number;
  done:number;
  failed:number;
  pending:number;
  unknown:number;
  reason?:string;
}

/** 사용자가 확인한 세대와 실제 복구 대상을 명시하며 조회 권한이 없는 항목은 개수만 받는다. */
export interface RollbackImpact {
  source:string;
  current:number;
  target:number;
  changes:readonly {menu:string;code:string;removed:boolean}[];
  hidden:number;
  affectedTrades:number;
  /** 확인한 현재 대상 기동만 복구한다. 과거 작업 당시의 서버 목록과 다를 수 있다. */
  targets:RetryPreview['targets'];
}

/** 원 작업과 같은 세대를 확인할 기동 목록이다. 실행 직전에 서버가 다시 대조한다. */
export interface RetryPreview {
  offline:readonly string[];
  generation:number;
  targets:readonly {name:string;boot:string}[];
}

/** 비밀번호는 실행 요청에만 사용한다. 통신이 끊기면 요청 ID로 결과만 조회한다. */
export interface DeploymentHistoryPort {
  cancel(id:string,reason:string,requestId:string):Promise<void>;
  read(id:string):Promise<{record:DeploymentRecord;current:number;retryable:boolean;retryAllowed:boolean;withdrawAllowed:boolean;restorable:boolean;evidence:DeploymentEvidence}>;
  retryTargets(id:string):Promise<RetryPreview>;
  retry(id:string,expected:RetryPreview,reason:string,requestId:string):Promise<string>;
  impact(id:string):Promise<RollbackImpact>;
  restore(impact:RollbackImpact,reason:string,password:string,requestId:string):Promise<string>;
  result(requestId:string):Promise<boolean>;
}

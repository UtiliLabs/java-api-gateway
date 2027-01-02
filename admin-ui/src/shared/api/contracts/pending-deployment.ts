import type {ListQuery} from '../list-query';
import type {Row} from '../ui-port';

/** 설정별로 권한을 다시 검사한 승인 묶음이다. 비밀과 문서 본문은 받지 않는다. */
export interface PendingGroup {
  id:string;
  digest:string;
  system:boolean;
  skipped:boolean;
  approved:string;
  reason:string;
  failure?:string;
  executable:boolean;
  entries:readonly {object:string;menu:string;code:string;name:string;version?:string;revision:number;live?:number}[];
}

/** 항목 선택, 검색 결과 전체, 메뉴 단위, 시스템 전체를 구분한다. */
export interface PendingScope {
  selected?:readonly Pick<PendingGroup,'id'|'digest'>[];
  menu?:string;
  filters?:Record<string,string[]>;
  all:boolean;
  cancel:boolean;
}

/** 실행 때 확인한 인스턴스와 승인 근거를 서버가 잠금 안에서 다시 비교한다. */
export interface DeploymentPreview {
  rows:readonly PendingGroup[];
  affected:number;
  availability?:{minimum:number;ready:number;total:number};
  rollingBlockers:readonly string[];
  evidence:{
    generation:number;
    cancel:boolean;
    targets:readonly {name:string;boot:string}[];
    renewal?:{canApprove:boolean;policyChanged:boolean;changes:readonly {kind:string;code:string;before?:number;after?:number}[]};
  };
}

/** 적용 계획 조회와 실제 접수를 분리하고 응답이 끊긴 변경은 결과만 조회한다. */
export interface PendingDeploymentPort {
  item(menu:string,kind:string,code:string,revision:number):Promise<readonly PendingGroup[]>;
  menus():Promise<readonly string[]>;
  group(row:Row):PendingGroup|undefined;
  filters(query:ListQuery):Record<string,string[]>;
  preview(scope:PendingScope):Promise<DeploymentPreview>;
  execute(scope:PendingScope,plan:DeploymentPreview,reason:string,requestId:string,mode:'ALL'|'ROLLING',schedule?:DeploymentSchedule,minimum?:number):
    Promise<{deployment?:string;approval?:string;cancelled:boolean}|undefined>;
  result(requestId:string):Promise<boolean>;
}

/** 현지 시각과 관리자가 선택한 공통 시간대 코드를 함께 전송한다. */
export interface DeploymentSchedule {local:string;zone:string}

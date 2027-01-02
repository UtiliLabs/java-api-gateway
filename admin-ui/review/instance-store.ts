import {formatTimestamp} from '../src/shared/ui/timestamp-display';
import type {InstanceSettingsPort,InstanceStatus} from '../src/shared/api/contracts/instance-settings';

/** 검토 화면 전용이다. 철거 서버 예시는 실행 중인 통신·통계 표본에 넣지 않는다. */
export function instanceStore(rows:()=>string[][],session:()=>void,has:(key:string)=>boolean,stamp:()=>string) {
  const offline=['JAG-OLD','10.10.10.14','장애','24','미확인','INFO','겸용','개발','차단'];
  let managed=true;
  const checked=(name:string)=>{
    session();
    const r=[...rows(),offline].find(n=>n[0]===name);
    if (!r || !has('instances:view')) throw Error('조회 권한 또는 대상을 확인하세요.');
    return r;
  };
  const api:InstanceSettingsPort={
    async read(name):Promise<InstanceStatus> {
      const r=checked(name);
      const admin=r[6]==='관리 전용',combined=r[6]==='겸용';
      const generation=admin?undefined:Number(r[3]);
      const target=Number(rows()[0][3]);
      return {
        row:{name,address:r[1],managed:r!==offline || managed,state:r===offline?'FAULT':'NORMAL',
          match:admin?'NONE':r===offline?'UNKNOWN':generation===target?'MATCH':'MISMATCH',
          role:admin?'ADMIN':combined?'COMBINED':'GATEWAY',environment:'DEV',generation,target,operating:target,
          software:'검토용',servicePort:admin?undefined:8443,managementPort:admin||combined?9443:undefined,
          heartbeat:r===offline?undefined:stamp()},
        evidence:{generation:target,boot:'검토용 '+name,digest:'검토용 '+target},
        allowed:has('instances:operate'),blocked:r===offline?'연결을 복구하고 기동 상태를 다시 확인하세요.':undefined,
        membershipBlock:r!==offline?'연결이 살아 있는 서버는 관리 대상에서 제외할 수 없습니다.':undefined
      };
    },
    async membership(detail,retired,reason) {
      const r=checked(detail.row.name);
      if (!has('instances:operate') || r!==offline || managed!==detail.row.managed || (managed && !retired) || !reason.trim())
        throw Error('철거 확인과 권한을 확인하세요.');
      managed=!managed;
    },
    async reload(detail,reason) {
      const r=checked(detail.row.name);
      if (!has('instances:operate') || r===offline || r[6]==='관리 전용' || !reason.trim() || r[3]!==String(detail.row.generation))
        throw Error('재적재 대상과 권한을 확인하세요.');
      r[3]=rows()[0][3];
      r[4]='일치';
      return '검토용 '+r[0];
    },
    async result() {return false;}
  };
  return {api,reset:()=>{managed=true;},list:()=>[...rows(),offline].map(r=>[
    ...r,r[6]==='관리 전용'?'해당 없음':rows()[0][3],r===offline?'미확인':formatTimestamp(stamp()),
    r===offline && !managed?'미사용':'사용'
  ])};
}

import {screens} from '../src/app/router/catalog';
import {formatTimestamp} from '../src/shared/ui/timestamp-display';
import type {InstanceSettingsPort,InstanceStatus} from '../src/shared/api/contracts/instance-settings';

/** 검토 화면 전용이다. 철거 서버 예시는 실행 중인 통신·통계 표본에 넣지 않는다. */
export function instanceStore(rows:()=>string[][],operating:()=>number,session:()=>void,has:(key:string)=>boolean,stamp:()=>string,
                              application:(name:string)=>InstanceStatus['application']) {
  const offline=['JAG-OLD','10.10.10.14','장애','24','미확인','INFO','겸용','개발','차단'];
  let managed=true;
  const settings=new Map<string,InstanceStatus['gid']>();
  const owners=new Map<string,string>();
  function gid(name:string) {
    for (const [index,row] of [...rows(),offline].entries()) {
      if (settings.has(row[0])) continue;
      const code='JAG'+String(index+1).padStart(7,'0');
      settings.set(row[0],{transactionCode:row[0].length===6?row[0]:'000001',code,
        format:'{yyyyMMddHHmmssSSS}{CODE}{SEQ:5}',revision:1,applied:row!==offline});
      owners.set(code,row[0]);
    }
    return settings.get(name)!;
  }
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
      const target=operating();
      return {
        row:{name,address:r[1],managed:r!==offline || managed,state:r[2]==='장애'?'FAULT':r[2]==='점검'?'MAINTENANCE':!admin && generation!==target?'SYNC_WAIT':'NORMAL',
          match:admin?'NONE':r===offline?'UNKNOWN':generation===target?'MATCH':'MISMATCH',
          role:admin?'ADMIN':combined?'COMBINED':'GATEWAY',environment:'DEV',generation,target,operating:target,
          software:'검토용',servicePort:admin?undefined:8443,managementPort:admin||combined?9443:undefined,
          heartbeat:r===offline?undefined:stamp()},
        gid:gid(name),
        evidence:{generation:target,boot:'1',digest:'검토용 '+target},
        application:has('deployment-history:view')?application(name):undefined,
        domains:!admin && r!==offline && generation===target && has('instances:resync')
          ? screens.filter(s=>has(s.id+':view') && has(s.id+':sync')).map(s=>({menu:s.id,name:s.title})) : [],
        allowed:has('instances:operate'),resyncAllowed:has('instances:resync'),blocked:r===offline?'연결을 복구하고 기동 상태를 다시 확인하세요.':undefined,
        membershipBlock:r!==offline?'연결이 살아 있는 서버는 관리 대상에서 제외할 수 없습니다.':undefined
      };
    },
    async configureGid(detail,code,format,reason) {
      const name=detail.row.name;
      const row=checked(name);
      const prior=gid(name);
      if (!has('instances:operate') || !reason.trim() || prior.revision!==detail.gid.revision ||
          row[6]==='관리 전용' || row===offline && !managed) throw Error('변경 권한과 현재 상태를 확인하세요.');
      if (owners.has(code) && owners.get(code)!==name) throw Error('다른 인스턴스가 사용한 발급 코드입니다.');
      owners.set(code,name);
      settings.set(name,{...prior,code,format,revision:prior.revision+1});
    },
    async membership(detail,retired,reason) {
      const r=checked(detail.row.name);
      if (!has('instances:operate') || r!==offline || managed!==detail.row.managed || (managed && !retired) || !reason.trim())
        throw Error('철거 확인과 권한을 확인하세요.');
      managed=!managed;
    },
    async reload(detail,reason,_id,menu) {
      if (menu && (!detail.domains.some(d=>d.menu===menu) || !has(menu+':sync') || !has(menu+':view'))) throw Error('기능별 권한을 확인하세요.');
      const r=checked(detail.row.name);
      if (!has('instances:resync') || r===offline || r[6]==='관리 전용' || !reason.trim() || r[3]!==String(detail.row.generation) || operating()!==detail.row.target)
        throw Error('재적재 대상과 권한을 확인하세요.');
      r[3]=String(operating());
      r[4]='일치';
      return '검토용 '+r[0];
    },
    async result() {return false;}
  };
  // 표의 첫 서버도 실패할 수 있다. 적용 이력에서 운영 세대를 읽고 실제 관측값을 그대로 비교한다.
  const list=()=>{
    const target=String(operating());
    return [...rows(),offline].map(r=>{
      const row=[...r],admin=r[6]==='관리 전용';
      if (!admin && r!==offline) {
        row[4]=r[3]===target?'일치':'불일치';
        if (row[2]==='정상' && row[4]==='불일치') row[2]='적용 대기';
      }
      return [...row,admin?'해당 없음':target,r===offline?'미확인':formatTimestamp(stamp()),
        r===offline && !managed?'미사용':'사용'];
    });
  };
  return {api,reset:()=>{managed=true;settings.clear();owners.clear();},list};
}

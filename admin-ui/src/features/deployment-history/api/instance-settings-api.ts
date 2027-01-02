import type {InstanceRow,InstanceSettingsPort} from '../../../shared/api/contracts/instance-settings';
import type {ListSource} from '../../../shared/api/http/list-http';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

/** 인스턴스 관리의 현재 상태와 적용 시각을 표시한다. 실제로 보고받지 않은 운영 속성은 추정하지 않는다. */
export const instanceList:ListSource<InstanceRow>={
  path:'instances',identity:'name',
  fields:{
    '관리 대상':{key:'managed',code:'USE_YN'},'인스턴스 ID':{key:'name'},'서버 주소':{key:'address'},'운영 상태':{key:'state',code:'NODE_STATE'},
    '설정 버전':{key:'generation'},'설정 일치':{key:'match',code:'NODE_MATCH'},'실행 역할':{key:'role',code:'NODE_ROLE'},
    '운영 모드':{key:'environment',code:'ENV'},'목표 버전':{key:'target',searchable:false},'상태 보고일시':{key:'heartbeat'}
  },
  item:r=>({row:[r.name,r.address??'미확인',codeName('NODE_STATE',r.state),r.role==='ADMIN'?'해당 없음':String(r.generation??'미확인'),
    codeName('NODE_MATCH',r.match),'미확인',codeName('NODE_ROLE',r.role),codeName('ENV',r.environment),
    r.role==='ADMIN'?'해당 없음':r.environment==='PROD'?'차단':'미확인',
    r.role==='ADMIN'?'해당 없음':String(r.target),r.heartbeat?formatTimestamp(r.heartbeat):'미확인',codeName('USE_YN',r.managed?'Y':'N')]})
};

/** 기동과 세대를 상세 응답에서 가져온다. 요청 유실은 원래 요청의 처리 여부만 조회한다. */
export function instanceSettingsApi(http:AdminHttp):InstanceSettingsPort {
  return {
    read:name=>http.get(route`instances/${name}`),
    async reload(detail,reason,requestId,menu) {
      const receipt=await http.send<{deployment:string}>('POST',route`instances/${detail.row.name}/resync`,
        {expected:detail.evidence,reason,menu},{requestId});
      return receipt?.deployment;
    },
    async configureGid(detail,code,format,reason,requestId) {
      await http.send('POST',route`instances/${detail.row.name}/gid`,
        {code,format,revision:detail.gid.revision,reason},{requestId});
    },
    async membership(detail,retired,reason,requestId) {
      await http.send('POST',route`instances/${detail.row.name}/membership`,
        {boot:detail.evidence.boot,heartbeat:detail.row.heartbeat,managed:!detail.row.managed,retired,reason},{requestId});
    },
    async result(requestId) {
      return (await http.get<{done:boolean}>(route`changes/${requestId}`)).done;
    }
  };
}

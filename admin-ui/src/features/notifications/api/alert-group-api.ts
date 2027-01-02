import type {AlertGroupPort,GroupDetail,GroupInput,Member} from '../../../shared/api/contracts/alert-group';
import type {ValueEvidence} from '../../../shared/api/contracts/value-item';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {commands} from '../../configuration-management/api/value-item-api';

interface Row {objectId:string;code:string;name:string;owner:string;members:number;channels:string[];enabled:string;state:string}
type View=Omit<GroupDetail,'document'|'code'|'revision'|'create'>&{item:GroupInput['document']&{code:string;revision:number};recipients:Member[]};
interface Preview {evidence:ValueEvidence;proofs:Record<string,string>}
interface Receipt {approval?:string;pendingApproval:boolean;deployment?:string;saved:unknown[]}
const path='alert-groups';

/** 수신자 수와 전달 방식만 보고서에 포함한다. 주소와 계정 상세는 내보내지 않는다. */
export const alertGroupList:ListSource<Row>={
  path,identity:'groupCode',fields:{
    '그룹 ID':{key:'code'},'그룹 이름':{key:'name'},'담당 부서':{key:'owner'},'수신자':{key:'members'},
    '전달 채널':{key:'channels',code:'ALERT_CHANNEL'},'사용 여부':{key:'enabled',code:'USE_YN'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:Object.assign([r.code,r.name,r.owner,r.members+'명',r.channels.map(c=>codeName('ALERT_CHANNEL',c)).join(' · '),
    codeName('USE_YN',r.enabled),codeName('APPLY_STATE',r.state)],{objectId:r.objectId})})
};

function request({code,revision,document}:GroupInput,validate:boolean) {
  return {code,revision,...document,members:document.members.map(m=>m.id),
    channels:document.channels.map(({replacement,...fields})=>validate?{...fields,replacement}:fields)};
}

/** 검증 자료를 특정 화면의 확인 객체에만 묶는다. 저장·결과 조회에는 보호 입력 원문을 보내지 않는다. */
export function alertGroupApi(http:AdminHttp):AlertGroupPort {
  const checked=new WeakMap<ValueEvidence,Preview>();
  return {
    async read(code) {
      const {item,recipients,...permissions}=await http.get<View>(route`alert-groups/${code}`);
      const {revision,code:id,...fields}=item;
      return {...permissions,code:id,revision,create:false,document:{...fields,members:recipients}};
    },
    members:keyword=>http.get(path+'/options/members',new URLSearchParams({keyword})),
    async check(input) {
      const preview=await http.send<Preview>('POST',path+'/validate',request(input,true),{recorded:false});
      if(!preview?.evidence.checks.length)throw Error('검증 결과를 확인하세요.');
      const checks=preview.evidence.checks;
      const evidence={generation:preview.evidence.generation,checks:[{digest:checks[0].digest,
        decisionRequired:checks.some(row=>row.decisionRequired),
        instantAllowed:checks.every(row=>!(row as {changed?:boolean}).changed||row.instantAllowed)}]};
      checked.set(evidence,preview);
      return evidence;
    },
    async save(input,evidence,reason,immediate,requestId) {
      const preview=checked.get(evidence);
      if(!preview)throw Error('수신 그룹을 다시 검증하세요.');
      const result=await http.send<Receipt>('POST',path,{item:request(input,false),preview,reason,immediate},{revision:input.revision,requestId});
      if(!result?.saved?.length)throw Error('수신 그룹 저장 결과를 확인하세요.');
      checked.delete(evidence);
      return {message:result.pendingApproval?'승인을 신청했습니다. 신청 ID '+result.approval:
        result.deployment?'동기화를 요청했습니다. 적용 ID '+result.deployment:'저장했습니다. 설정 적용 대기를 확인하세요.'};
    },
    result:commands(http,path).result,
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`alert-groups/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if(!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

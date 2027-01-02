import type {AlertRulePort,TrialResult} from '../../../shared/api/contracts/alert-rule';
import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {commands} from '../../configuration-management/api/value-item-api';

interface Row {objectId:string;code:string;name:string;event:string;group:string;enabled:string;state:string}
const path='alert-rules';

/** 알림 수신 대상과 발송 규칙은 같은 메뉴에서 별도로 조회한다. */
export const alertRuleList:ListSource<Row>={
  path,identity:'ruleCode',fields:{
    '규칙 ID':{key:'code'},'규칙 이름':{key:'name'},'이벤트':{key:'event',code:'ALERT_EVENT'},
    '수신 그룹':{key:'group'},'사용 여부':{key:'enabled',code:'USE_YN'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:Object.assign([r.code,r.name,codeName('ALERT_EVENT',r.event),r.group,
    codeName('USE_YN',r.enabled),codeName('APPLY_STATE',r.state)],{objectId:r.objectId})})
};

/** 조건 시험 요청에서 발송 목적지와 채널 인증정보를 입력받지 않는다. */
export function alertRuleApi(http:AdminHttp):AlertRulePort {
  const change=commands(http,path);
  return {
    read:code=>http.get(route`alert-rules/${code}`),
    options:(source,keyword)=>http.get(path+'/options/references',new URLSearchParams({source,keyword})),
    events:()=>http.get(path+'/options/events'),
    async sample(input,editing,sample,previous) {
      const item=editing?{...input,evidence:await change.check(input)}:{code:input.code,revision:input.revision};
      const data=await http.send<TrialResult>('POST',path+'/sample',{item,sample,previous},{recorded:false});
      if (!data?.digest || !data.result?.action) throw Error('조건 시험 결과를 확인하세요.');
      return data;
    },
    ...change,
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`alert-rules/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}

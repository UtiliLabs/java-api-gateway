import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';

interface LogRow {
  objectId:string;code:string;scope:string;target:string;state:string;revision:number;
  mode?:string;days?:number;history?:number;cleanup?:string;level?:string;effective?:string;source?:string;
}

/** DB 공통은 최소 이력과 상세 보존을 구별한다. 예외는 같은 운영 세대의 공통 상한을 따른다. */
export const databaseLogList:ListSource<LogRow>={
  path:'log-policies',identity:'policyCode',fields:{
    '정책 ID':{key:'code'},'범위':{key:'scope',code:'LOG_SCOPE'},'상세 로그 저장':{key:'mode',code:'LOG_STORE'},
    '보존':{key:'days',searchable:false},'정리 시간':{key:'cleanup'},'적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:Object.assign([r.code,codeName('LOG_SCOPE',r.scope),codeName('LOG_STORE',r.mode??''),
    (r.scope==='ENV'?'이력 '+(r.history==null?'무기한':r.history+'일')+' · ':'')+'상세 '+r.days+'일',
    r.cleanup??'—',codeName('APPLY_STATE',r.state)],{objectId:r.objectId})})
};

/** 노드별로 다를 수 있는 상속 수준을 환경 기본값으로 단정하지 않는다. */
export const fileLogList:ListSource<LogRow>={
  path:'file-log-policies',identity:'policyCode',fields:{
    '대상 ID':{key:'targetId'},'대상 구분':{key:'scope',code:'LOG_TARGET_KIND'},'설정 레벨':{key:'level'},
    '적용 레벨':{key:'effective',code:'LOG_LEVEL'},'출처':{key:'source',code:'LOG_SOURCE'},
    '적용 상태':{key:'state',code:'APPLY_STATE'}
  },
  item:r=>({row:Object.assign([r.target,codeName('LOG_TARGET_KIND',r.scope),
    r.level==='INHERIT'?'상속':r.level??'—',r.effective??'—',r.source?codeName('LOG_SOURCE',r.source):'—',
    codeName('APPLY_STATE',r.state)],{objectId:r.objectId,logCode:r.code})})
};

import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import {DbLogError,type DbLogPort,type LogDecision} from '../../../shared/api/contracts/db-policy';
import type {DbExceptionPort,ExceptionSnapshot,ExceptionCommand,ExceptionValues} from '../../../shared/api/contracts/db-exception';
import {commands} from '../../configuration-management/api/value-item-api';
import {logCall} from './db-policy-api';

type Overrides=Omit<ExceptionValues,'id'|'kind'|'targetId'>;
interface Detail {
  revision:number;sync:boolean;edit:boolean;create:boolean;
  document:{scope:ExceptionValues['kind'];target:string;enabled:boolean;override:Overrides};
}
const endpoint='log-policies';

/** 예외 목록 전체를 내려받지 않고 선택한 한 건과 공통 기준만 조회한다. */
export function databaseExceptionApi(http:AdminHttp,policy:DbLogPort):DbExceptionPort {
  const api=commands(http,endpoint);
  const detail=(code:string)=>http.get<Detail>(route`log-policies/${code}`);
  const read=async(id?:string|null):Promise<ExceptionSnapshot>=>{
    const [common,row]=await Promise.all([policy.read(),id?detail(id):null]);
    const create=row?.create??common.permissions.includes('proc.create');
    const permissions=[...(create?['proc.create']:[]),...(row?.edit?['proc.edit']:[]),...(create||row?.edit?['proc.validate']:[])];
    const snapshot:ExceptionSnapshot={sync:row?.sync,common,permissions,revision:row?.revision??0,targets:[],records:[]};
    if (!row || !id) return snapshot;
    const {scope:kind,target:targetId,override:v}=row.document;
    const values:ExceptionValues={id,kind,targetId,requestMode:v.requestMode??'INHERIT',responseMode:v.responseMode??'INHERIT',
      requestCapture:v.requestCapture??'INHERIT',responseCapture:v.responseCapture??'INHERIT',
      retentionDays:v.retentionDays??null,maxBytes:v.maxBytes??null};
    return {...snapshot,records:[{values,revision:row.revision}],targets:[{kind,id:targetId,label:targetId}]};
  };
  const input=async(command:ExceptionCommand)=>{
    const {id,kind:scope,targetId:target,...values}=command.values;
    const [common,old]=await Promise.all([policy.read(),command.previousId?detail(command.previousId):null]);
    if (common.revision!==command.commonRevision || old && (old.revision!==command.revision || id!==command.previousId))
      throw new DbLogError(409,'공통 또는 예외 설정이 변경되었습니다. 다시 조회하세요.');
    const override=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,value==='INHERIT'?null:value]));
    return {code:id,revision:old?.revision,document:{kind:'DB',scope,target,enabled:old?.document.enabled??true,override}};
  };
  const prepare=(command:ExceptionCommand):Promise<LogDecision>=>logCall(async()=>{
    const evidence=await api.check(await input(command));
    return {evidence,reason:'',immediate:false};
  });
  return {
    read:id=>logCall(()=>read(id)),prepare,
    search:(scope,keyword)=>http.get(endpoint+'/targets/search',new URLSearchParams({scope,keyword})),
    async validate(command) {await prepare(command);},
    save:command=>logCall(async()=>{
      const decision=command.decision;
      if (!decision) throw new DbLogError(422,'저장 조건을 다시 확인하세요.');
      await api.save(await input(command),decision.evidence,decision.reason.trim(),decision.immediate,crypto.randomUUID());
      return read(command.values.id);
    })
  };
}

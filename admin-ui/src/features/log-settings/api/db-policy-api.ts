import {ApiFailure,type AdminHttp} from '../../../shared/api/http/admin-http';
import {DbLogError,type DbLogPort,type DbLogCommand,type DbLogValues,type DbLogSnapshot,
  type RetentionImpact,type LogDecision} from '../../../shared/api/contracts/db-policy';
import {commands} from '../../configuration-management/api/value-item-api';

const endpoint='log-policies';
const id='LOG-DEFAULT';
type Direction=Pick<DbLogValues,'requestMode'|'responseMode'|'requestCapture'|'responseCapture'>;
type Defaults=Omit<DbLogValues,keyof Direction>&{requiredMode:'PLAIN'|'ENCRYPTED';timezone:string};
interface Common {capture:Direction;database:Defaults}
interface Detail {
  revision:number;sync:boolean;document:Common;active:Common;edit:boolean;create:boolean;keyReady:boolean;
}

function values(doc:Common):DbLogValues {
  const {requiredMode:_,timezone:__,...settings}=doc.database;
  return {...settings,...doc.capture};
}

/** 서버 응답이 불명확한 저장은 다시 보내지 않고 기존 복구 화면으로 전달한다. */
export async function logCall<T>(request:()=>Promise<T>):Promise<T> {
  try {return await request();}
  catch (error) {
    if (!(error instanceof ApiFailure)) throw error;
    const status=error.status;
    throw new DbLogError(status===403||status===409||status===422?status:503,error.message);
  }
}

/** 기존 상세 화면의 입력을 공통 설정 버전과 승인·동기화 경계에 연결한다. */
export function databasePolicyApi(http:AdminHttp):DbLogPort {
  const api=commands(http,endpoint);
  const detail=()=>http.get<Detail>(endpoint+'/'+id);
  const read=async ():Promise<DbLogSnapshot>=>{
    const row=await detail();
    const active=values(row.active),latest=values(row.document);
    return {id,sync:row.sync,revision:row.revision,active,candidate:JSON.stringify(latest)===JSON.stringify(active)?null:latest,
      permissions:[...(row.edit?['proc.edit','proc.validate']:[]),...(row.create?['proc.create']:[])],
      limits:{maxRetentionDays:365,maxHistoryRetentionDays:3650,maxCaptureBytes:1048576,keyReady:row.keyReady}};
  };
  const input=async (command:DbLogCommand)=>{
    const row=await detail();
    if (row.revision!==command.revision) throw new DbLogError(409,'공통 정책이 변경됐습니다. 다시 조회하세요.');
    const {requestMode,responseMode,requestCapture,responseCapture,...settings}=command.values;
    const requiredMode=settings.mode==='OFF'?row.active.database.requiredMode:settings.mode;
    return {code:id,revision:row.revision,previewDigest:command.previewDigest,document:{
      kind:'DB',scope:'ENV',enabled:true,capture:{requestMode,responseMode,requestCapture,responseCapture},
      database:{...settings,requiredMode,timezone:row.active.database.timezone}}};
  };
  const prepare=(command:DbLogCommand):Promise<LogDecision>=>logCall(async()=>{
    const evidence=await api.check(await input(command));
    return {evidence,reason:'',immediate:false};
  });
  return {
    read:()=>logCall(read),prepare,
    async validate(command) {await prepare(command);},
    previewRetention:command=>logCall(async()=>{
      const impact=await http.send<RetentionImpact>('POST',endpoint+'/retention-preview',await input(command),{recorded:false});
      if (!impact?.digest) throw new DbLogError(503,'정리 대상 확인에 실패했습니다.');
      return impact;
    }),
    save:command=>logCall(async()=>{
      const decision=command.decision;
      if (!decision) throw new DbLogError(422,'저장 조건을 다시 확인하세요.');
      const result=await api.save(await input(command),decision.evidence,decision.reason.trim(),decision.immediate,crypto.randomUUID());
      return {...await read(),result:result.message};
    })
  };
}

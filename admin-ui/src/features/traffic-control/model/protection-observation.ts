/** 읽기 전용 projection. 실행 중 통제 상태의 소유권은 UI도 읽기 API도 갖지 않는다. */
export type ProtectionState='NORMAL'|'WARN'|'LIMIT'|'OPEN'|'RECOVERING'|'UNKNOWN';
export type ProtectionScope='CLIENT'|'SRC'|'API'|'ENDPOINT'|'TGT'|'GROUP'|'CONSUMER'|'AUX'|'NODE';
export interface ProtectionObservation {
 readonly id:string;readonly scope:ProtectionScope;readonly target:string;readonly state:ProtectionState;
 readonly reason:string;readonly effectiveThreshold:string;readonly resource:string;readonly policyOrigin:string;
 readonly since:string|null;readonly observedAt:string|null;readonly nextProbe:string|null;
 readonly affectedApis:readonly string[];readonly affectedCount:number|null;readonly manual:boolean;readonly security:boolean;
 readonly history:readonly {readonly at:string;readonly description:string}[];readonly fresh:boolean;
}
export interface ProtectionSnapshot {readonly environment:string;readonly observedAt:string;readonly records:readonly ProtectionObservation[];readonly partial:boolean;}
export const protectionLabels:Record<ProtectionScope,string>={CLIENT:'Client',SRC:'SRC Adapter',API:'API',ENDPOINT:'TGT Endpoint',TGT:'TGT Adapter',GROUP:'공유 용량 그룹',CONSUMER:'메시징 소비 경로',AUX:'관리·보조 작업',NODE:'JAG 노드'};
/** 신뢰하지 않는 읽기 projection: 모호한 식별자, 잘못된 열거값, 환경 불일치, malformed 값을 거절한다.
 * fresh 여부는 서버 관측 시점의 값이며 브라우저가 현재 실행 권위를 주장하는 것이 아니다. */
export function validProtectionSnapshot(value:unknown,environment:string):value is ProtectionSnapshot {
 const isRecord=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const time=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&Number.isFinite(Date.parse(x));
 const nullableTime=(x:unknown)=>x===null||time(x);
 // UI 응답 방어 전용. 직렬화 이전의 페이지/바이트 상한은 서버가 강제해야 한다.
 const str=(x:unknown):x is string=>typeof x==='string'&&x.length<=2048;
 if(!isRecord(value)||value.environment!==environment||!time(value.observedAt)||typeof value.partial!=='boolean'||!Array.isArray(value.records)||value.records.length>200)return false;
 const at=Date.parse(value.observedAt),ids=new Set<string>();
 for(const r of value.records){
  if(!isRecord(r)||!str(r.id)||!r.id.trim()||ids.has(r.id)||!str(r.scope)||!Object.prototype.hasOwnProperty.call(protectionLabels,r.scope)||!str(r.state)||!['NORMAL','WARN','LIMIT','OPEN','RECOVERING','UNKNOWN'].includes(r.state)||![r.target,r.reason,r.effectiveThreshold,r.resource,r.policyOrigin].every(str)||typeof r.fresh!=='boolean'||typeof r.manual!=='boolean'||typeof r.security!=='boolean'||![r.since,r.observedAt,r.nextProbe].every(nullableTime)||!Array.isArray(r.affectedApis)||r.affectedApis.length>50||!r.affectedApis.every(str)||new Set(r.affectedApis).size!==r.affectedApis.length||!(r.affectedCount===null||(typeof r.affectedCount==='number'&&Number.isSafeInteger(r.affectedCount)&&r.affectedCount>=r.affectedApis.length))||!Array.isArray(r.history)||r.history.length>50)return false;
  if(r.fresh&&(r.state==='UNKNOWN'||!time(r.observedAt)||Date.parse(r.observedAt)>at))return false;
  if(r.state==='UNKNOWN'&&r.fresh)return false;
  if(time(r.since)&&time(r.observedAt)&&Date.parse(r.since)>Date.parse(r.observedAt))return false;
  if(!r.history.every(h=>isRecord(h)&&time(h.at)&&Date.parse(h.at)<=at&&str(h.description)))return false;
  ids.add(r.id);
 }
 return true;
}

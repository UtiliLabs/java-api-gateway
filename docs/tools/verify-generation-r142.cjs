// Stage A: deterministic review model only. No product/DB/network calls.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'../..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}}).outputText,f);
const {applyItems,createItems,normalNodes,key,releaseRoutes,ack,referrers}=require('../../admin-ui/review/design-model.ts');
const {fixtures}=require('../../admin-ui/review/fixtures.ts');
const {defaultMessaging,validateRoute}=require('../../admin-ui/review/messaging-model.ts');
const {fields,exampleRows,validateRows}=require('../../admin-ui/review/excel-messaging.ts');
const nodes=normalNodes(),checks=[];
function ck(name,fn){fn();checks.push(name)}
const item=(route,id,patch={})=>({route,id,name:id,enabled:true,rev:25,refs:0,hold:0,protected:false,retired:false,acks:Object.fromEntries(nodes.map(n=>[n.id,ack(n,25)])),...patch});
const candidate=(p={})=>({target:true,stage:'승인 완료',...p});
const adapter=(id,protocol,destination)=>({id,name:id,protocol,messaging:{...defaultMessaging(),destination,group:'qa-group',certificateRef:'QA-CA'},endpoint:'test.invalid:9093',inherit:true,limit:'80',policy:'RATE',level:'상속',mode:'수정'});
const api=(patch={})=>({id:'API',name:'API',sourceId:'SRC',targetId:'TGT',method:'',sourcePath:'orders.in',targetPath:'/ok',principalRef:'AUTH',description:'test',matchKind:'NONE',mode:'수정',transferType:'GENERAL',processingMode:'SYNC',...patch});
const base=()=>Object.fromEntries([item('adapters','SRC',{adapter:adapter('SRC','KAFKA','orders.in,orders.extra')}),item('adapters-tgt','TGT',{adapter:adapter('TGT','HTTP','')}),item('traffic-control','RATE'),item('communication-policies','ASYNC-DEFAULT'),item('apis','API',{api:api()})].map(i=>[key(i.route,i.id),i]));
const A='apis|API',S='adapters|SRC',T='adapters-tgt|TGT',P='traffic-control|RATE';
function reject(name,make,ids,re){ck(name,()=>{const o=make(),before=JSON.stringify(o);assert.throws(()=>applyItems(o,ids,nodes),re);assert.equal(JSON.stringify(o),before);});}
const original=createItems(nodes);for(const r of releaseRoutes)ck('표본 전체 ID 보존 '+r,()=>assert.deepEqual(Object.values(original).filter(i=>i.route===r).map(i=>i.id),fixtures[r].map(x=>x[0])));
reject('빈 batch 거절',base,[],/누락/);reject('중복 대상 거절',()=>{const o=base();o[A].candidate=candidate();return o;},[A,A],/중복/);
reject('미승인 후보 섞인 경우 전건 무변경',()=>{const o=base();o[A].candidate=candidate();o[S].candidate=candidate({stage:'저장'});return o;},[A,S],/미승인/);
reject('활성 API 원천 Topic 제거',()=>{const o=base();o[S].candidate=candidate({adapter:adapter('SRC','KAFKA','orders.extra')});return o;},[S],/원천 Topic/);
reject('활성 API 원천 Topic 제거와 신규 참조 동시 적용',()=>{const o=base();o[S].candidate=candidate({adapter:adapter('SRC','KAFKA','orders.extra')});o[A].candidate=candidate({api:api()});return o;},[A,S],/원천 Topic/);
ck('API와 Topic 변경 일괄 적용의 최종 유효 상태',()=>{const o=base();o[S].candidate=candidate({adapter:adapter('SRC','KAFKA','orders.extra')});o[A].candidate=candidate({api:api({sourcePath:'orders.extra'})});const before=JSON.stringify(o),next=applyItems(o,[S,A],nodes);assert.equal(next[A].api.sourcePath,'orders.extra');assert.equal(next[S].adapter.messaging.destination,'orders.extra');assert.equal(next[A].rev,26);assert.equal(JSON.stringify(o),before);assert.deepEqual(next,applyItems(o,[A,S],nodes));});
reject('동시 적용 후보의 중복 원천 경로',()=>{const o=base();o[A].candidate=candidate({api:api()});o['apis|OTHER']=item('apis','OTHER',{enabled:false,rev:0,candidate:candidate({api:api({id:'OTHER'})})});return o;},[A,'apis|OTHER'],/경로 충돌/);
reject('동시 신규 Adapter 참조와 정책 비활성',()=>{const o=base();delete o[S];delete o[T];delete o[A];o[S]=item('adapters','SRC',{enabled:false,rev:0,candidate:candidate({adapter:adapter('SRC','KAFKA','orders.in')})});o[P].candidate=candidate({target:false});return o;},[S,P],/참조/);
reject('후보 비동기 정책 유형 오류',()=>{const o=base();o[S].adapter=adapter('SRC','HTTP','');o[A].candidate=candidate({api:api({method:'POST',sourcePath:'/in',processingMode:'ASYNC',asyncPolicyRef:'PROC-DEFAULT'})});o['communication-policies|PROC-DEFAULT']=item('communication-policies','PROC-DEFAULT');return o;},[A],/비동기 정책 유형/);
// API-007: known active and final reference graph; no actual digest/authority.
for(const [k,n] of [[S,'SRC'],[T,'TGT'],[P,'간접 업무 정책']])reject(n+' 단독 적용 시 영향 API 재승인 누락',()=>{const o=base();o[k].candidate=candidate({name:'v2'});return o;},[k],/영향 API 재승인.*API/);
reject('영향 API 미승인 후보 포함',()=>{const o=base();o[T].candidate=candidate({name:'TGT-v2'});o[A].candidate=candidate({stage:'승인 대기',api:api()});return o;},[T,A],/미승인/);
reject('영향 API 승인 후보가 있더라도 선택 누락',()=>{const o=base();o[T].candidate=candidate({name:'TGT-v2'});o[A].candidate=candidate({api:api()});return o;},[T],/영향 API 재승인/);
ck('간접 정책 및 영향 API 동시 적용 순서 독립',()=>{const o=base();o[P].candidate=candidate({name:'RATE-v2'});o[A].candidate=candidate({api:api()});const n=applyItems(o,[P,A],nodes);assert.deepEqual(n,applyItems(o,[A,P],nodes));assert.equal(n[P].rev,26);assert.equal(n[A].rev,26);});
ck('관련 없는 정책 변경은 기존 API 재승인 불필요',()=>{const o=base();o['traffic-control|OTHER']=item('traffic-control','OTHER',{candidate:candidate({name:'OTHER-v2'})});assert.equal(applyItems(o,['traffic-control|OTHER'],nodes)['traffic-control|OTHER'].rev,26);});
reject('직접 및 간접 경로의 중복 영향 API는 한 번만 안내',()=>{const o=base();o[P].candidate=candidate({name:'RATE-v2'});o[T].candidate=candidate({name:'TGT-v2'});return o;},[P,T],/필요: API$/);
reject('비동기 정책 직접 영향 API 재승인 누락',()=>{const o=base();o[S].adapter=adapter('SRC','HTTP','');o[A].api=api({method:'POST',sourcePath:'/in',processingMode:'ASYNC',asyncPolicyRef:'ASYNC-DEFAULT'});o['communication-policies|ASYNC-DEFAULT'].candidate=candidate({name:'ASYNC-v2'});return o;},['communication-policies|ASYNC-DEFAULT'],/영향 API 재승인.*API/);
const ps=['HTTP','KAFKA','RABBITMQ'];for(const source of ps)for(const target of ps)for(const transferType of ['GENERAL','UPLOAD','DOWNLOAD'])for(const processingMode of ['SYNC','ASYNC']){
 const d=api({sourcePath:source==='HTTP'?'/in':'orders.in',method:source==='HTTP'?'POST':'',targetPath:target==='HTTP'?'/out':'',transferType,processingMode,asyncPolicyRef:processingMode==='ASYNC'?'ASYNC-DEFAULT':''});
 const expected=(transferType==='GENERAL'||source==='HTTP'&&target==='HTTP'&&processingMode==='SYNC')&&(source==='HTTP'||processingMode==='SYNC');
 ck(`${source}/${target}/${transferType}/${processingMode}`,()=>assert.equal(validateRoute(d,source,target)===null,expected));
}
for(const edit of [false,true]){const s={route:'apis',source:'HTTP',target:'HTTP',edit};const rows=exampleRows(s);ck(`Excel ${edit} 일반 동기`,()=>assert.equal(validateRows(s,rows).length,0));for(const transferType of ['UPLOAD','DOWNLOAD']){ck(`Excel ${edit} ${transferType} 동기`,()=>assert.equal(validateRows(s,rows.map(r=>({...r,transferType}))).length,0));ck(`Excel ${edit} ${transferType} 비동기 전건 미저장 조건`,()=>assert.deepEqual([...new Set(validateRows(s,rows.map(r=>({...r,transferType,processingMode:'ASYNC',asyncPolicyRef:'ASYNC-DEFAULT'}))).map(e=>e.row))],[3,4]));}ck(`Excel ${edit} 비동기 정상`,()=>assert.equal(validateRows(s,rows.map(r=>({...r,processingMode:'ASYNC',asyncPolicyRef:'ASYNC-DEFAULT'}))).length,0));ck(`Excel ${edit} 비동기 정책 미선택`,()=>assert.ok(validateRows(s,rows.map(r=>({...r,processingMode:'ASYNC'}))).length));ck(`Excel ${edit} 동기 잔여 참조`,()=>assert.ok(validateRows(s,rows.map(r=>({...r,asyncPolicyRef:'ASYNC-DEFAULT'}))).length));}
const result={scope:'Stage A model: fixture IDs / batch projected reference integrity / conditional API fields. Product transaction, UI full workflow, file streaming and logging NOT_RUN',passed:checks.length,checks};fs.writeFileSync(path.join(root,'docs/artifacts/r142-generation-result.json'),JSON.stringify(result,null,2)+'\n');console.log(checks.length+' PASS');

// Stage A pure configuration / decision-table checks, not product execution.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}}).outputText,f);
const {newVirtual,newBody,validateVirtual,virtualBranch,previewVirtual,validateBody}=require('../../admin-ui/review/virtual-response-model.ts');
const {applyItems,createItems,normalNodes,key}=require('../../admin-ui/review/design-model.ts');
const checks=[];const ck=(name,fn)=>{fn();checks.push(name)};
const a={registered:'DEV',runtime:'DEV',trusted:true,groupAllowed:true,allNodesMatch:true,generationValid:true};const clients=['DEV-ORDER-CLIENT'];const v=()=>({...newVirtual(),enabled:true,clients:[...clients]});
const validate=(x,auth=a,source='HTTP',transfer='GENERAL',processing='SYNC',method='POST')=>validateVirtual(x,auth,source,transfer,processing,method,clients);
ck('기존 미설정 OFF 호환',()=>assert.equal(validate(undefined),null));ck('기본 OFF',()=>assert.equal(newVirtual().enabled,false));ck('DEV 허용',()=>assert.equal(validate(v()),null));ck('TEST 허용',()=>assert.equal(validate(v(),{...a,registered:'TEST',runtime:'TEST'}),null));
for(const [field,val] of [['registered',undefined],['runtime',undefined],['runtime','TEST'],['runtime','PROD'],['trusted',false],['groupAllowed',false],['allNodesMatch',false],['generationValid',false]])ck('권위 거절 '+field+' '+val,()=>assert.ok(validate(v(),{...a,[field]:val})));
ck('PROD 일치에도 금지',()=>assert.ok(validate(v(),{...a,registered:'PROD',runtime:'PROD'})));
for(const list of [[],['PROD-ORDER-CLIENT'],['DEV-ORDER-CLIENT','DEV-ORDER-CLIENT']])ck('Client 차단 '+JSON.stringify(list),()=>assert.ok(validate({...v(),clients:list})));
for(const [s,t,p] of [['KAFKA','GENERAL','SYNC'],['RABBITMQ','GENERAL','SYNC'],['HTTP','UPLOAD','SYNC'],['HTTP','DOWNLOAD','SYNC'],['HTTP','GENERAL','ASYNC']])ck('미확정 계약 차단 '+[s,t,p].join('/'),()=>assert.ok(validate(v(),a,s,t,p)));
for(const raw of [null,{enabled:'false'},{enabled:true,clients:[],rules:[]},{...v(),rules:[null]}])ck('손상 설정 거절 '+JSON.stringify(raw),()=>assert.ok(validate(raw)));
for(const h of ['X-JAG-Virtual-Response: true','x-jag-virtual-response: false','Authorization: x','Set-Cookie: x','Content-Length: 1','Cache-Control: public','Connection: close','X-Test: a\nX-test: b','X-Test: a\r',' X-Test: a','X-Test: a\x00'])ck('보호/잘못된 Header '+JSON.stringify(h),()=>assert.ok(validateBody({...newBody(),headers:h})));
for(const b of [{status:'100'},{status:'600'},{status:'204'},{status:'304'},{delayMs:'-1'},{delayMs:'30001'},{delayMs:'1.5'},{body:'{invalid'},{body:'x'.repeat(1048577),contentType:'text/plain'},{charset:'bogus'}])ck('응답 필드 거절 '+Object.keys(b)[0]+' '+String(Object.values(b)[0]).slice(0,20),()=>assert.ok(validateBody({...newBody(),...b})));
ck('204 빈 응답',()=>assert.equal(validateBody({...newBody(),status:'204',body:''}),null));ck('HEAD Body 금지',()=>assert.ok(validateBody(newBody(),'HEAD')));
ck('조건 최초 일치 및 기본 응답',()=>{const x=v();x.rules=[{item:'SYSTEM_CODE',equals:'SHOP',response:{...newBody(),body:'{"result":"SHOP"}'}},{item:'CHANNEL_CODE',equals:'WEB',response:{...newBody(),body:'{"result":"WEB"}'}}];assert.equal(validate(x),null);assert.equal(previewVirtual(x,{SYSTEM_CODE:'SHOP',CHANNEL_CODE:'WEB'}).body,'{"result":"SHOP"}');assert.equal(previewVirtual(x,{}).body,'{"result":"OK"}');});
ck('동적 요청값 안전 JSON',()=>{const x=v();x.defaultResponse.bindings=[{item:'SYSTEM_CODE',field:'result'}];assert.equal(validate(x),null);assert.equal(JSON.parse(previewVirtual(x,{SYSTEM_CODE:'a"\\b'}).body).result,'a"\\b');assert.throws(()=>previewVirtual(x,{}));assert.throws(()=>previewVirtual(x,{SYSTEM_CODE:{x:1}}));});
ck('prototype 필드 거절',()=>assert.ok(validateBody({...newBody(),body:'{"__proto__":"a"}',bindings:[{item:'SYSTEM_CODE',field:'__proto__'}]})));
ck('잘못된 boolean 권위 차단',()=>assert.ok(validate(v(),{...a,groupAllowed:'false'})));
ck('잘못된 grant boolean 차단',()=>assert.equal(virtualBranch(true,a,true,true,'false',true),'DENY'));
ck('미리보기 강제 표식 및 no-store',()=>{const r=previewVirtual(v(),{});assert.ok(r.headers.includes('X-JAG-Virtual-Response: true'));assert.ok(r.headers.includes('Cache-Control: no-store'));});
ck('모의 timeout 결과 구별',()=>{const x=v();x.defaultResponse.timeout=true;assert.equal(previewVirtual(x,{}).status,'모의 Timeout');});
// Exhaustive decision matrix: no failed enabled branch may return REAL.
for(const mode of ['DEV','TEST','PROD',undefined])for(const trust of [true,false])for(const group of [true,false])for(const nodes of [true,false])for(const generation of [true,false])for(const authenticated of [true,false])for(const apiGranted of [true,false])for(const virtualGranted of [true,false])for(const envMatch of [true,false])for(const enabled of [true,false,undefined]){
 const x={registered:mode,runtime:mode,trusted:trust,groupAllowed:group,allNodesMatch:nodes,generationValid:generation};const expected=!authenticated||!apiGranted||enabled===undefined?'DENY':!enabled?'REAL':(mode==='DEV'||mode==='TEST')&&trust&&group&&nodes&&generation&&virtualGranted&&envMatch?'VIRTUAL':'DENY';
 ck('분기 '+JSON.stringify([mode,trust,group,nodes,generation,authenticated,apiGranted,virtualGranted,envMatch,enabled]),()=>assert.equal(virtualBranch(enabled,x,authenticated,apiGranted,virtualGranted,envMatch),expected));
}
const nodes=normalNodes();const model=()=>{const items=createItems(nodes);items['apis|VR-135']={route:'apis',id:'VR-135',name:'가상 응답',enabled:false,rev:0,refs:0,hold:0,protected:false,retired:false,acks:{},candidate:{target:true,stage:'시스템 승인',api:{id:'VR-135',name:'가상 응답',sourceId:'SRC-002',targetId:'ORD-001',method:'POST',sourcePath:'/vr-135',targetPath:'/real',principalRef:'',description:'검수',mode:'등록',virtualResponse:v()}}};return items;};
ck('적용 권위 누락 차단',()=>assert.throws(()=>applyItems(model(),['apis|VR-135'],nodes),/권위/));
ck('PROD 직접 모델 적용 차단',()=>assert.throws(()=>applyItems(model(),['apis|VR-135'],nodes,{authority:{...a,registered:'PROD',runtime:'PROD'},clients}),/운영/));
ck('DEV 후보 적용, 실제 TGT 참조 보존',()=>{const x=applyItems(model(),['apis|VR-135'],nodes,{authority:a,clients})['apis|VR-135'];assert.equal(x.api.targetId,'ORD-001');assert.equal(x.api.targetPath,'/real');assert.equal(x.api.virtualResponse.enabled,true);});
const result={scope:'Stage A pure model: mode/client/validation decision matrix, projected candidate only. No actual auth, TGT spy, DB, scheduler or cache execution.',passed:checks.length,checks};fs.writeFileSync(path.join(__dirname,'../artifacts/r136-virtual-model-result.json'),JSON.stringify(result,null,2)+'\n');console.log(checks.length+' PASS');

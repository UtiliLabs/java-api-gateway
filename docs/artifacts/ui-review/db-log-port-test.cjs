/* A.17 공통 정책 후보·실효 모드의 독립 대역 시험. 실제 저장/운영 적용 시험 아님. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2019,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,f);
const root=path.resolve(__dirname,'../../..'),{createDbLogStore,initialDbLog}=require(path.join(root,'admin-ui/review/db-log-store.ts')),{effectiveMode,validateDbLog}=require(path.join(root,'admin-ui/src/features/log-settings/model/db-policy.ts'));
const checks=[];const ok=(name,condition)=>{assert.ok(condition,name);checks.push(name)};
const expected={OFF:{OFF:'OFF',PLAIN:'OFF',ENCRYPTED:'OFF'},PLAIN:{OFF:'OFF',PLAIN:'PLAIN',ENCRYPTED:'ENCRYPTED'},ENCRYPTED:{OFF:'OFF',PLAIN:'ENCRYPTED',ENCRYPTED:'ENCRYPTED'}};
(async()=>{
 let auth=true,perms=['proc.read','proc.edit','proc.validate'],limits={maxRetentionDays:365,maxCaptureBytes:1048576,keyReady:true};
 const p=createDbLogStore(()=>{if(!auth)throw Error('AUTH')},()=>perms,()=>limits);
 for(const c of Object.keys(expected))for(const req of Object.keys(expected))for(const res of Object.keys(expected)){
   const old=await p.read(),cmd={revision:old.revision,values:{...initialDbLog,mode:c,requestMode:req,responseMode:res}};
   await p.validate(cmd);ok(`모드 조합 ${c}/${req}/${res}`,effectiveMode(c,req)===expected[c][req]&&effectiveMode(c,res)===expected[c][res]&&JSON.stringify(await p.read())===JSON.stringify(old));
 }
 let old=await p.read();const cmd={revision:old.revision,values:{...initialDbLog,mode:'ENCRYPTED',requestMode:'OFF',retentionDays:45}};
 const saved=await p.save(cmd);ok('검증 저장 후보 및 활성 불변',saved.candidate.mode==='ENCRYPTED'&&saved.active.mode==='PLAIN'&&saved.revision===old.revision+1&&saved.active.retentionDays===30);
 saved.candidate.mode='OFF';ok('반환값 변경은 권위 상태에 미반영',(await p.read()).candidate.mode==='ENCRYPTED');
 const reject=async(name,command,status)=>{const before=await p.read();await assert.rejects(p.save(command),e=>e.status===status);ok(name,JSON.stringify(await p.read())===JSON.stringify(before));};
 await reject('stale revision',cmd,409);
 const next=async(patch)=>({revision:(await p.read()).revision,values:{...initialDbLog,...patch}});
 for(const [k,v] of [['retentionDays',0],['retentionDays',366],['retentionDays',1.5],['maxBytes',0],['maxBytes',1048577],['maxBytes',NaN],['cleanupTime','24:00'],['cleanupTime','3:00'],['cleanupTime','03:60'],['mode','OTHER'],['requestCapture','ALL'],['id','OTHER'],['key','SECRET']])await reject(`거절 ${k}/${v}`,await next({[k]:v}),422);
 const candidate=await next({mode:'ENCRYPTED'});limits={...limits,keyReady:false};await reject('키 미준비 공통 암호화',candidate,422);await reject('키 미준비 방향 암호화',await next({responseMode:'ENCRYPTED'}),422);
 await p.validate(await next({mode:'OFF',responseMode:'ENCRYPTED'}));ok('OFF 우선 키 불필요',true);
 limits={...limits,keyReady:true};const revocation=await next({retentionDays:60});await p.validate(revocation);perms=['proc.read','proc.validate'];await reject('검증 후 수정권한 회수',revocation,403);
 perms=['proc.read','proc.edit'];await assert.rejects(p.validate(revocation),e=>e.status===403);ok('검증 권한 별도',true);
 perms=[];await assert.rejects(p.read(),e=>e.status===403);ok('조회 권한 거절',true);perms=['proc.read','proc.edit','proc.validate'];
 auth=false;await assert.rejects(p.read(),/AUTH/);await assert.rejects(p.validate(revocation),/AUTH/);await assert.rejects(p.save(revocation),/AUTH/);ok('미인증 모든 요청 거절',true);auth=true;
 limits={...limits,maxCaptureBytes:0};await reject('한도 불명 안전 실패',await next({}),503);limits={...limits,maxCaptureBytes:1048576};p.reset();ok('검토 세션 종료 후보 제거',(await p.read()).candidate===null&&(await p.read()).active.mode==='PLAIN');
 fs.writeFileSync(path.join(__dirname,'db-log-port-result.json'),JSON.stringify({scope:'공통 DB 로그 후보 검증/저장 대역, 실제 암호화/동기화/DB 미시험',passed:checks.length,checks},null,2)+'\n');console.log('PASS',checks.length);
})().catch(e=>{console.error(e);process.exitCode=1});

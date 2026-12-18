/* 카탈로그 입력/후보/세대 경계의 직접 검토 대역 시험. 실제 서버/DDL 검증은 아니다. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2019,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,f);
const root=path.resolve(__dirname,'../../..'),{createCatalogStore}=require(path.join(root,'admin-ui/review/catalog-store.ts')),{defaults,validTemplate}=require(path.join(root,'admin-ui/src/shared/messages/catalog.ts')),{codeSeed,messageSeed}=require(path.join(root,'admin-ui/review/catalog-seed.ts')),{fixtures}=require(path.join(root,'admin-ui/review/fixtures.ts')),{catalogRows}=require(path.join(root,'admin-ui/src/features/catalog-management/model/catalog-contract.ts'));
const checks=[];const ok=(name,v)=>{assert.ok(v,name);checks.push(name)};const item=(s,id)=>s.items.find(i=>(i.candidate||i.active).id===id);
(async()=>{
 const p=createCatalogStore(()=>{});const id='UI.LOGOUT_CONFIRM';const base=await p.read('message');const active=item(base,id).active;
 const cmd=(s,entry)=>({kind:'message',version:s.version,previousId:id,entry});
 const reject=async(label,run,code='VALIDATION')=>{const before=await p.read('message');await assert.rejects(run,e=>e.code===code);assert.deepEqual(await p.read('message'),before);ok(label,true)};
 ok('신규 논리 유형 2종 보호 seed', ['COMMON_CODE','COMMON_MESSAGE'].every(v=>codeSeed.some(e=>e.id==='OBJECT_KIND.'+v&&e.protected&&e.enabled)));
 ok('코드·메시지 검토 목록 독립 생성 일치',JSON.stringify(fixtures['common-codes'])===JSON.stringify(catalogRows('code',await p.read('code')))&&JSON.stringify(fixtures['common-messages'])===JSON.stringify(catalogRows('message',base)));
 ok('메시지 리소스 및 seed ID 전수 일치',Object.keys(defaults).length===messageSeed.length&&messageSeed.every(e=>defaults[e.id]===e.text));
 ok('활성 동일값 저장 no-op',await p.save(cmd(base,active))==='UNCHANGED');assert.deepEqual(await p.read('message'),base);
 const reorder=Object.fromEntries(Object.entries(active).reverse());ok('속성 순서 차이 no-op',await p.save(cmd(base,reorder))==='UNCHANGED');assert.deepEqual(await p.read('message'),base);
 ok('정상 후보 생성',await p.save(cmd(base,{...active,text:'검토 후보'}))==='SAVED');let s=await p.read('message');ok('후보 저장 기존 세대 보존',s.generation===base.generation&&item(s,id).active.text===active.text);
 ok('동일 후보 재저장 no-op',await p.save(cmd(s,item(s,id).candidate))==='UNCHANGED');assert.deepEqual(await p.read('message'),s);
 ok('활성값 복원 시 후보만 철회',await p.save(cmd(s,active))==='CANDIDATE_CLEARED');let after=await p.read('message');ok('철회 revision/목록 version 증가, 세대 유지',after.version===s.version+1&&after.generation===s.generation&&item(after,id).revision===item(s,id).revision+1&&item(after,id).candidate===null&&item(after,id).active.text===active.text);
 await reject('철회 후 이전 version 적용 거절',()=>p.apply('message',id,s.version),'CONFLICT');await reject('철회 후 현재 version 적용도 거절',()=>p.apply('message',id,after.version),'CONFLICT');
 for(const [label,entry] of [['null 문구',{...active,text:null}],['숫자 이름',{...active,name:2}],['문자열 enabled',{...active,enabled:'true'}],['위조 필드',{...active,rawSecret:'not-allowed'}],['음수 참조',{...active,references:-1}],['잘못된 참조 자료형',{...active,references:'0'}],['잘못된 변수 배열',{...active,variables:null}],['중복 변수',{...active,variables:['x','x']}],['보호 위조',{...active,protected:'true'}],['null entry',null]])await reject(label,()=>p.save(cmd(after,entry)));
 for(const version of [undefined,null,0,-1,1.5,NaN,'3'])await reject('CAS 버전 거절 '+String(version),()=>p.save({...cmd(after,active),version}),'CONFLICT');
 await reject('적용 version 누락',()=>p.apply('message',id,undefined),'CONFLICT');await reject('비정상 kind',()=>p.save({...cmd(after,active),kind:'__proto__'}));
 ok('문자열 아닌 template 거절',!validTemplate(null,[]));ok('허용 변수라도 보간 표현식 거절',!validTemplate('${name}',['name']));ok('일반 변수 허용',validTemplate('변경: {name}',['name']));
 fs.writeFileSync(path.join(__dirname,'catalog-edge-r105-result.json'),JSON.stringify({scope:'검토 대역 CAS·입력 타입·동일값·후보 철회·seed 대조. 실제 DB/노드 아님',passed:checks.length,checks},null,2)+'\n');console.log('PASS',checks.length);
})().catch(e=>{console.error(e);process.exitCode=1});

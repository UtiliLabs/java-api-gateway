/* 계정 입력 경계·대역의 직접 호출 검사. 운영 보안/DB 검증과 분리한다. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('../../../admin-ui/node_modules/typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2019,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,f);
const root=path.resolve(__dirname,'../../..'),{createReviewPort}=require(path.join(root,'admin-ui/review/mock-port.ts')),{unconnectedPort}=require(path.join(root,'admin-ui/src/shared/api/ui-port.ts')),{validateProfile,validatePassword,validateReason}=require(path.join(root,'admin-ui/src/features/my-account/model/account.ts'));
const checks=[];const ok=(name,condition)=>{assert.ok(condition,name);checks.push(name)};
const reject=async(name,promise,code)=>{await assert.rejects(promise,e=>e.code===code);checks.push(name)};
(async()=>{
  const p=createReviewPort(),initial=process.env.JAG_REVIEW_PASSWORD || p.signInPrefill.password,next='Synthetic-Review-Password-2026!';
  await reject('미인증 프로필 조회',p.account.profile(),'AUTH');await reject('미인증 정보 변경',p.account.update({name:'X'},initial),'AUTH');await reject('미인증 비밀번호 변경',p.account.changePassword({current:initial,next,confirmation:next}),'AUTH');await reject('미인증 세션 조회',p.account.sessions(),'AUTH');await reject('미인증 세션 종료',p.account.revokeSession('sample-other','사유',initial),'AUTH');
  await p.signIn.start('admin',initial);const original=await p.account.profile();const sessions=await p.account.sessions();ok('초기 세션 2개',sessions.length===2&&sessions.filter(s=>s.current).length===1);
  await reject('허용 외 필드 변경 금지',p.account.update({name:'X',role:'owner'},initial),'FORBIDDEN');await reject('타인 ID 입력 금지',p.account.update({name:'X',id:'other'},initial),'FORBIDDEN');await reject('잘못된 비밀번호로 변경 금지',p.account.update({name:'X'},'bad'),'REAUTH');await reject('공백 이름 변경 금지',p.account.update({name:'   '},initial),'VALIDATION');await reject('잘못된 연락처 변경 금지',p.account.update({name:'X',email:'bad'},initial),'VALIDATION');ok('거절 이후 프로필 동일',JSON.stringify(await p.account.profile())===JSON.stringify(original));
  for(const [label,change,valid] of [['이름 1자',{name:'가'},true],['이름 80자',{name:'가'.repeat(80)},true],['이름 81자',{name:'가'.repeat(81)},false],['공백 이름',{name:' '},false],['제어문자 이름',{name:'가\u0000나'},false],['이메일 생략',{name:'가'},true],['이메일 삭제',{name:'가',email:null},true],['이메일 빈값',{name:'가',email:''},false],['이메일 254자',{name:'가',email:'a'.repeat(250)+'@b.c'},true],['이메일 255자',{name:'가',email:'a'.repeat(251)+'@b.c'},false],['이메일 중복 @',{name:'가',email:'a@b@c.d'},false],['전화 2자',{name:'가',phone:'12'},false],['전화 3자',{name:'가',phone:'123'},true],['전화 32자',{name:'가',phone:'1'.repeat(32)},true],['전화 33자',{name:'가',phone:'1'.repeat(33)},false],['전화 삭제',{name:'가',phone:null},true]])ok(label,Object.keys(validateProfile(change)).length===(valid?0:1));
  const mine = await p.adminAccounts.read('admin');
  const someone = await p.adminAccounts.read('dev01');
  for (const key of ['employeeNo', 'email', 'phone']) {
    ok('본인 두 화면 원문 일치 ' + key, mine.self && mine[key] && mine[key] === original[key] && !mine[key].includes('*'));
    ok('타인 가림 ' + key, !someone.self && someone[key].includes('*'));
  }
  const reveal = fields => p.adminAccounts.act('dev01', 'reveal', '연락처 확인', initial, someone.revision, fields);
  await assert.rejects(reveal([]));
  await assert.rejects(reveal(['phone', 'phone']));
  await assert.rejects(reveal(['password']));
  const selected = await reveal(['email']);
  ok('선택한 이메일 하나만 일시 공개', selected.revealed.length === 1 && selected.revealed[0][0] === '이메일'
      && !selected.revealed[0][1].includes('*'));
  ok('다시 조회하면 가림', (await p.adminAccounts.read('dev01')).email === someone.email);
  const updated=await p.account.update({name:'새 관리자'},initial,original.revision);ok('생략 연락처 유지',updated.email===original.email&&updated.phone===original.phone);ok('본인 이름 원문 표시',updated.displayName==='새 관리자');const cleared=await p.account.update({name:'새 관리자',email:null,phone:null},initial,updated.revision);ok('명시 삭제',cleared.email===''&&cleared.phone==='');ok('불변 계정/역할/조직/상태', ['id','employeeNo','organization','role','status'].every(k=>cleared[k]===original[k]));
  const ownDetail = await p.adminAccounts.read('admin');
  ok('본인 수정 후 사용자 관리 동기화', ownDetail.name === cleared.displayName && !ownDetail.email && !ownDetail.phone);
  await reject('다른 화면에서 변경된 이전 버전 차단', p.account.update({name:'다른 이름'},initial,original.revision),'CONFLICT');
  await p.signIn.signOut();
  await p.signIn.start('dev01', initial);
  const second = await p.account.profile();
  ok('계정 전환 후 본인만 조회', second.id === 'dev01' && second.displayName === someone.name && second.email && !second.email.includes('*'));
  await p.signIn.signOut();
  await p.signIn.start('admin', initial);
  ok('재로그인 후 계정 분리', (await p.account.profile()).displayName === cleared.displayName);
  sessions[0].device='tampered';ok('세션 반환 복제',(await p.account.sessions())[0].device!=='tampered');
  await reject('타인/알 수 없는 세션 거절',p.account.revokeSession('foreign','사유',initial),'CONFLICT');await reject('현재 세션 별도 로그아웃 경로',p.account.revokeSession('sample-current','사유',initial),'FORBIDDEN');await reject('세션 종료 재인증 실패',p.account.revokeSession('sample-other','사유','bad'),'REAUTH');await reject('사유 미입력',p.account.revokeSession('sample-other',' ',initial),'VALIDATION');await reject('사유 501자',p.account.revokeSession('sample-other','가'.repeat(501),initial),'VALIDATION');ok('사유 1/500자 수용',!Object.keys(validateReason('가')).length&&!Object.keys(validateReason('가'.repeat(500))).length);ok('거절 후 세션 보존',(await p.account.sessions()).length===2);
  await p.account.revokeSession('sample-other','사유',initial);ok('다른 세션만 폐기',(await p.account.sessions()).length===1&&(await p.account.sessions())[0].current);await reject('종료 후 중복 요청 거절',p.account.revokeSession('sample-other','사유',initial),'CONFLICT');
  await reject('동일 비밀번호 거절',p.account.changePassword({current:initial,next:initial,confirmation:initial}),'VALIDATION');await reject('확인 불일치 거절',p.account.changePassword({current:initial,next,confirmation:'bad'}),'VALIDATION');await reject('잘못된 현재 비밀번호 거절',p.account.changePassword({current:'bad',next,confirmation:next}),'REAUTH');ok('검증 오류 후 로그인 유지',(await p.account.profile()).id==='admin');ok('빈 비밀번호 확인',Object.keys(validatePassword({current:'',next:'',confirmation:''})).length===3);
  await p.account.changePassword({current:initial,next,confirmation:next});await reject('비밀번호 변경 후 조회 거절',p.account.profile(),'AUTH');await reject('비밀번호 변경 후 기존 세션 조회 거절',p.account.sessions(),'AUTH');await assert.rejects(p.signIn.start('admin',initial));checks.push('변경 전 비밀번호 거절');await p.signIn.start('admin',next);ok('새 비밀번호 성공 및 기존 세션 폐기',(await p.account.sessions()).length===1);await p.signIn.signOut();await reject('로그아웃 후 재조회 거절',p.account.profile(),'AUTH');
  for(const [name,call] of [['조회',()=>unconnectedPort.account.profile()],['수정',()=>unconnectedPort.account.update({name:'x'},initial)],['비밀번호',()=>unconnectedPort.account.changePassword({current:initial,next,confirmation:next})],['세션',()=>unconnectedPort.account.sessions()],['종료',()=>unconnectedPort.account.revokeSession('id','reason',initial)]])await reject('운영 미연결 거절:'+name,call(),'UNAVAILABLE');
  fs.writeFileSync(path.join(__dirname,'account-port-result.json'),JSON.stringify({scope:'직접 입력 경계 및 로컬 메모리 대역; 실제 서버/DB/보안 시험 아님',passed:checks.length,checks},null,2));console.log('PASS',checks.length);
})().catch(e=>{console.error(e);process.exitCode=1});

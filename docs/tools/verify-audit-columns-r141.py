"""Audit columns across management lists: actual offline browser, not server audit authority."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re
ROOT=Path(__file__).resolve().parents[2]
A=ROOT/'docs/artifacts'; H=(ROOT/'admin-ui/preview.html').read_text()
expected=['수정자','수정일시','등록자','등록일시']
managed=['Adapter 목록','API 목록','인증 정책 관리','키·인증서 관리','Client 관리','Scope 관리','인스턴스 관리','서비스 통제 관리','로그 설정','알림 설정 관리','요청·응답 값 추출','요청·응답 값 검증','요청·응답 값 설정','응답 코드·메시지','호출량·부하 제어','통신·비동기 정책','관리자 계정 관리','권한 그룹 관리','메뉴 관리','공통 코드 관리','공통 메시지 관리']
excluded=['대시보드','API 신청 내역','토큰 관리','인증 이력','거래 로그 조회','관리자 작업 이력','승인 관리','설정 적용 이력','설정 이관']
res=[];errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); p=b.new_page(viewport={'width':1280,'height':720});p.set_default_timeout(3500);p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_content(H);p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.product-dashboard').wait_for()
 def go(name):
  p.evaluate('''name=>{for(let i=0;i<40;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}const n=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.trim()===name);if(!n)throw Error('menu '+name);n.click()}''',name);p.wait_for_timeout(100)
  assert p.locator('.page-heading h1').inner_text()==name,(name,p.locator('.page-heading h1').inner_text())
 def test(name,want):
  tables=p.locator('.list-panel:visible'); allcols=[t.locator('thead th').all_inner_texts() for t in tables.all()];matched=[c for c in allcols if c[-4:]==expected];ok=bool(matched)==want
  res.append({'screen':name,'expectedAudit':want,'columns':allcols,'pass':ok});print(name,ok,flush=True)
 for name in managed+excluded:
  try:
   go(name);test(name,name in managed)
   if name=='Adapter 목록':
    p.get_by_role('button',name='TGT Adapter',exact=True).click();p.wait_for_timeout(80);test('TGT Adapter',True)
   if name=='로그 설정':
    p.get_by_role('tab',name='파일 로그',exact=True).click();p.wait_for_timeout(80);test('파일 로그',True)
   if name=='알림 설정 관리':
    p.get_by_role('tab',name='발송 규칙',exact=True).click();p.wait_for_timeout(100);test('알림 발송 규칙',True)
   if name=='메뉴 관리':
    rows=p.locator('.list-panel:visible tbody tr');assert rows.count()>0;cells=rows.first.locator('td').all_inner_texts();res.append({'screen':'메뉴 관리 기존 등록정보','values':cells[-4:],'pass':cells[-2]!='미확인' and cells[-1]!='미확인'})
  except Exception as e:res.append({'screen':name,'pass':False,'error':str(e)});print('FAIL',name,e,flush=True)
 b.close()
(A/'r141-audit-columns-result.json').write_text(json.dumps({'scope':'관리 목록의 실제 감사 열 배치; 서버 권위 값의 전체 조회 검수 아님','passed':sum(r['pass'] for r in res),'total':len(res),'checks':res,'errors':errors},ensure_ascii=False,indent=2)+'\n')
print('PASS',sum(r['pass'] for r in res),'/',len(res),'JS',len(errors));assert all(r['pass'] for r in res) and not errors

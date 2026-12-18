"""Actual offline browser checks: four log lists, occurrence/DB storage separation and precision. Not DB insert authority."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re
R=Path(__file__).resolve().parents[2]; A=R/'docs/artifacts'; H=(R/'admin-ui/preview.html').read_text(); checks=[];errors=[]
def ck(name,ok):
 checks.append({'name':name,'pass':bool(ok)});assert ok,name
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1440,'height':900});p.set_default_timeout(4000);p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_content(H);p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.product-dashboard').wait_for()
 def go(name):
  p.evaluate('''name=>{for(let i=0;i<40;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}const n=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.trim()===name);if(!n)throw Error('menu '+name);n.click()}''',name)
  p.locator('.page-heading h1').wait_for();p.wait_for_timeout(150);ck(name+' route',p.locator('.page-heading h1').inner_text()==name)
 for name in ['거래 로그 조회','인증 이력','관리자 작업 이력','설정 적용 이력']:
  go(name);t=p.locator('.list-panel:visible').first;heads=t.locator('thead th').all_inner_texts();ck(name+' final registration column',heads[-1]=='등록일시');rows=t.locator('tbody tr');ck(name+' nonempty list',rows.count()>0);r=rows.first;cells=r.locator('td').all_inner_texts();ck(name+' source not invented',cells[-1]=='미확인')
  if name=='거래 로그 조회':
   ck('approved 11 fields plus storage',heads==['거래일자','요청시간','응답시간','소요시간','거래 ID','인스턴스 ID','API 이름','최종 응답 코드','상태 코드','SRC Adapter','TGT Adapter','등록일시']);ck('transaction milliseconds',bool(re.fullmatch(r'\d\d:\d\d:\d\d\.\d{3}',cells[1])) and bool(re.fullmatch(r'\d\d:\d\d:\d\d\.\d{3}',cells[2])))
   t.get_by_role('button',name='소요시간',exact=True).click();vals=[float(x.replace('초','')) for x in t.locator('tbody tr td:nth-child(4)').all_inner_texts() if re.fullmatch(r'\d+(?:\.\d+)?초',x)];ck('numeric elapsed ordering',vals==sorted(vals));p.screenshot(path=str(A/'ui-review/screenshots/log-storage-time-r141.png'))
  elif name=='인증 이력':ck('auth event full date seconds',bool(re.fullmatch(r'\d{4}-\d{2}-\d{2} \d\d:\d\d:\d\d',cells[1])))
  elif name=='관리자 작업 이력':ck('minute source not fabricated',('초 미확인' in cells[1]) or bool(re.fullmatch(r'\d{4}-\d{2}-\d{2} \d\d:\d\d:\d\d',cells[1])))
  r.first.locator('td').nth(1).click();p.locator('.record-page').wait_for();ck(name+' detail stored time',p.locator('.record-audit dt').all_inner_texts()==['등록일시']);ck(name+' detail missing value',p.locator('.record-audit dd').inner_text()=='미확인');p.get_by_role('button',name='목록으로',exact=True).click();p.locator('.list-panel:visible').first.wait_for();ck(name+' return list',p.locator('.list-panel:visible').count()>0)
 ck('no JavaScript errors',not errors);b.close()
(A/'r141-log-time-result.json').write_text(json.dumps({'scope':'4 log lists and detail; source timestamp absent, no actual DB insert; offline model','passed':sum(x['pass'] for x in checks),'total':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS')

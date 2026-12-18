"""Local browser layout and common interactions, not server authority or full business QA."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
ROOT=Path(__file__).resolve().parents[2];A=ROOT/'docs/artifacts';HTML=(ROOT/'admin-ui/preview.html').read_text();SH=A/'ui-review/screenshots';checks=[];errors=[];screens=[]
VIEWS=[(1280,720),(1920,1080),(2560,1440),(390,844)]
def ck(name,v):
 assert v,name
 checks.append(name)
def login(p):
 p.set_content(HTML);p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.product-dashboard').wait_for();p.wait_for_timeout(100)
def expand(p):
 p.evaluate('''()=>{if(document.querySelector('.shell.nav-collapsed'))document.querySelector('.topbar .icon-button').click();for(let i=0;i<40;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}}''')
def nav(p,name):
 expand(p);p.evaluate('''name=>{const b=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.trim()===name);if(!b)throw Error('missing menu '+name);b.click()}''',name);p.locator('.page-heading h1').wait_for();p.wait_for_timeout(45)
def measure(p,w,h):
 p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(70);p.evaluate('window.scrollTo(0,0)');return p.evaluate('''()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,visibleTables:[...document.querySelectorAll('.list-panel')].filter(x=>x.getClientRects().length).length,visibleButtons:[...document.querySelectorAll('main button')].filter(x=>x.getClientRects().length).length})''')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':720});p.set_default_timeout(4000);p.on('pageerror',lambda e:errors.append(str(e)));login(p)
 if len(sys.argv)==1:
  ck('initial menu groups collapsed',p.locator('.sidebar nav button[aria-expanded=true]').count()==0)
  for w,h in VIEWS:
   d=measure(p,w,h);ck(f'dashboard no horizontal overflow {w}',d['scrollWidth']<=w);ck(f'dashboard chart trio {w}',p.locator('.trend-card svg:visible').count()==3)
   if w>=1280:ck(f'dashboard no page vertical overflow {w}',d['scrollHeight']<=h+1)
   p.screenshot(path=str(SH/f'product-dashboard-{w}-r141.png'))
  measure(p,1280,720)
  for title in ['처리량·응답시간·오류율 추이','Adapter 연결 현황','운영 바로가기']:
   p.get_by_role('button',name=title+' 접기',exact=True).click();ck(title+' collapse',p.get_by_role('button',name=title+' 펼치기',exact=True).get_attribute('aria-expanded')=='false');p.get_by_role('button',name=title+' 펼치기',exact=True).click()
  for title in ['Adapter 목록','거래 로그 조회','인스턴스 관리','자동 통제 현황']:
   trigger=p.locator('.dash-links button').filter(has_text=title);trigger.click();d=p.get_by_role('dialog');d.wait_for();ck(title+' dialog',d.get_attribute('aria-label')==title);ck(title+' dashboard stays mounted',p.locator('.product-dashboard').count()==1 and p.locator('.page-heading h1').inner_text()=='대시보드');ck(title+' background inert',p.evaluate('document.querySelector(".dash-metrics").inert'));p.keyboard.press('Escape');d.wait_for(state='hidden');p.wait_for_timeout(50);ck(title+' focus return',trigger.evaluate('el=>document.activeElement===el'))
  p.locator('.dash-metric').filter(has_text='장애').click();d=p.get_by_role('dialog');ck('failure tile filter',d.locator('tbody tr').count()==1 and '장애' in d.locator('tbody tr').inner_text());d.get_by_role('button',name='닫기',exact=True).click()
  p.locator('.dash-links button').filter(has_text='거래 로그 조회').click();d=p.get_by_role('dialog');d.get_by_label('페이지당 건수').select_option('10');d.get_by_role('button',name='다음',exact=True).click();ck('popup pagination',d.get_by_label('현재 페이지').inner_text()=='2 / 3');d.get_by_role('button',name='마지막',exact=True).click();ck('last page',d.get_by_label('현재 페이지').inner_text()=='3 / 3');d.get_by_role('button',name='처음',exact=True).click();ck('first page',d.get_by_label('현재 페이지').inner_text()=='1 / 3');d.get_by_label('통합 검색').fill('nonexistent-r141');ck('empty page range',d.locator('.page-range').inner_text()=='0–0 / 0건');d.get_by_role('button',name='초기화',exact=True).click();ck('search reset',d.locator('tbody tr').count()>0);p.screenshot(path=str(SH/'product-dashboard-popup-r141.png'));p.keyboard.press('Escape');d.wait_for(state='hidden')
  nav(p,'Adapter 목록');ck('unrelated groups collapsed after route',p.locator('.sidebar nav .nav-parent[aria-expanded=true]').count()==1);p.get_by_role('button',name='＋ 신규 등록',exact=True).click();ck('SRC auto selector',p.get_by_label('자동 장애 통제').input_value()=='INHERIT');p.get_by_label('Adapter ID',exact=True).fill('SRC-PROTECTION-R141');p.get_by_label('Adapter 이름',exact=True).fill('보호 설정 확인');p.get_by_label('연결 주소',exact=True).fill('0.0.0.0:18443');p.get_by_label('자동 장애 통제').select_option('AUTO');p.get_by_role('button',name='후보 저장',exact=True).click();p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('button',name='검증 · 승인 신청',exact=True).click();p.get_by_role('alertdialog').locator('button.primary').click();ck('unapproved automatic policy rejected','프로파일이 확인되지 않아 승인할 수 없습니다' in p.locator('.product-config').inner_text());p.screenshot(path=str(SH/'product-adapter-auto-policy-r141.png'))
  ck('no JS errors',not errors);(A/'r141-product-shell-result.json').write_text(json.dumps({'scope':'offline actual browser dashboard, navigation, popup, pagination, SRC auto profile guard','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS',flush=True)
 else:
  start,end=map(int,sys.argv[1:3]);expand(p);names=p.locator('.nav-item:visible').all_inner_texts();ck('30 menus',len(names)==30)
  for i in range(start,min(end,32)):
   measure(p,1280,720);name=names[i] if i<30 else ('TGT Adapter' if i==30 else '파일 로그');nav(p,name if i<30 else ('Adapter 목록' if i==30 else '로그 설정'))
   if i>=30:p.get_by_role('button',name=name,exact=True).click();p.wait_for_timeout(50)
   for w,h in VIEWS:
    d=measure(p,w,h);screens.append({'index':i,'screen':name,**d,'overflow':d['scrollWidth']>w+1});
    if w==1280 or w==390:p.screenshot(path=str(SH/f'product-screen-{i:02}-{w}-r141.png'))
   print(i,name,[v['width'] for v in screens if v['index']==i and v['overflow']],flush=True)
  (A/f'r141-screen-scan-{start}-{end}.json').write_text(json.dumps({'scope':'initial screen layout only; not action or visual pass','screens':screens,'errors':errors},ensure_ascii=False,indent=2)+'\n')
 b.close()

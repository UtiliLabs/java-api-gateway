"""Approved 02 dashboard contract: actual offline browser, not real monitoring."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
R=Path(__file__).resolve().parents[2];A=R/'docs/artifacts';H=(R/'admin-ui/preview.html').read_text();checks=[];measurements=[];errors=[]
def ck(n,v):
 checks.append({'name':n,'pass':bool(v)});assert v,n
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':720});p.set_default_timeout(4000);p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(H);p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.mon-chart svg').last.wait_for()
 ck('initial groups closed',p.locator('.sidebar nav button[aria-expanded=true]').count()==0)
 ck('approved six chart names',p.locator('.mon-chart h3').all_inner_texts()==['TGT Adapter별 TPS','TGT Adapter별 처리 건수 (5초 구간)','CPU (%)','시스템 Memory (%)','JVM Heap (%)','Disk (%)']);ck('offline sample marked',p.locator('.mon-sample').inner_text()=='예제 데이터');ck('independent refresh default OFF',p.locator('.mon-auto input:checked').count()==0);ck('status max 20 and failure first',p.locator('.mon-state-scroll tbody tr').count()==20 and 'PAY-001' in p.locator('.mon-state-scroll tbody tr').first.inner_text())
 for x,y in [(1280,720),(1440,900),(1920,1080),(2560,1440),(1024,768),(768,900),(390,844)]:
  p.set_viewport_size({'width':x,'height':y});p.wait_for_timeout(80);m=p.evaluate('''()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,charts:document.querySelectorAll('.mon-chart svg').length,controlsBottom:Math.round(document.querySelector('.mon-status-foot').getBoundingClientRect().bottom)})''');measurements.append(m);ck(f'{x} no horizontal document overflow',m['scrollWidth']<=x);ck(f'{x} six charts present',m['charts']==6)
  if x>=1280:ck(f'{x} no page vertical overflow and all primary controls visible',m['scrollHeight']<=y+1 and m['controlsBottom']<=y)
  p.screenshot(path=str(A/'ui-review/screenshots'/f'approved-dashboard-{x}-r141.png'))
 p.set_viewport_size({'width':1280,'height':720});p.wait_for_timeout(80)
 def pick():p.locator('.mon-select button').click();p.get_by_role('dialog').wait_for();return p.get_by_role('dialog')
 d=pick();d.get_by_role('button',name='전체 해제',exact=True).click();d.get_by_role('button',name='닫기',exact=True).click();ck('cancel preserves 3', '3/30 선택' in p.locator('.mon-select').inner_text())
 d=pick();d.get_by_role('button',name='전체 해제',exact=True).click();d.get_by_role('button',name='적용',exact=True).click();p.wait_for_timeout(100);ck('zero selection displays empty state',p.locator('.mon-tgt .mon-na').count()==2 and '0/30 선택' in p.locator('.mon-select').inner_text())
 d=pick();d.get_by_role('button',name='전체 선택',exact=True).click();d.get_by_role('button',name='적용',exact=True).click();p.wait_for_timeout(100);ck('30 targets, groups of 6','30/30 선택' in p.locator('.mon-select').inner_text() and '1/5' in p.locator('.mon-chart-tools').inner_text());ck('six legend entries per chart',all(p.locator('.mon-tgt .mon-chart').nth(i).locator('.mon-legend button').count()==6 for i in range(2)));p.get_by_role('button',name='다음 범례',exact=True).click();p.wait_for_timeout(100);ck('both charts share group','2/5' in p.locator('.mon-chart-tools').inner_text() and p.locator('.mon-tgt .mon-chart').nth(0).locator('.mon-legend button').all_inner_texts()==p.locator('.mon-tgt .mon-chart').nth(1).locator('.mon-legend button').all_inner_texts())
 d=pick();d.get_by_role('button',name='전체 해제',exact=True).click()
 for target in ['ORD-001','ERP-001','PAY-001']:
  d.get_by_label('Adapter 검색').fill(target);d.locator('.mon-picker-rows input').check()
 d.get_by_role('button',name='적용',exact=True).click();p.wait_for_timeout(100);ck('selected three source series restored',p.locator('.mon-tgt svg').count()==2)
 for v in ['1','3','5']:
  p.get_by_label('관측 기간',exact=True).select_option(v);p.wait_for_timeout(100);ck('period '+v,p.locator('.mon-tgt svg').count()==2)
 for title in ['Adapter 목록','거래 로그','인스턴스','자동 통제 현황']:
  trigger=p.locator('.mon-status-foot').get_by_role('button',name=title,exact=True);trigger.click();dialog=p.get_by_role('dialog');dialog.wait_for();ck(title+' popup preserves dashboard',p.locator('.mon-dashboard').count()==1 and p.locator('.page-heading h1').inner_text()=='대시보드');p.keyboard.press('Escape');dialog.wait_for(state='hidden');p.wait_for_timeout(60);ck(title+' focus return',trigger.evaluate('el=>document.activeElement===el'));ck(title+' selection preserved','3/30 선택' in p.locator('.mon-select').inner_text())
 ck('JS errors absent',not errors);b.close()
(A/'r141-approved-dashboard-result.json').write_text(json.dumps({'scope':'approved 02 six charts, sample display, layout, selection, basic popup return; actual monitoring/role/data drilldown and all visual states remain incomplete','passed':sum(x['pass'] for x in checks),'total':len(checks),'checks':checks,'measurements':measurements,'errors':errors},ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS')

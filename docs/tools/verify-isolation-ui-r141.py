from pathlib import Path
import json
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[2];A=R/'docs/artifacts';checks=[];errors=[];captures=[]
def ck(name,v):
 assert v,name
 checks.append(name)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':720});p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(5000)
 p.set_content((R/'admin-ui/preview.html').read_text());p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
 def panel():return p.get_by_role('region',name='자동 통제 현황')
 def nav(s):p.evaluate('''()=>{for(let i=0;i<30;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}}''');p.locator('.nav-item').get_by_text(s,exact=True).click()
 def btn(s):return panel().get_by_role('button',name=s,exact=True)
 def label(s):return panel().get_by_label(s,exact=True)
 def shot(name):
  panel().scroll_into_view_if_needed();f=A/'ui-review/screenshots'/f'isolation-{name}-r141.png';p.screenshot(path=str(f));captures.append(str(f.relative_to(R)))
 p.get_by_role('button',name='자동 통제 현황',exact=True).click();panel().get_by_text('조회 9건',exact=False).wait_for();ck('dashboard projection',panel().locator('tbody tr').count()==9);ck('stale observation is not normal','미확인' in panel().locator('tbody tr').filter(has_text='ORD-CONSUMER-01').inner_text());ck('normal business alongside OPEN',panel().locator('tbody tr').filter(has_text='ACC-001').get_by_text('정상 처리',exact=True).count()>=1);ck('manual independent of recovering','수동 차단' in panel().locator('tbody tr').filter(has_text='ERP-GROUP').inner_text());
 ck('security separate from automatic NORMAL','보안 차단' in panel().locator('tbody tr').filter(has_text='API-AUTH-0001').inner_text());
 for scope in ['CLIENT','SRC','API','ENDPOINT','TGT','GROUP','CONSUMER','AUX','NODE']:
  label('통제 범위').select_option(scope);ck('scope filter '+scope,panel().locator('tbody tr').count()==1)
 label('통제 범위').select_option('ENDPOINT');ck('endpoint scope',panel().locator('tbody tr').count()==1);btn('PAY-001 / EP-02').click();d=panel().get_by_label('통제 상세');ck('detail thresholds',all(x in d.inner_text() for x in ['적용 정책 출처','TGT Endpoint 예외 정책','실효 임계값','연속 실패 5회','발생 시각 / 지속시간','2분 0초','다음 복구 확인','API-PAY-0001','차단 유지']));shot('endpoint-detail-1280');f=A/'ui-review/screenshots/isolation-endpoint-panel-r141.png';panel().screenshot(path=str(f));captures.append(str(f.relative_to(R)));btn('상세 닫기').click();ck('detail closed',d.count()==0);label('통제 범위').select_option('ALL');label('자동 상태').select_option('RECOVERING');ck('recovering only',panel().locator('tbody tr').count()==1);btn('ERP-GROUP').click();ck('affected count', '2개' in d.inner_text());label('자동 상태').select_option('ALL');label('대상 검색').fill('not-existing');ck('empty state','조건에 맞는 통제 정보가 없습니다.' in panel().inner_text());label('대상 검색').fill('API-ORD-0001');ck('API search',panel().locator('tbody tr').count()==1);btn('새로 조회').click();panel().get_by_text('조회 1건',exact=False).wait_for();ck('filter retained',label('대상 검색').input_value()=='API-ORD-0001');btn('접기').click();ck('collapsed',panel().locator('tbody').count()==0);btn('통제 현황 보기').click();panel().locator('tbody').wait_for();ck('reopened',panel().locator('tbody tr').count()==1)
 p.keyboard.press('Escape');p.get_by_role('dialog').wait_for(state='hidden')
 for menu in ['Adapter 목록','호출량·부하 제어','서비스 통제 관리']:
  nav(menu);btn('통제 현황 보기').click();panel().locator('tbody').wait_for();ck(menu+' shared observation',panel().locator('tbody tr').count()==9);btn('접기').click();ck(menu+' returns to original work',panel().locator('tbody').count()==0)
 nav('대시보드');p.get_by_role('button',name='자동 통제 현황',exact=True).click();panel().locator('tbody').wait_for()
 for width in [1920,2560,390]:
  p.set_viewport_size({'width':width,'height':900 if width>390 else 844});p.wait_for_timeout(100);ck(f'page no horizontal overflow {width}',p.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'));shot('dashboard-'+str(width))
 ck('no JS errors',not errors);b.close()
(A/'r141-isolation-ui-result.json').write_text(json.dumps({'scope':'오프라인 읽기 UI; fixture, 실제 운영 관측·권한·차단 아님','passed':len(checks),'checks':checks,'errors':errors,'captures':captures},ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS',len(errors),'JS errors')

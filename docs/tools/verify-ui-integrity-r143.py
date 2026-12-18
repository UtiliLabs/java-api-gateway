"""Review-only browser interactions, no production API or authority."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
R=Path(__file__).resolve().parents[2]; A=R/'docs/artifacts'; checks=[];errors=[];failures=[]
def ck(n,v):
 checks.append({'name':n,'pass':bool(v)});assert v,n
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1440,'height':900});p.set_default_timeout(2800);p.on('pageerror',lambda e:errors.append(str(e)))
 def login():
  p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.product-dashboard').wait_for()
 p.set_content((R/'admin-ui/preview.html').read_text());login()
 def go(name,tab=None):
  p.evaluate('''name=>{for(let i=0;i<40;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}const n=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.trim()===name);if(!n)throw Error('menu '+name);n.click()}''',name);p.wait_for_timeout(80)
  if tab:p.get_by_role('button',name=tab,exact=True).or_(p.get_by_role('tab',name=tab,exact=True)).first.click();p.wait_for_timeout(60)
  p.locator('.list-panel:visible').first.wait_for() if name!='대시보드' else p.locator('.product-dashboard').wait_for()
 def table():return p.locator('.list-panel:visible').first
 def button(n):return p.get_by_role('button',name=n,exact=True)
 # Verify exact TGT + multi-source filters against original fixture.
 go('API 목록');t=table();t.get_by_label('TGT Adapter ID').fill('ORD-001');ck('TGT exact three',t.locator('tbody tr').count()==3);t.get_by_label('SRC',exact=True).fill('SRC-002');ck('combined exact SRC multi-ref',t.locator('tbody tr').count()==1 and 'API-ORD-0001' in t.locator('tbody tr').first.inner_text());t.get_by_label('SRC',exact=True).fill('SRC-00');ck('no partial reference match',t.locator('tbody tr').count()==0);button('초기화').click()
 # Select row using a non-ID cell and verify return focus on identity.
 t.locator('tbody tr').first.locator('td').nth(2).click();button('목록으로').click();t.wait_for();p.wait_for_timeout(100);ck('integrated API return focus',p.evaluate("document.activeElement.textContent")=='API-ORD-0001')
 # Deployment: explicit sample provenance, target statuses and legacy evidence unavailable.
 go('설정 적용 이력');t=table();ck('deployment columns',t.locator('thead th').all_inner_texts()[-1]=='등록일시');r=t.locator('tbody tr').first;ck('sample full counts',r.locator('td').all_inner_texts()[5:11]==['2','2','0','0','0','전체 적용 완료 (예시)']);button('DEP-025').click();ck('two nodes displayed',p.locator('.deployment-detail tbody tr').count()==2);ck('example label', '실제 운영 서버의 반영 결과가 아닙니다' in p.locator('.deployment-detail').inner_text());ck('version and time displayed','2026-12-13 00:29:01' in p.locator('.deployment-detail').inner_text());p.screenshot(path=str(A/'ui-review/screenshots/deployment-two-nodes-r143.png'));button('목록으로').click();button('DEP-024').click();ck('partial failure reason','설정 검증 실패' in p.locator('.deployment-detail').inner_text() and '일부 적용 실패 (예시)' in p.locator('.deployment-detail').inner_text());ck('no unsafe reapply',button('재적용').is_disabled());p.screenshot(path=str(A/'ui-review/screenshots/deployment-partial-r143.png'));button('목록으로').click();button('DEP-023').click();ck('legacy evidence not fabricated','인스턴스별 적용 결과를 확인할 수 없습니다' in p.locator('.deployment-detail').inner_text());button('목록으로').click()
 # Common code + message confirmation safety.
 for name in ['공통 코드 관리','공통 메시지 관리']:
  go(name);t=table();t.locator('tbody tr').first.locator('.identity-cell button').click();button('수정').click();p.locator('#catalog-form input').nth(2).fill('검수용 이름');button('저장 확인').click();d=p.get_by_role('alertdialog');d.wait_for();ck(name+' modal',d.get_attribute('aria-modal')=='true');ck(name+' parent inert',p.evaluate("!!document.querySelector('.sidebar').closest('[inert]')"));ck(name+' safe focus',p.evaluate('document.activeElement.textContent')=='계속 편집');p.keyboard.press('Escape');d.wait_for(state='hidden');ck(name+' ESC retains draft',p.locator('#catalog-form input').nth(2).input_value()=='검수용 이름');p.screenshot(path=str(A/'ui-review/screenshots'/('catalog-code-cancel-r143.png' if name=='공통 코드 관리' else 'catalog-message-cancel-r143.png')));button('목록으로').click();p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('alertdialog').wait_for(state='hidden')
 # Common list preferences on all 29 non-dashboard menus + three tabs.
 p.evaluate('''()=>{for(let i=0;i<40;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}}''')
 menus=[(n,None) for n in p.locator('.nav-item:visible').all_inner_texts() if n!='대시보드']+[('Adapter 목록','TGT Adapter'),('로그 설정','파일 로그'),('알림 설정 관리','발송 규칙')]
 for name,tab in menus:
  label=name+(' / '+tab if tab else '')
  try:
   go(name,tab);t=table();headers=t.locator('thead th').all_inner_texts();size=t.get_by_label('페이지당 건수');size.select_option('20');t.get_by_role('button',name='컬럼 설정').click();opt=t.locator('.column-menu label:has(input:not([disabled]))').first;hidden=opt.inner_text().strip();opt.locator('input').uncheck();t.get_by_role('button',name='컬럼 설정').click();ck(label+' hidden',hidden not in t.locator('thead th').all_inner_texts());go('대시보드');go(name,tab);t=table();ck(label+' persisted',hidden not in t.locator('thead th').all_inner_texts() and t.get_by_label('페이지당 건수').input_value()=='20');t.get_by_role('button',name='컬럼 설정').click();t.get_by_role('button',name='기본 컬럼 복원').click();ck(label+' restore',t.locator('thead th').all_inner_texts()==headers);t.get_by_label('페이지당 건수').select_option('10')
  except Exception as e:failures.append({'screen':label,'error':str(e)});print('FAIL',label,str(e)[:200],flush=True)
  else:print('OK',label,flush=True)
 ck('JS errors',not errors)
 b.close()
(A/'r143-ui-integrity-result.json').write_text(json.dumps({'scope':'actual review browser; no server preference/authority; no full workflow PASS','passed':sum(c['pass'] for c in checks),'total':len(checks),'checks':checks,'failures':failures,'errors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS',sum(c['pass'] for c in checks),'/',len(checks),'failures',len(failures));assert not failures and not errors

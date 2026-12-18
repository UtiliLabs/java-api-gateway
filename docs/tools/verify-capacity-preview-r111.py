#!/usr/bin/env python3
"""Browser design-preview checks, not product React/authority tests."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
r=Path(__file__).resolve().parents[2]; p=r/'docs/reference/adapter-capacity-preview.html'; out=r/'docs/artifacts/ui-review/screenshots'; cases=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); page=b.new_page(viewport={'width':1440,'height':1000}); errors=[]; page.on('pageerror',lambda e:errors.append(str(e))); page.set_content(p.read_text());
 def check(name,ok):
  assert ok,name
  cases.append(name)
 def text(scope,k):return page.locator(f'#{scope} [data-{k}]').inner_text()
 def fill(scope,k,value):page.locator(f'#{scope} [data-{k}]').fill(value)
 def select(scope,k,value):page.locator(f'#{scope} [data-{k}]').select_option(value)
 for scope in ('source','adapter'):
  el=page.locator('#'+scope);check(scope+' default folded',el.locator('details[open]').count()==0);check(scope+' inherited',el.locator('[data-local]').is_disabled());check(scope+' initial', [text(scope,k) for k in ('normal','live','fail')]==['100건','100건','60건']);el.screenshot(path=str(out/f'capacity-{scope}-r111.png'))
 select('source','mode','custom');fill('source','local','100');check('SRC input updates connection','300개' in text('source','connection'));check('TGT draft independent','240개' in text('adapter','connection'))
 fill('source','local','0');check('invalid input clears stale result',text('source','normal')=='—' and bool(text('source','error')));fill('source','local','100');check('valid input restores',text('source','normal')=='100건')
 select('source','policy','other');check('policy selection recalculates',text('source','fail')=='40건');select('source','policy','');check('missing policy clears output',text('source','live')=='—');select('source','policy','payment')
 page.locator('#instances details summary').click()
 for n,d,expected in [(1,0,['60건','60건','0건']),(2,1,['100건','60건','0건']),(3,1,['100건','100건','60건']),(4,0,['100건','100건','100건']),(3,3,['100건','0건','0건'])]:
  page.locator('#fixture-count').select_option(str(n));page.locator('#fixture-down').select_option(str(d));check(f'{n} registered {d} failed both forms',all([text(s,k) for k in ('normal','live','fail')]==expected for s in ('source','adapter')))
 page.locator('#fixture-down').select_option('1');check('source draft preserved on membership change',page.locator('#source [data-local]').input_value()=='100');page.locator('#source details summary').first.click();fill('source','extra','1');check('expansion projection',page.locator('#source [data-output] tr').nth(4).inner_text().split('\t')[1]=='4대');fill('source','goal','150');check('goal shortfall','90건 부족' in text('source','alert'));page.locator('#source').screenshot(path=str(out/'capacity-source-expanded-r111.png'))
 page.locator('#source [data-reset]').click();check('reset restores defaults',page.locator('#source [data-local]').is_disabled() and text('source','fail')=='60건');page.locator('#source details summary').first.click();page.locator('#instances details summary').click()
 for scope in ('instances','operation','policy','drain'):
  page.locator('#'+scope).screenshot(path=str(out/f'capacity-{scope}-r111.png'))
 check('desktop no page overflow',page.evaluate('document.documentElement.scrollWidth <= innerWidth'));page.set_viewport_size({'width':390,'height':844});check('mobile no page overflow',page.evaluate('document.documentElement.scrollWidth <= innerWidth'));page.locator('#source').screenshot(path=str(out/'capacity-source-mobile-r111.png'));check('no page errors',not errors);b.close()
(r/'docs/artifacts/r111-capacity-preview-result.json').write_text(json.dumps({'status':'PASS','scope':'HTML 설계 시안 브라우저 조작 및 렌더; 실제 React·서버·DB·권한·ACK 미검증','cases':cases,'passed':len(cases),'page_errors':errors},ensure_ascii=False,indent=2)+'\n');print(len(cases),'PASS')

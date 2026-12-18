#!/usr/bin/env python3
"""C250 독립 HTML 설계 시안 검수; 실제 제품/DB/권위 보안 검증 아님."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
R=Path(__file__).resolve().parents[2]; O=R/'docs/artifacts'; results=[]; errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); page=b.new_page(viewport={'width':1400,'height':950});page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((R/'docs/reference/configuration-lifecycle-preview.html').read_text())
 def ck(name,condition):
  assert condition,name
  results.append(name)
 def sel(id,val):page.select_option('#'+id,str(val))
 def click(id):page.locator('#'+id).click(timeout=2000)
 def visible(id):return page.locator('#'+id).is_visible()
 def enabled(id):return page.locator('#'+id).is_enabled()
 def text(id):return page.locator('#'+id).inner_text()
 def state(i=0):return page.locator('#records tr').nth(i).inner_text()
 def act(id):click(id);click('execute')
 def reset(i=1,policy='skip'):
  for id,val in [('area',i),('policy',policy),('count',2),('outcome','ok'),('permission','allow'),('hold','none')]:sel(id,val)
  click('reset')
 def row(i,checked):page.locator('#records input').nth(i).set_checked(checked)
 release=[1,2,4,5,6,7,13,14,15,16,17,18,19,20,21,29,30];security=[22,23];nav=[28];other=sorted(set(range(32))-set(release+security+nav))
 ck('32개 업무 영역',page.locator('#area option').count()==32)
 for i in range(32):
  reset(i,'required');name=page.locator('#area option:checked').inner_text();ck(name+' 고유 계약',len(text('protection'))>5);ck(name+' 사용 중 삭제 금지',not visible('retire'))
  if i in other:
   ck(name+' 공통 변경 비대상',not visible('sync') and not visible('stop'));continue
  sel('permission','read');ck(name+' 조회 전용 차단',not visible('stop') and not visible('sync') and not visible('retire'));sel('permission','allow');act('stop')
  if i in security:ck(name+' 즉시 회수','사용 중지' in state() and not visible('approve'))
  else:
   ck(name+' 승인 전 사용 유지','승인 대기' in state() and '사용 중지' not in state() and not enabled('sync'));act('approve');ck(name+' 적용 전 삭제 금지','적용 대기' in state() and not visible('retire'));act('sync')
  ck(name+' 중지·ACK 후 삭제','사용 중지' in state() and visible('retire'))
  for h in ['ref','active','protected']:
   sel('hold',h);ck(name+' '+h+' 차단',not visible('retire'))
  sel('hold','none');act('retire');ck(name+' 폐기 후보','승인 대기' in state() and '사용 중지' in state());act('approve');act('sync');ck(name+' 논리 폐기','논리 폐기' in state() and not visible('retire'))
 reset();act('stop');act('sync');ck('단건 범위','사용 중지' in state() and '사용 중지' not in state(1))
 for scope in ['selected','domain']:
  reset();act('stop');row(0,False);row(1,True);act('stop');row(0,scope=='selected');sel('scope',scope);act('sync');ck(scope+' 범위','사용 중지' in state() and '사용 중지' in state(1))
  if scope=='selected':act('retire');act('sync');ck('선택 두 건 폐기','논리 폐기' in state() and '논리 폐기' in state(1))
 reset();act('stop');sel('area',2);act('stop');sel('scope','all');click('sync');ck('전체 범위 실제 타 메뉴 후보','후보 2건' in text('confirm-detail') and 'Adapter 목록' in text('confirm-detail') and 'API 목록' in text('confirm-detail'));click('execute');ck('전체 API 적용','사용 중지' in state());sel('area',1);ck('전체 Adapter 적용','사용 중지' in state())
 reset();act('stop');sel('area',2);sel('policy','required');act('stop');sel('area',1);sel('scope','all');ck('전체 미승인 차단',not enabled('sync'));sel('scope','one');ck('독립 단건 진행',enabled('sync'))
 reset();act('stop');sel('outcome','prepare');act('sync');ck('준비 실패 현재 유지','적용 대기' in state() and not visible('retire'));sel('count',0);sel('outcome','ok');act('sync');ck('0대 미적용','대상 서버 없음' in text('reason') and not visible('retire'));sel('count',2);sel('outcome','partial');act('sync');ck('부분 ACK 삭제 금지',not visible('retire') and visible('recheck'));page.screenshot(path=str(O/'ui-review/screenshots/lifecycle-partial-r116.png'),full_page=True);sel('outcome','ok');act('recheck');ck('기존 세대 확인',visible('retire'));click('membership');ck('boot 변경 삭제 금지',not visible('retire'));act('recheck');ck('최신 boot 확인',visible('retire'));sel('count',3);ck('증설 삭제 금지',not visible('retire'));act('recheck');ck('증설 ACK 확인',visible('retire'))
 reset();act('stop');sel('outcome','lost');act('sync');ck('응답 유실 재실행·삭제 금지',not enabled('sync') and not visible('retire') and '실효 상태 미확인' in state());sel('outcome','ok');act('recheck');ck('결과 확인 후 삭제 가능',visible('retire'));click('retire');page.evaluate("document.getElementById('hold').value='ref'");click('execute');ck('확인 후 참조 변경 차단','409' in text('reason'));sel('hold','none');click('retire');click('cancel');ck('취소 후보 미생성',visible('retire'));click('retire');page.evaluate("document.getElementById('permission').value='read'");click('execute');ck('권한 회수 경쟁 차단','409' in text('reason') and not visible('retire'))
 reset();act('stop');act('sync');row(1,True);ck('복수 선택 중 활성 한 건 삭제 차단',not visible('retire'))
 reset();sel('hold','active');act('stop');act('sync');ck('진행 거래 중 신규 유입 중지 허용·삭제 금지','사용 중지' in state() and not visible('retire'));sel('hold','none');ck('진행 거래 안전 종료 후 폐기 허용',visible('retire'));page.screenshot(path=str(O/'ui-review/screenshots/lifecycle-ready-r116.png'),full_page=True)
 for w in [390,768,1400]:
  page.set_viewport_size({'width':w,'height':900});ck(f'{w}px 가로 넘침 없음',page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
 page.set_viewport_size({'width':390,'height':900});page.screenshot(path=str(O/'ui-review/screenshots/lifecycle-mobile-r116.png'),full_page=True);ck('스크립트 오류 없음',not errors);b.close()
result={'scope':'C250 독립 HTML 설계 시안, 실제 React/서버/DB/노드 미검증','status':'PASS','menu_areas':32,'release_areas':len(release),'security_navigation_areas':len(security+nav),'other_areas':len(other),'pass_count':len(results),'tests':results,'errors':errors};(O/'r116-lifecycle-preview-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print('PASS',len(results))

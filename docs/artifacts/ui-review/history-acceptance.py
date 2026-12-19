"""02 B 원천표 기반 이력 기간/조건/상세/복귀 시험. 실제 서버 조회는 별도."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from docx import Document
import json,re
qa=Path(__file__).parent;root=qa.parents[2];doc=Document(next(root.glob('JAG-02*.docx')))
for idx in [387,428,429]:
 t=doc.tables[idx];print(idx,len(t.rows),[c.text for c in t.rows[0].cells],flush=True)
source={k:[[c.text for c in r.cells] for r in doc.tables[i].rows[1:]] for k,i in [('거래 로그 조회',387),('인증 이력',428),('관리자 작업 이력',429)]}
checks=[];errors=[]
def ok(n,v):
 assert v,n
 checks.append(n)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000);page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((root/'admin-ui/preview.html').read_text(),timeout=10000)
 page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('tbody tr').first.wait_for()
 def nav(n):
  page.locator('.nav-item').filter(has_text=re.compile('^'+n+'$')).click();page.get_by_role('heading',name=n,exact=True).wait_for();page.locator('.history-search').wait_for()
 def field(n):return page.locator('.history-search').get_by_label(n,exact=True)
 def button(n):return page.get_by_role('button',name=n,exact=True)
 def rows():return page.locator('tbody tr').evaluate_all('(rs)=>rs.map(r=>Array.from(r.querySelectorAll("td"),c=>c.textContent))')
 def count():return int(page.locator('.list-meta b').inner_text())
 def apply():button('조회').click()
 def period(a,z):field('시작 일시').fill(a);field('종료 일시').fill(z);apply()
 def reset():button('검색 조건 초기화').click()
 nav('관리자 작업 이력');audit=source['관리자 작업 이력'];ok('최근 1시간 19건',count()==19 and rows()==audit[11:]);field('시작 일시').fill('2026-12-12T18:00');ok('조회 전 결과 유지',count()==19);apply();ok('확장 기간 30건',count()==30 and rows()==audit[:20]);button('다음').click();ok('확장 2페이지',rows()==audit[20:]);apply();ok('새 조회 첫 페이지',rows()==audit[:20]);period('2026-12-13T00:30:01','2026-12-13T00:30:02');ok('시작 포함 종료 제외',rows()==[audit[13]]);page.locator('tbody .text-link').first.click();ok('상세 원천값',page.locator('.details dd').all_text_contents()==audit[13]);page.locator('.record-head button').first.click();ok('상세 복귀 기간 유지',rows()==[audit[13]])
 for n,a,z in [('동일 시각','2026-12-13T00:30:01','2026-12-13T00:30:01'),('역순','2026-12-13T00:30:02','2026-12-13T00:30:01'),('24시간 초과','2026-12-12T00:30','2026-12-13T00:31'),('시작 누락','','2026-12-13T00:31')]:
  period(a,z);ok(n+' 오류 및 기존 결과 유지',page.locator('.history-search [role=alert]').is_visible() and rows()==[audit[13]])
 period('2026-12-12T00:31','2026-12-13T00:31');ok('정확히 24시간 허용',count()==30 and not page.locator('.history-search [role=alert]').count());field('행위자').fill('audit01');field('행위 유형').select_option('API 조회');apply();expected=[r for r in audit if r[2]=='audit01' and r[3]=='API 조회'];ok('행위자와 행위 AND',count()==len(expected) and rows()==expected);field('행위자').fill('audit');apply();ok('행위자 부분 ID 배제',count()==0);reset();ok('기간 초기화',count()==19 and rows()==audit[11:]);page.screenshot(path=str(qa/'screenshots/audit-period-r99.png'))
 nav('인증 이력');auth=source['인증 이력'];ok('인증 기본 30건',count()==30 and rows()==auth[:20]);client=auth[0][2];status=auth[0][5];field('Client ID').fill(client);field('인증 결과').select_option(status);apply();expected=[r for r in auth if r[2]==client and r[5]==status];ok('Client와 결과 AND',count()==len(expected) and rows()==expected[:20]);field('Client ID').fill(client[:-1]);apply();ok('Client ID 정확 일치',count()==0);reset();period('2026-12-13T00:29:55.123','2026-12-13T00:29:55.124');ok('밀리초 경계',rows()==[auth[0]]);reset();ok('인증 초기화',count()==30)
 nav('거래 로그 조회');tx=source['거래 로그 조회'];ok('거래 기본 30건',count()==30 and rows()==tx[:20]);field('API 검색값').fill(tx[0][1]);apply();expected=[r for r in tx if r[1]==tx[0][1]];ok('API ID 정확 검색',count()==len(expected) and rows()==expected[:20]);field('API 검색값').fill(tx[0][1][:-1]);apply();ok('API 부분 ID 배제',count()==0);field('API 식별 조건').select_option('name');ok('검색 기준 변경 입력 초기화',field('API 검색값').input_value()=='');field('API 검색값').fill('주문 등록');apply();ok('API 이름 검색',count()==len(expected) and rows()==expected[:20]);field('API 식별 조건').select_option('url');field('API 검색값').fill('/v1/orders');apply();ok('수신 URI 검색',count()>0 and all(r[1].startswith('API-ORD') for r in rows()));field('거래 상태').select_option('결과 불명');apply();ok('상태 AND',count()>0 and all(r[6].endswith('결과 불명') for r in rows()));reset();ok('거래 초기화',count()==30);page.screenshot(path=str(qa/'screenshots/transaction-period-r99.png'))
 for name in source:
  page.set_viewport_size({'width':1440,'height':960});nav(name);page.set_viewport_size({'width':390,'height':844});ok(name+' 모바일 가로 경계',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));page.set_viewport_size({'width':1440,'height':960})
 ok('브라우저 오류 없음',not errors);b.close()
(qa/'history-acceptance-result.json').write_text(json.dumps({'scope':'02 원천 3개 이력의 기간/기본 검색/상세 복귀 검토 HTML; 실제 BE 및 상세 전용 조작 제외','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS',len(checks))

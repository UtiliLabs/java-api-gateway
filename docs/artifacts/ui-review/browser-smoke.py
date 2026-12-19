"""로컬 브라우저 메모리 렌더링 시험. 파일 탐색 정책 제약 때문에 HTML 직접 열기 시험과 구분한다."""
import os
from pathlib import Path
import json,re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[3]
base=root/'.jag-local/admin-ui-review'
source=(root/'admin-ui/src/app/router/catalog.ts').read_text()
screens=json.loads(re.search(r'screens:Screen\[\] = (\[.*?\]);',source,re.S)[1])
html='<html lang="ko"><head><meta charset="utf-8"><style>'+(base/'theme.css').read_text()+'</style></head><body><div id="root"></div>'+''.join('<script>'+(base/f).read_text()+'</script>' for f in ['react.js','react-dom.js','app.js'])+'</body></html>'
passed=[]; errors=[]; screenshots=Path(__file__).parent/'screenshots'; screenshots.mkdir(exist_ok=True)
def ok(name,condition):
    assert condition,name
    passed.append(name)
    print(name,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(2500)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.set_content(html);ok('로그인 안내 및 임시 계정 비노출',all(x not in page.locator('body').inner_text() for x in ['검토 모드','review-only',os.environ['JAG_REVIEW_PASSWORD']]));page.screenshot(path=str(screenshots/'login.png'))
    def login(password):
        page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(password);page.locator('.login-button').click()
    login('wrong');page.locator('[role=alert]').wait_for();ok('잘못된 비밀번호 거부', '일치하지' in page.locator('[role=alert]').inner_text());ok('비밀번호 입력 제거',page.locator('input[name=password]').input_value()=='')
    login(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.nav-item').first.wait_for();page.locator('tbody tr').first.wait_for();ok('로그인 후 검토 안내 비노출',all(x not in page.locator('body').inner_text() for x in ['검토 모드','합성 데이터','검토 표본']));ok('로그인 및 대시보드',page.locator('h1').inner_text()=='대시보드');page.screenshot(path=str(screenshots/'dashboard.png'))
    def visit(item):
        page.locator('.nav-item').filter(has_text=re.compile('^'+re.escape(item['title'])+'$')).click();page.locator('tbody tr').first.wait_for()
        if item['id']=='notifications':
            page.get_by_role('button',name='발송 규칙',exact=True).click();page.locator('thead th').first.wait_for();page.locator('tbody tr').first.wait_for()
    for s in screens[:28]:
        visit(s);ok('목록:'+s['id'],page.locator('h1').inner_text()==s['title']);page.locator('tbody tr .text-link').first.click();page.locator('.record-page').wait_for();ok('상세:'+s['id'],page.locator('.record-page .details dd').count()==len(s['columns']));page.locator('.record-head button').click();page.locator('.record-page').wait_for(state='detached');ok('복귀:'+s['id'],page.locator('.record-page').count()==0)
        ok('페이지 가로 넘침 없음:'+s['id'],page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    for main,other in [('adapters','TGT Adapter'),('log-settings','파일 로그')]:
        visit(next(x for x in screens if x['id']==main));page.locator('.tabs button').filter(has_text=other).click();page.locator('tbody tr').first.wait_for();ok('내부탭:'+other,page.locator('h1').inner_text()==other);page.locator('tbody tr .text-link').first.click();page.locator('.record-page').wait_for();ok('내부탭 상세:'+other,page.locator('.record-page').count()==1);page.locator('.record-head button').click()
    visit(next(x for x in screens if x['id']=='apis'));page.screenshot(path=str(screenshots/'api-list.png'));ok('기본 페이지 크기 20',page.locator('select[aria-label="페이지당 건수"]').input_value()=='20');ok('페이지 크기 선택값',page.locator('select[aria-label="페이지당 건수"] option').all_text_contents()==['10','20','30','50','100']);page.locator('input[aria-label="통합 검색"]').fill('NO_MATCH_123');ok('검색 결과 없음',page.locator('tbody tr').count()==0);page.get_by_role('button',name='초기화',exact=True).click();ok('검색 초기화',page.locator('tbody tr').count()==20);page.get_by_role('button',name='다음',exact=True).click();ok('다음 페이지',page.locator('[aria-label="현재 페이지"]').inner_text().startswith('2'));page.get_by_role('button',name='이전',exact=True).click();page.locator('thead button').first.click();ok('정렬', '↑' in page.locator('thead button').first.inner_text());page.get_by_role('button',name='컬럼 설정',exact=True).click();page.locator('.column-menu input').nth(1).uncheck();ok('컬럼 숨김',page.locator('thead th').count()==5);page.get_by_role('button',name='기본 컬럼 복원',exact=True).click();ok('컬럼 복원',page.locator('thead th').count()==6)
    page.locator('tbody tr .text-link').first.click();page.screenshot(path=str(screenshots/'api-detail.png'));page.get_by_role('button',name='복사등록',exact=True).click();ok('복사 식별자 초기화',page.locator('.form-grid input').first.input_value()=='');page.locator('.form-grid input').first.fill('REVIEW-COPY-01');page.get_by_role('button',name='저장 확인',exact=True).click();page.get_by_role('button',name='확인 · 저장',exact=True).click();page.locator('.success-notice').wait_for();page.locator('input[aria-label="통합 검색"]').fill('REVIEW-COPY-01');ok('복사 후보 저장',page.locator('tbody tr').count()==1);page.locator('tbody tr .text-link').first.click();page.get_by_role('button',name='수정',exact=True).click();page.locator('.form-grid input').nth(1).fill('수정 검토');page.get_by_role('button',name='저장 확인',exact=True).click();page.get_by_role('button',name='확인 · 저장',exact=True).click();page.locator('.success-notice').wait_for();ok('수정 후보 저장','수정 검토' in page.locator('tbody').inner_text());page.locator('tbody tr .text-link').first.click();page.get_by_role('button',name='복사등록',exact=True).click();page.locator('.form-grid input').first.fill('REVIEW-COPY-01');page.get_by_role('button',name='저장 확인',exact=True).click();page.get_by_role('button',name='확인 · 저장',exact=True).click();page.locator('[role=alert]').wait_for();ok('중복 식별자 거절','이미 존재' in page.locator('[role=alert]').inner_text());page.locator('.record-footer').get_by_role('button',name='취소',exact=True).click();page.get_by_role('alertdialog').get_by_role('button',name='변경 취소',exact=True).click();ok('취소 복귀',page.locator('.record-page').count()==0)
    # 편집 중 메뉴 이동 취소, 입력 유지, 변경 폐기 후 이동.
    page.get_by_role('button',name='＋ 신규 등록').click();page.locator('.form-grid input').first.fill('UNSAVED-01');page.locator('.nav-item').filter(has_text=re.compile('^대시보드$')).click();page.get_by_role('alertdialog').wait_for();ok('미저장 이동 확인',page.get_by_role('alertdialog').is_visible());ok('모달 배경 inert',page.locator('.shell').evaluate('e=>e.parentElement.inert'));page.keyboard.press('Escape');ok('이탈 취소 후 입력 보존',page.locator('.form-grid input').first.input_value()=='UNSAVED-01');page.locator('.nav-item').filter(has_text=re.compile('^대시보드$')).click();page.get_by_role('alertdialog').get_by_role('button',name='변경 취소').click();ok('미저장 폐기 후 메뉴 이동',page.locator('h1').inner_text()=='대시보드');
    for routeid in ['adapters','adapters-tgt','apis']:
        visit(next(x for x in screens if x['id']==('adapters' if routeid=='adapters-tgt' else routeid)));
        if routeid=='adapters-tgt':
            page.locator('.tabs button').filter(has_text='TGT Adapter').click();page.locator('tbody tr').first.wait_for()
        page.get_by_role('button',name='＋ 신규 등록').click();fields=page.locator('.form-grid input');newid='TEST-'+routeid
        for i in range(fields.count()):fields.nth(i).fill(newid if i==0 else '검토값 '+str(i))
        page.get_by_role('button',name='저장 확인',exact=True).click();page.get_by_role('button',name='확인 · 저장',exact=True).click();page.locator('.success-notice').wait_for();page.locator('input[aria-label="통합 검색"]').fill(newid);ok('신규 후보:'+routeid,page.locator('tbody tr').count()==1)
    page.locator('.account').click();page.get_by_role('button',name='내 계정',exact=True).click();ok('내 계정',page.locator('h1').inner_text()=='내 계정');page.locator('.account').click();page.locator('.account-menu').get_by_role('button',name='로그아웃',exact=True).click();page.get_by_role('alertdialog').get_by_role('button',name='취소',exact=True).click();ok('로그아웃 취소 후 세션 유지',page.locator('h1').inner_text()=='내 계정');page.locator('.account').click();page.locator('.account-menu').get_by_role('button',name='로그아웃',exact=True).click();page.get_by_role('alertdialog').get_by_role('button',name='로그아웃',exact=True).click();page.locator('.login-card').wait_for();ok('로그아웃',page.locator('.shell').count()==0)
    for w in [1024,390]:
        page.set_viewport_size({'width':w,'height':820});page.set_content(html);login(os.environ['JAG_REVIEW_PASSWORD']);page.locator('tbody tr').first.wait_for();ok(f'대시보드 가로 넘침 없음:{w}',page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'));page.screenshot(path=str(screenshots/f'dashboard-{w}.png'))
    ok('브라우저 JS 오류 없음',not errors);b.close()
result={'mode':'Chromium in-memory, local React 16.0.0 UMD, not React19/AntD6 or file navigation','passed':len(passed),'checks':passed,'errors':errors}
(Path(__file__).parent/'browser-smoke-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps({'passed':len(passed),'errors':errors},ensure_ascii=False))

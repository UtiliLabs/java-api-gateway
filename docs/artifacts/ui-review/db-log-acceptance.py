"""최종 단일 HTML에서 DB 공통 정책의 활성/후보 분리, 검증, 확인, 저장·취소를 실제 조작한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parents[3];here=Path(__file__).parent;checks=[];errors=[]
def ok(name,condition):
    assert condition,name;checks.append(name);print(name,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000)
    page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((root/'admin-ui/preview.html').read_text(),timeout=10000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('tbody tr').first.wait_for()
    page.get_by_role('button',name='로그 설정',exact=True).click();page.get_by_role('button',name='LOG-DEFAULT',exact=True).click();page.get_by_role('button',name='공통 정책 수정',exact=True).wait_for()
    active=page.locator('.db-policy-summary').first;initial=active.inner_text()
    ok('현재 활성 표본','평문' in initial and '30일' in initial and '65536 byte' in initial and '03:00' in initial)
    ok('최초 변경 후보 없음','저장된 후보가 없습니다' in page.locator('.db-policy').inner_text())
    ok('공통 정책 두 번째 등록 금지',page.get_by_role('button',name='복사등록',exact=True).count()==0)
    page.get_by_role('button',name='공통 정책 수정').click();form=page.locator('.db-policy-editor');mode=form.locator('select').nth(0);req=form.locator('select').nth(1);res=form.locator('select').nth(2)
    ok('동일 값 저장 금지',page.get_by_role('button',name='후보 저장 확인').is_disabled())
    # 상위 OFF 및 ENCRYPTED 조건부 입력, 활성 설정 불변
    mode.select_option('OFF');ok('공통 OFF 요청/응답 미저장', '요청 미저장 / 응답 미저장' in form.inner_text() and form.locator('select').nth(3).is_disabled() and form.locator('select').nth(4).is_disabled());ok('OFF 영향 설명','필수 권위 상태와 과거 기록은 유지' in form.inner_text());ok('활성 설정 미변경',active.inner_text()==initial)
    mode.select_option('ENCRYPTED');req.select_option('OFF');res.select_option('PLAIN');ok('암호화 공통 방향 OFF 유지','요청 미저장 / 응답 암호화' in form.inner_text() and form.locator('select').nth(3).is_disabled() and form.locator('select').nth(4).is_enabled())
    retention=form.locator('input[type=number]').nth(0);retention.fill('0');page.get_by_role('button',name='설정 검증',exact=True).click();page.locator('.db-policy [role=alert]').wait_for();ok('잘못된 보존 기간 거절','보존 기간' in page.locator('.db-policy [role=alert]').inner_text() and retention.input_value()=='0')
    retention.fill('45');page.get_by_role('button',name='설정 검증',exact=True).click();page.locator('.db-policy .success-notice').wait_for();ok('검증 성공, 저장 없음','검증 완료' in page.locator('.db-policy .success-notice').inner_text() and '저장된 후보가 없습니다' in page.locator('.db-policy-compare').inner_text())
    page.get_by_role('button',name='후보 저장 확인').click();ok('확인 중 입력 고정',retention.is_disabled());page.get_by_role('button',name='계속 편집').click();ok('저장 취소 입력 보존',retention.input_value()=='45' and retention.is_enabled())
    page.get_by_role('button',name='편집 취소').click();page.get_by_role('alertdialog').wait_for();page.keyboard.press('Escape');ok('이탈 취소 입력 보존',retention.input_value()=='45')
    page.get_by_role('button',name='후보 저장 확인').click();page.get_by_role('button',name='확인 · 후보 저장').click();page.get_by_text('저장 후보 · 미적용',exact=True).wait_for();candidate=page.locator('.db-policy-summary').nth(1);ok('후보 저장 및 이전 활성 유지','45일' in candidate.inner_text() and '암호화' in candidate.inner_text() and active.inner_text()==initial)
    page.screenshot(path=str(here/'screenshots/db-log-candidate-r100.png'))
    page.locator('.record-head button').click();page.locator('.record-page').wait_for(state='detached');ok('목록 활성 정책 1건 유지',page.locator('tbody tr').count()==1 and '평문' in page.locator('tbody').inner_text() and '30일' in page.locator('tbody').inner_text())
    page.get_by_role('button',name='LOG-DEFAULT',exact=True).click();page.get_by_text('저장 후보 · 미적용',exact=True).wait_for();ok('후보 재조회','45일' in page.locator('.db-policy-summary').nth(1).inner_text());page.get_by_role('button',name='공통 정책 수정').click();ok('기존 후보에서 편집 시작',page.locator('.db-policy-editor input[type=number]').first.input_value()=='45');page.locator('.db-policy-editor input[type=number]').first.fill('60')
    page.get_by_role('button',name='편집 취소').click();page.get_by_role('alertdialog').get_by_role('button',name='변경 취소').click();ok('변경 폐기 후 이전 후보 유지','45일' in page.locator('.db-policy-summary').nth(1).inner_text() and page.locator('.db-policy-editor').count()==0)
    for w in [1024,390]:
        page.set_viewport_size({'width':w,'height':900});page.get_by_role('button',name='공통 정책 수정').click();ok(f'편집 가로 경계 {w}',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));page.get_by_role('button',name='편집 취소').click()
    page.set_viewport_size({'width':1440,'height':960});ok('브라우저 오류 없음',not errors);b.close()
(here/'db-log-acceptance-result.json').write_text(json.dumps({'scope':'공통 DB 로그 정책 상세·편집·검증·후보 저장 및 취소/복귀, 실제 적용/DB/엑셀/예외등록 제외','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS',len(checks))

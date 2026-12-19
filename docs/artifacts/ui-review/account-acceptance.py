"""본인 계정 조작 수용시험: 최종 HTML 본문, Chromium, 메모리 대역. 운영 인증 시험 아님."""
import os
from pathlib import Path
import json, re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[3]
html=(root/'admin-ui/preview.html').read_text()
base=root/'.jag-local/admin-ui-review'; out=Path(__file__).parent
checks=[]; errors=[]
def ok(label,condition):
    assert condition,label
    checks.append(label)
    print(label,flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    btn=lambda name:page.get_by_role('button',name=name,exact=True)
    def login(password,expect_success=True):
        page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(password);btn('로그인').click()
        if expect_success:page.locator('.shell').wait_for()
        else:page.locator('.login-card [role=alert]').wait_for()
    def account():
        page.locator('.account').click();page.locator('.account-menu').get_by_role('button',name='내 계정',exact=True).click();page.get_by_role('heading',name='내 계정 정보',exact=True).wait_for()
    def profile_values():return page.locator('.account-panel').first.locator('dl').inner_text()
    def field(k,v):page.locator('#account-'+k).fill(v)
    def discard():
        btn('취소').click();page.get_by_role('alertdialog').get_by_role('button',name='변경 취소',exact=True).click();page.get_by_role('heading',name='내 계정 정보',exact=True).wait_for()
    old=os.environ['JAG_REVIEW_PASSWORD'];new='Temporary-review-2026!'
    page.set_content(html);login(old);account()
    initial=profile_values();ok('보호된 프로필 조회','admin@example.invalid' not in initial and '010-0000-0000' not in initial and 'ADM-***' in initial)
    ok('현재/다른 세션 표시',page.locator('.account-workspace tbody tr').count()==2)
    page.screenshot(path=str(out/'screenshots/account-profile.png'))
    btn('정보 수정').click();ok('허용 필드 및 보호 원문 미복사',page.locator('#account-name').input_value()=='' and page.locator('#account-mode-email').input_value()=='keep' and page.locator('#account-mode-phone').input_value()=='keep' and page.locator('#account-id').count()==0)
    btn('저장 확인').click();ok('직원명 필수','1~80자' in page.locator('#error-name').inner_text())
    field('name','새 관리자');page.locator('#account-mode-email').select_option('set');field('email','bad');btn('저장 확인').click();ok('이메일 오류','올바른 이메일' in page.locator('#error-email').inner_text())
    field('email','next@example.invalid');page.locator('#account-mode-phone').select_option('set');field('phone','12');btn('저장 확인').click();ok('전화 오류','3~32자' in page.locator('#error-phone').inner_text())
    field('phone','010-1111-2222');btn('저장 확인').click();page.locator('#account-current').wait_for();ok('재인증 단계',page.locator('#account-current').get_attribute('type')=='password')
    field('current','wrong');btn('확인 · 저장').click();page.locator('[role=alert]').wait_for();ok('재인증 실패와 비밀 제거',page.locator('#account-current').input_value()=='' and '현재 비밀번호' in page.locator('[role=alert]').inner_text())
    discard();ok('실패/취소 후 원본 보존',profile_values()==initial)
    btn('정보 수정').click();field('name','새 관리자');page.locator('#account-mode-email').select_option('set');field('email','next@example.invalid');page.locator('#account-mode-phone').select_option('clear');btn('저장 확인').click();page.locator('#account-current').wait_for();page.screenshot(path=str(out/'screenshots/account-reauth.png'));field('current',old);btn('확인 · 저장').click();page.get_by_role('heading',name='내 계정 정보',exact=True).wait_for();v=profile_values();ok('프로필 변경 및 명시 삭제','새****' in v and 'n***@example.invalid' in v and '010-1111-2222' not in v and '***-****-' not in v)
    page.locator('.account').click();ok('상단 프로필 동기화','새****' in page.locator('.account-menu').inner_text());page.locator('.account').click()
    btn('정보 수정').click();field('name','다른 이름');page.locator('.nav-item').filter(has_text=re.compile('^대시보드$')).click();page.get_by_role('alertdialog').wait_for();page.keyboard.press('Escape');ok('미저장 이동 취소',page.locator('#account-name').input_value()=='다른 이름');discard();ok('취소 후 저장값 유지','새****' in profile_values())
    btn('세션 종료').click();btn('종료 확인').click();ok('세션 종료 사유 필수','1~500자' in page.locator('#error-reason').inner_text());field('reason','검토 종료');field('current','wrong');btn('종료 확인').click();btn('확인 · 세션 종료').click();page.locator('[role=alert]').wait_for();ok('세션 종료 재인증 실패',page.locator('#account-current').input_value()=='');discard();ok('실패 후 다른 세션 유지',page.locator('.account-workspace tbody tr').count()==2)
    btn('세션 종료').click();field('reason','검토 종료');field('current',old);btn('종료 확인').click();btn('확인 · 세션 종료').click();page.get_by_role('heading',name='내 계정 정보',exact=True).wait_for();ok('다른 세션만 종료',page.locator('.account-workspace tbody tr').count()==1 and '현재 세션' in page.locator('.account-workspace tbody').inner_text())
    btn('비밀번호 변경').click();btn('변경 확인').click();ok('비밀번호 필수 검증',page.locator('#error-current').count()==1 and page.locator('#error-next').count()==1 and page.locator('#error-confirmation').count()==1)
    field('current',old);field('next',old);field('confirmation',old);btn('변경 확인').click();ok('같은 비밀번호 거절',page.locator('#error-next').count()==1)
    field('next',new);field('confirmation','mismatch');btn('변경 확인').click();ok('비밀번호 확인 불일치 거절',page.locator('#error-confirmation').count()==1)
    field('current','wrong');field('confirmation',new);btn('변경 확인').click();btn('확인 · 비밀번호 변경').click();page.locator('[role=alert]').wait_for();ok('비밀번호 재인증 실패 및 비밀 폐기',all(page.locator('#account-'+k).input_value()=='' for k in ('current','next','confirmation')))
    discard();btn('비밀번호 변경').click();field('current',old);field('next',new);field('confirmation',new);btn('변경 확인').click();field('next',new+'2');ok('확인 후 입력 변경 시 재확인',btn('확인 · 비밀번호 변경').count()==0);field('next',new);btn('변경 확인').click();page.screenshot(path=str(out/'screenshots/account-password-confirm.png'));btn('확인 · 비밀번호 변경').click();page.locator('.login-card').wait_for();ok('변경 성공 보호화면 제거','새 비밀번호로 로그인' in page.locator('.login-card').inner_text() and page.locator('.shell').count()==0 and page.locator('input[name=password]').input_value()=='')
    login(old,False);ok('이전 비밀번호 거부',page.locator('.login-card [role=alert]').is_visible());login(new);account();ok('새 비밀번호 로그인 및 프로필 유지','새****' in profile_values());ok('기존 세션 폐기',page.locator('.account-workspace tbody tr').count()==1)
    page.set_viewport_size({'width':390,'height':844});page.get_by_role('button',name='메뉴 펼치기').wait_for();ok('모바일 전환 자동 메뉴 접힘',page.locator('.shell.nav-collapsed').count()==1);page.get_by_role('button',name='메뉴 펼치기').click();page.get_by_role('button',name='메뉴 접기').click();ok('계정 좁은 화면 가로 넘침 없음',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));page.screenshot(path=str(out/'screenshots/account-mobile.png'))
    btn('비밀번호 변경').click();ok('비밀번호 좁은 화면 가로 넘침 없음',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));btn('취소').click()
    ok('최종 HTML CSP 및 JavaScript 오류 없음',not errors)
    # 실패 대역 주입: 실제 운영 네트워크가 아닌 예외 제어 검증
    bundle=(base/'app.js').read_text();bundle=bundle.replace('const port=require("review/mock-port.ts").createReviewPort();','const port=require("review/mock-port.ts").createReviewPort();const signOut=port.signOut;let fail=true;port.signOut=async()=>{if(fail){fail=false;throw new Error("test failure");}return signOut();};')
    injected='<html lang="ko"><head><style>'+(base/'theme.css').read_text()+'</style></head><body><div id="root"></div>'+''.join('<script>'+x+'</script>' for x in [(base/'react.js').read_text(),(base/'react-dom.js').read_text(),bundle])+'</body></html>'
    page.close();page=browser.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000);page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);page.set_content(injected);login(old);page.locator('.account').click();page.locator('.account-menu').get_by_role('button',name='로그아웃',exact=True).click();page.get_by_role('alertdialog').get_by_role('button',name='로그아웃',exact=True).click();page.locator('.session-lock').wait_for();ok('로그아웃 실패 시 보호 화면 제거 및 재시도','확인하지 못했습니다' in page.locator('.session-lock').inner_text() and page.locator('.shell').count()==0);btn('다시 시도').click();page.locator('.login-card').wait_for();ok('로그아웃 재시도 성공',page.locator('.shell').count()==0);ok('실패 주입 JS 오류 없음',not errors)
    browser.close()
(out/'account-acceptance-result.json').write_text(json.dumps({'scope':'review-only Chromium; final preview.html plus injected logout failure; not React19/AntD6 or BE','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2))
print('PASS',len(checks),flush=True)

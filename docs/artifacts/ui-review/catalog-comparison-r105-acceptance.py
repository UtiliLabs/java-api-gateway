"""Final preview HTML: catalog changes, common message consumption, UI safety; no DB/real node claims."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re
root=Path(__file__).resolve().parents[3];qa=Path(__file__).parent
checks=[];errors=[]
def check(name,value):
    assert value,name
    checks.append(name)
    print(name,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(6000);page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'admin-ui/preview.html').read_text(),timeout=10000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click()
    page.locator('.nav-item').filter(has_text=re.compile('^공통 메시지 관리$')).wait_for()
    check('메뉴 30개 및 신규 설정 그룹 표시',page.locator('.nav-item').count()==30)
    def nav(name):page.locator('.nav-item').filter(has_text=re.compile('^'+re.escape(name)+'$')).click();page.locator('tbody tr').first.wait_for()
    def btn(name,scope=None):return (scope or page).get_by_role('button',name=name,exact=True)
    def detail(id):
        page.get_by_label('식별 코드',exact=True).fill(id);page.locator('tbody .text-link').filter(has_text=re.compile('^'+re.escape(id)+'$')).click();page.locator('.record-page').wait_for()
    def record():return page.locator('.record-page')
    def back():record().locator('.record-head button').click();record().wait_for(state='detached')
    def logout_prompt(expected):
        page.locator('.account').click();btn('로그아웃',page.locator('.account-menu')).click();dialog=page.get_by_role('alertdialog');dialog.wait_for();check('공통 로그아웃 문구: '+expected,expected in dialog.inner_text());btn('취소',dialog).click()
    nav('공통 메시지 관리');check('목록 표출 및 원천 영역',page.locator('thead th').all_text_contents()==['식별 코드','그룹','이름','표시 내용','사용 여부','적용 상태','참조 수']);page.screenshot(path=str(qa/'screenshots/common-messages-r105.png'))
    detail('UI.LOGOUT_CONFIRM');check('기존 활성/후보 분리','로그아웃하시겠습니까?' in record().inner_text() and '변경 후보' in record().inner_text());btn('수정',record()).click();check('고정 ID·그룹·사용여부 잠금',record().locator('input').nth(0).is_disabled() and record().locator('input').nth(1).is_disabled() and record().locator('select').is_disabled())
    record().locator('textarea').fill('<b>잘못된 문구</b>');btn('검증',record()).click();record().locator('[role=alert]').wait_for();check('HTML 문구 거절','입력값을 확인하세요' in record().inner_text())
    record().locator('textarea').fill('관리자 세션을 종료할까요?');btn('검증',record()).click();record().get_by_text('입력 검증 완료',exact=True).wait_for();check('정상 검증',True);btn('저장 확인',record()).click();btn('확인 · 저장',record()).wait_for();check('후보 저장 전 확인','현재 운영값은 유지' in record().inner_text());page.screenshot(path=str(qa/'screenshots/message-editor-r105.png'));btn('확인 · 저장',record()).click();record().wait_for(state='detached');check('후보 저장 결과',page.get_by_text('변경 후보가 저장되었습니다. 운영값은 변경되지 않았습니다.',exact=True).is_visible())
    logout_prompt('로그아웃하시겠습니까?')
    detail('UI.LOGOUT_CONFIRM');check('후보·활성 비교','로그아웃하시겠습니까?' in record().inner_text() and '관리자 세션을 종료할까요?' in record().inner_text());btn('동기화',record()).click();btn('취소',record()).click();check('적용 취소 후보 보존',btn('동기화',record()).is_visible());btn('동기화',record()).click();btn('확인 · 적용',record()).click();record().wait_for(state='detached');logout_prompt('관리자 세션을 종료할까요?')
    detail('UI.LOGOUT_CONFIRM');check('적용 세대 및 후보 제거','로컬 적용 세대 2' in record().inner_text() and btn('동기화',record()).count()==0);back()
    nav('공통 코드 관리');check('기존 시스템 코드 조회',page.get_by_text('검색 결과',exact=False).count()>0);page.screenshot(path=str(qa/'screenshots/common-codes-r105.png'));detail('ADAPTER_KIND.SRC');btn('수정',record()).click();check('시스템 코드 불변',record().locator('input').nth(1).is_disabled() and record().locator('select').is_disabled());record().locator('input').nth(2).fill('수신 Adapter');btn('저장 확인',record()).click();btn('확인 · 저장',record()).click();record().wait_for(state='detached');detail('ADAPTER_KIND.SRC');active=record().get_by_role('region',name='현재 적용값',exact=True);candidate=record().get_by_role('region',name='변경 후보',exact=True);check('활성/후보 이름 각각 표시','수신 Adapter' not in active.inner_text() and '수신 Adapter' in candidate.inner_text());check('활성/후보 사용 여부 각각 표시','사용' in active.inner_text() and '사용' in candidate.inner_text());page.screenshot(path=str(qa/'screenshots/catalog-comparison-r105.png'));btn('동기화',record()).click();btn('확인 · 적용',record()).click();record().wait_for(state='detached');detail('ADAPTER_KIND.SRC');check('표시명 변경·식별자 유지','수신 Adapter' in record().inner_text() and 'ADAPTER_KIND.SRC' in record().inner_text());back()
    page.get_by_label('식별 코드',exact=True).fill('');btn('＋ 신규 등록').click();f=record();f.locator('input').nth(0).fill('BIZ_ORDER');f.locator('input').nth(1).fill('BIZ_ORDER.NEW');f.locator('input').nth(2).fill('신규 주문');f.locator('textarea').fill('신규 업무 분류');btn('저장 확인',f).click();btn('확인 · 저장',f).click();f.wait_for(state='detached');detail('BIZ_ORDER.NEW');check('사용자 코드 신규 후보','변경 후보' in record().inner_text() and btn('동기화',record()).count()==1);check('미적용 신규와 후보 없음 명확히 구별','아직 적용된 값이 없습니다.' in record().get_by_role('region',name='현재 적용값',exact=True).inner_text());btn('동기화',record()).click();btn('확인 · 적용',record()).click();record().wait_for(state='detached');detail('BIZ_ORDER.NEW');check('사용자 코드 적용',btn('동기화',record()).count()==0);check('적용 후 후보 없음 명시','저장된 변경 후보가 없습니다.' in record().get_by_role('region',name='변경 후보',exact=True).inner_text());btn('수정',record()).click();record().locator('select').select_option('미사용');btn('저장 확인',record()).click();btn('확인 · 저장',record()).click();record().wait_for(state='detached');detail('BIZ_ORDER.NEW');active=record().get_by_role('region',name='현재 적용값',exact=True);candidate=record().get_by_role('region',name='변경 후보',exact=True);check('활성 사용/후보 미사용 분리','미사용' not in active.inner_text() and '미사용' in candidate.inner_text());back()
    # 실제 입력/확인/후보 복원 및 복사 흐름: 활성 세대가 불필요하게 바뀌지 않는다.
    detail('BIZ_ORDER.NEW');btn('수정',record()).click();record().locator('select').select_option('사용');btn('저장 확인',record()).click();btn('확인 · 저장',record()).wait_for();check('후보 되돌리기 별도 확인','변경 후보를 현재 적용값으로 되돌릴까요?' in record().inner_text());page.screenshot(path=str(qa/'screenshots/catalog-restore-r105.png'));btn('확인 · 저장',record()).click();record().wait_for(state='detached');check('후보 철회 결과','새 동기화가 필요하지 않습니다.' in page.locator('main').inner_text());detail('BIZ_ORDER.NEW');check('후보 철회 후 동기화 버튼 없음',btn('동기화',record()).count()==0 and '로컬 적용 세대 3' in record().inner_text());btn('수정',record()).click();btn('저장 확인',record()).click();btn('확인 · 저장',record()).click();record().wait_for(state='detached');check('동일값 저장 no-op 안내','변경된 내용이 없습니다.' in page.locator('main').inner_text());detail('BIZ_ORDER.NEW');btn('복사등록',record()).click();check('복사등록 그룹/ID/이름','BIZ_ORDER'==record().locator('input').nth(0).input_value() and ''==record().locator('input').nth(1).input_value() and '신규 주문'==record().locator('input').nth(2).input_value());record().locator('input').nth(1).fill('BIZ_ORDER.COPY');btn('저장 확인',record()).click();btn('확인 · 저장',record()).click();record().wait_for(state='detached');detail('BIZ_ORDER.COPY');check('복사 신규 후보·기존 운영값 없음','아직 적용된 값이 없습니다.' in record().inner_text() and btn('동기화',record()).count()==1);back()
    detail('OBJECT_KIND.COMMON_CODE');check('신규 객체 유형 실제 화면 등록','COMMON_CODE' in record().inner_text());back();detail('OBJECT_KIND.COMMON_MESSAGE');check('신규 메시지 객체 유형 실제 화면 등록','COMMON_MESSAGE' in record().inner_text());back()
    nav('공통 메시지 관리');detail('UI.CATALOG_PREVIEW');check('배포 변수 계약 복사 금지',btn('복사등록',record()).count()==0);back();nav('공통 코드 관리')
    for w in [1024,390]:
        page.set_viewport_size({'width':w,'height':844});check('목록 가로 경계 '+str(w),page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));detail('BIZ_ORDER.NEW');check('상세 가로 경계 '+str(w),page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));back()
    check('실제 JS 오류 없음',not errors);b.close()
(qa/'catalog-management-r105-result.json').write_text(json.dumps({'scope':'검토 HTML의 실제 카탈로그·공통 메시지 조작. 실제 DB/권한·노드 ACK 아님','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n')
print('PASS',len(checks))

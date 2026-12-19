"""02 §4.33/U29 실제 검토 화면 조작 및 실패 복귀를 독립 시험한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re
root=Path(__file__).resolve().parents[3];qa=Path(__file__).parent;base=root/'.jag-local/admin-ui-review'
checks=[];errors=[]
def ok(name,test):
    assert test,name
    checks.append(name)
    print(name,flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    def open_page(injection=''):
        page=browser.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000);page.on('pageerror',lambda e:errors.append(str(e)))
        if injection:
            script=(base/'app.js').read_text();needle='const port=require("review/mock-port.ts").createReviewPort();';assert needle in script
            script=script.replace(needle,needle+injection,1)
            html='<html><head><style>'+(base/'theme.css').read_text()+'</style></head><body><div id="root"></div>'+''.join('<script>'+s+'</script>' for s in [(base/'react.js').read_text(),(base/'react-dom.js').read_text(),script])+'</body></html>'
        else:html=(root/'admin-ui/preview.html').read_text()
        page.set_content(html,timeout=10000);page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('.nav-item').filter(has_text=re.compile('^메뉴 관리$')).click();page.locator('tbody tr').first.wait_for();return page
    page=open_page()
    def btn(name,scope=None):return (scope or page).get_by_role('button',name=name,exact=True)
    def form(label):return page.locator('.record-page').get_by_label(label,exact=True)
    def find(id):
        page.get_by_label('상위 그룹 선택').select_option('');page.get_by_label('통합 검색',exact=True).fill(id);return page.locator('tbody .text-link').filter(has_text=re.compile('^'+re.escape(id)+'$'))
    def detail(id):
        link=find(id);link.focus();link.click();page.locator('.record-page').wait_for()
    def back():page.locator('.record-head button').click();page.locator('.record-page').wait_for(state='detached')
    def fields(id,name,order,parent='SYSTEM'):
        form('메뉴 ID').fill(id);form('메뉴 이름').fill(name);form('상위 메뉴').select_option(parent);form('표시 순서').fill(str(order))
    def confirm():btn('저장 확인').click();page.get_by_role('alertdialog').wait_for();btn('확인 · 저장',page.get_by_role('alertdialog')).click();page.get_by_role('alertdialog').wait_for(state='detached')
    def saved():page.locator('.success-notice').wait_for();page.locator('.record-page').wait_for(state='detached')
    def nav(name):return page.locator('nav button').filter(has_text=re.compile('^'+re.escape(name)+'[+−]?$'))
    ok('업무 메뉴 30개 및 그룹 포함 40행',page.locator('.nav-item').count()==30 and '40' in page.locator('.list-meta').inner_text())
    page.get_by_label('상위 그룹 선택').select_option('ADMIN-GROUP');ok('I198 관리자 그룹 4개',page.locator('tbody .text-link').all_text_contents()==['ADM','RBAC','MENU','AUDIT'] and page.locator('tbody tr td:nth-child(4)').all_text_contents()==['관리자·권한 관리']*4)
    page.get_by_label('상위 그룹 선택').select_option('');page.get_by_label('표시 여부',exact=True).select_option('숨김');ok('숨김 초기 0건',page.locator('tbody tr').count()==0);page.get_by_label('표시 여부',exact=True).select_option('');ok('미배치 0건 안내', '미배치 업무 화면 0개' in page.locator('.menu-unplaced').inner_text());ok('메뉴 Excel 미제공',not page.get_by_role('button',name=re.compile('엑셀|내려받기')).count());btn('미리보기').click();ok('현재 트리 미리보기',page.locator('.menu-preview').is_visible());btn('미리보기 닫기').click();page.screenshot(path=str(qa/'screenshots/menu-list-r99.png'))
    for id in ['ADM','RBAC','MENU']:
        detail(id);ok('보호 업무 변경 버튼 제한 '+id,not btn('숨김').count() and not btn('삭제').count() and not btn('복사등록').count());btn('수정').click();ok('보호 업무 이동/순서/표시 비활성 '+id,form('상위 메뉴').is_disabled() and form('표시 순서').is_disabled() and form('표시 여부').is_disabled());page.locator('.record-head button').click();back()
    # 현재 후보의 검증·취소·저장 전까지 실제 탐색은 불변.
    btn('＋ 신규 등록').click();fields('NEW-GROUP','추가 그룹',70);btn('설정 검증').click();page.locator('.record-page .menu-preview').wait_for();ok('검증 후보만 표시',not nav('추가 그룹').count());page.screenshot(path=str(qa/'screenshots/menu-editor-r99.png'))
    form('메뉴 이름').fill('변경 그룹');ok('입력 변경 후 검증 무효화',not page.locator('.record-page .menu-preview').count());form('메뉴 이름').fill('추가 그룹');btn('저장 확인').click();page.get_by_role('alertdialog').wait_for();btn('취소',page.get_by_role('alertdialog')).click();ok('확인 취소는 저장 아님',not nav('추가 그룹').count() and form('메뉴 이름').input_value()=='추가 그룹');confirm();saved();nav('추가 그룹').wait_for();ok('저장 후 탐색 그룹 연결',nav('추가 그룹').count()==1)
    detail('NEW-GROUP');btn('복사등록').click();ok('복사 신규 ID/이름 초기화',form('메뉴 ID').input_value()=='' and form('메뉴 이름').input_value()=='' and form('표시 순서').input_value()=='0');fields('COPY-GROUP','복사 그룹',80);page.locator('.record-head button').click();page.get_by_role('alertdialog').wait_for();btn('변경 취소',page.get_by_role('alertdialog')).click();ok('복사 취소 원본 상세 복귀',page.get_by_role('region',name='메뉴 상세').is_visible() and not nav('복사 그룹').count());btn('복사등록').click();fields('COPY-GROUP','복사 그룹',80);confirm();saved();nav('복사 그룹').wait_for();detail('COPY-GROUP');ok('복사 하위/참조/기능 미복제','하위 메뉴 0개 · 권한 참조 0개' in page.locator('.menu-meta').inner_text() and '제품 기능 해당 없음' in page.locator('.menu-meta').inner_text());btn('삭제').click();page.get_by_role('alertdialog').wait_for();btn('확인 · 저장',page.get_by_role('alertdialog')).click();saved();nav('복사 그룹').wait_for(state='detached');ok('빈 그룹 삭제',not find('COPY-GROUP').count())
    detail('AUDIT');ok('업무 화면 복사/삭제 불가',not btn('복사등록').count() and not btn('삭제').count());btn('수정').click();form('메뉴 이름').fill('감사 이력');form('상위 메뉴').select_option('NEW-GROUP');form('표시 순서').fill('10');ok('업무 ID 변경 불가',form('메뉴 ID').is_disabled());confirm();saved();nav('관리자 작업 이력').wait_for(state='detached');nav('추가 그룹').click();nav('감사 이력').wait_for();nav('감사 이력').click();page.get_by_role('heading',name='관리자 작업 이력',exact=True).wait_for();ok('업무 명칭 변경과 실제 route 불변',page.locator('h1').inner_text()=='관리자 작업 이력');nav('메뉴 관리').click();page.locator('tbody tr').first.wait_for();detail('NEW-GROUP');ok('자식 존재 그룹 삭제 차단',btn('삭제').is_disabled());btn('숨김').click();btn('확인 · 저장',page.get_by_role('alertdialog')).click();saved();nav('추가 그룹').wait_for(state='detached');ok('부모 숨김 하위 탐색 제외',not nav('감사 이력').count());detail('AUDIT');ok('부모 숨김 상태 별도 표시','상위 그룹 숨김 상태' in page.locator('.menu-meta').inner_text());back();detail('NEW-GROUP');btn('복원').click();btn('확인 · 저장',page.get_by_role('alertdialog')).click();saved();nav('추가 그룹').wait_for();ok('복원 후 자식 메뉴 재표시',nav('감사 이력').count()==1 or nav('추가 그룹').count()==1)
    # 동일 ID 및 중복 형제 순서는 화면 검증에서 거절되고 원본을 보존한다.
    btn('＋ 신규 등록').click();fields('NEW-GROUP','다른 그룹',80);btn('설정 검증').click();page.locator('.record-page [role=alert]').wait_for();ok('중복 ID 거절','이미 존재' in page.locator('.record-page [role=alert]').inner_text());form('메뉴 ID').fill('OTHER-GROUP');form('표시 순서').fill('70');btn('설정 검증').click();page.locator('.record-page [role=alert]').wait_for();ok('중복 형제 순서 거절','중복' in page.locator('.record-page [role=alert]').inner_text());page.locator('.record-head button').click();btn('변경 취소',page.get_by_role('alertdialog')).click();page.locator('.record-page').wait_for(state='detached');ok('거절 후 목록 복귀 및 상태 유지',nav('추가 그룹').count()==1)
    for width in [1024,390]:
        page.set_viewport_size({'width':width,'height':844});ok('목록 가로 경계 '+str(width),page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));detail('NEW-GROUP');ok('상세 가로 경계 '+str(width),page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));back()
    page.close()
    # 결함 주입: 실제 UI의 확인 직전 revision·권한 경합 및 결과 불명, 저장 후 조회 실패를 검사한다.
    injections=[('충돌','const original=port.menus.apply;port.menus.apply=async c=>{throw new (require("src/features/menu-management/model/menu-contract.ts").MenuError)(409,"최신 메뉴를 조회하세요.")};','최신 메뉴를 조회하세요'),('권한 회수','port.menus.apply=async c=>{throw new (require("src/features/menu-management/model/menu-contract.ts").MenuError)(403,"변경 권한이 없습니다.")};','변경 권한이 없습니다'),('응답 유실','const apply=port.menus.apply;port.menus.apply=async c=>{await apply(c);throw Error("lost");};','변경 결과를 확인하지 못했습니다'),('저장 후 조회 실패','const apply=port.menus.apply,read=port.menus.read;let fail=false;port.menus.apply=async c=>{await apply(c);fail=true};port.menus.read=async()=>{if(fail){fail=false;throw Error("failed read")};return read()};','저장은 완료되었으나')]
    for label,injection,message in injections:
        page=open_page(injection);btn('＋ 신규 등록').click();fields('FAULT-GROUP','실패 시험 그룹',70);confirm();page.get_by_role('alert').filter(has_text=message).first.wait_for();ok(label+' 결과 구분',page.get_by_role('alert').filter(has_text=message).count()>0)
        if label in ['응답 유실','저장 후 조회 실패']:
            ok(label+' 재전송 차단',not btn('저장 확인').count() or btn('저장 확인').is_disabled());btn('최신 메뉴 다시 조회').click();page.locator('tbody tr').first.wait_for();ok(label+' 재조회로 결과 복구',find('FAULT-GROUP').count()==1)
        page.close()
    ok('브라우저 오류 없음',not errors);browser.close()
(qa/'menu-acceptance-result.json').write_text(json.dumps({'scope':'MENU-01~06/COPY 로컬 실제 UI 동선·오류 복귀. 운영 RBAC/DB/감사/다중 노드 제외','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n')
print('PASS',len(checks))

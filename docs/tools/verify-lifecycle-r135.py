"""Stage A browser: approved selection preview, cancellation, ACK/retire; no real product calls."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
checks=[]; errors=[]
def ck(n,ok):
    assert ok,n
    checks.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1440,'height':1000});p.set_default_timeout(5000);p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content((ROOT/'admin-ui/preview.html').read_text().replace('<html lang="ko">','<html lang="ko" data-qa-mode="true">'));p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
    def nav(n):p.locator('.nav-item').get_by_text(n,exact=True).click()
    nav('Adapter 목록');p.get_by_role('button',name='최신 설계 시안',exact=True).click();w=p.locator('.rv-workspace');w.wait_for()
    def btn(n):return w.get_by_role('button',name=n,exact=True)
    def row(n):return w.locator('tbody tr').filter(has=p.get_by_role('button',name=n,exact=True))
    def click(n):btn(n).click()
    def confirm():p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('alertdialog').wait_for(state='hidden')
    def stage(n,approve=True):
        click(n);click('사용 중지 후보');confirm()
        if approve:click('검증 · 승인 신청');confirm()
    def sel(n,v):w.get_by_label(n,exact=True).select_option(v)
    def sync(scope='OBJECT'):
        sel('동기화 범위',scope);click('동기화 검토')
    stage('SRC-002');stage('SRC-003',False);w.get_by_label('SRC-002 선택',exact=True).check();w.get_by_label('SRC-003 선택',exact=True).check();sync('OBJECT')
    ck('미승인 혼합 범위 확인 전 차단',p.get_by_role('alertdialog').count()==0 and '승인되지 않은 후보' in w.inner_text())
    ck('혼합 거절 후 활성 보존','사용' in row('SRC-002').inner_text() and '사용' in row('SRC-003').inner_text())
    sync('DOMAIN');d=p.get_by_role('alertdialog');d.wait_for();ck('메뉴 전체는 승인 후보만 포함하고 제외 공개','1개 후보' in d.inner_text() and '미승인/미검증 제외 1건 (SRC-003)' in d.inner_text());d.get_by_role('button',name='취소',exact=True).click();d.wait_for(state='hidden')
    click('검증 · 승인 신청');confirm();sync('DOMAIN');d=p.get_by_role('alertdialog');d.wait_for()
    ck('확인창 대상 및 기존/다음 revision','SRC-002 r25 → r26' in d.inner_text() and 'SRC-003 r25 → r26' in d.inner_text())
    ck('확인창 최신 노드 boot','JAG-01/boot 1' in d.inner_text() and 'JAG-03/boot 1' in d.inner_text())
    ck('확인창 취소 기본 포커스',d.get_by_role('button',name='취소',exact=True).evaluate('(e)=>e===document.activeElement'))
    ck('확인 전 현재 활성 유지','시스템 승인' in row('SRC-002').inner_text() and '미사용' not in row('SRC-002').inner_text())
    p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/sync-confirm-r135.png'))
    d.get_by_role('button',name='취소',exact=True).click();d.wait_for(state='hidden');ck('취소 후보 유지','시스템 승인' in row('SRC-002').inner_text())
    sync('DOMAIN');confirm();ck('전건 적용 후 미사용','미사용' in row('SRC-002').inner_text() and '미사용' in row('SRC-003').inner_text());ck('노드 ACK 적용 완료','적용 완료' in row('SRC-002').inner_text() and '적용 완료' in row('SRC-003').inner_text())
    click('SRC-002');ck('정상 미사용 폐기 가능',btn('삭제').count()==1)
    nav('인스턴스 관리');ck('최신 정상 노드 재적재 불가',all(x.is_disabled() for x in w.get_by_role('button',name='재적재',exact=True).all()));w.get_by_role('button',name='재기동 가정',exact=True).nth(1).click();ck('재기동 대상만 재적재 가능',w.get_by_role('button',name='재적재',exact=True).nth(1).is_enabled() and w.get_by_role('button',name='재적재',exact=True).nth(0).is_disabled());nav('Adapter 목록');click('SRC-002');ck('재기동 구 boot ACK로 폐기 금지',btn('삭제').count()==0)
    nav('인스턴스 관리');w.get_by_role('button',name='재적재',exact=True).nth(1).click();confirm();nav('Adapter 목록');click('SRC-002');ck('현재 boot 재적재 후 폐기 가능',btn('삭제').count()==1)
    click('삭제');confirm();ck('폐기 후보만 저장','저장' in row('SRC-002').inner_text());click('검증 · 승인 신청');confirm();ck('폐기 전용 승인','폐기 시스템 승인' in row('SRC-002').inner_text());click('이 레코드 선택');sync();confirm();ck('폐기 후 목록 제외',row('SRC-002').count()==0)
    nav('승인 관리');ck('폐기 승인 이력 보존','폐기 시스템 승인' in w.inner_text() and 'SRC-002' in w.inner_text())
    ck('JS 오류 없음',not errors);b.close()
(ROOT/'docs/artifacts/r135-lifecycle-browser-result.json').write_text(json.dumps({'scope':'A React offline model; real authority/DB/network NOT_RUN','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS')

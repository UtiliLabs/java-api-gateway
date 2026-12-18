"""Stage A browser only: single catalog entry, original list retention and API conditional form."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[2]
checks=[]; errors=[]
def ck(n,ok):
    assert ok,n
    checks.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1440,'height':1000});p.set_default_timeout(5000);p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content((ROOT/'admin-ui/preview.html').read_text());p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
    def nav(n):p.locator('.nav-item').get_by_text(n,exact=True).click()
    def btn(n):return p.get_by_role('button',name=n,exact=True)
    def confirm():p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('alertdialog').wait_for(state='hidden')
    for title in ['공통 코드 관리','공통 메시지 관리']:
        nav(title);entry=btn('Excel 등록·수정 검토');entry.wait_for();ck(title+' 단일 진입',btn('최신 설계 시안').count()==0 and btn('기존 목록 보기').count()==0)
        ck(title+' 기존 등록 유지',btn('＋ 신규 등록').is_visible())
        # list stays mounted, Excel is a subordinate view; keyboard returns to originating button
        entry.click();x=p.get_by_role('region',name='Excel 공통 조작 시안');x.wait_for();ck(title+' Excel 전용 조작',not btn('＋ 신규 등록').is_visible());x.get_by_role('button',name='행 검증',exact=True).click();ck(title+' 검증 무저장','아직 저장되지 않았습니다' in x.inner_text());x.get_by_role('button',name='목록으로',exact=True).click();d=p.get_by_role('alertdialog');
        if d.count():confirm()
        x.wait_for(state='hidden');ck(title+' 기존 목록 복귀',entry.is_visible() and entry.evaluate('(e)=>e===document.activeElement'))
    nav('Adapter 목록');btn('최신 설계 시안').click();w=p.locator('.rv-workspace');w.wait_for();ck('SRC 원본 ID 10건',w.locator('table tbody tr').count()==10 and '전체 시안 레코드 10건' in w.inner_text());w.get_by_role('button',name='TGT Adapter',exact=True).click();ck('TGT 원본 ID 30건',w.locator('table tbody tr').count()==30 and '전체 시안 레코드 30건' in w.inner_text())
    nav('API 목록');ck('API 원본 ID 30건',w.locator('table tbody tr').count()==30 and '전체 시안 레코드 30건' in w.inner_text());w.get_by_role('button',name='＋ 신규 등록',exact=True).click()
    def fill(n,v):w.get_by_label(n,exact=True).fill(v)
    def sel(n,v):w.get_by_label(n,exact=True).select_option(v)
    def save():w.get_by_role('button',name='API 후보 저장',exact=True).click()
    fill('API ID','QA-FILE');fill('API 이름','파일 검토');fill('변경 사유','검토');sel('수신 Adapter','SRC-001');sel('송신 Adapter','ORD-001');fill('수신 경로','/qa/file');fill('대상 상대 경로','/qa/file');ck('신규 기본 SYNC',w.get_by_label('처리 방식',exact=True).input_value()=='SYNC');ck('신규 기본 GENERAL',w.get_by_label('전송 유형',exact=True).input_value()=='GENERAL')
    for transfer in ['UPLOAD','DOWNLOAD']:
        sel('전송 유형',transfer);sel('처리 방식','ASYNC');sel('비동기 정책','ASYNC-DEFAULT');save();ck(transfer+' ASYNC 저장 확인 차단','파일 전송은 HTTP/HTTPS 간 동기' in w.inner_text() and p.get_by_role('alertdialog').count()==0)
    sel('전송 유형','GENERAL');sel('처리 방식','SYNC');ck('SYNC 복귀 시 비동기 참조 제거',w.get_by_label('비동기 정책',exact=True).count()==0);sel('처리 방식','ASYNC');save();ck('비동기 정책 누락 차단','승인된 비동기 정책 참조' in w.inner_text() and p.get_by_role('alertdialog').count()==0)
    sel('비동기 정책','ASYNC-DEFAULT');save();confirm();ck('일반 ASYNC 후보 저장','API 설정 후보 저장' in w.inner_text() and 'GENERAL / ASYNC · ASYNC-DEFAULT' in w.inner_text())
    w.get_by_role('button',name='＋ 신규 등록',exact=True).click();fill('API ID','QA-UPLOAD');fill('API 이름','동기 업로드 검토');fill('변경 사유','검토');sel('수신 Adapter','SRC-001');sel('송신 Adapter','ORD-001');fill('수신 경로','/qa/upload');fill('대상 상대 경로','/qa/upload');sel('전송 유형','UPLOAD');ck('파일 본문 미저장 안내','본문을 영속 저장하거나 로그에 남기지 않습니다' in w.inner_text());p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/api-file-mode-r129.png'),full_page=False);save();confirm();ck('동기 파일 후보 저장','UPLOAD / SYNC' in w.inner_text());
    w.get_by_role('button',name='Excel 등록·수정 검토',exact=True).click();x=p.get_by_role('region',name='Excel 공통 조작 시안');x.get_by_role('button',name='핵심 열 및 행 미리보기',exact=True).click();
    for row in [3,4]:
        for k,v in [('transferType','UPLOAD'),('processingMode','ASYNC'),('asyncPolicyRef','ASYNC-DEFAULT')]:x.get_by_label(f'DATA {row}행 {k}',exact=True).fill(v)
    x.get_by_role('button',name='행 검증',exact=True).click();ck('Excel 두 행 실제 오류 건수·위치','2행 중 2행 오류' in x.inner_text() and '오류 행 · DATA 3, 4행' in x.inner_text() and x.get_by_role('button',name='후보 저장 확인',exact=True).count()==0)
    ck('JS 오류 없음',not errors);b.close()
result={'scope':'Stage A browser: catalog single entry and API/Excel mode form; actual DB/stream/log/authority NOT_RUN','passed':len(checks),'checks':checks,'errors':errors}
(ROOT/'docs/artifacts/r129-ui-integration-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS')

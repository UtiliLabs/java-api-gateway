"""Stage A policy design UI only. Browser test of candidate/active separation and representative input conditions."""
import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/artifacts/ui-review/screenshots'
checks=[]; errors=[]
def check(name,ok):
    assert ok,name
    checks.append(name)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(5000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((ROOT/'admin-ui/preview.html').read_text())
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('.nav-item').first.wait_for()
    w=page.locator('.rv-workspace'); editor=w.locator('[aria-label="정책 편집 시안"]')
    def nav(name):
        page.locator('.nav-item').get_by_text(name,exact=True).click()
        if not w.is_visible():page.get_by_role('button',name='최신 설계 시안',exact=True).click()
        w.wait_for()
    def button(name,scope=None):return (scope or w).get_by_role('button',name=name,exact=True)
    def click(name,scope=None):button(name,scope).click()
    def fill(label,value,scope=None): (scope or editor).get_by_label(label,exact=True).fill(value)
    def select(label,value,scope=None): (scope or editor).get_by_label(label,exact=True).select_option(value)
    def has(text,scope=None):return text in (scope or w).inner_text()
    def confirm(name=None):
        dlg=page.get_by_role('alertdialog');dlg.wait_for()
        if name: dlg.get_by_role('button',name=name,exact=True).click()
        else: dlg.locator('button').last.click()
        dlg.wait_for(state='hidden')
    def row(id):return w.locator('tr').filter(has=page.get_by_role('button',name=id,exact=True))
    def shot(name):
        page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(OUT/name),full_page=True)
    def start(name,id):
        nav(name);click('＋ 신규 등록');editor.wait_for();click('입력 검증',editor);check(id+' 필수 검증',has('식별 코드:') and has('변경 사유:'));fill('식별 코드',id);fill('명칭',id+' 디자인 검토');fill('변경 사유','설계 검증용');
    def save(id):
        click('후보 저장 확인',editor);dlg=page.get_by_role('alertdialog');dlg.wait_for();check(id+' 확인창 대상 및 사유',id in dlg.inner_text() and '설계 검증용' in dlg.inner_text());dlg.get_by_role('button',name='취소',exact=True).click();check(id+' 취소 입력 유지',editor.get_by_label('식별 코드',exact=True).input_value()==id);click('후보 저장 확인',editor);confirm('후보 저장');row(id).wait_for();check(id+' 후보만 저장',row(id).count()==1 and '저장' in row(id).inner_text() and '미사용' in row(id).inner_text() and has('변경 후보 상세') and has('저장된 세부값 없음'))
        click('검증 · 승인 신청');confirm();check(id+' 시스템 결정과 적용 분리','시스템 승인' in row(id).inner_text() and '미사용' in row(id).inner_text());click('이 레코드 선택');click('동기화 검토');confirm('동기화 검토');check(id+' 적용 후 활성 상세','적용 완료' in row(id).inner_text() and has('현재 활성 상세') and has('시안 동기화 완료'))
    start('요청·응답 값 추출','QA-HDR');fill('추출 위치 / Selector','Authorization');click('입력 검증',editor);check('보호 Header 차단',has('보호 Header 원문'));fill('추출 위치 / Selector','X-Channel');fill('가상 입력 (비민감 샘플)','{"X-Channel":"WEB"}');click('샘플 결과 미리보기',editor);check('Header 가상 결과',has('가상 첫 위치 결과: WEB'));click('＋ 규칙 추가',editor);check('규칙 추가 및 위/아래 경계',editor.get_by_label('규칙 1 위로',exact=True).is_disabled() and editor.get_by_label('규칙 2 아래로',exact=True).is_disabled());r2=editor.locator('.rv-edit').nth(1);r2.get_by_label('출처',exact=True).select_option('고정길이');check('고정길이 조건부 필드',r2.get_by_label('시작 위치',exact=True).is_visible() and r2.get_by_label('추출 위치 / Selector',exact=True).count()==0);r2.get_by_label('규칙 2 위로',exact=True).click();check('순서 변경',editor.locator('.rv-edit').first.get_by_label('출처',exact=True).input_value()=='고정길이');editor.get_by_label('규칙 1 제거',exact=True).click();shot('policy-extraction-r120.png');save('QA-HDR')
    click('복사등록');check('복사 신규 ID / 참조 미복사',editor.get_by_label('식별 코드',exact=True).input_value()=='' and has('사용처 0건'));click('취소',editor);check('복사 취소 기존 객체 유지',row('QA-HDR').count()==1)
    start('요청·응답 값 검증','QA-VAL');select('등록 값 추출 항목','QA-HDR');fill('비용 한도','100');fill('CEL 조건식','has(values.QA_HDR)');fill('오류 코드 / 버전 참조','ERR-REQUIRED');fill('실패 메시지','필수값 오류');select('조건 생성 유형','길이');fill('최소 길이','90');fill('최대 길이','80');click('입력 검증',editor);check('최소 최대 역전 차단',has('최소/최대 길이 확인'));fill('최소 길이','1');click('샘플 결과 미리보기',editor);check('CEL 미실행 명시',has('임의 CEL을 실행하거나 성공으로 표시하지 않습니다'));shot('policy-validation-r120.png');save('QA-VAL')
    start('요청·응답 값 설정','QA-HDP');fill('목적지 위치','Authorization');select('값 출처','등록 항목');select('등록 값 추출 항목','QA-HDR');click('입력 검증',editor);check('보호 Header 삽입 금지',has('보호 대상이 아닌 Header'));select('목적지','JSON Body');fill('목적지 위치','$.channel');select('전송 유형 가정','Streaming');click('입력 검증',editor);check('Streaming Body 변경 금지',has('일반 HTTP 본문에서만 가능'));select('전송 유형 가정','일반 HTTP');select('동작','REMOVE');click('입력 검증',editor);check('값 없는 동작 출처 검사',has('값 불필요 동작의 출처는 없음'));select('값 출처','없음');fill('가상 입력 (비민감 샘플)','{"channel":"WEB"}');click('샘플 결과 미리보기',editor);check('원본 유지/실제 시험 구분',has('원본/운영 상태는 변경하지 않습니다'));shot('policy-assignment-r120.png');save('QA-HDP')
    start('응답 코드·메시지','QA-ERR');fill('원본 코드 / 오류 코드','500');fill('최종 HTTP 코드','200');fill('내부 코드 / 버전 참조','ERR-TEST');fill('메시지 참조 / 안전 문구','처리 실패');click('입력 검증',editor);check('HTTP 의미 변경 차단',has('HTTP 의미 범주 변경'));fill('최종 HTTP 코드','503');select('샘플 HTTP Method','HEAD');fill('샘플 원본 HTTP 상태','500');click('샘플 결과 미리보기',editor);check('HEAD 본문 보호',has('본문 변경 금지') and has('500 → 503'));shot('policy-response-r120.png');save('QA-ERR')
    start('응답 코드·메시지','QA-MSG');select('객체 종류','오류 메시지');fill('메시지 템플릿','실패: {code}');click('입력 검증',editor);check('미선언 변수 차단',has('미선언 변수: code'));fill('허용 변수 (쉼표 구분)','code');click('샘플 결과 미리보기',editor);check('메시지 독립 입력/미리보기',has('렌더링 전 템플릿') and editor.get_by_label('원본 코드 / 오류 코드',exact=True).count()==0);save('QA-MSG')
    start('호출량·부하 제어','QA-MTR');fill('한 대 동시 처리 (건)','120');click('입력 검증',editor);check('로컬 전역 한도 역전',has('한 대 처리 상한이 서버군 상한보다'));fill('한 대 동시 처리 (건)','60');editor.get_by_text('고급 설정 · 장애 제어 및 복구',exact=True).click();fill('재시도 횟수','1');click('입력 검증',editor);check('멱등 조건 없는 재시도 차단',has('재시도 횟수·백오프·멱등 조건 확인'));fill('재시도 횟수','0');check('0회 백오프 미표시',editor.get_by_label('재시도 백오프 (ms)',exact=True).count()==0);fill('경고 (%)','95');click('입력 검증',editor);check('경고 위험 회복 역전 차단',has('회복 < 경고 < 위험'));fill('경고 (%)','70');fill('현재 동시 처리 가정 (건)','100');fill('대기 중 가정 (건)','100');click('샘플 결과 미리보기',editor);check('포화 거절 예시',has('503 거절 예시'));fill('정상 노드 수 가정','0');click('샘플 결과 미리보기',editor);check('0대 허가 불가',has('허가 불가 (가동 노드 없음)'));fill('정상 노드 수 가정','2');editor.get_by_text('고급 설정 · 장애 제어 및 복구',exact=True).click();shot('policy-traffic-r120.png')
    for width in [390,768,1440]:
        page.set_viewport_size({'width':width,'height':1000});page.wait_for_timeout(100);check(str(width)+'px 정책 화면 경계',page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+2'))
        if width==390:shot('policy-traffic-mobile-r120.png')
    save('QA-MTR')
    # edit an existing preview active value, ensure old values stay active until synchronization
    click('수정');fill('초당 호출 한도 (TPS)','99');fill('변경 사유','설계 검증용 수정');click('후보 저장 확인',editor);confirm('후보 저장');check('활성/후보 별도 한도',has('100 / 6000건') and has('99 / 6000건'))
    # no product server or arbitrary expressions executed; the screen itself must not report JS error
    check('브라우저 JS 오류 없음',not errors)
    browser.close()
result={'scope':'Stage A 5 policy route forms (6 object paths) and preview UI only; actual CEL/HTTP/PostgreSQL/production authorization not run; no total gate certification.','passed':len(checks),'checks':checks,'errors':errors}
(ROOT/'docs/artifacts/r120-policy-review-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

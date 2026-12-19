"""Stage A: UI-only reference, capacity and preview safety regressions; no server execution."""
import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
checks=[];errors=[]
def ck(name,ok):
    assert ok,name
    checks.append(name)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1440,'height':1000});p.set_default_timeout(5000);p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content((ROOT/'admin-ui/preview.html').read_text());p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
    w=p.locator('.rv-workspace');ed=w.locator('[aria-label="정책 편집 시안"]')
    def nav(n):
        p.locator('.nav-item').get_by_text(n,exact=True).click()
        if not w.is_visible():p.get_by_role('button',name='최신 설계 시안',exact=True).click()
        w.wait_for()
    def btn(n,root=None):return (root or w).get_by_role('button',name=n,exact=True)
    def click(n,root=None):btn(n,root).click()
    def fill(n,v,root=None):(root or ed).get_by_label(n,exact=True).fill(v)
    def select(n,v,root=None):(root or ed).get_by_label(n,exact=True).select_option(v)
    def confirm():p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('alertdialog').wait_for(state='hidden')
    def has(t):return t in w.inner_text()
    def row(id):return w.locator('tbody tr').filter(has=p.get_by_role('button',name=id,exact=True))
    def start(n,id):nav(n);click('＋ 신규 등록');fill('식별 코드',id);fill('명칭',id);fill('변경 사유','참조 및 보호 시안 검사')
    def save():click('후보 저장 확인',ed);confirm()
    def apply(id):click(id);click('검증 · 승인 신청');confirm();click('이 레코드 선택');click('동기화 검토');confirm()
    start('요청·응답 값 추출','QA-ITEM');fill('추출 위치 / Selector','Authorization');fill('가상 입력 (비민감 샘플)','{"Authorization":"QA-NOT-FOR-DISPLAY"}');click('샘플 결과 미리보기',ed);ck('보호 헤더 미리보기 차단',has('보호 Header 원문') and not has('QA-NOT-FOR-DISPLAY'))
    fill('추출 위치 / Selector','X-Example');select('민감도','보호');fill('가상 입력 (비민감 샘플)','{"X-Example":"QA-HIDDEN-VALUE"}');click('샘플 결과 미리보기',ed);ck('보호 항목 원문 미표시',has('보호 항목의 샘플 원문은 표시하지 않습니다') and not has('QA-HIDDEN-VALUE'))
    select('민감도','일반');fill('가상 입력 (비민감 샘플)','{"X-Example":"a","x-example":"b"}');click('샘플 결과 미리보기',ed);ck('대소문자 중복 헤더 판정 거절',has('대소문자 중복 Header'))
    fill('최대 길이','2');fill('가상 입력 (비민감 샘플)','{"X-Example":"abcd"}');click('샘플 결과 미리보기',ed);ck('길이 초과 원문 미표시',has('길이 또는 제어문자 제한') and not has('abcd'))
    fill('최대 길이','80');fill('가상 입력 (비민감 샘플)','{"X-Example":"OK"}');click('샘플 결과 미리보기',ed);ck('유효한 일반 샘플 결과',has('가상 첫 위치 결과: OK'))
    select('출처','고정길이');select('출처','Header');ck('추출 유형 변경 시 이전 위치 제거',ed.get_by_label('추출 위치 / Selector',exact=True).input_value()=='');fill('추출 위치 / Selector','X-Example')
    fill('식별 코드','BAD CODE');click('입력 검증',ed);ck('ID 내부 공백 거절',has('공백·제어문자'));fill('식별 코드','QA-ITEM');save();ck('미승인 후보의 노드 상태 미적용','미적용' in row('QA-ITEM').inner_text())
    nav('인스턴스 관리');w.get_by_role('button',name='재적재',exact=True).first.click();confirm();nav('요청·응답 값 추출');ck('노드 재적재가 신규 후보 ACK로 둔갑하지 않음','미적용' in row('QA-ITEM').inner_text());apply('QA-ITEM');ck('승인 및 적용 후 노드 ACK','적용 완료' in row('QA-ITEM').inner_text())
    start('요청·응답 값 검증','QA-VALID');select('등록 값 추출 항목','QA-ITEM');fill('비용 한도','100');fill('CEL 조건식','has(values.QA_ITEM)');fill('오류 코드 / 버전 참조','ERR-REQ');fill('실패 메시지','입력 오류');save();nav('요청·응답 값 추출');click('QA-ITEM');ck('후보 참조도 사용처 표출',has('시안에서 연결한 현재/후보 사용처') and has('QA-VALID'));ck('후보 참조 대상 중지 차단',btn('사용 중지 후보').count()==0);nav('요청·응답 값 검증');apply('QA-VALID');nav('요청·응답 값 추출');click('QA-ITEM');ck('활성 참조 대상 중지 및 삭제 차단',btn('사용 중지 후보').count()==0 and btn('삭제').count()==0)
    start('호출량·부하 제어','QA-RATE');fill('한 대 동시 처리 (건)','21');fill('서버군 동시 처리 (건)','50');save();nav('Adapter 목록');click('＋ 신규 등록');ck('미적용 용량 정책 선택 불가',w.get_by_label('업무 처리 정책',exact=True).locator('option[value="QA-RATE"]').count()==0);click('취소')
    nav('호출량·부하 제어');apply('QA-RATE');nav('Adapter 목록');click('＋ 신규 등록');fill('Adapter ID','TAH-ORD-001',w);fill('Adapter 이름','중복 확인',w);fill('연결 주소','0.0.0.0:8443',w);click('후보 저장');ck('SRC/TGT 공통 ID 중복 차단',has('동일 ID가 존재합니다'));fill('Adapter ID','QA-SRC',w);select('업무 처리 정책','QA-RATE',w);ck('활성 정책의 실제 시안 용량 자동 연결',has('한 대 21건 · 전체 50건') and has('42건'));click('후보 저장');d=p.get_by_role('alertdialog');ck('Adapter 저장 확인 대상 표시','QA-SRC' in d.inner_text());d.get_by_role('button',name='취소',exact=True).click();ck('Adapter 저장 확인 취소 후 입력 보존',w.get_by_label('Adapter ID',exact=True).input_value()=='QA-SRC');click('후보 저장');confirm();nav('호출량·부하 제어');click('QA-RATE');ck('Adapter 후보에서 참조한 정책 중지 제한',btn('사용 중지 후보').count()==0 and has('QA-SRC'));nav('Adapter 목록');apply('QA-SRC');ck('Adapter 적용 확인','적용 완료' in row('QA-SRC').inner_text())
    ck('브라우저 JS 오류 없음',not errors);b.close()
result={'scope':'Stage A review UI only; no actual policy compile, DB, gateway, or server authority', 'passed':len(checks),'checks':checks,'errors':errors}
(ROOT/'docs/artifacts/r121-linkage-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

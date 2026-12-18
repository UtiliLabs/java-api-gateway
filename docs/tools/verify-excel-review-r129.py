"""18종 Excel 공통 설계 시안의 실제 Chromium 조작. XLSX/DB/제품 인가는 미실행."""
from pathlib import Path
import json,re
from docx import Document
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/artifacts/ui-review/screenshots'; OUT.mkdir(exist_ok=True)
spec=json.loads(re.search(r'ExcelSpec>=(\{.*\});', (ROOT/'admin-ui/review/excel-contract.ts').read_text(),re.S)[1]); routes=list(spec)
source=Document(next(ROOT.glob('*02*.docx'))).tables[11]
assert len(routes)==18 and len(source.rows)==17
for route,row in zip(routes[:16],source.rows[1:]):
    assert list(spec[route].values())==[c.text for c in row.cells], route
names={'adapters':'Adapter 목록','apis':'API 목록','auth-policies':'인증 정책 관리','clients':'Client 관리','scopes':'Scope 관리','service-controls':'서비스 통제 관리','log-settings':'로그 설정','notifications':'알림 설정 관리','value-extraction':'요청·응답 값 추출','value-validation':'요청·응답 값 검증','value-assignment':'요청·응답 값 설정','response-mapping':'응답 코드·메시지','traffic-control':'호출량·부하 제어','communication-policies':'통신·비동기 정책','common-codes':'공통 코드 관리','common-messages':'공통 메시지 관리'}
checks=[];errors=[]
def ck(name,ok):
    assert ok,name
    checks.append(name)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1440,'height':1000});p.set_default_timeout(4000);p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content((ROOT/'admin-ui/preview.html').read_text());p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
    w=p.locator('.rv-workspace'); x=w.get_by_role('region',name='Excel 공통 조작 시안')
    def btn(n):return x.get_by_role('button',name=n,exact=True)
    def choose(label,v):x.get_by_label(label,exact=True).select_option(v)
    def has(t):return t in x.inner_text()
    def confirm():p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('alertdialog').wait_for(state='hidden')
    def nav(r):
        if r=='adapters-tgt':w.get_by_role('button',name='TGT Adapter',exact=True).click()
        elif r=='log-settings-file':
            p.get_by_role('button',name='기존 목록 보기',exact=True).click();p.get_by_role('button',name='파일 로그',exact=True).click()
        else:p.locator('.nav-item').get_by_text(names[r],exact=True).click()
        if r in ('clients','service-controls','common-codes','common-messages'):
            p.get_by_role('button',name='Excel 등록·수정 검토',exact=True).click();x.wait_for();return
        if not w.is_visible():p.get_by_role('button',name='최신 설계 시안',exact=True).click()
        w.get_by_role('button',name='Excel 등록·수정 검토',exact=True).click();x.wait_for()
    def close():
        btn('목록으로').click();d=p.get_by_role('alertdialog');
        if d.count():d.locator('button.primary').click()
        x.wait_for(state='hidden')
    for r in routes:
        nav(r);ck(r+' 원천 표출',has(spec[r]['title']) and has(spec[r]['columns']) and has(spec[r]['details']))
        btn('기존 자료 내려받기 검토').click();ck(r+' 기존 자료 범위',has('검색 전체 자료의 내려받기 가정'))
        btn('빈 신규 양식 검토').click();ck(r+' 빈 양식 별도',has('빈 신규 양식 미리보기'))
        btn('행 검증').click();ck(r+' 검증은 무저장',has('아직 저장되지 않았습니다'))
        btn('후보 저장 확인').click();d=p.get_by_role('alertdialog');ck(r+' 대상·영향 확인',spec[r]['title'] in d.inner_text() and '전건 미저장' in d.inner_text());d.get_by_role('button',name='취소',exact=True).click();ck(r+' 취소 무변경',btn('후보 저장 확인').is_visible() and not has('시안 후보 저장 2건'))
        btn('후보 저장 확인').click();confirm();ck(r+' 후보·실제 적용 분리',has('시안 후보 저장 2건') and has('실제 DB 저장 없음') and btn('후보 저장 확인').count()==0)
        close()
    nav('adapters');choose('Excel 권한 가정','조회·내려받기');ck('조회 전용 등록·검증 차단',btn('빈 신규 양식 검토').count()==0 and btn('행 검증').count()==0 and btn('기존 자료 내려받기 검토').count()==1)
    choose('Excel 내려받기 범위','선택 레코드');btn('기존 자료 내려받기 검토').click();ck('선택 레코드 내려받기 구분',has('선택 레코드 자료'))
    choose('Excel 권한 가정','신규만');choose('Excel 행 유형','MIXED');ck('혼합 행 쓰기 차단',btn('행 검증').count()==0);choose('Excel 행 유형','CREATE');ck('신규 권한 빈 양식 및 검증 허용',btn('행 검증').count()==1 and btn('빈 신규 양식 검토').count()==1 and btn('기존 자료 내려받기 검토').count()==0)
    choose('Excel 권한 가정','수정만');ck('신규 행 권한 거절',btn('행 검증').count()==0);choose('Excel 행 유형','EDIT');ck('수정 권한 및 빈 양식 분리',btn('행 검증').count()==1 and btn('빈 신규 양식 검토').count()==0)
    choose('Excel 권한 가정','권한 없음');ck('권한 없음 보호 데이터/작업 숨김',not has(spec['adapters']['columns']) and btn('행 검증').count()==0)
    choose('Excel 권한 가정','전체');choose('Excel 행 유형','MIXED');ck('전체 권한에서도 혼합 모드 차단',btn('행 검증').count()==0 and has('META의 NEW 또는 EDIT'));choose('Excel 행 유형','EDIT')
    for scenario in ['필수값 누락','보호값 포함','중복 또는 참조 오류','읽기 전용 양식','META 변조 또는 버전 불일치','수식·매크로·외부 링크','파일 제한 초과']:
        choose('Excel 업로드 상황',scenario);btn('행 검증').click();ck(scenario+' 전건 미저장',has('전체 미저장') and btn('후보 저장 확인').count()==0)
    for scenario,notice in [('revision 경합','409'),('저장 오류','전체 롤백'),('권한 회수','403')]:
        choose('Excel 권한 가정','전체');choose('Excel 업로드 상황',scenario);btn('행 검증').click();btn('후보 저장 확인').click();confirm();ck(scenario+' 저장 재검증',has(notice) and has('전건 미저장') and btn('후보 저장 확인').count()==0)
    choose('Excel 권한 가정','전체');choose('Excel 업로드 상황','응답 유실');btn('행 검증').click();btn('후보 저장 확인').click();confirm();ck('응답 유실 재실행 차단',btn('행 검증').count()==0 and btn('목록으로').is_disabled());request=re.search(r'검토 요청 번호: (\d+)',x.inner_text())[1];btn('동일 요청 결과 조회').click();ck('동일 요청 재조회',has('검토 요청 번호: '+request) and has('동일 요청의 가정 결과 조회'))
    for width in [390,768,1440]:
        p.set_viewport_size({'width':width,'height':1000});p.wait_for_timeout(150);ck(str(width)+'px 가로 넘침 없음',p.evaluate('document.documentElement.scrollWidth<=window.innerWidth+2'))
    p.screenshot(path=str(OUT/'excel-review-r129.png'),full_page=True);ck('JS 오류 없음',not errors);b.close()
result={'scope':'18종 Excel 디자인 시안, 실제 파일 생성/파싱/저장/제품 권한 미검증','source_forms':16,'catalog_forms':2,'passed':len(checks),'checks':checks,'errors':errors}
(ROOT/'docs/artifacts/r129-excel-review-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

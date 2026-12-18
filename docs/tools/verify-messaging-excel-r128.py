"""Stage A: 6 Adapter 유형 + 9 API 조합의 핵심 typed 열과 공통 Excel 조작.
실제 XLSX, 서버 권위, 인증/DB/브로커 실행 검증 아님.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
checks=[]; errors=[]
def ck(name,ok):
    assert ok,name
    checks.append(name)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1280,'height':720});p.set_default_timeout(5000);p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content((ROOT/'admin-ui/preview.html').read_text());p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
    w=p.locator('.rv-workspace');x=w.get_by_role('region',name='Excel 공통 조작 시안')
    def btn(n):return x.get_by_role('button',name=n,exact=True)
    def select(n,v):x.get_by_label(n,exact=True).select_option(v)
    def field(k,n=3):return x.get_by_label(f'DATA {n}행 {k}',exact=True)
    def has(k):return field(k).count()==1
    def close():
        btn('목록으로').click(); d=p.get_by_role('alertdialog');
        if d.count():d.locator('button.primary').click()
        x.wait_for(state='hidden')
    def open_route(r):
        if r=='adapters-tgt':w.get_by_role('button',name='TGT Adapter',exact=True).click()
        else:p.locator('.nav-item').get_by_text('Adapter 목록' if r=='adapters' else 'API 목록',exact=True).click()
        if not w.is_visible():p.get_by_role('button',name='최신 설계 시안',exact=True).click()
        w.get_by_role('button',name='Excel 등록·수정 검토',exact=True).click();x.wait_for();btn('핵심 열 및 행 미리보기').click()
    ps=['HTTP','KAFKA','RABBITMQ']
    for r in ['adapters','adapters-tgt','apis']:
        open_route(r)
        combos=[(s,t) for s in ps for t in ps] if r=='apis' else [(s,'HTTP') for s in ps] if r=='adapters' else [('HTTP',t) for t in ps]
        for s,t in combos:
            if r!='adapters-tgt':select('Excel 수신 프로토콜',s)
            if r!='adapters':select('Excel 송신 프로토콜',t)
            case=f'{r}:{s}/{t}'
            if r=='apis':
                ck(case+' 조건부 열',has('method')==(s=='HTTP') and has('principalRef')==(s!='HTTP') and has('targetPath')==(t=='HTTP') and has('sourceRevision') and has('targetRevision'))
            else:
                a=s if r=='adapters' else t; src=r=='adapters'
                ck(case+' 조건부 열',has('destination')==(a!='HTTP') and has('group')==(a=='KAFKA' and src) and has('prefetch')==(a=='RABBITMQ' and src) and has('routingKey')==(a=='RABBITMQ' and not src) and has('keyMode')==(a=='KAFKA' and not src))
            for mode in ['CREATE','EDIT']:
                select('Excel 행 유형',mode)
                ck(case+mode+' revision 조건',has('revision')==(mode=='EDIT'))
                btn('행 검증').click();ck(case+mode+' 정상 검증',btn('후보 저장 확인').is_visible())
                field('name',4).fill('');btn('행 검증').click();ck(case+mode+' 필수값 오류 전건 미저장','DATA 4행 · name' in x.inner_text() and btn('후보 저장 확인').count()==0)
                field('name',4).fill('정상 예시');btn('행 검증').click();ck(case+mode+' 수정 복귀',btn('후보 저장 확인').is_visible())
                if r=='apis' and s!='HTTP':
                    field('priority',4).fill('');btn('행 검증').click();ck(case+mode+' 조건 우선순위 누락 차단',btn('후보 저장 확인').count()==0);field('priority',4).fill('100')
                    field('matchName',4).fill(' Authorization');btn('행 검증').click();ck(case+mode+' 보호 조건명 공백 우회 차단',btn('후보 저장 확인').count()==0);field('matchName',4).fill('x-business')
                if mode=='EDIT':
                    field('revision',4).fill('24');btn('행 검증').click();ck(case+' revision 경합 차단','revision 불일치' in x.inner_text() and btn('후보 저장 확인').count()==0);field('revision',4).fill('25')
            select('Excel 행 유형','CREATE')
            if r=='apis':
                field('targetId',4).fill('FOREIGN');btn('행 검증').click();ck(case+' 참조 오류','활성 예시 참조' in x.inner_text() and btn('후보 저장 확인').count()==0)
            else:
                field('id',4).fill('EXAMPLE-01');btn('행 검증').click();ck(case+' 중복 ID 오류','중복된 ID' in x.inner_text() and btn('후보 저장 확인').count()==0)
        select('Excel 행 유형','CREATE');btn('행 검증').click();btn('후보 저장 확인').click();d=p.get_by_role('alertdialog');d.get_by_role('button',name='취소',exact=True).click();ck(r+' 확인 취소 보존',btn('후보 저장 확인').is_visible());btn('후보 저장 확인').click();d.locator('button.primary').click();ck(r+' 후보 결과 분리','실제 DB 저장 없음' in x.inner_text())
        select('Excel 권한 가정','조회·내려받기');ck(r+' 조회 전용 입력 잠금',field('name').is_disabled() and btn('행 검증').count()==0)
        select('Excel 권한 가정','전체');select('Excel 행 유형','CREATE');select('Excel 업로드 상황','응답 유실');btn('행 검증').click();btn('후보 저장 확인').click();p.get_by_role('alertdialog').locator('button.primary').click();ck(r+' 결과 불명 재실행 금지',field('name').is_disabled() and btn('후보 저장 확인').count()==0 and btn('목록으로').is_disabled());btn('동일 요청 결과 조회').click();ck(r+' 동일 요청 결과','동일 요청의 가정 결과 조회' in x.inner_text())
        if r=='apis':
            p.evaluate('window.scrollTo(0,document.querySelector(".excel-type-contract").getBoundingClientRect().top+window.scrollY-90)');p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-excel-r128.png'))
            p.set_viewport_size({'width':390,'height':844});ck('모바일 표 내부 스크롤',p.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1') and x.locator('.excel-type-scroll').evaluate('(e)=>e.scrollWidth>e.clientWidth'));p.set_viewport_size({'width':1280,'height':720})
        close()
    ck('스크립트 오류 없음',not errors);b.close()
result={'scope':'Stage A 핵심 조건부 typed 열의 시안; 전체 기존 Excel schema/실제 XLSX/API/DB 및 broker 시험 아님','passed':len(checks),'checks':checks,'errors':errors,'shapes':15,'modes':30}
(ROOT/'docs/artifacts/r128-messaging-excel-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

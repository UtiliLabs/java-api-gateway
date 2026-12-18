"""실제 오프라인 React 검토본 조작: 제품 API/DB/인가/빌드 시험이 아니다."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/artifacts/ui-review/screenshots';OUT.mkdir(exist_ok=True)
checks=[];errors=[]
def check(name,condition):
    assert condition,name
    checks.append(name)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(5000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((ROOT/'admin-ui/preview.html').read_text())
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill('!1q2w3e4r');page.locator('.login-button').click();page.locator('.nav-item').first.wait_for()
    w=page.locator('.rv-workspace')
    def nav(name):
        page.locator('.nav-item').get_by_text(name,exact=True).click()
        w.wait_for()
    def button(name):return w.get_by_role('button',name=name,exact=True)
    def click(name):
        button(name).click()
        if name in ['사용 중지 후보','사용 재개 후보','검증 · 승인 신청','현행 정책 검증 · 승인']:confirm()
    def select(label,value):w.get_by_label(label,exact=True).select_option(value)
    def confirm():page.get_by_role('alertdialog').locator('button.primary').click()
    def text(value):return value in w.inner_text()
    def row(i):return w.locator('tbody tr').filter(has=page.get_by_role('button',name=i,exact=True))
    def pick(i):button(i).click()
    def stage(i):pick(i);click('사용 중지 후보');click('검증 · 승인 신청')
    def sync(scope='OBJECT'):
        select('동기화 범위',scope);click('동기화 검토');confirm()
    page.locator('.nav-item').get_by_text('Adapter 목록',exact=True).click()
    page.get_by_role('button',name='최신 설계 시안',exact=True).click();w.wait_for()
    check('같은 Shell, 명시 시안 표기',text('가정 데이터 · 실제 시스템 변경 없음'))
    check('기존 목록 중복 마운트 방지',page.locator('.rv-workspace').count()==1 and page.locator('.rv-workspace').is_visible())
    check('사용 중 삭제 차단',button('삭제').count()==0)
    # 실제 변경 없이 취소, 키보드, 배경 잠금과 포커스 복귀를 확인한다.
    pick('SRC-002');button('사용 중지 후보').click()
    d=page.get_by_role('alertdialog');d.wait_for()
    check('중지 확인 대상·영향·적용 조건', 'SRC-002' in d.inner_text() and '동기화' in d.inner_text())
    check('위험 확인 취소 기본 포커스',d.get_by_role('button',name='취소',exact=True).evaluate('(e)=>e===document.activeElement'))
    check('확인 중 배경 업무 및 Shell 잠금',page.locator('.rv-stack').first.evaluate('(e)=>e.inert') and page.locator('.nav-item').first.evaluate('(e)=>!!e.closest("[inert]")'))
    page.keyboard.press('Shift+Tab');check('역방향 포커스 순환',d.locator('button.primary').evaluate('(e)=>e===document.activeElement'))
    page.keyboard.press('Tab');check('정방향 포커스 순환',d.get_by_role('button',name='취소',exact=True).evaluate('(e)=>e===document.activeElement'))
    page.screenshot(path=str(OUT/'react-confirm-r119.png'),full_page=False)
    page.keyboard.press('Escape');d.wait_for(state='hidden');page.wait_for_timeout(100)
    check('ESC 취소 후 후보 및 기존 사용 상태 유지',button('사용 중지 후보').is_visible() and '사용' in row('SRC-002').inner_text())
    check('닫은 뒤 트리거 포커스 복귀',button('사용 중지 후보').evaluate('(e)=>e===document.activeElement'))
    pick('SRC-001')
    page.screenshot(path=str(OUT/'react-adapter-list-r119.png'),full_page=True)
    click('＋ 신규 등록');w.get_by_label('Adapter ID',exact=True).fill('SRC-TEST');w.get_by_label('Adapter 이름',exact=True).fill('사전 구성 검토');w.get_by_label('연결 주소',exact=True).fill('0.0.0.0:8085')
    w.get_by_label('연결 한도 방식',exact=True).select_option('direct');w.get_by_label('연결 상한',exact=True).fill('60');check('연결 입력 및 집계',text('180개 / 가동 180개'))
    page.screenshot(path=str(OUT/'react-adapter-form-r119.png'),full_page=True)
    click('인스턴스 관리');check('등록 폼 보존 안내',text('Adapter 입력 보존'))
    select('검토용 등록 수','0');check('0대 용량',text('0대') and text('0건'))
    click('등록·수정 화면으로 복귀');check('입력 보존 복귀',w.get_by_label('Adapter ID',exact=True).input_value()=='SRC-TEST' and w.get_by_label('연결 상한',exact=True).input_value()=='60')
    check('0대에서도 사전 설정 가능',text('등록 서버 없음') and button('후보 저장').is_enabled())
    w.get_by_label('연결 상한',exact=True).fill('0');click('후보 저장');check('필드 오류 메시지 및 다른 입력 보존',w.get_by_role('alert').count()==1 and w.get_by_label('Adapter ID',exact=True).input_value()=='SRC-TEST');w.get_by_label('연결 상한',exact=True).fill('60');click('후보 저장');confirm();pick('SRC-TEST');check('후보 저장은 미사용 유지', '미사용' in row('SRC-TEST').inner_text() and '저장' in row('SRC-TEST').inner_text())
    click('검증 · 승인 신청');check('개발 시스템 승인',text('시스템 승인'));check('적용 전 후보 완료 안내',w.get_by_role('status').count()>0 and text('동기화 필요'));click('이 레코드 선택');sync();check('0대 적용 성공 미표시','대상 서버 없음' in row('SRC-TEST').inner_text())
    nav('인스턴스 관리');select('검토용 등록 수','3');check('신규 노드 준비 대기',text('동기화 대기'))
    for i in range(3):
        w.get_by_role('button',name='재적재',exact=True).nth(i).click();confirm()
    check('노드 Ready 재확인',w.locator('.rv-panel').first.locator('tbody').get_by_text('정상',exact=True).count()==3)
    page.screenshot(path=str(OUT/'react-instances-r119.png'),full_page=True)
    nav('Adapter 목록');pick('SRC-TEST');check('등록 노드 재적재 후 ACK', '적용 완료' in row('SRC-TEST').inner_text())
    click('복사등록');check('복사 ID 초기화',w.get_by_label('Adapter ID',exact=True).input_value()=='' and w.get_by_label('Adapter 이름',exact=True).input_value()=='사전 구성 검토')
    click('취소');check('복사 취소 복귀',text('설정 및 적용 상태'))
    stage('SRC-002');click('이 레코드 선택');sync();check('단건 적용 후 실효 미사용','미사용' in row('SRC-002').inner_text())
    check('제외 종료 증거 전 삭제 차단',button('삭제').count()==0 and text('제외 노드 종료 증거 미확인'))
    nav('인스턴스 관리');click('안전 종료 증거 확인 가정');confirm();nav('Adapter 목록');pick('SRC-002');check('정상 ACK 및 종료 증거 확보 후 삭제 가능',button('삭제').count()==1)
    nav('인스턴스 관리');w.get_by_role('button',name='장애 가정',exact=True).nth(1).click();nav('Adapter 목록');pick('SRC-002');check('장애 노드 발생 후 삭제 차단',button('삭제').count()==0 and text('최신 노드 ACK 미완료'))
    stage('SRC-003');click('이 레코드 선택');sync();check('일부 노드 실패 시 부분 적용','부분 적용' in row('SRC-003').inner_text() and button('삭제').count()==0);check('부분 적용은 성공 메시지와 구분',w.locator('.notice[role=status]').count()==1)
    nav('인스턴스 관리');w.get_by_role('button',name='재기동 가정',exact=True).nth(1).click();nav('Adapter 목록');pick('SRC-003');check('새 boot 이전 ACK 불인정',button('삭제').count()==0)
    nav('인스턴스 관리');w.get_by_role('button',name='재적재',exact=True).nth(1).click();confirm();nav('Adapter 목록');pick('SRC-003');check('최신 ACK 이후 삭제 가능',button('삭제').count()==1)
    click('삭제');page.get_by_role('alertdialog').get_by_role('button',name='취소',exact=True).click();check('삭제 취소 시 상태 보존',button('삭제').is_visible());click('삭제');confirm();check('삭제는 논리 폐기 후보', '저장' in row('SRC-003').inner_text());click('검증 · 승인 신청');click('이 레코드 선택');sync();check('폐기 적용 후 목록 제외',row('SRC-003').count()==0)
    nav('승인 관리');check('폐기 승인 이력 보존',text('시안 적용 이력') and text('폐기 시스템 승인'))
    nav('메뉴 관리');select('검토 환경','운영');check('운영 기본 승인 필수',text('승인 필수'))
    nav('API 목록');pick('API-ORD-0002');click('사용 중지 후보');click('검증 · 승인 신청');check('운영 수동 승인 대기',text('승인 대기'))
    w.get_by_label('API-ORD-0002 선택',exact=True).check();click('동기화 검토');check('미승인 동기화 차단',text('승인되지 않은 후보'))
    nav('메뉴 관리');select('승인 대상 메뉴','apis');select('승인 정책 후보','승인 생략');click('정책 후보 저장');click('현행 정책 검증 · 승인');click('정책 적용');confirm();check('승인 정책 후보-검증-적용 분리',text('기존 대기 후보 유지'))
    page.screenshot(path=str(OUT/'react-menu-approval-r119.png'),full_page=True)
    nav('API 목록');pick('API-ORD-0002');check('기존 수동 대기 자동 승인 금지',text('승인 대기'));click('관리자 자체 승인');confirm();check('관리자 자체 승인 후에도 별도 적용',text('승인 완료') and '사용' in row('API-ORD-0002').inner_text());click('이 레코드 선택');sync()
    pick('API-ORD-0003');click('사용 중지 후보');click('검증 · 승인 신청');check('메뉴별 승인 생략 반영','시스템 승인' in row('API-ORD-0003').inner_text())
    nav('메뉴 관리');select('승인 정책 후보','승인 필수');click('정책 후보 저장');click('현행 정책 검증 · 승인');click('정책 적용');confirm();nav('API 목록');pick('API-ORD-0003');check('강화 정책 미적용 시스템 승인 재검증','승인 대기' in row('API-ORD-0003').inner_text())
    click('관리자 자체 승인');confirm();sync('DOMAIN');check('메뉴 전체 적용','미사용' in row('API-ORD-0003').inner_text())
    nav('메뉴 관리');select('검토 환경','개발');nav('Adapter 목록');check('환경별 상태 분리',row('SRC-TEST').count()==1 and row('SRC-003').count()==0)
    click('TGT Adapter');check('TGT 별도 입력',text('TGT Adapter'));click('＋ 신규 등록');check('TGT endpoint 입력 및 송신 풀 한도',text('대상 Endpoint') and text('송신 연결 풀'))
    page.screenshot(path=str(OUT/'react-tgt-form-r119.png'),full_page=True);click('취소');click('SRC Adapter')
    nav('인스턴스 관리');select('제어 유형','ADM');w.get_by_label('작업 사유',exact=True).fill('점검 검토');check('ADM 컨펌 대기 재시작 금지',button('리스너 재시작 검토').is_disabled())
    select('제어 유형','SRC');w.get_by_label('공유 커넥터 / 풀 가정').check();check('공유 포트 단독 제어 금지',button('리스너 재시작 검토').is_disabled());w.get_by_label('공유 커넥터 / 풀 가정').uncheck();check('전용 리스너 가정에서 검토 가능',button('리스너 재시작 검토').is_enabled());select('제어 대상 Adapter','SRC-002');click('리스너 재시작 검토');check('개별 포트 확인 대상 및 사유', 'SRC-002' in page.get_by_role('alertdialog').inner_text() and 'JAG-01' in page.get_by_role('alertdialog').inner_text() and '점검 검토' in page.get_by_role('alertdialog').inner_text());confirm();check('개별 제어 결과는 검토로만 표시',text('실제 포트 상태는 변경되지 않았습니다'))
    nav('권한 그룹 관리');click('＋ 그룹 등록');w.get_by_label('그룹 코드',exact=True).fill('OPS');w.get_by_label('그룹 이름',exact=True).fill('중복 그룹');click('후보 검토');check('권한 그룹 중복 ID 거절 및 입력 유지',w.get_by_role('alert').count()==1 and w.get_by_label('그룹 코드',exact=True).input_value()=='OPS');check('편집 중 다른 그룹 덮어쓰기 차단',button('＋ 그룹 등록').is_disabled());w.get_by_label('그룹 코드',exact=True).fill('TEST');w.get_by_label('그룹 이름',exact=True).fill('검토 운영자');select('운영 제어 권한','허용');select('민감 조회 권한','거부');check('권한 독립 설정',text('실효 권한 미리보기(단일 그룹): 운영 제어'))
    page.screenshot(path=str(OUT/'react-role-groups-r119.png'),full_page=True);click('후보 검토');check('실제 권한 미부여',text('실제 권한 변경은 수행하지 않았습니다'))
    nav('로그 설정');# DB, 파일 내부 라우트는 기존 탭 사용
    page.get_by_role('button',name='기존 목록 보기',exact=True).click();page.get_by_role('button',name='파일 로그',exact=True).click();page.get_by_role('button',name='최신 설계 시안',exact=True).click();check('로그 경로 어댑터/노드/날짜',text('logs/JAG-01/adapters/SRC-001/SRC-001_20261217.log'))
    page.screenshot(path=str(OUT/'react-file-log-r119.png'),full_page=True)
    # 최신 공통 수명주기 화면이 기존 경로에서 렌더되는지 일괄 점검 (업무 전체 기능의 합격 아님).
    for name in ['API 목록','인증 정책 관리','Scope 관리','알림 설정 관리','요청·응답 값 추출','요청·응답 값 검증','요청·응답 값 설정','응답 코드·메시지','호출량·부하 제어','통신·비동기 정책','공통 코드 관리','공통 메시지 관리']:
        nav(name);check(f'{name} 공통 설정 상태 시안',text('설정 및 적용 상태') and w.locator('table').count()>=1)
    # 공통 단건/메뉴/전체는 대표 시나리오로 검증.
    nav('Adapter 목록');stage('SRC-001') if button('사용 중지 후보').count() else None
    # 시스템 전체는 현재 승인된 후보가 있는 메뉴만, 실제 데이터가 아닌 시안 범위임을 확인.
    nav('API 목록');stage('API-ORD-0002');nav('Adapter 목록');pick('SRC-TEST');click('사용 중지 후보');click('검증 · 승인 신청');sync('ALL');check('시안 전체 후보 동기화',text('시안 동기화 완료'))
    # 모바일에서 테이블 스크롤을 제외한 문서 수평 넘침 금지.
    for width in [390,768,1440]:
        page.set_viewport_size({'width':width,'height':1000});page.wait_for_timeout(120)
        check(f'{width}px 문서 가로 넘침 없음',page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+2'))
        if width==390:page.screenshot(path=str(OUT/'react-adapter-mobile-r119.png'),full_page=True)
    page.get_by_role('button',name='기존 목록 보기',exact=True).click();check('기존 업무 목록 복귀',w.count()==0 and page.get_by_role('button',name='최신 설계 시안',exact=True).is_visible())
    check('브라우저 JS 오류 없음',not errors)
    browser.close()
result={'scope':'React 16 UMD 오프라인 검토본, 예시 상태·조작 및 렌더링. 제품 React19/API/DB/권위/성능/전체 UI 합격 아님. file:// 정책으로 set_content 사용.','passed':len(checks),'checks':checks,'pageErrors':errors}
(ROOT/'docs/artifacts/r119-react-design-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

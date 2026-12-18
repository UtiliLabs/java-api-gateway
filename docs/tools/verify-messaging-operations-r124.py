"""Stage A 검토본: 조건부 입력/후보/승인/가상 적용/참조 보호. 실제 broker, 권위 API, DB 검증 아님."""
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
    p.set_content((ROOT/'admin-ui/preview.html').read_text());p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
    w=p.locator('.rv-workspace')
    def nav(name):
        p.locator('.nav-item').get_by_text(name,exact=True).click()
        if not w.is_visible():p.get_by_role('button',name='최신 설계 시안',exact=True).click()
        w.wait_for()
    def btn(n):return w.get_by_role('button',name=n,exact=True)
    def click(n):btn(n).click()
    def fill(n,v):w.get_by_label(n,exact=True).fill(v)
    def sel(n,v):w.get_by_label(n,exact=True).select_option(v)
    def has(t):return t in w.inner_text()
    def confirm():
        d=p.get_by_role('alertdialog');d.locator('button.primary').click();d.wait_for(state='hidden')
    def apply(i):
        click(i);click('검증 · 승인 신청');confirm();click('이 레코드 선택');click('동기화 검토');confirm();ck(i+' 가상 적용 상태','적용 완료' in w.locator('tbody tr').filter(has=p.get_by_role('button',name=i,exact=True)).inner_text())
    def start(i,protocol,src):
        nav('Adapter 목록');
        if not src:click('TGT Adapter')
        click('＋ 신규 등록');fill('Adapter ID',i);fill('Adapter 이름',i);sel('프로토콜',protocol)
        ck(i+' HTTP 전용 주소 대신 Broker 표시',has('Broker 주소 목록') and not has('수신 Bind 주소 / 포트'))
        fill('연결 주소','broker.example.invalid:9093' if protocol=='KAFKA' else 'broker.example.invalid:5671')
    def save(i):
        click('후보 저장');d=p.get_by_role('alertdialog');ck(i+' 저장 확인 대상',i in d.inner_text());confirm();apply(i)
    start('QA-KSRC','KAFKA',True)
    ck('Kafka SRC 필드만 표출',w.get_by_label('Consumer Group',exact=True).count()==1 and w.get_by_label('Queue',exact=True).count()==0 and w.get_by_label('Routing key',exact=True).count()==0)
    ck('Kafka offset 안전 기본',w.get_by_label('Offset 초기 위치',exact=True).input_value()=='none' and has('수동 offset commit'))
    click('후보 저장');ck('Topic 누락 차단',has('Topic 또는 Queue'))
    fill('Topic','orders.in');fill('Consumer Group','jag-orders');click('후보 저장');ck('TLS Trust 미선택 차단',has('TLS 인증서/Trust 자산'))
    fill('TLS Trust 자산 참조 (ID)','TRUST-01');fill('인증 자산 참조 (ID)','CRED-01');w.get_by_text('고급 설정 · 재시도 및 순서',exact=True).click();fill('DLT 참조 (선택)','DLT-ORDERS');fill('연결 주소','user:pass@broker:9093');click('후보 저장');ck('URI 자격증명 입력 차단',has('host:port 형식'))
    fill('연결 주소','broker.example.invalid:9093');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-kafka-src-r124.png'),full_page=False);save('QA-KSRC')
    ck('미관측 상태를 0으로 표출하지 않음',has('Consumer Lag') and has('미관측'))
    click('수정');ck('기존 프로토콜 변경 금지',w.get_by_label('프로토콜',exact=True).is_disabled());click('취소')
    click('복사등록');ck('복사 ID 및 인증 자산 초기화',w.get_by_label('Adapter ID',exact=True).input_value()=='' and w.get_by_label('인증 자산 참조 (ID)',exact=True).input_value()=='' and w.get_by_label('TLS Trust 자산 참조 (ID)',exact=True).input_value()=='');click('취소')
    start('QA-RSRC','RABBITMQ',True);ck('Rabbit SRC 역할 필드',w.get_by_label('Queue',exact=True).count()==1 and w.get_by_label('Consumer Group',exact=True).count()==0 and has('manual ACK'));fill('Queue','orders.in');fill('TLS Trust 자산 참조 (ID)','TRUST-01');save('QA-RSRC')
    sel('프로토콜 필터','RABBITMQ');ck('프로토콜 목록 필터',btn('QA-RSRC').count()==1 and btn('QA-KSRC').count()==0);sel('프로토콜 필터','ALL')
    start('QA-KTGT','KAFKA',False);ck('Kafka TGT 전용 설정',has('acks=all') and w.get_by_label('메시지 Key 정책',exact=True).count()==1 and w.get_by_label('Consumer Group',exact=True).count()==0);fill('Topic','orders.out');fill('TLS Trust 자산 참조 (ID)','TRUST-01');save('QA-KTGT')
    start('QA-RTGT','RABBITMQ',False);ck('Rabbit TGT 전용 설정',has('publisher confirm') and w.get_by_label('Routing key',exact=True).count()==1 and w.get_by_label('Queue',exact=True).count()==0);fill('Routing key','orders.out');fill('TLS Trust 자산 참조 (ID)','TRUST-01');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-rabbit-tgt-r124.png'),full_page=False);save('QA-RTGT')
    nav('Adapter 목록');click('QA-KSRC');ops=w.locator('.msg-ops');ops.wait_for()
    ob=lambda name:ops.get_by_role('button',name=name,exact=True)
    reason=lambda:ops.get_by_label('메시징 작업 사유').fill('안전 조치 검토')
    ck('실측 미연결 구분','실제 조회 미연결' in ops.inner_text() and ob('DEMO-001').count()==0)
    ops.get_by_label('검토용 가정 데이터 표시').check();ops.get_by_label('메시징 제어 노드').select_option('JAG-01')
    ob('DEMO-002').click();reason();ck('UNKNOWN 재송신 및 ACK 차단',ob('재처리 검토').is_disabled() and ob('원천 완료 복구 검토').is_disabled())
    ops.get_by_label('검토용 재처리 권한 있음').uncheck();ck('권한 회수 차단',ob('결과 확인 요청').is_disabled());ops.get_by_label('검토용 재처리 권한 있음').check()
    ob('결과 확인 요청').click();d=p.get_by_role('alertdialog');ck('팝업 UID 및 재송신 금지','DEMO-002' in d.inner_text() and '재송신하지 않습니다' in d.inner_text());p.keyboard.press('Escape');d.wait_for(state='hidden');ck('취소 무변경','결과 확인 요청 검토 완료' not in ops.inner_text());ob('결과 확인 요청').click();confirm();ck('UNKNOWN 유지','여전히 UNKNOWN' in ops.inner_text() and ob('재처리 검토').is_disabled())
    ob('DEMO-001').click();reason();ob('재처리 검토').click();confirm();ck('실제 전송 아님','실제 송신/attempt 생성 없음' in ops.inner_text() and ob('재처리 검토').is_disabled())
    ob('DEMO-003').click();reason();ck('확인된 대상 재전송 금지',ob('재처리 검토').is_disabled());ob('원천 완료 복구 검토').click();confirm();ck('실제 commit 아님','실제 ACK/commit 없음' in ops.inner_text())
    ops.get_by_label('메시지 결과 상태').select_option('UNKNOWN');ck('결과 필터',ob('DEMO-002').count()==1 and ob('DEMO-001').count()==0);ops.get_by_label('메시지 결과 상태').select_option('ALL')
    ops.get_by_label('메시지 결과 상태').select_option('FAILED');ob('DEMO-004').click();reason();ck('격리 확인 전 재처리/원천 완료 금지',ob('격리 재처리 검토').is_disabled() and ob('원천 완료 복구 검토').is_disabled());ob('DEMO-005').click();reason();ob('격리 재처리 검토').click();confirm();ck('격리 재처리 요청은 실제 송신 아님','실제 소비/송신 없음' in ops.inner_text());ops.get_by_label('메시지 결과 상태').select_option('ALL')
    reason();ck('영향 확인 전 제어 차단',ob('신규 소비 중지').is_disabled());ops.get_by_label('잔존 용량·공유 자원·종료 증거 확인 가정').check();ops.get_by_label('검토용 제어 권한 있음').uncheck();ck('별도 제어 권한 차단',ob('신규 소비 중지').is_disabled());ops.get_by_label('검토용 제어 권한 있음').check();ops.get_by_label('검토용 실패 조회 권한 있음').uncheck();ck('실패 조회 권한 차단',ob('DEMO-001').count()==0);ops.get_by_label('검토용 실패 조회 권한 있음').check()
    for name in ['신규 소비 중지','Drain 확인','재시작 검토','재개 검토']:
        reason();ob(name).click();d=p.get_by_role('alertdialog');ck(name+' 대상 확인','QA-KSRC / JAG-01' in d.inner_text());confirm()
    ck('단계적 제어 완료 가정','재개 검토 완료' in ops.inner_text() and '실제 명령 미전송' in ops.inner_text());reason();ck('Drain 없는 재시작 금지',ob('재시작 검토').is_disabled())
    ops.evaluate("el=>window.scrollTo(0,el.getBoundingClientRect().top+window.scrollY-76)");p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-operations-r124.png'),full_page=False)
    nav('인스턴스 관리');w.locator('tr').filter(has_text='JAG-01').get_by_role('button',name='재기동 가정').click();nav('Adapter 목록');click('QA-KSRC');ops=w.locator('.msg-ops');ops.get_by_label('검토용 가정 데이터 표시').check();ops.get_by_label('메시징 제어 노드').select_option('JAG-01');reason();ck('새 boot 미적용 제어 금지',ob('신규 소비 중지').is_disabled())
    click('TGT Adapter');click('QA-RTGT');ops=w.locator('.msg-ops');ops.get_by_label('검토용 가정 데이터 표시').check();ops.get_by_label('메시징 제어 노드').select_option('JAG-02');ob('DEMO-003').click();reason();ops.get_by_label('잔존 용량·공유 자원·종료 증거 확인 가정').check();ck('TGT 원천 완료 직접 실행 금지',ob('원천 완료 복구 검토').is_disabled());ck('TGT 송신 제어',ob('신규 송신 중지').is_enabled())
    p.set_viewport_size({'width':390,'height':844});p.evaluate('window.scrollTo(0,0)');ck('모바일 전체 가로 넘침 없음',p.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'));p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-mobile-r124.png'),full_page=False);ck('브라우저 스크립트 오류 없음',not errors);b.close()
result={'scope':'Stage A React review only; no broker/DB/product API/operating build','passed':len(checks),'checks':checks,'errors':errors}
(ROOT/'docs/artifacts/r124-messaging-operations-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

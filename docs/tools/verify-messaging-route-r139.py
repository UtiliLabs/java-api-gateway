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
    p.set_content((ROOT/'admin-ui/preview.html').read_text().replace('<html lang="ko">','<html lang="ko" data-qa-mode="true">'));p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.locator('.nav-item').first.wait_for()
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
    fill('TLS Trust 자산 참조 (ID)','TRUST-01');fill('인증 자산 참조 (ID)','CRED-01');fill('연결 주소','user:pass@broker:9093');click('후보 저장');ck('URI 자격증명 입력 차단',has('host:port 형식'))
    fill('연결 주소','broker.example.invalid:9093');
    for bad in ['bad/topic with space','orders in','.','..','a'*250,'orders.in,','orders.in,,orders.extra','orders.in,orders.in','주문']:
        fill('Topic',bad);click('후보 저장');ck('잘못된 Topic 거절: '+bad[:24],has('Topic 이름은') and p.get_by_role('alertdialog').count()==0 and p.locator('[aria-label=Topic]').evaluate('(e)=>e===document.activeElement'))
    fill('Topic','orders.in,orders.extra');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-kafka-src-r139.png'),full_page=False);save('QA-KSRC')
    ck('미관측 상태를 0으로 표출하지 않음',has('Consumer Lag') and has('미관측'))
    click('수정');ck('기존 프로토콜 변경 금지',w.get_by_label('프로토콜',exact=True).is_disabled());click('취소')
    click('복사등록');ck('복사 ID 및 인증 자산 초기화',w.get_by_label('Adapter ID',exact=True).input_value()=='' and w.get_by_label('인증 자산 참조 (ID)',exact=True).input_value()=='' and w.get_by_label('TLS Trust 자산 참조 (ID)',exact=True).input_value()=='');click('취소')
    start('QA-RSRC','RABBITMQ',True);ck('Rabbit SRC 역할 필드',w.get_by_label('Queue',exact=True).count()==1 and w.get_by_label('Consumer Group',exact=True).count()==0 and has('manual ACK'));fill('Queue','orders.in');fill('TLS Trust 자산 참조 (ID)','TRUST-01');save('QA-RSRC')
    sel('프로토콜 필터','RABBITMQ');ck('프로토콜 목록 필터',btn('QA-RSRC').count()==1 and btn('QA-KSRC').count()==0);sel('프로토콜 필터','ALL')
    start('QA-KTGT','KAFKA',False);ck('Kafka TGT 전용 설정',has('acks=all') and w.get_by_label('메시지 Key 정책',exact=True).count()==1 and w.get_by_label('Consumer Group',exact=True).count()==0);fill('Topic','orders.out');fill('TLS Trust 자산 참조 (ID)','TRUST-01');save('QA-KTGT')
    start('QA-RTGT','RABBITMQ',False);ck('Rabbit TGT 전용 설정',has('publisher confirm') and w.get_by_label('Routing key',exact=True).count()==1 and w.get_by_label('Queue',exact=True).count()==0);fill('Routing key','orders.out');fill('TLS Trust 자산 참조 (ID)','TRUST-01');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-rabbit-tgt-r139.png'),full_page=False);save('QA-RTGT')
    # All 9 route combinations use registered source/target; multiple topic/conditional routes use the same SRC.
    # Test the 9 combinations as independent, unsaved route drafts, then one persisted cross-protocol route.
    nav('API 목록');click('＋ 신규 등록');fill('API ID','QA-API');fill('API 이름','메시징 연계');fill('변경 사유','검토용');
    for source,sp in [('SRC-001','HTTP/HTTPS'),('QA-KSRC','Kafka'),('QA-RSRC','RabbitMQ')]:
        for target,tp in [('ORD-001','HTTP/HTTPS'),('QA-KTGT','Kafka'),('QA-RTGT','RabbitMQ')]:
            sel('수신 Adapter',source);sel('송신 Adapter',target);ck(f'{sp} → {tp} 조건부 입력',has(f'{sp} → {tp}') and (w.get_by_label('HTTP Method',exact=True).count()==1)==(sp=='HTTP/HTTPS') and (w.get_by_label('대상 상대 경로',exact=True).count()==1)==(tp=='HTTP/HTTPS'))
    sel('수신 Adapter','QA-KSRC');sel('송신 Adapter','QA-RTGT');sel('수신 Topic/Queue','orders.in');click('API 후보 저장');ck('메시징 업무 인가 누락 차단',has('업무 주체/인가 정책 참조'));fill('메시징 업무 인가 참조','AUTH-BUSINESS-01');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-api-route-r139.png'),full_page=False);click('API 후보 저장');confirm();apply('QA-API');ck('API 활성 경로 표시',has('현재 활성 경로') and has('QA-KSRC') and has('QA-RTGT'))
    # API-007: same-batch reapproval of a referenced target.
    nav('Adapter 목록');click('TGT Adapter');click('QA-RTGT');click('수정');fill('Adapter 이름','QA-RTGT revised');click('후보 저장');confirm();click('QA-RTGT');click('검증 · 승인 신청');confirm();click('이 레코드 선택');click('동기화 검토');ck('참조 TGT 단독 적용 차단',has('영향 API 재승인 및 동일 동기화 필요: QA-API') and p.get_by_role('alertdialog').count()==0)
    nav('API 목록');click('QA-API');click('수정');fill('변경 사유','참조 TGT 변경 재승인');click('API 후보 저장');confirm();click('QA-API');click('검증 · 승인 신청');confirm();sel('동기화 범위','ALL');click('동기화 검토');d=p.get_by_role('alertdialog');ck('시스템 전체 확인에서 영향 API 식별','영향 API 1건 (QA-API)' in d.inner_text() and '2개 후보' in d.inner_text());p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/impact-api-confirm-r139.png'));confirm();ck('영향 API 및 TGT 묶음 적용','적용 완료' in w.locator('tbody tr').filter(has=p.get_by_role('button',name='QA-API',exact=True)).inner_text());sel('동기화 범위','OBJECT')
    # Same source and topic: conditional route coexists with fallback; exact duplicate rejected.
    def route_draft(i,topic,kind='NONE',val=''):
        click('＋ 신규 등록');fill('API ID',i);fill('API 이름',i);fill('변경 사유','조건 검토');sel('수신 Adapter','QA-KSRC');sel('송신 Adapter','QA-RTGT');sel('수신 Topic/Queue',topic);fill('메시징 업무 인가 참조','AUTH-BUSINESS-01');sel('경로 조건',kind)
        if kind!='NONE':
            if kind!='KEY':fill('조건 이름','x-route')
            fill('조건 값',val)
    route_draft('QA-COND','orders.in','HEADER','A');
    for bad in ['authorization',' Authorization','Cookie ','x-route ']:
        fill('조건 이름',bad);click('API 후보 저장');ck('보호/비정규 조건명 거절 '+bad,has('보호 Header') and p.get_by_role('alertdialog').count()==0)
    fill('조건 이름','x-route');fill('우선순위 (작은 값 먼저)','');click('API 후보 저장');ck('조건 우선순위 누락 차단',has('우선순위') and p.get_by_role('alertdialog').count()==0);fill('우선순위 (작은 값 먼저)','100');click('API 후보 저장');confirm();apply('QA-COND');ck('동일 Topic 기본 경로와 조건 경로 공존',has('QA-COND') and has('QA-API'))
    route_draft('QA-OTHER','orders.extra');click('API 후보 저장');confirm();apply('QA-OTHER');ck('동일 SRC 별도 Topic 정상 등록',has('QA-OTHER'))
    route_draft('QA-DUP','orders.in','HEADER','A');click('API 후보 저장');ck('동일 조건 충돌 차단',has('동일 원천 경로의 충돌') and p.get_by_role('alertdialog').count()==0);click('취소');p.get_by_role('button',name='변경 취소',exact=True).click()
    # Persist all nine approved combinations, using distinct exact routes or conditions.
    for si,source in enumerate(['SRC-001','QA-KSRC','QA-RSRC']):
        for ti,target in enumerate(['ORD-001','QA-KTGT','QA-RTGT']):
            i=f'QA-MATRIX-{si}{ti}';click('＋ 신규 등록');fill('API ID',i);fill('API 이름',i);fill('변경 사유','연계 설정');sel('수신 Adapter',source);sel('송신 Adapter',target)
            if si==0:fill('수신 경로',f'/r139/matrix/{si}/{ti}')
            else:
                sel('수신 Topic/Queue','orders.in');fill('메시징 업무 인가 참조','AUTH-BUSINESS-01');sel('경로 조건','HEADER');fill('조건 이름','x-matrix-r139');fill('조건 값',i);fill('우선순위 (작은 값 먼저)',str(201+si*3+ti))
            if ti==0:fill('대상 상대 경로',f'/matrix/{si}/{ti}')
            click('API 후보 저장');confirm();apply(i)
            click('수정');ck(i+' 동일 경로 재조회',w.get_by_label('수신 Adapter',exact=True).input_value()==source and w.get_by_label('송신 Adapter',exact=True).input_value()==target);click('취소')
    nav('Adapter 목록');click('QA-KSRC');ck('메시징 API 참조 SRC 중지 차단',btn('사용 중지 후보').count()==0 and has('QA-API'));click('TGT Adapter');click('QA-RTGT');ck('메시징 API 참조 TGT 중지 차단',btn('사용 중지 후보').count()==0 and has('QA-API'))
    p.set_viewport_size({'width':390,'height':844});p.evaluate('window.scrollTo(0,0)');ck('모바일 전체 가로 넘침 없음',p.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'));p.screenshot(path=str(ROOT/'docs/artifacts/ui-review/screenshots/messaging-mobile-r139.png'),full_page=False);ck('브라우저 스크립트 오류 없음',not errors);b.close()
result={'scope':'Stage A React review only; no broker/DB/product API/operating build','passed':len(checks),'checks':checks,'errors':errors}
(ROOT/'docs/artifacts/r139-messaging-route-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))

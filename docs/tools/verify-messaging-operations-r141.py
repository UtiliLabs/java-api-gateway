"""Offline UI only. Existing Kafka configuration and source recovery controls."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]; HTML=(ROOT/'admin-ui/preview.html').read_text(); checks=[];errors=[]
def ck(n,v):
 assert v,n
 checks.append(n)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for qa in (True,False):
  p=b.new_page(viewport={'width':1280,'height':720});p.set_default_timeout(5000);p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(HTML.replace('<html lang="ko">','<html lang="ko" data-qa-mode="true">') if qa else HTML)
  p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.locator('.login-button').click();p.evaluate('''()=>{for(let i=0;i<30;i++){const b=document.querySelector('.sidebar nav button[aria-expanded=false]');if(!b)break;b.click()}}''');p.locator('.nav-item').get_by_text('Adapter 목록',exact=True).click()
  w=p.locator('.rv-workspace')
  if qa and not w.is_visible():p.get_by_role('button',name='최신 설계 시안',exact=True).click()
  def btn(n):return p.get_by_role('button',name=n,exact=True)
  def fill(n,v):p.get_by_label(n,exact=True).fill(v)
  def confirm():
   d=p.get_by_role('alertdialog');d.locator('button.primary').click();d.wait_for(state='hidden')
  btn('＋ 신규 등록').click();fill('Adapter ID','SRC-MSG-140');fill('Adapter 이름','주문 수신');p.get_by_label('프로토콜',exact=True).select_option('KAFKA');fill('연결 주소','broker.example.invalid:9093');fill('Topic','orders.in');fill('Consumer Group','orders');fill('TLS Trust 자산 참조 (ID)','TRUST-01');btn('후보 저장').click();confirm()
  if qa:btn('SRC-MSG-140').click()
  btn('검증 · 승인 신청').click();confirm();btn('이 레코드 선택').click();btn('동기화 검토' if qa else '동기화').click();confirm();
  if not qa:p.locator('.product-config .list-panel:visible').get_by_label('통합 검색').fill('SRC-MSG-140')
  btn('SRC-MSG-140').click()
  ops=p.locator('.msg-ops');ops.wait_for();ob=lambda n:ops.get_by_role('button',name=n,exact=True)
  if qa:
   ck('QA 데이터 기본 비표시',ob('DEMO-001').count()==0)
   ops.get_by_label('검토용 가정 데이터 표시').check();ops.get_by_label('메시징 제어 노드').select_option('JAG-01')
   def reason():ops.get_by_label('메시징 작업 사유').fill('운영 조치 확인')
   ob('DEMO-002').click();reason();ck('UNKNOWN 재처리·원천완료 차단',ob('재처리 검토').is_disabled() and ob('원천 완료 복구 검토').is_disabled())
   ops.get_by_label('검토용 재처리 권한 있음').uncheck();ck('권한 회수 차단',ob('결과 확인 요청').is_disabled());ops.get_by_label('검토용 재처리 권한 있음').check()
   ob('결과 확인 요청').click();d=p.get_by_role('alertdialog');ck('결과 확인 대상','DEMO-002' in d.inner_text());p.keyboard.press('Escape');d.wait_for(state='hidden');ck('취소 무변경','결과 확인 요청 검토 완료' not in ops.inner_text());ob('결과 확인 요청').click();confirm();ck('UNKNOWN 유지','여전히 UNKNOWN' in ops.inner_text() and ob('재처리 검토').is_disabled())
   ob('DEMO-001').click();reason();ob('재처리 검토').click();confirm();ck('미송신만 재처리 요청','실제 송신/attempt 생성 없음' in ops.inner_text() and ob('재처리 검토').is_disabled())
   ob('DEMO-003').click();reason();ck('대상 확정 재송신 금지',ob('재처리 검토').is_disabled());ob('원천 완료 복구 검토').click();confirm();ck('원천 완료만 요청','실제 ACK/commit 없음' in ops.inner_text())
   ob('DEMO-004').click();reason();ck('격리 미확정 차단',ob('격리 재처리 검토').is_disabled())
   ops.get_by_label('검토용 실패 조회 권한 있음').uncheck();ck('실패 조회 회수',ob('DEMO-001').count()==0);ops.get_by_label('검토용 실패 조회 권한 있음').check()
   reason();ck('안전 증거 전 제어 차단',ob('신규 소비 중지').is_disabled());ops.get_by_label('잔존 용량·공유 자원·종료 증거 확인 가정').check()
   for label in ['신규 소비 중지','Drain 확인','재시작 검토','재개 검토']:
    reason();ob(label).click();confirm()
   ck('단계적 제어 및 실제 명령 미전송','재개 검토 완료' in ops.inner_text() and '실제 명령 미전송' in ops.inner_text())
  else:
   ck('일반 UI 가정 제어 미노출',ops.locator('input[type=checkbox]').count()==0 and '검토용' not in ops.inner_text() and 'DEMO-' not in ops.inner_text())
   ck('일반 UI 미연결 및 미관측 표시','서비스 미연결' in ops.inner_text() and '미관측' in ops.inner_text())
   ck('일반 UI 명령 전건 차단',ops.locator('button').count()==8 and ops.locator('button:not([disabled])').count()==0)
   for width,height in [(1280,720),(390,844)]:
    p.set_viewport_size({'width':width,'height':height});ops.evaluate('el=>window.scrollTo(0,el.getBoundingClientRect().top+window.scrollY-76)');ck('일반 메시징 '+str(width)+' 가로 넘침 없음',p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));p.screenshot(path=str(ROOT/f'docs/artifacts/ui-review/screenshots/messaging-operations-product-{width}-r141.png'))
  p.close()
 ck('JS 오류 없음',not errors);b.close()
result={'scope':'A-stage local offline UI; no product API/DB/broker commands','passed':len(checks),'checks':checks,'errors':errors};(ROOT/'docs/artifacts/r141-messaging-operations-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS')

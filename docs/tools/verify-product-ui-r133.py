"""단계 A 제품 UI 계승 경로 검수. 전체 업무/시각/실제 권위 연동 시험 아님."""
import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]; HTML=(ROOT/'admin-ui/preview.html').read_text(); A=ROOT/'docs/artifacts'; SHOTS=A/'ui-review/screenshots';SHOTS.mkdir(exist_ok=True,parents=True)
checks=[];errors=[];captures=[]
def ck(name,condition):
 assert condition,name
 checks.append(name)
def login(page,qa=False):
 page.set_content(HTML.replace('<html lang="ko">','<html lang="ko" data-qa-mode="true">') if qa else HTML)
 page.locator('[name=username]').fill('admin');page.locator('[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('.nav-item').first.wait_for()
def screenshot(p,name):
 dest=SHOTS/f'{name}-r133.png';p.screenshot(path=str(dest));captures.append(str(dest.relative_to(ROOT)))
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':720});p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(3500);login(p)
 def nav(name):p.locator('.nav-item').get_by_text(name,exact=True).click();p.locator('.page-heading h1').wait_for()
 def action(n):p.locator('.page-heading').get_by_role('button',name=n,exact=True).click();p.locator('.rv-workspace').wait_for()
 names=p.locator('.nav-item').all_inner_texts();ck('표시 메뉴 30',len(names)==30)
 # Traverse visible menus; test route entry and workflow entry/exit, not whole business actions.
 for i in range(len(names)):
  p.locator('.nav-item').nth(i).click();p.locator('.page-heading h1').wait_for();title=p.locator('.page-heading h1').inner_text()
  ck('기본 메뉴 진입 '+title,not p.get_by_role('button',name='최신 설계 시안',exact=True).is_visible() and not p.get_by_role('button',name='기존 목록 보기',exact=True).is_visible())
  ck('가로 문서 폭 '+title,p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
  op=p.locator('.page-heading button');
  if op.count():
   op.click();p.locator('.rv-workspace').wait_for();ck('업무 조작 진입 '+title,p.locator('.rv-workspace').is_visible());p.locator('.page-heading').get_by_role('button',name='업무 목록으로',exact=True).click();ck('업무 목록 복귀 '+title,not p.locator('.rv-workspace').is_visible())
 nav('API 목록');p.get_by_role('button',name='API-ORD-0001',exact=True).click();record=p.locator('.record-page');ck('원본 다중 SRC 상세', 'SAH-INT-001 / SAH-EXT-001' in record.inner_text() and 'FWD-COM-001' in record.inner_text());ck('기존 수정 복사 버튼 유지',record.get_by_role('button',name='수정',exact=True).is_visible() and record.get_by_role('button',name='복사등록',exact=True).is_visible());record.get_by_role('button',name='변경·적용 관리',exact=True).click();ws=p.locator('.rv-workspace');ws.wait_for();ck('동일 ID·원본 다중 SRC 연결','API-ORD-0001 상세' in ws.inner_text() and 'SAH-INT-001 / SAH-EXT-001' in ws.inner_text());ck('원천 불완전 API 권위 변경 차단',not ws.get_by_role('button',name='사용 중지 후보',exact=True).is_visible() and '수정·복사·적용할 수 없습니다' in ws.inner_text());ck('선택 상세에서 중복 목록 숨김',not ws.locator('.rv-table').first.is_visible());screenshot(p,'product-api-detail-1280');p.get_by_role('button',name='상세로 돌아가기',exact=True).click();ck('원 상세 복귀',record.is_visible() and 'API-ORD-0001' in record.inner_text());record.get_by_role('button',name='목록으로',exact=True).first.click()
 # Direct Excel access in original API list, no old/new mode.
 p.get_by_role('button',name='Excel 등록·수정',exact=True).click();ck('API 목록 직접 Excel 진입',p.locator('.rv-workspace').is_visible());p.get_by_role('button',name='목록으로',exact=True).first.click() if p.get_by_role('button',name='목록으로',exact=True).count() else None
 # Fresh session for route tests, avoids assumption about Excel navigation.
 p.close();p=b.new_page(viewport={'width':1280,'height':720});p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(3500);login(p)
 nav('API 목록');action('변경·적용 관리');ws=p.locator('.rv-workspace');ws.get_by_label('설정 검색',exact=True).fill('API-ORD-0002');ck('설정 검색',ws.get_by_role('button',name='API-ORD-0002',exact=True).is_visible() and not ws.get_by_role('button',name='API-ORD-0001',exact=True).is_visible());ws.get_by_label('설정 검색',exact=True).fill('no-such-api');ck('검색 빈 결과','조회된 설정이 없습니다' in ws.inner_text());ws.get_by_label('설정 검색',exact=True).fill('');ws.get_by_role('button',name='＋ 신규 등록',exact=True).click();ws.get_by_label('API ID',exact=True).fill('QA-DUP');ws.get_by_label('API 이름',exact=True).fill('중복 경로');ws.get_by_label('수신 Adapter',exact=True).select_option('SAH-EXT-001');ws.get_by_label('송신 Adapter',exact=True).select_option('TAH-ORD-001');ws.get_by_label('수신 경로',exact=True).fill('/v1/orders');ws.get_by_label('대상 상대 경로',exact=True).fill('/orders/create');ws.get_by_label('변경 사유',exact=True).fill('경로 점검');ws.get_by_role('button',name='API 후보 저장',exact=True).click();ck('다중 SRC 기존 경로 중복 방지','등록된 API의 수신 경로와 충돌' in ws.inner_text() and p.get_by_role('alertdialog').count()==0);screenshot(p,'product-api-conflict-1280');ws.get_by_role('button',name='취소',exact=True).click();p.get_by_role('alertdialog').locator('button.primary').click();p.get_by_role('alertdialog').wait_for(state='hidden');p.get_by_role('button',name='업무 목록으로',exact=True).click()
 # Standard mode omits artificial state injection controls; QA mode still exposes them.
 nav('인스턴스 관리');action('서버 운영 관리');ck('제품 UI 가정 제어 없음',p.get_by_role('button',name='장애 가정',exact=True).count()==0 and p.get_by_role('button',name='재기동 가정',exact=True).count()==0 and p.get_by_label('검토용 등록 수',exact=True).count()==0);screenshot(p,'product-instances-1280');p.get_by_role('button',name='업무 목록으로',exact=True).click()
 for width,height in [(1920,1080),(2560,1440)]:
  p.set_viewport_size({'width':width,'height':height});nav('API 목록');ck(f'{width} API 화면 가로 문서 폭',p.evaluate('document.documentElement.scrollWidth<=innerWidth'));screenshot(p,f'product-api-list-{width}')
 p.close();p=b.new_page(viewport={'width':1280,'height':720});p.on('pageerror',lambda e:errors.append(str(e)));login(p,True);nav('인스턴스 관리');p.get_by_role('button',name='최신 설계 시안',exact=True).click();ck('별도 QA 모드 가정 제어 보존',p.get_by_role('button',name='장애 가정',exact=True).count()>0 and p.get_by_label('검토용 등록 수',exact=True).is_visible());ck('JS 오류 0',not errors);b.close()
out={'scope':'기본 메뉴 진입, 업무 조작 진입/복귀, API 선택 상세·검색·중복 경로, QA 제어 분리 및 일부 해상도. 전체 조작·전체 육안·실제 권위 API 및 운영 빌드 NOT_RUN','passed':len(checks),'checks':checks,'errors':errors,'captures':captures};(A/'r133-product-ui-result.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in out.items() if k!='checks'},ensure_ascii=False))

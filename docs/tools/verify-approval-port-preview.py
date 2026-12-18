#!/usr/bin/env python3
"""독립 설계 시안 브라우저 조작 검증. 실제 권위 서버/보안/제품 시험 아님."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
R=Path(__file__).resolve().parents[2]; src=R/'docs/reference/approval-port-preview.html'; out=R/'docs/artifacts'; shots=out/'ui-review/screenshots'; tests=[]; errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); page=b.new_page(viewport={'width':1400,'height':1050});page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(src.read_text(encoding="utf-8"))
 def sel(id,v):page.locator('#'+id).select_option(str(v))
 def fill(id,v):page.locator('#'+id).fill(str(v))
 def click(id):page.locator('#'+id).click()
 def check(name,ok):
  assert ok,name
  tests.append(name)
 def txt(id):return page.locator('#'+id).inner_text()
 def has(id,s):return s in txt(id)
 def enabled(id):return page.locator('#'+id).is_enabled()
 def tick(id,v=True):page.locator('#'+id).set_checked(v)
 def reload():page.goto("about:blank");page.set_content(src.read_text(encoding="utf-8"))
 def work(env='DEV',menu='api'):
  sel('env',env);click('tab-form');sel('work-menu',menu)
 def port(env='DEV',kind='SRC',cmd='restart'):
  sel('env',env);click('tab-port');sel('kind',kind);sel('cmd',cmd)
 check('32개 업무 및 Shell 노출',page.locator('#menu-rows tr').count()==32)
 keys=page.locator('#menu-rows select').evaluate_all('(els)=>els.map(e=>e.id.slice(5))');check('승인 대상 25개 유형',len(keys)==25)
 check('DEV 기본 생략',page.locator('#default-mode').input_value()=='SKIP');sel('env','PROD');check('PROD 기본 필수',page.locator('#default-mode').input_value()=='REQUIRED')
 sel('mode-api','SKIP');fill('policy-reason','개발 편의 확인');click('policy-save');check('현재 운영 정책으로 후보 승인 대기',has('policy-status','SUBMITTED') and not enabled('policy-apply'))
 sel('policy-role','reader');click('policy-approve');check('무권한 정책 승인 차단',has('policy-status','403'));sel('policy-role','admin');click('policy-approve');check('관리자 승인 후 적용 가능',enabled('policy-apply'));click('policy-apply');check('정책 적용 후 revision',has('policy-status','revision 2'));check('PROD API 변경만 생략',page.locator('#mode-api').input_value()=='SKIP' and page.locator('#mode-adapter').input_value()=='INHERIT');sel('env','DEV');check('환경 분리',page.locator('#mode-api').input_value()=='INHERIT');sel('mode-dblog','REQUIRED');check('DB/파일 정책 동일 메뉴 공유',page.locator('#mode-filelog').input_value()=='REQUIRED');fill('search','API');check('메뉴 검색',page.locator('#menu-rows tr').count()==2);click('bulk-required');check('검색 범위 일괄 지정',page.locator('#mode-api').input_value()=='REQUIRED');fill('search','');check('일괄 범위 외 유지',page.locator('#mode-adapter').input_value()=='INHERIT');click('policy-reset')
 # run both policy flows for every applicable menu, isolated case state
 for key in keys:
  for env in ['DEV','PROD']:
   reload();work(env,key);click('save');check(f'{env}/{key} 후보 저장',has('work-status','DRAFT') and not enabled('apply'));click('submit');
   if env=='DEV':check(f'{env}/{key} 시스템 결정',has('work-status','시스템 결정') and enabled('apply'))
   else:
    check(f'{env}/{key} 수동 승인 대기',has('work-status','SUBMITTED') and not enabled('apply'));click('approve');check(f'{env}/{key} 자체 승인',has('work-status','관리자 자체 승인'))
   click('apply');check(f'{env}/{key} 별도 적용',has('work-status','APPLIED'))
 reload();work('PROD');sel('role','author');click('save');click('submit');click('approve');check('일반 작성자 자체 승인 거절',has('work-status','403'));sel('role','approver');click('approve');check('별도 권한자 승인',has('work-status','별도 승인자'));sel('role','operator');fill('change','변조');click('apply');check('승인 후 후보 변조 거절',has('work-status','409'));fill('change','표시명 변경');sel('fault','lost');click('apply');check('응답 유실 재실행 차단',has('work-status','미확인') and not enabled('apply'));click('lookup');check('결과 미확인 재조회',has('work-status','미확인 유지'))
 reload();work('PROD');click('save');click('submit');click('withdraw');check('신청 취소 DRAFT 복귀',has('work-status','DRAFT'));click('submit');click('reject');check('반려 상태',has('work-status','REJECTED'));click('save');check('반려 후 후보 재저장',has('work-status','DRAFT'))
 for f in ['403','409','422']:
  sel('fault',f);click('save');check(f'{f} 입력 유지',has('work-status',f) and page.locator('#change').input_value()=='표시명 변경')
 reload();work('DEV','adapter');tick('impact');click('save');click('submit');check('공통 정책 영향 API 3건 재승인 이력',has('history','영향 API 3건'));click('tab-policy');sel('mode-api','REQUIRED');fill('policy-reason','정책 강화');click('policy-save');click('policy-apply');click('tab-form');click('apply');check('정책 revision 경합 차단',has('work-status','409'));check('영향 API 필수 우선',has('effective','승인 필수'))
 reload();work('DEV');sel('role','author');click('save');click('submit');click('apply');check('승인 생략은 일반 개발자 적용 권한 부여 아님',has('work-status','403'));sel('role','approver');click('apply');check('승인자 자동 적용 권한 없음',has('work-status','403'));sel('role','operator');click('apply');check('별도 적용 권한 운영자 허용',has('work-status','APPLIED'))
 reload();work('DEV');sel('role','devapply');click('save');click('submit');click('apply');check('비운영 별도 적용 권한 허용',has('work-status','APPLIED'));work('PROD');sel('role','devapply');click('save');check('비운영 개발자 운영 환경 권한 없음',has('work-status','403'))
 reload();port();sel('nodes',0);check('0대 운영 명령 차단',has('port-info','등록 대상 없음') and not enabled('op-request'));sel('nodes',1);check('1대 재시작 잔존 부족',has('port-info','잔존 수용량 부족'));sel('nodes',2);check('2대 잔존 60건',txt('capacity')=='60건');sel('nodes',3);check('3대 잔존 100건',txt('capacity')=='100건');tick('shared');check('공유 포트 단독 재시작 차단',has('port-info','공유 자원'));tick('whole');check('공유 전체 확인',enabled('op-request'));fill('active',2);page.locator('#active').press('Tab');check('진행 거래 차단',has('port-info','안전 종료'));fill('active',0);page.locator('#active').press('Tab');tick('unknown');check('미확정 점유 유지',has('port-info','미확정'));tick('unknown',False);sel('op-role','reader');check('무권한 조작 차단',not enabled('op-request'));sel('op-role','admin');click('op-preview');check('미리보기 비실행',has('port-status','아직 실행'));click('op-request');check('개발 작업 자동 결정',has('port-status','시스템 결정'));click('op-execute');check('실행과 ACK 분리',has('port-status','RUNNING'));sel('probe','fail');click('op-probe');check('실패 격리',has('port-status','격리'))
 reload();port('PROD','TGT');check('TGT 송신 pool 안내',has('port-info','리스닝 포트 없음'));click('op-request');check('운영 작업 승인 대기',has('port-status','SUBMITTED'));click('op-approve');check('운영 관리자 승인',has('port-status','자체 승인'));sel('node','jag-02');click('op-execute');check('노드 변경 검증 차단',has('port-status','409'));sel('node','jag-01');click('op-execute');sel('probe','lost');click('op-probe');check('작업 미확인 재실행 차단',has('port-status','UNKNOWN') and not enabled('op-request'));sel('probe','ok');click('op-probe');check('실제 상태 확인 후 복귀',has('port-status','ACK'))
 reload();port('PROD','ADM');tick('alternate',False);check('마지막 관리 경로 차단',has('port-info','마지막 관리 경로'));tick('alternate');check('ADM 미승인 범위 차단',has('port-info','사용자 확인 대기'));sel('cmd','test');check('ADM 점검 허용',enabled('op-request'))
 reload();sel('env','PROD');page.screenshot(path=str(shots/'approval-policy-r115.png'),full_page=True);click('tab-form');click('save');click('submit');page.screenshot(path=str(shots/'approval-workflow-r115.png'),full_page=True);click('tab-port');sel('kind','SRC');sel('cmd','restart');page.screenshot(path=str(shots/'adapter-port-control-r115.png'),full_page=True)
 reload();click('tab-rbac');check('기본 역할 6개',page.locator('#group-list option').count()==7);sel('group-list','sys');check('보호 관리자 수정/삭제/복사 제한',not enabled('group-save') and not enabled('group-delete') and not enabled('group-copy'));sel('group-list','dev');click('group-copy');check('복사 등록은 신규 코드',page.locator('#group-code').input_value()=='DEVELOPER_COPY' and enabled('group-code'));fill('group-code','PAY_DEV');fill('group-name','결제 개발자');sel('group-scope','PAY');sel('perm-approve','DENY');click('group-save');check('사용자 정의 그룹 저장',has('group-status','저장 모의 완료'));custom=page.locator('#group-list').input_value();check('저장 그룹 코드 불변',not enabled('group-code'));sel('effective-one',custom);sel('effective-two','approval');check('범위 일치 DENY 우선',has('eff-approve','거부') and txt('eff-write')=='허용');sel('effective-scope','QUERY');check('타 범위 권한 미부여',txt('eff-write')=='미부여' and txt('eff-approve')=='허용');sel('effective-scope','PAY');sel('perm-apply','ALLOW');click('group-save');check('동기화 권한 독립 수정',txt('eff-apply')=='허용');click('group-new');fill('group-code','PAY_DEV');fill('group-name','중복');click('group-save');check('환경 내 중복 코드 거절',has('group-status','409'));sel('env','PROD');check('환경별 그룹 격리',page.locator('#group-list option').count()==7);sel('env','DEV');sel('group-list',custom);page.screenshot(path=str(shots/'role-groups-r115.png'),full_page=True);check('C250 미사용만으로 그룹 삭제 금지',not enabled('group-delete'));check('공통 폐기 흐름 연결',page.locator('a[href="configuration-lifecycle-preview.html"]').count()==1);check('기본 및 사용자 그룹 보존',page.locator('#group-list option').count()==8)
 for w in [390,768,1400]:
  page.set_viewport_size({'width':w,'height':900})
  for tab in ['policy','form','port','rbac']:
   click('tab-'+tab);check(f'{w}px/{tab} 페이지 가로 넘침 없음',page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
 page.set_viewport_size({'width':390,'height':900});page.screenshot(path=str(shots/'adapter-port-mobile-r115.png'),full_page=True)
 check('브라우저 스크립트 오류 없음',not errors);b.close()
result={'scope':'독립 HTML 설계 시안 조작; 실제 제품 권위/보안/DB/Tomcat/React 미검증','status':'PASS','menu_areas':32,'approval_candidate_types':len(keys),'tests':tests,'pass_count':len(tests),'errors':errors};(out/'r115-approval-port-preview-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print('PASS',len(tests))

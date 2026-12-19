"""검토 전용 포트 실패를 주입해 실제 화면에서 권한 회수·경합·응답 유실을 확인한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parents[3];here=Path(__file__).parent;cache=root/'.jag-local/admin-ui-review';checks=[];errors=[]
needle='const port=require("review/mock-port.ts").createReviewPort();'
base=(cache/'app.js').read_text();assert base.count(needle)==1
def ok(name,value):
    assert value,name;checks.append(name);print(name,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    scenarios=[('422','port.dbLog.save=async c=>{throw new (require("src/features/log-settings/model/db-policy.ts").DbLogError)(422,"입력 오류 시험")};'),('403','port.dbLog.save=async c=>{throw new (require("src/features/log-settings/model/db-policy.ts").DbLogError)(403,"권한 회수 시험")};'),('409','const save=port.dbLog.save;port.dbLog.save=async c=>{await save({...c,values:{...c.values,retentionDays:60}});return save(c)};'),('lost','const save=port.dbLog.save;port.dbLog.save=async c=>{await save(c);throw Error("lost")};')]
    for label,injection in scenarios:
        page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000);page.on('pageerror',lambda e:errors.append(str(e)))
        script=base.replace(needle,needle+injection,1)
        html='<html><head><meta charset="utf-8"><style>'+(cache/'theme.css').read_text()+'</style></head><body><div id="root"></div>'+''.join('<script>'+(cache/f).read_text()+'</script>' for f in ['react.js','react-dom.js'])+'<script>'+script+'</script></body></html>'
        page.set_content(html);page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('tbody tr').first.wait_for();page.get_by_role('button',name='로그 설정',exact=True).click();page.get_by_role('button',name='LOG-DEFAULT',exact=True).click();page.get_by_role('button',name='공통 정책 수정').click();page.locator('.db-policy-editor input[type=number]').first.fill('45');page.get_by_role('button',name='후보 저장 확인').click();page.get_by_role('button',name='확인 · 후보 저장').click();page.locator('.db-policy [role=alert]').wait_for()
        if label=='422':ok('422 입력 유지/재편집 가능',page.locator('.db-policy-editor input[type=number]').first.input_value()=='45' and page.get_by_role('button',name='후보 저장 확인').is_enabled() and '저장된 후보가 없습니다' in page.locator('.db-policy-compare').inner_text())
        elif label=='403':ok('403 보호 상세와 편집 폐기',page.locator('.db-policy-editor').count()==0 and page.locator('.db-policy-compare').count()==0 and page.get_by_role('button',name='공통 정책 수정').count()==0)
        else:
            ok(label+' 자동 재저장 차단',page.locator('.db-policy-editor input[type=number]').first.is_disabled() and page.get_by_role('button',name='후보 저장 확인').count()==0)
            page.get_by_role('button',name='최신 설정 조회').click();page.get_by_role('alertdialog').get_by_role('button',name='변경 취소').click();page.get_by_text('이전 시도 값',exact=True).wait_for()
            ok(label+' 이전 시도/권위 후보 비교','45일' in page.locator('.db-policy-summary').last.inner_text() and ('60일' if label=='409' else '45일') in page.locator('.db-policy-compare .db-policy-summary').nth(1).inner_text() and '30일' in page.locator('.db-policy-compare .db-policy-summary').first.inner_text() and '성공을 확정하지 않습니다' in page.locator('.db-policy').inner_text())
        page.close()
    ok('실패 주입 JS 오류 없음',not errors);b.close()
(here/'db-log-failure-result.json').write_text(json.dumps({'scope':'실패 주입 검토 대역 UI, 운영 서버 멱등/권한/결과 식별 미검증','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS',len(checks))

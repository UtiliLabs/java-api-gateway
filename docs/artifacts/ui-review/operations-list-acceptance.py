"""원본 6개 시안의 전체 목록/표출 값, 검색, 상세/복귀, 알림 탭별 상태를 실제 HTML에서 검증한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re
root=Path(__file__).resolve().parents[3]; here=Path(__file__).parent
expected=json.loads((here/'operations-list-source.json').read_text())['screens']; checks=[]; errors=[]
titles={'instances':'인스턴스 관리','service-controls':'서비스 통제 관리','log-settings':'로그 설정','role-groups':'권한 그룹 관리','notifications':'알림 설정 관리','notification-recipients':'알림 설정 관리'}
def check(key,name,ok):
    assert ok, f'{key}: {name}'
    checks.append({'screen':key,'condition':name})
def val(row,f):
    s=row[f['column']];return s.split(' · ')[0] if f.get('projection')=='idPrefix' else s
def matches(row,f,v):
    return val(row,f)==v if f['kind']=='select' or f.get('match')=='exact' else v.casefold() in val(row,f).casefold()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'admin-ui/preview.html').read_text(),timeout=10000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('tbody tr').first.wait_for()
    def actual(): return page.locator('tbody tr').evaluate_all('(rs)=>rs.map(r=>[...r.querySelectorAll("td")].map(c=>c.textContent))')
    def visit(key):
        page.locator('.nav-item').filter(has_text=re.compile('^'+re.escape(titles[key])+'$')).click()
        if key in ('notification-recipients','notifications'):
            page.get_by_role('button',name='수신 대상' if key=='notification-recipients' else '발송 규칙',exact=True).click()
        page.locator('tbody tr').first.wait_for()
    for key,src in expected.items():
        visit(key);rows=src['rows'];filters=src['filters']
        check(key,'시안 원본 전체 셀',actual()==rows)
        check(key,'기본 열',page.locator('thead th').all_text_contents()==src['columns'])
        check(key,'정확한 표본 건수',page.locator('.list-meta b').inner_text()==str(len(rows)))
        controls=[page.get_by_label(f['label'],exact=True) for f in filters]
        check(key,'필수 기본 검색',all(c.count()==1 for c in controls))
        for f,c in zip(filters,controls):
            if f['kind']=='select':
                check(key,'선택값 전체 '+f['label'],c.locator('option').all_text_contents()==['전체']+f['options'])
                for v in f['options']:
                    c.select_option(v);check(key,'선택 검색 '+f['label']+' '+v,actual()==[r for r in rows if matches(r,f,v)])
                c.select_option('')
            else:
                for r in rows:
                    v=val(r,f);c.fill(v);check(key,'필드 검색 '+v,actual()==[x for x in rows if matches(x,f,v)])
                if f.get('match')=='exact':
                    c.fill(val(rows[0],f)[:-1]);check(key,'접두어 불일치',actual()==[x for x in rows if matches(x,f,val(rows[0],f)[:-1])])
                c.fill('미존재-검색값');check(key,'0건 '+f['label'],actual()==[] and '조회 결과가 없습니다' in page.locator('.list-panel').inner_text());c.fill('')
        # 각 원본 행의 상세 값 및 원래 위치 복원
        for i,row in enumerate(rows):
            link=page.locator('tbody .text-link').nth(i);link.focus();link.click();page.locator('.record-page').wait_for();check(key,'상세 '+row[0],page.locator('.details dd').all_text_contents()==row)
            page.locator('.record-head button').click();page.locator('.record-page').wait_for(state='detached');check(key,'복귀 '+row[0],actual()==rows and page.evaluate(f'document.activeElement===document.querySelectorAll("tbody .text-link")[{i}]'))
        # 첫 행 조건의 AND 및 초기화
        for f,c in zip(filters,controls):
            v=val(rows[0],f);c.select_option(v) if f['kind']=='select' else c.fill(v)
        check(key,'모든 조건 결합',actual()==[x for x in rows if all(matches(x,f,val(rows[0],f)) for f in filters)])
        page.get_by_role('button',name='초기화',exact=True).click();check(key,'전체 복구',actual()==rows)
        for width in [1440,1024,390]:
            page.set_viewport_size({'width':width,'height':960});check(key,f'가로 경계 {width}',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        page.set_viewport_size({'width':1440,'height':960});page.screenshot(path=str(here/'screenshots'/f'{key}-r100.png'))
        print(key,'PASS',flush=True)
    # 알림 내부 탭 전환 시 각 검색·정렬·컬럼·페이지 크기 독립 상태 보존.
    page.get_by_label('그룹 ID',exact=True).fill('NTF-SEC');page.get_by_role('button',name='컬럼 설정',exact=True).click();page.locator('.column-menu input').nth(1).uncheck();page.get_by_label('페이지당 건수').select_option('10');page.locator('thead button').first.click()
    page.get_by_role('button',name='발송 규칙',exact=True).click();page.locator('tbody tr').first.wait_for();check('tabs','규칙의 필터 독립',page.get_by_label('규칙 ID',exact=True).input_value()=='' and actual()==expected['notifications']['rows'])
    page.get_by_label('규칙 ID',exact=True).fill('ALT-02');page.get_by_label('페이지당 건수').select_option('50')
    page.get_by_role('button',name='수신 대상',exact=True).click();page.locator('tbody tr').first.wait_for();check('tabs','수신 대상 검색/크기/정렬/숨긴 열 복원',page.get_by_label('그룹 ID',exact=True).input_value()=='NTF-SEC' and page.get_by_label('페이지당 건수').input_value()=='10' and actual()==[[v for i,v in enumerate(expected['notification-recipients']['rows'][1]) if i!=1]] and '↑' in page.locator('thead button').first.inner_text())
    page.get_by_role('button',name='발송 규칙',exact=True).click();page.locator('tbody tr').first.wait_for();check('tabs','규칙 검색/크기 복원',page.get_by_label('규칙 ID',exact=True).input_value()=='ALT-02' and page.get_by_label('페이지당 건수').input_value()=='50' and actual()==[expected['notifications']['rows'][1]])
    assert not errors,errors;b.close()
(here/'operations-list-acceptance-result.json').write_text(json.dumps({'scope':'원본 6개 목록의 표출, 기본 검색, 상세/복귀, 탭별 독립 상태; 변경·내려받기·실제 운영 제외','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS',len(checks))

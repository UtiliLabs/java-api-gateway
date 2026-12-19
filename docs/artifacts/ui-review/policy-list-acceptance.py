"""정본 시안 8개 전사 기준으로 실제 검토 HTML의 전체 목록, 기본 검색, 상세와 복귀를 검증한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parents[3]; here=Path(__file__).parent
expected=json.loads((here/'policy-list-source.json').read_text())['screens']; checks=[]; errors=[]
titles={'value-extraction':'요청·응답 값 추출','value-validation':'요청·응답 값 검증','value-assignment':'요청·응답 값 설정','response-mapping':'응답 코드·메시지','traffic-control':'호출량·부하 제어','communication-policies':'통신·비동기 정책','approvals':'승인 관리','config-transfer':'설정 이관'}
def check(key,name,ok):
    assert ok, f'{key}: {name}'
    checks.append({'screen':key,'condition':name})
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'admin-ui/preview.html').read_text(),timeout=10000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click()
    page.locator('tbody tr').first.wait_for()
    def actual(): return page.locator('tbody tr').evaluate_all('(rs)=>rs.map(r=>[...r.querySelectorAll("td")].map(c=>c.textContent))')
    for key,src in expected.items():
        page.locator('.nav-item').filter(has_text=titles[key]).click()
        page.locator('tbody tr').first.wait_for();rows=src['rows'];filters=src['filters']
        check(key,'시안 원본 첫 페이지 전체 셀',actual()==rows[:20])
        if len(rows)>20:
            page.get_by_role('button',name='다음',exact=True).click();check(key,'시안 원본 다음 페이지 전체 셀',actual()==rows[20:]);page.get_by_role('button',name='처음',exact=True).click()
        check(key,'기본 열',page.locator('thead th').all_text_contents()==src['columns'])
        check(key,'표본 건수',str(len(rows)) in page.locator('.list-meta').inner_text())
        controls=[page.get_by_label(f['label'],exact=True) for f in filters]
        check(key,'기본 검색 3개',all(c.count()==1 for c in controls))
        for f,c in zip(filters,controls):
            if f['kind']=='select':
                check(key,'선택값 전체',c.locator('option').all_text_contents()==['전체']+f['options'])
                for v in f['options']:
                    c.select_option(v);check(key,'선택 검색 '+v,actual()==[r for r in rows if r[f['column']]==v][:20])
                c.select_option('')
            else:
                for r in rows:
                    v=r[f['column']];c.fill(v);check(key,'필드 검색 '+v,actual()==[x for x in rows if (v==x[f['column']] if f.get('match')=='exact' else v.casefold() in x[f['column']].casefold())][:20])
                if f.get('match')=='exact':
                    prefix=rows[0][f['column']][:-1];c.fill(prefix);check(key,'ID 접두어 불일치',actual()==[r for r in rows if r[f['column']]==prefix])
                c.fill('미존재-검색값');check(key,'0건 검색 '+f['label'],actual()==[] and '조회 결과가 없습니다' in page.locator('.list-panel').inner_text());c.fill('')
        # 3조건 AND와 상세 복귀 시 필터 및 포커스 보존
        first=rows[0];values=[first[f['column']] for f in filters];controls[0].fill(values[0]);
        for f,c,v in zip(filters[1:],controls[1:],values[1:]):
            (c.select_option(v) if f['kind']=='select' else c.fill(v))
        matches=[r for r in rows if all((r[f['column']]==v if f['kind']=='select' or f.get('match')=='exact' else v.casefold() in r[f['column']].casefold()) for f,v in zip(filters,values))];check(key,'3조건 결합',actual()==matches[:20])
        link=page.locator('tbody .text-link').first;link.focus();link.click();page.locator('.record-page').wait_for();check(key,'상세값',page.locator('.details dd').all_text_contents()==first)
        page.locator('.record-head button').click();page.locator('.record-page').wait_for(state='detached');check(key,'조건·결과·포커스 복귀',actual()==matches[:20] and all(c.input_value()==v for c,v in zip(controls,values)) and page.evaluate('document.activeElement===document.querySelector("tbody .text-link")'))
        page.get_by_role('button',name='초기화',exact=True).click();check(key,'초기화 전체 표본 복원',actual()==rows[:20])
        for width in [1440,1024,390]:
            page.set_viewport_size({'width':width,'height':960});check(key,f'가로 경계 {width}',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        page.set_viewport_size({'width':1440,'height':960});page.screenshot(path=str(here/'screenshots'/f'{key}-r98.png'))
        print(key,'PASS',flush=True)
    assert not errors,errors;b.close()
(here/'policy-list-acceptance-result.json').write_text(json.dumps({'scope':'원본 시안 전사 8개 화면 조회/기본 검색/상세/복귀/가로 경계; 저장·엑셀·권한·추가 검색 사전 및 실 BE 제외','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2)+'\n')
print('PASS',len(checks))

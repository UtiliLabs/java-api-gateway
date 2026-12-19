"""A.18/I100 조회·검색·상세 복귀 검토 시험. 실제 서버/DB/권한 시험은 별도다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parents[3]
checks=[]; errors=[]
def check(name, value):
    assert value,name
    checks.append(name)
    print(name,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(2500)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'admin-ui/preview.html').read_text(encoding='utf-8'),timeout=8000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click()
    # React 상태 반영 뒤 확인한다. 실제 사용자 조작은 DOM 이벤트를 통해 수행한다.
    page.locator('.nav-item').filter(has_text='로그 설정').click();page.locator('.tabs button').filter(has_text='파일 로그').click();page.locator('tbody tr').first.wait_for()
    result=page.evaluate('''async () => {
      const results=[]; const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
      const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);const add=(name,ok)=>{results.push({name,ok});};
      const tick=()=>new Promise(r=>setTimeout(r,35));
      const set=async(sel,value)=>{const e=q(sel);const proto=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));await tick()};
      const rows=()=>qa('tbody tr').length;
      const id='input[aria-label="대상 ID"]',kind='select[aria-label="대상 구분"]',level='select[aria-label="실효 레벨"]';
      add('A.18 기본 6열',eq(qa('thead th').map(e=>e.textContent),['대상 ID','대상 구분','설정 레벨','실효 레벨','출처','적용 상태']));
      add('I100 실제 예외 미등록 상태 1행',rows()===1&&eq(qa('tbody td').map(e=>e.textContent),['JAG-GATEWAY','환경 공통','INFO','INFO','환경 공통','적용 완료']));
      await set(id,'미존재');add('대상 ID 불일치',rows()===0);await set(id,'gateway');add('대상 ID 부분 일치',rows()===1);
      await set(kind,'Adapter');add('대상 구분 불일치',rows()===0);await set(kind,'환경 공통');add('대상 구분 일치',rows()===1);
      await set(level,'WARN');add('실효 레벨 불일치',rows()===0);await set(level,'INFO');add('세 조건 AND 결합',rows()===1);
      if(q('tbody .text-link')){q('tbody .text-link').click();await tick();add('상세 6개 값',qa('.details dd').length===6);q('.record-head button').click();await tick();}
      add('목록 복귀 조건 보존',q(id).value==='gateway'&&q(kind).value==='환경 공통'&&q(level).value==='INFO');
      qa('button').find(e=>e.textContent==='초기화').click();await tick();add('초기화',rows()===1&&q(id).value===''&&q(level).value==='');
      return results;
    }''')
    for x in result: check(x['name'],x['ok'])
    page.screenshot(path=str(Path(__file__).parent/'screenshots/file-log-list.png'))
    check('브라우저 오류 없음',not errors); b.close()
(Path(__file__).parent/'file-log-acceptance-result.json').write_text(json.dumps({'scope':'파일 로그 조회·3개 검색·상세/복귀 검토 모드; 전체 FLC와 실제 서버 제외','passed':len(checks),'checks':checks,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8')

"""API 등록 관계 30건의 검토용 화면·검색·복귀 시뮬레이션."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re
root=Path(__file__).resolve().parents[3];ui=root/'admin-ui'
refs=json.loads(re.search(r'= (\[.*\]);',(ui/'review/api-references.ts').read_text(),re.S)[1]); fixtures=json.loads(re.search(r'= (\{.*\});',(ui/'review/fixtures.ts').read_text(),re.S)[1])['apis']; errors=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000)
    page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((ui/'preview.html').read_text(),timeout=10000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('.nav-item').filter(has_text=re.compile('^API 목록$')).click();page.locator('tbody tr').first.wait_for()
    result=page.evaluate('''async ({refs,fixtures})=>{
      const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],tick=()=>new Promise(r=>setTimeout(r,30)),results=[];
      const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),check=(name,ok)=>{results.push({name,ok});if(!ok)throw Error(name)};
      const input=async(label,v)=>{const el=q(`input[aria-label="${label}"]`);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));await tick()};
      const click=async(s)=>{q(s).click();await tick()}, reset=async()=>{qa('button').find(e=>e.textContent==='초기화').click();await tick()}, ids=()=>qa('tbody .text-link').map(e=>e.textContent);
      const rel=new Map(refs[0].slice(1).map(r=>[r[0],[...r.slice(1),refs[1].slice(1).find(p=>p[0]===r[0])[1]]]));
      check('30개 API 관계 키 및 원천 목록 일치',eq([...rel.keys()],fixtures.map(r=>r[0])));
      check('기본 조회 20건',ids().length===20);
      for(const [id,values] of rel){
        await input('API ID',id);check(id+' 단일 조회',eq(ids(),[id]));const button=q('tbody .text-link');button.focus();button.click();await tick();
        check(id+' 상세 6개 값',eq(qa('.details dd').map(e=>e.textContent),fixtures.find(r=>r[0]===id).map(v=>v||'—')));
        check(id+' 참조 5개 값',eq(qa('.reference-grid dd').map(e=>e.textContent),values.map(v=>v||'—')));
        await click('.record-head button');check(id+' 목록·검색·포커스 복귀',eq(ids(),[id])&&q('input[aria-label="API ID"]').value===id&&document.activeElement===q('tbody .text-link'));
      }
      await reset();
      for(const term of ['ord.write','ERP-ORDER-CLIENT','TRANSACTION_ID','RESP-ORD','NONE / JSON','NOT_FOUND_999']){await input('통합 검색',term);const expected=fixtures.filter(r=>[...r,...rel.get(r[0])].some(v=>v.toLowerCase().includes(term.toLowerCase()))).map(r=>r[0]);check('참조 통합 검색 '+term,eq(ids(),expected.slice(0,20)));}
      await reset();await input('통합 검색','ord.write');await input('API ID','API-ORD-0001');check('참조·필드 AND',eq(ids(),['API-ORD-0001']));await input('이름','NOT_FOUND_999');check('이름 추가 AND 불일치',ids().length===0);await reset();
      await click('tbody .text-link');qa('.record-page button').find(e=>e.textContent==='복사등록').click();await tick();check('복사등록 관계 자동 복제 금지',!q('.reference-grid')&&q('.form-grid input').value==='');qa('.record-footer button').find(e=>e.textContent==='취소').click();await tick();
      if(q('.record-page'))await click('.record-head button');check('최종 가로 경계',document.documentElement.scrollWidth<=innerWidth+1);return results;
    }''',{'refs':refs,'fixtures':fixtures})
    page.locator('tbody .text-link').first.click();page.screenshot(path=str(Path(__file__).parent/'screenshots/api-references.png'));assert not errors,errors;b.close()
(Path(__file__).parent/'api-reference-acceptance-result.json').write_text(json.dumps({'scope':'30개 API 읽기 관계·검색·목록 복귀; 운영 인가 및 API 전체 편집 제외','passed':len(result),'results':result,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8');print('PASS',len(result))

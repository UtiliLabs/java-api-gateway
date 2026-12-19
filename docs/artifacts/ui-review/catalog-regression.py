"""현재 단일 HTML에서 32개 화면의 표본/열/상세/복귀 및 폭을 전수 대조한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,sys
root=Path(__file__).resolve().parents[3]
ui=root/'admin-ui'
screens=json.loads(re.search(r'screens:Screen\[\] = (\[.*?\]);',(ui/'src/app/router/catalog.ts').read_text(),re.S)[1]); fixtures=json.loads(re.search(r'= (\{.*\});',(ui/'review/fixtures.ts').read_text(),re.S)[1]);errors=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(3000)
    page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((ui/'preview.html').read_text(),timeout=8000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('tbody tr').first.wait_for()
    results=page.evaluate('''async ({screens,fixtures})=>{
      const results=[],q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],tick=()=>new Promise(r=>setTimeout(r,40));
      const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);const record=(id,name,ok)=>{results.push({id,name,ok});if(!ok)throw Error(id+': '+name)};
      const until=async pred=>{for(let i=0;i<40;i++){if(pred())return;await tick()}throw Error('대상 렌더 시간 초과')};
      for(const s of screens){
        if(s.id==='adapters-tgt'||s.id==='log-settings-file'){
          const parent=s.id==='adapters-tgt'?'Adapter 목록':'로그 설정';qa('.nav-item').find(e=>e.textContent.trim()===parent).click();await tick();await until(()=>q('.tabs'));
          qa('.tabs button').find(e=>e.textContent.trim()===s.title).click();
        }else{qa('.nav-item').find(e=>e.textContent.trim()===s.title).click()}
        await until(()=>q('h1')?.textContent===s.title&&q('tbody tr'));
        if(s.id==='notifications'){qa('.tabs button').find(e=>e.textContent==='발송 규칙').click();await until(()=>q('tbody tr')&&q('thead th')?.textContent==='규칙 ID');}
        const id=s.id, rows=id==='admin-audit'?fixtures[id].slice(11):fixtures[id];
        record(id,'기본 컬럼',equal(qa('thead th').map(e=>e.textContent),s.columns));
        record(id,'첫 페이지 전체 셀',equal(qa('tbody tr').map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent)),rows.slice(0,20)));
        record(id,'기본 20건',q('select[aria-label="페이지당 건수"]').value==='20');
        q('tbody .text-link').click();await until(()=>q('.record-page'));
        record(id,'상세 셀 전체',equal([...q('.record-page .details').querySelectorAll('dd')].map(e=>e.textContent),rows[0].map(x=>x||'—')));
        q('.record-head button').click();await until(()=>!q('.record-page'));
        record(id,'복귀 표본',equal(qa('tbody tr').map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent)),rows.slice(0,20)));
        record(id,'페이지 경계',document.documentElement.scrollWidth<=innerWidth+1);
      }
      return results;
    }''',{'screens':screens,'fixtures':fixtures})
    assert not errors,errors;b.close()
(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent/'catalog-regression-result.json').write_text(json.dumps({'scope':'현재 HTML 32개 화면의 목록 열/첫 페이지 데이터/상세/복귀/페이지 경계; 전체 조작·시각 확대·실제 연동 아님','passed':len(results),'results':results,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8');print('PASS',len(results))

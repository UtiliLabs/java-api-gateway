"""모든 화면의 모든 표본 행, 페이지, 상세, 복귀, 컬럼 설정을 검토 HTML에서 대조한다."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,sys
root=Path(__file__).resolve().parents[3];ui=root/'admin-ui'
screens=json.loads(re.search(r'screens:Screen\[\] = (\[.*?\]);',(ui/'src/app/router/catalog.ts').read_text(),re.S)[1]); fixtures=json.loads(re.search(r'= (\{.*\});',(ui/'review/fixtures.ts').read_text(),re.S)[1]);errors=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1440,'height':960});page.set_default_timeout(4000)
    page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((ui/'preview.html').read_text(),timeout=10000)
    page.locator('input[name=username]').fill('admin');page.locator('input[name=password]').fill(os.environ['JAG_REVIEW_PASSWORD']);page.locator('.login-button').click();page.locator('tbody tr').first.wait_for()
    results=page.evaluate('''async ({screens,fixtures})=>{
      const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],tick=()=>new Promise(r=>setTimeout(r,0)),results=[];
      const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),check=(id,name,ok)=>{results.push({id,name,ok});if(!ok)throw Error(id+': '+name)};
      const until=async f=>{for(let i=0;i<150;i++){if(f())return;await tick()}throw Error('렌더 지연')};
      const list=()=>qa('tbody tr').map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent));
      const button=t=>qa('button').find(e=>e.textContent===t&&!e.closest('[hidden]'));
      for(const s of screens){const id=s.id,rows=fixtures[id];
        if(id==='adapters-tgt'||id==='log-settings-file'){const parent=id==='adapters-tgt'?'Adapter 목록':'로그 설정';qa('.nav-item').find(e=>e.textContent.trim()===parent).click();await until(()=>q('.tabs'));qa('.tabs button').find(e=>e.textContent.trim()===s.title).click();}else qa('.nav-item').find(e=>e.textContent.trim()===s.title).click();
        await until(()=>q('h1')?.textContent===s.title&&q('tbody tr'));
        if(s.id==='notifications'){qa('.tabs button').find(e=>e.textContent==='발송 규칙').click();await until(()=>q('tbody tr')&&q('thead th')?.textContent==='규칙 ID');}
        if(id==='admin-audit'){const input=q('input[aria-label="시작 일시"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2026-12-12T18:00');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));await tick();button('조회').click();await until(()=>list().length===20);}
        check(id,'컬럼',eq(qa('thead th').map(e=>e.textContent),s.columns));
        const n=Math.ceil(rows.length/20);
        for(let p=0;p<n;p++){const expected=rows.slice(p*20,p*20+20);check(id,'목록 페이지 '+(p+1),eq(list(),expected));
          for(let i=0;i<expected.length;i++){const link=qa('tbody .text-link')[i];link.focus();link.click();await until(()=>q('.record-page'));check(id,'상세 '+(p*20+i+1),eq([...q('.record-page .details').querySelectorAll('dd')].map(e=>e.textContent),expected[i].map(v=>v||'—')));if(id==='common-codes'||id==='common-messages'){const side=q('.catalog-comparison-side[aria-label="현재 적용값"]');check(id,'활성 비교 '+(p*20+i+1),eq([...side.querySelectorAll('dd')].map(e=>e.textContent),[expected[i][2],expected[i][4],expected[i][3]]));check(id,'후보 없음 '+(p*20+i+1),q('.catalog-comparison-side[aria-label="변경 후보"]').textContent.includes('저장된 변경 후보가 없습니다.'));}q('.record-head button').click();await until(()=>!q('.record-page'));check(id,'복귀 '+(p*20+i+1),eq(list(),expected)&&document.activeElement===qa('tbody .text-link')[i]);}
          if(p+1<n){button('다음').click();await until(()=>q('[aria-label="현재 페이지"]').textContent.startsWith(String(p+2)+' /'));}
        }
        button('초기화').click();await tick();check(id,'초기화 및 첫 페이지',eq(list(),(id==='admin-audit'?rows.slice(11):rows).slice(0,20)));
        button('컬럼 설정').click();await tick();const c=qa('.column-menu input');check(id,'식별 열 고정',c[0].disabled&&c[0].checked);if(c.length>1){c[1].click();await tick();check(id,'열 숨김',eq(qa('thead th').map(e=>e.textContent),s.columns.filter((_,i)=>i!==1)));}button('기본 컬럼 복원').click();await tick();check(id,'열 복원',eq(qa('thead th').map(e=>e.textContent),s.columns));
        check(id,'가로 경계',document.documentElement.scrollWidth<=innerWidth+1);
      }return results;
    }''',{'screens':screens,'fixtures':fixtures});assert not errors,errors;b.close()
(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent/'full-list-simulation-result.json').write_text(json.dumps({'scope':'모든 32개 화면, 모든 표본 행 목록·상세·복귀, 컬럼·페이지 검토 시뮬레이션; 전체 업무 기능 아님','rows':sum(map(len,fixtures.values())),'passed':len(results),'results':results,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8');print('PASS',len(results),'rows',sum(map(len,fixtures.values())))

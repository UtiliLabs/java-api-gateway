#!/usr/bin/env python3
"""검토 HTML의 원본 목록/기본 검색·상세 복귀 시험. 운영 권한·DB 시험이 아니다."""
from pathlib import Path
import argparse,json,re,hashlib
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
UI=ROOT/'admin-ui'; E=ROOT/'docs/artifacts/ui-review'
args=argparse.ArgumentParser(description=__doc__);args.add_argument('--browser',default='/usr/bin/chromium');args.add_argument('--output',type=Path,default=E/'source-search-r107-result.json');opt=args.parse_args()
source=json.loads((E/'source-lists-r107.json').read_text())['screens'];filters=json.loads((E/'search-contract-r107.json').read_text())['filters']
fixtures=json.loads(re.search(r'= (\{.*\});',(UI/'review/fixtures.ts').read_text(),re.S)[1]); meta={s['id']:s for s in json.loads(re.search(r'screens:Screen\[\] = (\[.*?\]);',(UI/'src/app/router/catalog.ts').read_text(),re.S)[1])}
# 기존 5개 업무의 기대값은 02 원천표에서 직접 읽는다. HTML 자체를 기대값으로 삼지 않는다.
from docx import Document
D=Document(next(ROOT.glob('JAG-Phase1-02-*.docx')))
indices={'api-requests':424,'keys-certificates':426,'scopes':425,'tokens':427,'admin-accounts':422}
for key,idx in indices.items():
 t=D.tables[idx];source[key]={'columns':[c.text for c in t.rows[0].cells],'rows':[[c.text for c in r.cells] for r in t.rows[1:]],'filters':filters[key]}
checks=[];errors=[]
def ck(name,cond):
 checks.append({'case':name,'pass':bool(cond)})
 if not cond:raise AssertionError(name)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=opt.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);p=b.new_page(viewport={'width':1440,'height':1000});p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_content((UI/'preview.html').read_text(),wait_until='load');p.locator('[name=username]').fill('admin');p.locator('[name=password]').fill('!1q2w3e4r');p.get_by_role('button',name='로그인',exact=True).click();p.locator('aside').wait_for()
 for key,item in source.items():
  title=meta[key]['title'];p.locator('aside').get_by_role('button',name=title,exact=True).click();p.locator('section.list-panel table').wait_for();panel=p.locator('section.list-panel');rows=item['rows'];cols=item['columns'];filt=item['filters']
  ck(key+'-source-rows',rows==fixtures[key]);ck(key+'-columns',panel.locator('thead th button').all_text_contents()==cols)
  ck(key+'-default-page',panel.get_by_label('페이지당 건수',exact=True).input_value()=='20');ck(key+'-first-page', [r.locator('td').all_text_contents() for r in panel.locator('tbody tr').all()]==rows[:20])
  for f in filt:ck(key+'-filter-'+f['label'],panel.get_by_label(f['label'],exact=True).count()==1)
  for row in rows:
   first=filt[0];loc=panel.get_by_label(first['label'],exact=True);loc.fill(row[first['column']]);p.wait_for_timeout(10)
   link=panel.get_by_role('button',name=row[0],exact=True);link.click();detail=p.locator('section.record-page');detail.wait_for();ck(key+'-'+row[0]+'-detail',detail.locator('dl.details dd').all_text_contents()==[v or '—' for v in row]);detail.get_by_role('button',name='목록으로',exact=True).first.click();panel.wait_for();ck(key+'-'+row[0]+'-return',panel.get_by_label(first['label'],exact=True).input_value()==row[first['column']]);
  panel.get_by_role('button',name='초기화',exact=True).click();
  for f in filt:
   loc=panel.get_by_label(f['label'],exact=True);value=rows[0][f['column']];
   if f['kind']=='select':loc.select_option(label=value)
   else:loc.fill(value)
   expected=[r for r in rows if (r[f['column']]==value if f['kind']=='select' or f.get('match')=='exact' else value.casefold() in r[f['column']].casefold())]
   ck(key+'-filter-result-'+f['label'],[r.locator('td').all_text_contents() for r in panel.locator('tbody tr').all()]==expected[:20]);panel.get_by_role('button',name='초기화',exact=True).click()
  first=filt[0];panel.get_by_label(first['label'],exact=True).fill('__NO_SUCH_ID__');ck(key+'-empty',panel.locator('tbody tr').count()==0);panel.get_by_role('button',name='초기화',exact=True).click()
  if len(rows)>20:
   panel.get_by_role('button',name='다음',exact=True).click();ck(key+'-second-page',[r.locator('td').all_text_contents() for r in panel.locator('tbody tr').all()]==rows[20:40]);panel.get_by_role('button',name='처음',exact=True).click()
  if key in ('auth-policies','deployment-history'):p.screenshot(path=str(E/'screenshots'/f'{key}-r107.png'))
 ck('no-page-errors',not errors);b.close()
result={'scope':'7개 업무의 기본 검색·확인 가능한 원본 행·표시값 상세 복귀; 전체 조작/실제 권한/DB 아님','preview_sha256':hashlib.sha256((UI/'preview.html').read_bytes()).hexdigest(),'screens':len(source),'rows':sum(len(x['rows']) for x in source.values()),'passed':sum(c['pass'] for c in checks),'total':len(checks),'errors':errors,'checks':checks}
opt.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in result.items() if k!='checks'},ensure_ascii=False))

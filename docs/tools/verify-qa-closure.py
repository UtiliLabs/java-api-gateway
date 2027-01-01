#!/usr/bin/env python3
"""원장 구조·원천·증거 검증만 수행한다. 실제 의미/업무/시각 합격 판정을 대체하지 않는다."""
from pathlib import Path
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json,re,sys
from docx import Document
ROOT=Path(__file__).resolve().parents[2]; A=ROOT/'docs/artifacts'
def load(n):
 r=json.loads((A/n).read_text(encoding='utf-8'))
 _KNOWN.update(re.findall(r'[0-9a-f]{64}',json.dumps(r)));return r
def digest(p):
 # Windows core.autocrlf=true 작업 사본은 LF 원본 텍스트를 CRLF로 바꾼다. 원본(LF) 바이트 해시와 비교하기 위해
 # 원본 바이트 해시가 기록값과 다르면 CRLF->LF 정규화 해시를 돌려준다(이진 파일은 원본 해시가 우선 일치한다).
 b=p.read_bytes();h=sha256(b).hexdigest()
 return h if b'\r\n' not in b or _known(h) else sha256(b.replace(b'\r\n',b'\n')).hexdigest()
_KNOWN=set()
def _known(h):return h in _KNOWN
def text_digest(s):return sha256(s.encode()).hexdigest()
def req(ok,msg):
 if not ok:raise ValueError(msg)
def path(p):
 r=(ROOT/p).resolve();req(r.is_relative_to(ROOT) and r.is_file(),f'증거 경로 없음/외부: {p}');return r
def validate(q,f,a,pins):
 states={'OPEN','PARTIAL','PASS'}; gs={'G04':32,'G05':32,'G06':32,'G07':107,'G08':32,'G09':32,'G10':5,'G11':57,'G12':40}
 req(q['scope_fixed'] and q['phase']=='A','범위 변경'); areas=q['areas'];req(len(areas)==32 and {x['id'] for x in areas}=={f'U{i:02}' for i in range(1,33)},'업무 ID 누락/중복')
 units={}; ids=[]; add=[]
 for x in areas:
  req(set(x['gates'])=={'G04','G05','G06','G08','G09','G12'},'업무 관문 연결 누락')
  for g,v in x['gates'].items():units.setdefault(g,[]).append((x['id'],v))
  ids+=x['source_action_ids'];add+=x['additional_qa_ids']
  for e in x.get('prior_or_current_evidence',[]):req(digest(path('docs/artifacts/'+e['path']))==e['sha256'],'과거 증거 변경')
 req(len(ids)==len(set(ids))==437 and len(add)==len(set(add))==a['additional_qa_count'] and not set(ids)&set(add),'행위 누락/중복')
 for g,rows in q['other_gate_units'].items():units.setdefault(g,[]).extend((x['id'],x) for x in rows)
 req(set(units)==set(gs),'관문 누락'); passed=set()
 for g,total in gs.items():
  rows=units[g];req(len(rows)==total and len({i for i,v in rows})==total,'단위 수/ID 불일치 '+g)
  for i,v in rows:
   req(v['state'] in states,'허용되지 않은 판정');
   if v['state']=='PASS':passed.add((g,i));req(bool(v.get('evidence') or v.get('evidence_ref')),'PASS 근거 누락 '+i)
   else:req(all(v.get(k) for k in ['remaining','method','exit','reuse']),'잔여 계약 누락 '+i)
  cnt=sum(v['state']=='PASS' for _,v in rows);req(q['gate_summary'][g]=={'total':total,'passed':cnt,'remaining':total-cnt},'관문 집계 불일치 '+g)
 rev=q['review_requests'];req(len(rev)==24 and {v['id'] for v in rev}=={f'R123-{i:02}' for i in range(1,25)},'R123 ID 누락/중복')
 for v in rev:
  req(v['state'] in states and bool(v['evidence_or_remaining']),'독립 지적 근거/판정 누락')
  if v['state']=='PASS':passed.add(('R123',v['id']))
 cnt=sum(v['state']=='PASS' for v in rev);req(all(q['review_request_summary'][k]==v for k,v in {'total':24,'passed_A':cnt,'remaining_A':24-cnt}.items()),'R123 집계 불일치')
 records=pins['records'];keys=[(r['gate'],r['id']) for r in records];req(len(keys)==len(set(keys)) and set(keys)==passed,'PASS 증거 등록/판정 불일치')
 for p in records:
  req(p.get('basis') and p.get('scope'),'PASS 증거 범위 누락')
  req(not re.search(r'미확보.*(?:PASS|합격)|자료 없음.*(?:PASS|합격)',p['basis']),'미확보 증거 합격 금지')
  files=p.get('files') or [{'path':p['evidence_file'],'sha256':p['sha256']}];req(bool(files),'PASS 파일 없음')
  for e in files:req(digest(path(e['path']))==e['sha256'],'PASS 증거 해시 불일치 '+e['path'])
 # exact source indexes: validate paragraphs and table cells with original file.
 features=f['features'];req(len(features)==107 and len({x['id'] for x in features})==107,'기능 색인 중복/누락'); fm={x['id']:x for x in features}; docs={}
 def doc(p):
  if p not in docs:docs[p]=Document(path(p))
  return docs[p]
 def mdlines(p):
  if p not in docs:docs[p]=path(p).read_text(encoding='utf-8').replace('\r\n','\n').split('\n')
  return docs[p]
 for u in q['other_gate_units']['G07']:
  r=fm[u['id']];req(r['state']==u['state'] and r['conditions'] and r['workstream']==u['workstream'],'기능 색인 상태 불일치 '+u['id']);req(u['acceptance_ref']=='docs/artifacts/qa-feature-conditions.json#'+u['id'],'기능 원천 링크 불일치');req(digest(path(r['source_file']))==f['source_sha256'],'기능 원문 해시 불일치')
  for source in r['related_contracts']:path(source)
  req(len({c['id'] for c in r['conditions']})==len(r['conditions']),'기능 조건 중복')
  for c in r['conditions']:
   t=doc(r['source_file']).paragraphs[c['paragraph_1based']-1].text;req(t==c['expected'] and text_digest(t)==c['sha256'],'기능 원문 문단 불일치 '+c['id'])
   if u.get('evidence_kind')=='current':
    pin=next((z for z in records if z['gate']=='G07' and z['id']==u['id']),None)
    req(u['state']=='PASS' and pin and pin.get('evidence_kind')=='current' and c.get('evidence_ref')==pin.get('evidence_file')==u.get('evidence_ref') and c.get('condition_ref')==c['id'],'현행 합격 증거 연결 누락')
    e=json.loads(path(c['evidence_ref']).read_text(encoding='utf-8'))['conditions'][c['id']];req(e['judgment']=='PASS_A_SCOPE' and e['source_sha256']==c['sha256'] and e['paragraph']==c['paragraph_1based'] and bool(e['basis']),'현행 조건 증거 불일치')
   req(c['state']==(('CURRENT_UNIT_PASS' if u.get('evidence_kind')=='current' else 'PRESERVED_UNIT_PASS') if u['state']=='PASS' else 'UNVERIFIED'),'조건 판정 불일치')
 for p,h in a['source_sha256'].items():req(digest(path(p))==h,'업무 원문 해시 불일치')
 am={r['id']:r for r in a['areas']};req(len(am)==len(a['areas'])==32,'업무 색인 중복/누락')
 for x in areas:
  r=am[x['id']];req(x['acceptance_ref']=='docs/artifacts/qa-area-conditions.json#'+x['id'],'업무 원천 링크 불일치');req(all(v['acceptance_ref']==x['acceptance_ref'] for v in x['gates'].values()),'업무 관문 링크 불일치');req(r['workstream']==x['workstream'] and set(c['id'] for c in r['actions'])==set(x['source_action_ids']+x['additional_qa_ids']) and len(r['actions'])==len(x['source_action_ids']+x['additional_qa_ids']),'행위 색인 불일치 '+x['id'])
  for c in r['actions']:
   # 02는 04 U96으로 md(줄 단위)로 옮겼다. 줄 고정 행위는 그 줄의 텍스트 해시를 본다.
   if 'line_1based' in c:
    lines=mdlines(c['source_file']);req(0<c['line_1based']<=len(lines) and text_digest(lines[c['line_1based']-1])==c['sha256'],'행위 원문 줄 불일치 '+c['id'])
    req(c['state']=='UNVERIFIED','새 행위 합격에는 별도 실제 증거 검토 필요');continue
   d=doc(c['source_file']);
   if 'table' in c:
    cells=[v.text for v in d.tables[c['table']-1].rows[c['row']-1].cells];req(text_digest('\n'.join(cells))==c['cells_sha256'],'행위 원문 표 불일치 '+c['id'])
   else:req(text_digest(d.paragraphs[c['paragraph_1based']-1].text)==c['sha256'],'행위 원문 문단 불일치 '+c['id'])
   req(c['state']=='UNVERIFIED','새 행위 합격에는 별도 실제 증거 검토 필요')
  for g,conditions in r['gate_conditions'].items():req([c['expected'] for c in conditions]==q['area_gate_acceptance'][g],'업무 수용 조건 불일치')
 ws=q['workstreams'];req(set(ws)=={f'W{i:02}' for i in range(1,10)},'W 영역 누락');req(Counter(i for w in ws.values() for i in w['areas'])==Counter(x['id'] for x in areas),'W 업무 중복/누락');req(Counter(i for w in ws.values() for i in w['unit_ids'])==Counter(g+'/'+u['id'] for g,rows in q['other_gate_units'].items() for u in rows),'W 단위 누락/중복');req(Counter(i for w in ws.values() for i in w['review_ids'])==Counter(v['id'] for v in rev),'W 독립 요청 누락/중복')
 for w in ws.values():
  if w['state']=='PASS':req(all(v['state']=='PASS' for g,rows in units.items() for i,v in rows if i in w['areas'] or g+'/'+i in w['unit_ids']),'W 미종결 상태 합격 금지')
 req(len(q['independent_r131'])==12 and {x['id'] for x in q['independent_r131']}=={f'R131-{i:02}' for i in range(1,13)},'R131 요청 누락/중복')
 # Existing excluded external material stays outside current denominator, never PASS.
 d04=(ROOT/'JAG-04-Decisions.md').read_text(encoding='utf-8'); gate_rows=dict(re.findall(r'^\| (G\d{2}) \| [^|]+ \| (PASS|OPEN|EXCLUDED) \|',d04,re.M));req(len(gate_rows)==12 and gate_rows.get('G02')=='EXCLUDED','G02 외부 원문 합격/분모 변경');req(all(gate_rows[g]==('PASS' if q['gate_summary'][g]['remaining']==0 else 'OPEN') for g in gs),'04 관문 상태 불일치')
 # Explicit user-approved extensions, baseline evidence remains separate.
 ext=q['approved_extensions'];req(set(ext)=={'C259','C260'},'승인 추가 범위 불일치');extension_count=0
 for code,prefix,n in [('C259','VR',8),('C260','TLS',10)]:
  v=ext[code];req(v.get('approval') and digest(path(v['contract']))==v['contract_sha256'],'추가 승인/소유 계약 불일치');extra=v['units'];req(len(extra)==n and {u['id'] for u in extra}=={f'{prefix}-{i:02}' for i in range(1,n+1)},'추가 단위 중복/누락')
  for u in extra:
   req(u['state'] in {'OPEN','PARTIAL'} and u['gate']=='G07' and u['workstream'] in ws,'미완전 근거 PASS 또는 연결 오류');req(u['source']==v['contract'] and u['source_section']==u['id'] and u['id'] in path(u['source']).read_text(encoding='utf-8'),'추가 원문 누락');req(all(u.get(k) for k in ['remaining','method','exit','reuse','related_gates']),'잔여 조건 누락')
   for e in u.get('evidence_partial',[]):path(e)
  req(v['summary']=={'total':n,'passed':0,'remaining':n},'추가 집계 불일치');extension_count+=n
 c=q['reinforcements']['C261'];req(c['new_units']==0 and c['state']=='PARTIAL' and c['approval'],'C261 분모/판정 오류');req(digest(path(c['contract']))==c['contract_sha256'],'C261 계약 원천 변조');req(set(c['existing_units'])=={'MTR-003','MTR-004','HA-006','OPS-004','OPS-007','ERR-004'} and all(fm[i]['state']=='PARTIAL' for i in c['existing_units']),'C261 기존 기능 추적 누락/허위 승격');req(set(c['areas'])=={'U01','U02','U13','U21'},'C261 UI 추적 누락');[path(e) for e in c['evidence']]
 base_pass=sum(z['passed'] for z in q['gate_summary'].values());base_total=sum(gs.values());base_g=q['gate_summary']['G07'];agg=q['aggregate_summary'];req(agg['total']==base_total+extension_count and agg['passed']==base_pass and agg['remaining']==base_total+extension_count-base_pass and agg['G07']=={'total':base_g['total']+extension_count,'passed':base_g['passed'],'remaining':base_g['remaining']+extension_count},'현행 합산 집계 불일치')
 return {'scope':'원장/원천/증거 구조; 의미/시각/실물 합격 아님','units':agg['total'],'passed':agg['passed'],'remaining':agg['remaining'],'base_units':base_total,'approved_extension_units':extension_count,'g07':agg['G07'],'review_passed':cnt,'legacy_actions':len(ids),'extra_qa':len(add),'workstreams':len(ws),'feature_paragraphs':sum(len(x['conditions']) for x in features)}

def main():
 q,f,a,p=[load(n) for n in ['qa-closure.json','qa-feature-conditions.json','qa-area-conditions.json','qa-pass-evidence.json']];out=validate(q,f,a,p);negative=[]
 def reject(name,change):
  args=deepcopy((q,f,a,p));change(*args)
  try:validate(*args)
  except (ValueError,KeyError,IndexError,TypeError):negative.append(name)
  else:raise AssertionError('부정 시험 실패 '+name)
 reject('summary manipulation',lambda q,*_:q['gate_summary']['G07'].update(passed=99))
 reject('unsupported PASS',lambda q,*_:q['other_gate_units']['G07'][5].update(state='PASS'))
 reject('duplicate unit',lambda q,*_:q['other_gate_units']['G07'].__setitem__(1,q['other_gate_units']['G07'][0]))
 reject('duplicate action',lambda q,*_:q['areas'][0]['source_action_ids'].append(q['areas'][0]['source_action_ids'][0]))
 reject('missing evidence',lambda q,f,a,p:p['records'].pop())
 reject('altered evidence hash',lambda q,f,a,p:p['records'][0].update(sha256='0'*64))
 reject('unavailable source presented as pass',lambda q,f,a,p:p['records'][0].update(basis='미확보 자료 PASS'))
 reject('missing condition',lambda q,f,a,p:f['features'][0].update(conditions=[]))
 reject('unrecorded remaining',lambda q,*_:q['other_gate_units']['G11'][0].update(remaining=''))
 reject('bad acceptance link',lambda q,*_:q['areas'][0].update(acceptance_ref='missing.json#U01'))
 reject('workstream false PASS',lambda q,*_:q['workstreams']['W01'].update(state='PASS'))
 reject('workstream duplicate',lambda q,*_:q['workstreams']['W01']['areas'].append('U01'))
 reject('extension duplicate',lambda q,*_:q['approved_extensions']['C259']['units'].__setitem__(1,q['approved_extensions']['C259']['units'][0]))
 reject('extension unsupported PASS',lambda q,*_:q['approved_extensions']['C259']['units'][0].update(state='PASS'))
 reject('extension missing remaining',lambda q,*_:q['approved_extensions']['C259']['units'][0].update(remaining=''))
 reject('extension summary manipulation',lambda q,*_:q['aggregate_summary'].update(total=369))
 reject('extension source tampered',lambda q,*_:q['approved_extensions']['C259'].update(contract_sha256='0'*64))
 reject('TLS unsupported PASS',lambda q,*_:q['approved_extensions']['C260']['units'][0].update(state='PASS'))
 reject('TLS contract hash invalid',lambda q,*_:q['approved_extensions']['C260'].update(contract_sha256='0'*64))
 reject('C261 denominator change',lambda q,*_:q['reinforcements']['C261'].update(new_units=1))
 reject('C261 source tampered',lambda q,*_:q['reinforcements']['C261'].update(contract_sha256='0'*64))
 reject('current condition evidence missing',lambda q,f,a,p:next(x for x in f['features'] if x['id']=='SCP-006')['conditions'][0].update(condition_ref='invalid'))
 out['negative_checks']=negative; (A/'r140-qa-closure-result.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(json.dumps(out,ensure_ascii=False))
if __name__=='__main__':main()

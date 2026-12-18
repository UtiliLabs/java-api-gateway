#!/usr/bin/env python3
"""NC 설계 모델 검산 및 정적 UI 연결 검사. 실제 서버/DB 시험 아님."""
from pathlib import Path
from itertools import product
from html.parser import HTMLParser
import json,re
R=Path(__file__).resolve().parents[2]
ref=R/'docs/reference'; c=(ref/'adapter-capacity-contract.md').read_text(); h=(ref/'adapter-capacity-preview.html').read_text()
ids=re.findall(r'^\| (NC\d{2}) \|',c,re.M); assert ids==[f'NC{i:02}' for i in range(1,18)]
count=0
for n in range(1,5):
 for limits in product((20,40,60,80),repeat=n):
  for g in (30,60,100,150,300):
   for bits in product((0,1),repeat=n):
    e=[v for v,b in zip(limits,bits) if b]; registered=min(g,sum(limits)); available=min(g,sum(e)); worst=min(g,sum(limits)-max(limits)); extra=min(g,sum(e)-max(e,default=0));
    assert worst==min(min(g,sum(limits)-v) for v in limits)
    assert extra==min((min(g,sum(e)-v) for v in e),default=0)
    assert 0<=extra<=available<=registered<=g and 0<=worst<=registered
    count+=1
for caps,g,a,u,expected in [([60,60],100,[40,0],95,5),([60],100,[40],95,5),([60,60],90,[40,0],95,0),([60,60],100,[65,0],65,35),([],100,[],55,0)]:
 assert min(sum(max(0,l-x) for l,x in zip(caps,a)),max(0,g-u))==expected
class P(HTMLParser):
 def __init__(self):super().__init__();self.ids=[];self.links=[]
 def handle_starttag(self,t,a):
  d=dict(a)
  if 'id'in d:self.ids.append(d['id'])
  if d.get('href','').startswith('#'):self.links.append(d['href'][1:])
p=P();p.feed(h);assert len(p.ids)==len(set(p.ids));assert set(p.links)<=set(p.ids);assert {'instances','source','operation','adapter','policy','drain'}<=set(p.ids)
for f in ['REQUIREMENTS.md','AGENTS.md','docs/reference/core-engine-design.md','docs/reference/admin-ui-architecture.md','docs/reference/db-ui-mapping.md','docs/reference/operational-ui-contract.md','docs/reference/development-standards.md','docs/reference/architecture.md','docs/guide/02-admin-ui.md','docs/guide/03-operations.md','docs/config/configuration.md']:
 t=(R/f).read_text(); assert '5.6' in t and ('C235' in t or '용량' in t),f
assert '비계획 장애만으로 정상 노드 전체의 신규 업무를 자동 차단하지 않는다' in c
assert '인스턴스 화면의 기존 10초 선택 유지' in c
result=dict(status='PASS',scope='설계 산술/정적 링크, 실제 서버·DB·권한·UI 조작 아님',contracts=len(ids),model_cases=count,headroom_cases=5,sections=6,navigation_links=len(p.links),document_connections=11,product_execution='NOT_RUN')
(R/'docs/artifacts/r111-node-capacity-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(result)

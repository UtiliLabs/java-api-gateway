#!/usr/bin/env python3
"""03 원문의 논리/물리·기능/읽기 추적 참조를 해석한다 (실제 DDL 시험 아님).

표는 순번이 아니라 내용으로 찾는다: 03에 절이 추가돼도(예: 6.3.1 API 사용 통계 U55, 6.3.2 거래 기록 저널 U59)
검사가 깨지지 않게 하기 위함이다. 추가 절의 신규 물리 테이블도 물리 원천에 포함한다.
"""
import json,re
from pathlib import Path
from docx import Document
ROOT=Path(__file__).resolve().parents[2]
doc=Document(next(ROOT.glob('*03-Database*.docx')))
T=doc.tables
IDENT=re.compile(r'^[a-z][a-z0-9_]*$')
physical={r.cells[0].text.strip().replace('schema_migration (논리)','flyway_schema_history') for t in T[2:9] for r in t.rows[1:]}
assert len(physical)==48
# 논리 매핑 표: 머리글 '논리 → 물리'. Word 저장 시 인접 표가 하나로 합쳐질 수 있어 표 안의 반복 머리글 행은 건너뛴다.
HEAD_MAP='논리 → 물리'
map_tables=[t for t in T if t.rows[0].cells[0].text.strip()==HEAD_MAP]
assert map_tables, '논리 매핑 표 없음'
first=T.index(map_tables[0])
# 6.3 물리 표와 매핑 표 사이에 추가된 절의 신규 테이블(첫 열 머리글 '테이블' 또는 '대상').
added=set()
for t in T[9:first]:
    if t.rows[0].cells[0].text.strip() in ('테이블','대상'):
        for r in t.rows[1:]:
            name=r.cells[0].text.strip().replace(' (신규)','')
            if IDENT.match(name) and name not in physical: added.add(name)
# 6.3.3처럼 문단으로 정의한 신규 테이블('job_run (신규) — …', 'a · b · c — …' 형식, 04 U69·U74)도 같은 물리 원천으로 센다.
PARA_NEW=re.compile(r'^((?:[a-z][a-z0-9_]* · )*[a-z][a-z0-9_]*)(?: \(신규\))? — ')
for p in doc.paragraphs:
    m=PARA_NEW.match(p.text.strip())
    if m:
        for name in m.group(1).split(' · '):
            if '_' in name and name not in physical: added.add(name)
physical|=added
mapping={}
for t in map_tables:
    for r in t.rows[1:]:
        cell=r.cells[0].text.strip()
        if cell==HEAD_MAP: continue
        name,target=map(str.strip,cell.split('→'))
        targets=target.split(' / ')
        assert set(targets)<=physical,(name,targets)
        assert name not in mapping,name
        mapping[name]=targets
assert len(mapping)==79,len(mapping)
# 03 6.3 config_version의 error_policy와 6.4 response_policy는 동일 물리 원천.
assert mapping['response_policy']==['config_version']
assert any('error_policy' in r.cells[1].text for t in T[2:9] for r in t.rows[1:] if r.cells[0].text=='config_version')
known=physical|set(mapping)|{'error_policy'}
# 추가 절이 쓰는 열 이름·코드 값(테이블이 아닌 식별자)은 추적 대상이 아니다.
counts=[]
by_head=lambda h: next(t for t in T if t.rows[0].cells[0].text.strip()==h)
for head,col,count in [('요구 ID',2,96),('화면 ID',1,42)]:
    rows=by_head(head).rows[1:]
    assert len(rows)==count,(head,len(rows))
    for r in rows:
        names=set(re.findall(r'\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b',r.cells[col].text))
        assert names<=known,(r.cells[0].text,names-known)
    counts.append(len(rows))
result={'scope':'03 실제 표 원천의 참조 해석 및 별칭 대조; 열별 의미/실제 DDL은 별도','physical':len(physical),'physical_base':48,'physical_added':sorted(added),'logical':79,'feature_trace_rows':counts[0],'read_trace_rows':counts[1],'unresolved_identifiers':0,'alias':{'error_policy':'response_policy → config_version'},'status':'PASS'}
(ROOT/'docs/artifacts/r107-db-trace.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(result,ensure_ascii=False))

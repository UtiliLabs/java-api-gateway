#!/usr/bin/env python3
"""03 원문의 논리/물리·기능/읽기 추적 참조를 해석한다 (실제 DDL 시험 아님)."""
import json,re
from pathlib import Path
from docx import Document
ROOT=Path(__file__).resolve().parents[2]
doc=Document(next(ROOT.glob('*03-Database*.docx')))
physical={r.cells[0].text.strip().replace('schema_migration (논리)','flyway_schema_history') for t in doc.tables[2:9] for r in t.rows[1:]}
assert len(physical)==48
mapping={}
for t in doc.tables[9:22]:
    for r in t.rows[1:]:
        name,target=map(str.strip,r.cells[0].text.split('→'))
        targets=target.split(' / ')
        assert set(targets)<=physical,(name,targets)
        assert name not in mapping,name
        mapping[name]=targets
assert len(mapping)==79
# 03 6.3 config_version의 error_policy와 6.4 response_policy는 동일 물리 원천.
assert mapping['response_policy']==['config_version']
assert any('error_policy' in r.cells[1].text for t in doc.tables[2:9] for r in t.rows[1:] if r.cells[0].text=='config_version')
known=physical|set(mapping)|{'error_policy'}
counts=[]
for idx,col,count in [(44,2,96),(45,1,42)]:
    rows=doc.tables[idx].rows[1:]
    assert len(rows)==count
    for r in rows:
        names=set(re.findall(r'\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b',r.cells[col].text))
        assert names<=known,(r.cells[0].text,names-known)
    counts.append(len(rows))
result={'scope':'03 실제 표 원천의 참조 해석 및 별칭 대조; 열별 의미/실제 DDL은 별도','physical':48,'logical':79,'feature_trace_rows':counts[0],'read_trace_rows':counts[1],'unresolved_identifiers':0,'alias':{'error_policy':'response_policy → config_version'},'status':'PASS'}
(ROOT/'docs/artifacts/r107-db-trace.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False))

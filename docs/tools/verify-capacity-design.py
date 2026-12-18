#!/usr/bin/env python3
"""r108 설계 산술/상태 불변식 검산. 실제 Gateway, DB, 부하, UI 조작 시험이 아님."""
from pathlib import Path
from itertools import product
from hashlib import sha256
import json,re
R=Path(__file__).resolve().parents[2]
contract=(R/'docs/reference/adapter-capacity-contract.md').read_text()
checks=[]
def test(id,condition,description):
    assert condition,(id,description)
    checks.append({'id':id,'result':'PASS','condition':description})
def grant(cap, local, own, active, unknown, requested, ready=True, authority=True):
    return min(requested,max(0,local-own),max(0,cap-active-unknown)) if ready and authority else 0
for n in (1,2,3,8):
    test(f'HA-N{n}',min(100,60*n)==(60 if n==1 else 100),'군 상한은 노드 수 증가로 배수 증가하지 않음')
for id,args,expected in [
 ('H05',(100,60,55,95,0,60),5),('H06',(100,60,0,40,55,60),5),('H07',(90,60,40,40,55,60),0),('H08',(100,60,65,65,0,10),0),('H09',(100,60,0,0,0,60,False,True),0),('H10',(100,60,0,0,0,60,True,False),0),('H11',(100,60,0,40,0,60),60),('H12',(100,60,0,40,55,60),5),('H13',(100,60,0,40,55,0),0)]:
    test(id,grant(*args)==expected,'local/군/UNKNOWN/ready/authority 교집합 검산')
# Small-state exhaustive arithmetic: sequential admissions under stable policy. This is not a concurrency proof.
count=0
for cap,local,a,b,u,r in product(range(1,6),range(1,5),range(6),range(6),range(6),range(1,5)):
    g=grant(cap,local,a,a+b,u,r); h=grant(cap,local,b,a+b+g,u,r)
    assert 0<=g<=r and 0<=h<=r
    assert a+g<=max(a,local) and b+h<=max(b,local)
    assert a+b+u+g+h<=max(a+b+u,cap)
    count+=1
test('H14',count==17280,'소규모 상태 공간의 순차 허가 및 초과 점유 보존 검산')
# Distinguish observations from authority. Stale samples excluded, not silently zero-filled.
observed=[{'node':'01','fresh':False,'active':None},{'node':'02','fresh':True,'active':40},{'node':'03','fresh':True,'active':0}]
test('M01',sum(x['active'] for x in observed if x['fresh'])==40 and sum(x['fresh'] for x in observed)==2,'3대 중 2대 fresh, 관측 40은 군 권위 95가 아님')
test('M02',100-40-55==5,'UNKNOWN 점유는 군 잔여에 포함')
test('M03',1000*61*3*8==1464000,'원시 ring 메모리 예시 계산')
# Check the detailed contract has the expected distinct, complete row IDs.
for prefix,n in [('CAP-',12),('F',12),('MF-',10),('HA-C',12)]:
    ids=re.findall(r'^\| ('+re.escape(prefix)+r'\d{2}) \|',contract,re.M)
    test('TRACE-'+prefix,len(ids)==n and ids==[f'{prefix}{i:02}' for i in range(1,n+1)],f'{prefix} 세부 계약 ID 순서 및 누락·중복 검사')
for f in ['REQUIREMENTS.md','docs/reference/core-engine-design.md','docs/reference/development-standards.md','docs/reference/db-ui-mapping.md','docs/reference/admin-ui-architecture.md','docs/reference/operational-ui-contract.md','docs/reference/ui-coverage.md','docs/guide/02-admin-ui.md','docs/guide/03-operations.md','docs/config/configuration.md']:
    test('LINK-'+f,'adapter-capacity-contract.md' in (R/f).read_text(),'상세 원천 연결')
result={'scope':'설계 산술·연결 검사, 실제 경합/성능/제품/검토 UI 조작 시험 아님','status':'PASS','checks':checks,'passed':len(checks),'sequential_model_cases':count,'product_execution':'NOT_RUN','contract_sha256':sha256(contract.encode()).hexdigest()}
(R/'docs/artifacts/r108-capacity-cases.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(f'{len(checks)} checks; {count} arithmetic states')

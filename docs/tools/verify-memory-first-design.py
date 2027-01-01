#!/usr/bin/env python3
"""C234 구조·산술 검산. 실제 JDBC, 동시성, UI 실행 시험이 아니다."""
from pathlib import Path
import re, json, argparse
from itertools import product
from docx import Document
from design_sources import package_owners
R = Path(__file__).resolve().parents[2]
def require(x, reason):
    if not x: raise ValueError(reason)
def text(p): return (R/p).read_text(encoding='utf-8')
def validate(std, capacity, ui, owners):
    chapter=std.split('### 3.3 전체 실행 평면 DB 최소화 및 기능별 동기화 계약 (C234)',1)[1].split('## 4.',1)[0]
    classification=chapter.split('#### 3.3.2',1)[0]
    qrows=re.findall(r'^\| (Q[0-5]) [^|]+\|[^|]+\|[^|]+\|$',classification,re.M)
    require(qrows==[f'Q{i}' for i in range(6)],'Q 분류 누락/중복')
    rows=re.findall(r'^\| ([a-z]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| (D\d{2}(?:/D\d{2})*) \|$',chapter,re.M)
    require(len(rows)==19 and set(r[0] for r in rows)==owners,'모듈/캐시/DB/UI 책임 누락')
    require(all(all(x.strip() for x in row) for row in rows),'빈 모듈 계약')
    require('reserved_db_connections' in chapter and '종료 확인 전 재할당하지 않는다' in chapter,'노드 예약/종료 확인 누락')
    require('strict DB 불명→새 permit 거절' in chapter and '권위 fence 불명→해당 신규 송신 차단' in chapter,'권위 실패 처리 누락')
    require('요청당 SQL 0' in chapter and 'UI 자동 갱신으로 SQL/노드 fan-out 0' in chapter,'hot path 제약 누락')
    require('기존 5초 독립 갱신' not in capacity and '업무 UI 5초 polling' not in capacity,'브라우저 주기 충돌')
    require('OFF 기본(ON 30초 후보)' in capacity and '자동 갱신 OFF(ON 30초 후보)' in ui,'UI 갱신 계약 누락')
    return len(rows),len(qrows)
def budget_ok(capacity,reserve,physical):
    return capacity>=reserve>=0 and all(v>=0 for v in physical) and sum(physical)<=capacity-reserve

def main():
    std=text('docs/reference/development-standards.md');cap=text('docs/reference/adapter-capacity-contract.md');ui=text('docs/reference/admin-ui-architecture.md')
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path)
    parser.add_argument('--design-only',action='store_true')
    args=parser.parse_args()
    owners=package_owners(args.design_only)
    n,q=validate(std,cap,ui,owners)
    # Original 01/02/03 source assertions, not merely cross-referencing our own additions.
    docs={i:Document(next(R.glob(f'JAG-{i:02}-*.docx'))) for i in (1,3)}
    def original(d): return '\n'.join([p.text for p in d.paragraphs]+[c.text for t in d.tables for row in t.rows for c in row.cells])
    # 02는 04 U96으로 md(JAG-02-Admin-UI-Contract.md)로 옮겼다.
    a,c=(original(docs[i]) for i in (1,3));b=next(R.glob('JAG-02-*.md')).read_text(encoding='utf-8')
    source_checks={
        '01 Memory-First distinct from all SQL zero':'Memory-First는 설정 조회 SQL 0의 계약이지 모든 업무 SQL 0이 아니다' in a,
        '01 NOTIFY and reconcile':'LISTEN/NOTIFY 신호 + reconcile' in a,
        '01 UI monitoring OFF/30':'모니터링 자동 갱신 OFF(선택 30초)' in a,
        '02 separate refresh OFF/30':'자동 갱신 OFF 기본(ON 30초 후보)' in b,
        '03 physical pool reservation':'reserved_db_connections' in c,
        '03 node-specific health source':'endpoint_id + node_id PK' in c,
        '03 protected OAuth refresh fence':'refresh_lease_until TIMESTAMPTZ' in c,
    }
    require(all(source_checks.values()),f'원천 불일치 {source_checks}')
    # Exhaustive small arithmetic model, not a simulation of DB connection ownership.
    count=0
    for nodes,capacity,reserve,per_node,extra in product((1,2,3,4,8),(30,60,100),(0,5,15),(0,3,7,15,30),(0,1,7)):
        physical=[per_node]*nodes+[extra]
        expected=(capacity-reserve-extra)>=nodes*per_node
        require(budget_ok(capacity,reserve,physical)==expected,'pool 예산 산술 불일치');count+=1
    # Rolling restart must count old connections until confirmed closed; same node ID does not imply closure.
    require(budget_ok(100,20,[30,30,20]),'정상 80 한도')
    require(not budget_ok(100,20,[30,30,20,1]),'rolling 초과를 허용')
    require(budget_ok(100,20,[30,20,20]),'종료 확인 후 재할당 거절')
    require(not budget_ok(100,20,[30,30,20,20]),'장애 미회수 예약 중복 허용')
    # Full fan-out counts ordered remote pairs, independent of viewer count. No timing/network claim.
    fanout=0
    for nodes,viewers in product((1,2,3,4,8,16),(0,1,10,100)):
        pairs={(i,j) for i in range(nodes) for j in range(nodes) if i!=j}
        require(len(pairs)==nodes*(nodes-1),'수집 비용 산식 오류');fanout+=1
    mutants=[('Q 분류 누락',std.replace('| Q3 내구성','| Q9 내구성'),cap,ui),('모듈 누락',std.replace('| notification | 상태 전이','| duplicate | 상태 전이'),cap,ui),('예약 원천 누락',std.replace('reserved_db_connections','other'),cap,ui),('fence 우회',std.replace('권위 fence 불명→해당 신규 송신 차단','권위 fence 불명→허용'),cap,ui),('갱신 모순',std,cap.replace('내부 5초 관측','기존 5초 독립 갱신'),ui)]
    negative=[]
    for name,x,y,z in mutants:
        try:validate(x,y,z,owners)
        except ValueError:negative.append(name)
        else:raise ValueError('부정 검사 미검출 '+name)
    result=dict(status='PASS',scope='원본 Word 문구·구조·산술 설계 검산. 제품 동시성/DB/성능/브라우저 실행 아님.',module_contracts=n,db_access_classes=q,original_source_checks=source_checks,pool_budget_cases=count,rolling_restart_arithmetic_cases=4,fanout_arithmetic_cases=fanout,negative_checks=negative,product_execution='NOT_RUN')
    result['java_structure']='NOT_RUN' if args.design_only else 'PASS'
    out=json.dumps(result,ensure_ascii=False,indent=2)+'\n'
    if args.output:args.output.write_text(out,encoding='utf-8')
    print(out,end='')
if __name__=='__main__': main()

#!/usr/bin/env python3
"""정본의 기능/DB/시험 소유권 및 문서 링크를 대조한다. 실물 제품 시험은 아니다."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import argparse
import json
import re
import sys
from urllib.parse import unquote, urlsplit
from docx import Document

ROOT = Path(__file__).resolve().parents[2]


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def one(pattern):
    paths = sorted(ROOT.glob(pattern))
    require(len(paths) == 1, f'정본 단일 원천 위반: {pattern}')
    return paths[0]


def parse_d_owners(text):
    """D별 주 책임 범위를 확장하고 중복/누락을 원천과 대조한다."""
    parts = re.split(r'^### (D\d{2})\. ', text, flags=re.M)
    stages = parts[1::2]
    require(stages == [f'D{i:02}' for i in range(1, 13)], 'D01~D12 순서/중복 오류')
    assignments = []
    for d, body in zip(stages, parts[2::2]):
        owners = re.findall(r'\*\*주 책임 ID:\*\* ([^\n]+)', body)
        require(len(owners) == (0 if d == 'D12' else 1), f'{d} 주 책임 행 오류')
        for term in owners[0].split() if owners else []:
            m = re.fullmatch(r'([A-Z]+)-(\d{3})(?:~(\d{3}))?', term)
            require(m is not None, f'{d}: 잘못된 ID 범위 {term}')
            prefix, first, last = m.groups()
            start, end = int(first), int(last or first)
            require(start <= end, f'{d}: 역순 ID 범위 {term}')
            assignments.extend((f'{prefix}-{i:03}', d) for i in range(start, end + 1))
    return stages, assignments


def validate_ids(expected, assignments):
    actual = Counter(k for k, _ in assignments)
    require(len(expected) == len(set(expected)), '01 원천 ID 중복')
    require(set(actual) == set(expected), f'기능 ID 차이: 누락={sorted(set(expected)-set(actual))}, 추가={sorted(set(actual)-set(expected))}')
    require(all(n == 1 for n in actual.values()), '기능 ID 주 책임 중복')


def validate_mapping(expected, mappings, packages):
    names = [m['table'] for m in mappings]
    require(len(expected) == len(set(expected)), '03 물리 원천 중복')
    require(len(names) == len(set(names)) and set(names) == set(expected), 'DB 물리 원천 매핑 누락/중복/임의 추가')
    for m in mappings:
        require(m['owner'] in packages, f"{m['table']} 미등록 소유자")
        require(all(str(m.get(k,'')).strip() for k in ('ui','operation','consistency')), f"{m['table']} 화면/관리/일관성 미정의")


def validate_catalog_kinds(expected, seed):
    """03 §6.1 원천과 승인된 공통 종류 두 개를 실제 검토 seed와 대조한다."""
    require(len(expected) == len(set(expected)), '03 OBJECT_KIND 중복')
    require(len(seed) == len(set(seed)), '검토 OBJECT_KIND 중복')
    require(set(seed) == set(expected) | {'COMMON_CODE','COMMON_MESSAGE'}, '검토 OBJECT_KIND 누락/임의 추가')


def validate_protocol_codes(expected, seed):
    approved = {'HTTP', 'HTTPS', 'KAFKA', 'RABBITMQ'}
    require(len(expected)==len(set(expected)) and set(expected)==approved, '03 업무 PROTOCOL 승인 범위 불일치')
    require(len(seed)==len(set(seed)) and set(seed)==approved, 'React PROTOCOL 승인 범위 불일치')


def validate_s(rows, stages):
    require([a[0] for a in rows] == [f'S{i:02}' for i in range(1,13)], 'S01~12 인수 조건 누락/중복/순서 오류')
    for id_, ownership, evidence in rows:
        owner, sep, poc = ownership.partition(' / ')
        require(owner in stages and owner != 'D12' and sep and re.fullmatch(r'P\d{2}(?:·P\d{2})*',poc), f'{id_} 시험 소유자/PoC 오류')
        require(bool(evidence.strip()), f'{id_} 독립 증거 조건 누락')


def local_links(paths):
    """실제 Markdown 로컬 대상 경로 검사. 앵커 전체 의미/렌더링 검수는 별도."""
    checked = 0
    for p in paths:
        text = p.read_text(encoding='utf-8')
        text = re.sub(r'^```[^\n]*\n.*?^```\s*$', '', text, flags=re.M|re.S)
        for target in re.findall(r'(?<!!)\[[^\]\n]+\]\(([^)\n]+)\)',text):
            uri = urlsplit(target.strip())
            if uri.scheme or uri.netloc or not uri.path:
                continue
            dest = (p.parent / unquote(uri.path)).resolve()
            require(dest.is_relative_to(ROOT), f'{p.relative_to(ROOT)} 외부 상대 경로 {target}')
            require(dest.exists(), f'{p.relative_to(ROOT)} 링크 없음: {target}')
            checked += 1
    return checked


def expect_failure(fn, name):
    try:
        fn()
    except ValueError:
        return name
    raise ValueError(f'부정 검사에서 결함 미검출: {name}')


def validate_gate_scope(rows):
    """C227: 현재 설계 관문과 외부 자료/실물 인수의 집계를 분리한다."""
    require([row[0] for row in rows] == [f'G{i:02}' for i in range(1,13)], '관문 누락/중복/순서 오류')
    for id_, scope, status, evidence in rows:
        require(bool(evidence.strip()), f'{id_} 판정 근거 없음')
        if id_ == 'G02':
            require(scope == '제외(외부 자료)' and status == 'EXCLUDED', '외부 자료를 PASS 또는 설계 분모로 집계하지 않는다')
        else:
            require(scope == '설계' and status in ('PASS','OPEN'), f'{id_} 현행 설계 관문 임의 제외 또는 상태 오류')
    n=sum(scope == '설계' for _,scope,_,_ in rows)
    passed=sum(scope == '설계' and status == 'PASS' for _,scope,status,_ in rows)
    return {'applicable':n,'passed':passed,'open':n-passed,'excluded':len(rows)-n,'percent':round(100*passed/n,1)}


def run():
    req_path = ROOT/'REQUIREMENTS.md'
    req = req_path.read_text(encoding='utf-8')
    ledger_path = one('JAG-Phase1-04-*.md')
    ledger = ledger_path.read_text(encoding='utf-8')
    scope_text=ledger.split('## 15. 현행 검수 원장',1)[1].split('### 15.0',1)[0]
    gate_rows=[tuple(x.strip() for x in row.strip('|').split('|')) for row in scope_text.splitlines() if re.match(r'^\| G\d{2} \|',row)]
    gate_scope=validate_gate_scope(gate_rows)
    require(f"{gate_scope['passed']}/{gate_scope['applicable']} ({gate_scope['percent']:.1f}%) 통과" in scope_text, '현행 관문 판정/집계 불일치')
    require('현행 G04는 32' in req, '신규 카탈로그 업무 누락')
    docs = [one(f'JAG-Phase1-{i:02}-*.docx') for i in range(1,4)]
    expected = []
    for p in Document(docs[0]).paragraphs:
        m = re.match(r'^JAG-([A-Z]+-\d{3})\b', p.text)
        if m:
            expected.append(m[1])
    stages, assignments = parse_d_owners(req)
    validate_ids(expected, assignments)
    require(len(expected) == 96, '기존 96 기능 ID 기준선 변경: 승인 및 영향 검토 필요')
    physical = []
    for table in Document(docs[2]).tables:
        if table.rows[0].cells[0].text.strip() != '물리 테이블':
            continue
        for row in table.rows[1:]:
            name = row.cells[0].text.strip()
            # 03의 schema_migration은 논리 별칭이며 별도 물리 테이블 아님.
            if name == 'schema_migration (논리)':
                require('flyway_schema_history' in row.cells[1].text, 'Flyway 논리 원천 계약 변경')
                name = 'flyway_schema_history'
            physical.append(name)
    mp = json.loads((ROOT/'docs/reference/db-ui-mapping.json').read_text(encoding='utf-8'))['tables']
    packages = {p.name for p in (ROOT/'src/main/java/io/utililabs/jag').iterdir() if p.is_dir()}
    validate_mapping(physical, mp, packages)
    require(len(physical) == 48 and len(packages) == 19, '기존 물리 원천/소유 패키지 기준선 변경')
    # Markdown 표시 표와 JSON 색인의 내용도 동일해야 한다.
    md = (ROOT/'docs/reference/db-ui-mapping.md').read_text(encoding='utf-8')
    mdrows = [tuple(x.strip() for x in l.strip('|').split('|')) for l in md.splitlines() if l.startswith('| ')]
    actual = [x for x in mdrows if x[0] in set(physical)]
    expected_rows = [tuple(m[k] for k in ('table','owner','ui','operation','consistency')) for m in mp]
    require(actual == expected_rows, 'DB–UI Markdown/JSON 표시 계약 불일치')
    kind_rows = [r.cells[1].text for t in Document(docs[2]).tables for r in t.rows if r.cells[0].text.strip() == 'OBJECT_KIND']
    require(len(kind_rows)==1, '03 OBJECT_KIND 단일 원천 없음')
    expected_kinds = [x.strip() for x in kind_rows[0].split(',')]
    seed_text = (ROOT/'admin-ui/review/catalog-seed.ts').read_text(encoding='utf-8')
    seed_data = json.loads(re.search(r'const source=(\[.*?\]);',seed_text,re.S)[1])
    seed_kinds = [row[1] for row in seed_data if row[0]=='OBJECT_KIND']
    validate_catalog_kinds(expected_kinds,seed_kinds)
    protocol_rows = [r.cells[1].text for t in Document(docs[2]).tables for r in t.rows if r.cells[0].text.strip() == 'PROTOCOL / PURPOSE / MODE']
    require(len(protocol_rows)==1,'03 PROTOCOL 단일 원천 없음')
    expected_protocols = [x.strip() for x in protocol_rows[0].split(';')[0].split(',')]
    seed_protocols = [row[1] for row in seed_data if row[0]=='PROTOCOL']
    validate_protocol_codes(expected_protocols,seed_protocols)
    std = (ROOT/'docs/reference/development-standards.md').read_text(encoding='utf-8')
    rows = re.findall(r'^\| (S\d{2}) \| ([^|]+) \| ([^|]+) \|$',std,flags=re.M)
    validate_s(rows,stages)
    require('전부 실제 실행 NOT_RUN' in std, '제품 시험 상태 표시 누락')
    require(ledger_path.name in req, 'REQUIREMENTS의 현행 04 링크 불일치')
    word_hash = {p.name:sha256(p.read_bytes()).hexdigest() for p in docs}
    for name,digest in word_hash.items():
        require(f'`{name}` = `{digest}`' in ledger, f'04 정본 해시 불일치: {name}')
    paths=[req_path,ROOT/'AGENTS.md',ROOT/'README.md',*sorted((ROOT/'docs').rglob('*.md'))]
    links=local_links(paths)
    negative = [
        expect_failure(lambda:validate_protocol_codes(expected_protocols,[p for p in seed_protocols if p!='KAFKA']),'Kafka 코드 누락'),
        expect_failure(lambda:validate_protocol_codes(expected_protocols,seed_protocols+['TCP']),'미승인 TCP 업무 코드'),
        expect_failure(lambda:validate_catalog_kinds(expected_kinds,[k for k in seed_kinds if k!='COMMON_MESSAGE']),'신규 승인 종류 누락'),
        expect_failure(lambda:validate_catalog_kinds(expected_kinds,seed_kinds+['UNAPPROVED']),'미승인 객체 종류'),
        expect_failure(lambda:validate_gate_scope(gate_rows[:-1]),'현행 관문 누락'),
        expect_failure(lambda:validate_gate_scope([*gate_rows[:1],('G02','설계','PASS',gate_rows[1][3]),*gate_rows[2:]]),'외부 미확보 자료를 PASS로 계산'),
        expect_failure(lambda:validate_gate_scope([*gate_rows[:3],('G04','제외(외부 자료)','EXCLUDED',gate_rows[3][3]),*gate_rows[4:]]),'수행 가능한 설계 임의 제외'),
        expect_failure(lambda:validate_ids(expected,assignments[:-1]),'기능 ID 삭제'),
        expect_failure(lambda:validate_ids(expected,assignments+[assignments[0]]),'기능 ID 이중 주 책임'),
        expect_failure(lambda:validate_mapping(physical,mp[:-1],packages),'DB 물리 원천 누락'),
        expect_failure(lambda:validate_mapping(physical,mp+[mp[0]],packages),'DB 물리 원천 중복'),
        expect_failure(lambda:validate_s(rows[:-1],stages),'캐시 시험 누락'),
        expect_failure(lambda:validate_s([('S01','D99 / P03',rows[0][2]),*rows[1:]],stages),'존재하지 않는 시험 소유자'),
    ]
    invalid=deepcopy(mp)
    invalid[0]['owner']='unknown'
    negative.append(expect_failure(lambda:validate_mapping(physical,invalid,packages),'존재하지 않는 DB 소유자'))
    invalid=deepcopy(mp)
    invalid[0]['ui']=''
    negative.append(expect_failure(lambda:validate_mapping(physical,invalid,packages),'DB 관리 화면 누락'))
    return {'scope':'정본 구조·소유권·연결 검사; 제품 실행 및 문서 의미/시각 전수 아님',
            'status':'PASS','feature_ids':len(expected),'primary_owner_count':len(assignments),
            'stages':len(stages),'physical_sources':len(physical),'java_packages':len(packages),'catalog_object_kinds':len(seed_kinds),'catalog_protocol_codes':len(seed_protocols),
            'current_design_gate_scope':gate_scope,'cache_acceptance_cases':len(rows),'cache_product_execution':'NOT_RUN',
            'local_link_paths_checked':links,'word_sha256':word_hash,
            'negative_checks':negative,'negative_pass_count':len(negative)}

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,help='검사 JSON 저장 경로')
    args=parser.parse_args()
    try:
        result=run()
        output=json.dumps(result,ensure_ascii=False,indent=2)+'\n'
        if args.output:
            args.output.write_text(output,encoding='utf-8')
        print(output,end='')
    except Exception as exc:
        print(f'FAIL: {exc}',file=sys.stderr)
        sys.exit(1)

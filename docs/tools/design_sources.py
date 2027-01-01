"""설계 및 제품 골격 검사가 공유하는 원천 대조."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]


def package_owners(design_only):
    """설계 검사만 §7.2를 쓰고, 기본 검사는 실제 소스까지 일치해야 한다."""
    text = (ROOT / 'docs/reference/project-structure.md').read_text(encoding='utf-8')
    section = text.split('### 7.2 ', 1)[1].split('### 7.3 ', 1)[0]
    rows = re.findall(r'^\| `([a-z]+)` \| [^|]+ \| D[^|]+ \|$', section, re.M)
    if len(rows) != 19 or len(set(rows)) != len(rows):
        raise ValueError(f'§7.2 소유 패키지 누락 또는 중복 {rows}')
    expected = set(rows)
    if not design_only:
        root = ROOT / 'src/main/java/io/utililabs/jag'
        if not root.is_dir():
            raise ValueError('I0 Java 골격이 필요합니다. 정본 대조만 수행할 때는 --design-only를 지정하세요.')
        actual = {p.name for p in root.iterdir() if p.is_dir()}
        if expected != actual:
            raise ValueError(f'Java 패키지 차이 누락={sorted(expected-actual)}, 추가={sorted(actual-expected)}')
    return expected


def physical_sources(doc):
    """03 §6.3의 기본 표와 통계·저널·실행 추가 표 및 문단을 추출한다."""
    T=doc.tables
    IDENT=re.compile(r'^[a-z][a-z0-9_]*$')
    physical=[]
    for t in T:
        if t.rows[0].cells[0].text.strip() != '물리 테이블': continue
        for r in t.rows[1:]:
            name = r.cells[0].text.strip()
            if name == 'schema_migration (논리)':
                if 'flyway_schema_history' not in r.cells[1].text: raise ValueError('Flyway 논리 원천 계약 변경')
                name = 'flyway_schema_history'
            physical.append(name)
    if len(physical)!=48 or len(set(physical))!=48: raise ValueError('기본 물리 원천 누락 또는 중복')
    # 논리 매핑 표: 머리글 '논리 → 물리'. Word 저장 시 인접 표가 하나로 합쳐질 수 있어 표 안의 반복 머리글 행은 건너뛴다.
    HEAD_MAP='논리 → 물리'
    map_tables=[t for t in T if t.rows[0].cells[0].text.strip()==HEAD_MAP]
    assert map_tables, '논리 매핑 표 없음'
    first=T.index(map_tables[0])
    # 6.3 물리 표와 매핑 표 사이에 추가된 절의 신규 테이블(첫 열 머리글 '테이블' 또는 '대상').
    added=set()
    for t in T[:first]:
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
    return physical, added, map_tables

# 문서 링크·그림·제목 앵커 검사와 완성 기준 표현 검사(04 U62·U63). 실행: python docs/tools/verify-doc-links.py
# 검수 기록(docs/artifacts)과 결정 원장(JAG-04)은 과거 사실을 적는 문서라 표현 검사에서 뺀다.
import os
import re
import sys
import unicodedata
from urllib.parse import unquote

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PRODUCT = ['README.md', 'docs/user-guide.md', 'docs/guide/01-getting-started.md', 'docs/guide/02-admin-ui.md', 'docs/guide/03-operations.md',
           'docs/guide/04-troubleshooting.md', 'docs/examples/README.md', 'docs/config/configuration.md', 'docs/reference/architecture.md']
# 제품 설명 문서는 완성된 제품 기준으로 쓴다(U63). 아래 표현이 있으면 실패.
DRAFT = re.compile(r'미구현|구현 전|개발 예정|제공할 예정|설계 목표|아직 (없|구현|실행할 수)|개발 후 (제공|작성|현행화)|현재 검토본|NOT_RUN|설계 기반 초안')


def slug(t):
    t = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', t)
    t = re.sub(r'[`*]', '', t).strip().lower()
    return ''.join('-' if c == ' ' else c for c in t if c in ' -_' or unicodedata.category(c)[0] in 'LN')


def read(p):
    with open(p, encoding='utf-8') as f: return f.read()


def body(p):
    return re.sub(r'^```.*?^```', '', read(p), flags=re.S | re.M)


cache = {}


def anchors(p):
    if p not in cache:
        seen, out = {}, set()
        for h in re.findall(r'^#{1,6}\s+(.+?)\s*$', body(p), re.M):
            s = slug(h); n = seen.get(s, 0); seen[s] = n + 1
            out.add(s if not n else f'{s}-{n}')
        cache[p] = out
    return cache[p]


bad, links = [], 0
files = [os.path.join(ROOT, f) for f in ('README.md', 'AGENTS.md', 'REQUIREMENTS.md', 'JAG-04-Decisions.md')]
for d, _, fs in os.walk(os.path.join(ROOT, 'docs')):
    if 'artifacts' in d: continue
    files += [os.path.join(d, f) for f in fs if f.endswith('.md')]
for p in files:
    t, rel = body(p), os.path.relpath(p, ROOT).replace(os.sep, '/')
    targets = re.findall(r'\]\(((?:[^()\s]|\([^()]*\))+)\)', t) + re.findall(r'(?:src|href)="([^"]+)"', t)
    for u in targets:
        if re.match(r'[a-z]+:', u) or not re.search(r'[./#]', u): continue
        links += 1
        f, _, a = u.partition('#')
        q = os.path.normpath(os.path.join(os.path.dirname(p), unquote(f))) if f else p
        if not os.path.exists(q): bad.append(f'{rel}: 파일 없음 {u}')
        elif a and q.endswith('.md') and unquote(a).lower() not in anchors(q): bad.append(f'{rel}: 제목 없음 {u}')
    if rel in PRODUCT:
        for i, line in enumerate(read(p).split('\n'), 1):
            m = DRAFT.search(line)
            if m: bad.append(f'{rel}:{i}: 완성 기준이 아닌 표현 "{m.group(0)}"')
print('\n'.join(bad))
print(f'문서 {len(files)} · 링크 {links} · 문제 {len(bad)}')
sys.exit(1 if bad else 0)

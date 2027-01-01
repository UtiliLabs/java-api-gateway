#!/usr/bin/env python3
"""원본 DOCX의 필요한 조항만 읽는다. 요약/재작성하지 않으며 제품 코드는 변경하지 않는다.
Python 3.10+ 표준 라이브러리만 사용. 본문 순서, 표 원천 번호, 병합, 링크, 그림 관계 유지.
"""
import argparse
import hashlib
import json
import posixpath
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def source(doc):
    # 02는 04 U96으로 md가 되었다. md는 이 도구 없이 바로 읽는다.
    require(doc != '02', '02는 JAG-02-Admin-UI-Contract.md를 직접 읽는다(04 U96)')
    paths = list(ROOT.glob(f'JAG-{doc}-*.docx')) if doc != 'catalog' else list((ROOT/'docs/reference').glob('catalog-ui-design-*.docx'))
    require(len(paths) == 1, f'{doc}: 단일 원천 필요')
    return paths[0]


class Contract:
    def __init__(self, doc):
        self.path = source(doc)
        self.doc = doc
        self.hash = hashlib.sha256(self.path.read_bytes()).hexdigest()
        self.scene = {}
        if doc == '02':
            gallery = ROOT/'.jag-local/ui-preview'
            manifest = json.loads((gallery/'manifest.json').read_text(encoding='utf-8'))
            require(manifest['sourceSha256'] == self.hash, '02 시안 원천 해시 불일치')
            for s in manifest['scenes']:
                self.scene.setdefault(s['source'], []).append(s)
        with ZipFile(self.path) as z:
            self.blocks = list(ET.fromstring(z.read('word/document.xml')).find(W+'body'))
            self.rels = {e.get('Id'):e.get('Target') for e in ET.fromstring(z.read('word/_rels/document.xml.rels'))}
        self.headings = []
        self.tables = []
        self.images = []
        self.bookmarks = {}
        for i, b in enumerate(self.blocks):
            for bookmark in b.iter(W+'bookmarkStart'):
                self.bookmarks[bookmark.get(W+'name')] = i
            if b.tag == W+'p':
                style = b.find(f'{W}pPr/{W}pStyle')
                level = re.fullmatch(r'Heading([1-9])', style.get(W+'val','')) if style is not None else None
                if level:
                    self.headings.append((i,int(level[1]),self.plain(b)))
                elif doc == '02':
                    # Word의 후속 부록은 제목 스타일 대신 직접 서식이 적용돼 있다.
                    # 실제 원천 번호를 이용해 B.4.30 및 B.7~B.18의 각 조작을 포함한다.
                    title=self.plain(b)
                    if re.match(r'^B\.4\.30\s',title): self.headings.append((i,3,title))
                    elif re.match(r'^B\.(?:[7-9]|1[0-8])\s',title): self.headings.append((i,2,title))
            elif b.tag == W+'tbl':
                self.tables.append(i)
            elif b.tag != W+'sectPr':
                raise ValueError(f'미지원 본문 구조 {i}: {b.tag}')
            for blip in b.iter(A+'blip'):
                self.images.append((i,self.rels[blip.attrib[R+'embed']]))
        self.table_numbers = {i:n for n,i in enumerate(self.tables,1)}

    @staticmethod
    def plain(element):
        """본문 텍스트 및 명시 줄바꿈·탭 보존; 페이지 나눔은 레이아웃이므로 제외."""
        parts=[]
        for x in element.iter():
            if x.tag == W+'t': parts.append(x.text or '')
            elif x.tag == W+'tab': parts.append('\t')
            elif x.tag in (W+'br',W+'cr') and x.get(W+'type') not in ('page','column'): parts.append('\n')
        return ''.join(parts)

    def para(self, p):
        text = self.plain(p)
        details=[]
        for link in p.iter(W+'hyperlink'):
            target = self.rels.get(link.get(R+'id')) or ('#'+link.get(W+'anchor',''))
            if target.startswith('#') and target[1:] in self.bookmarks:
                target += f' (본문 블록 {self.bookmarks[target[1:]]+1})'
            details.append(f'링크: {self.plain(link)} → {target}')
        for bookmark in p.iter(W+'bookmarkStart'):
            details.append('앵커: '+bookmark.get(W+'name',''))
        for blip in p.iter(A+'blip'):
            target = self.rels[blip.attrib[R+'embed']]
            scenes=self.scene.get(target,[])
            if scenes:
                details.extend(f'시안 {s["id"]}: .jag-local/ui-preview/{s["path"]} (원본 {target})' for s in scenes)
            else:
                details.append(f'그림 원천: {self.path.relative_to(ROOT)}!word/{target}; --extract-image {target} 로 열람')
        return text+('' if not details else '\n'+'\n'.join(details))

    def section(self, key):
        if self.doc == '01' and re.fullmatch(r'MSG-(?:0[1-9]|1[01])', key):
            rows=[i for i,b in enumerate(self.blocks) if b.tag==W+'p' and self.plain(b).startswith(key+' ')]
            require(len(rows)==1,f'메시징 계약 중복/누락: {key}')
            return set(rows)
        # 개발 가이드의 접두사 생략 표기를 원문 ID로 정규화한다.
        if self.doc == '01' and re.fullmatch(r'[A-Z]+-\d{3}', key):
            key = 'JAG-' + key
        # 9.15처럼 분할된 동일 절은 모두 선택; 4.02가 4.020에 매칭되지 않음.
        pattern=re.compile(r'^'+re.escape(key.rstrip('.'))+r'(?:\.(?=\s|$)|\s|$)')
        result=set()
        for n,(i,level,title) in enumerate(self.headings):
            if pattern.search(title) or title == key:
                end=next((j for j,l,_ in self.headings[n+1:] if l<=level),len(self.blocks))
                result.update(range(i,end))
        require(result,f'조항 없음: {key} (번호/ID 확인: --list)')
        return result

    def heading_at(self, i):
        return next((title for j,_,title in reversed(self.headings) if j<=i),'표지')

    def row_text(self, row):
        cells=[]
        for cell in row.findall(W+'tc'):
            props=cell.find(W+'tcPr')
            span=props.find(W+'gridSpan') if props is not None else None
            vm=props.find(W+'vMerge') if props is not None else None
            tags=[]
            if span is not None: tags.append('가로 병합 '+span.get(W+'val',''))
            if vm is not None: tags.append('세로 병합 '+vm.get(W+'val','continue'))
            value='\n'.join(self.para(p) for p in cell.findall(W+'p'))
            cells.append(('['+', '.join(tags)+'] ' if tags else '')+value.replace('\\','\\\\').replace('|','\\|').replace('\n','\\n'))
        return '| '+' | '.join(cells)+' |'

    def row_matches(self, kind, key):
        """권위 표의 정확한 첫 셀/행위 ID만 선택. 검색 문자열 부분 일치로 대체 금지."""
        matches=[]
        for i in self.tables:
            rows=self.blocks[i].findall(W+'tr')
            if not rows: continue
            first=self.plain(rows[0].findall(W+'tc')[0])
            if kind=='physical' and (self.doc!='03' or first!='물리 테이블'): continue
            if kind=='action' and (self.doc!='02' or not first.startswith('행위 ID / 위치')): continue
            for n,row in enumerate(rows[1:],1):
                cells=row.findall(W+'tc')
                if not cells: continue
                label=self.plain(cells[0])
                if kind=='physical':
                    match=label==key or (key=='flyway_schema_history' and label=='schema_migration (논리)')
                elif kind=='action':
                    match=key in re.findall(r'(?m)^([A-Z][A-Z0-9]*-[A-Z0-9]+)\s*(?:/|$)',label)
                else: raise ValueError('지원하지 않는 조회 종류')
                if match: matches.append((i,n))
        if not matches and self.doc=='02' and kind=='action' and re.fullmatch(r'MENU-0[1-6]',key):
            for i in sorted(self.section('4.33')):
                b=self.blocks[i]
                if b.tag==W+'p' and self.plain(b).startswith('행위/관리 API:') and re.search(r'\b'+re.escape(key)+r'\s',self.plain(b)):
                    matches.append((i,-1))
        require(matches,f'권위 행 없음: {key}')
        return matches

    def render_rows(self, pairs):
        out=[]
        for i,n in sorted(set(pairs)):
            if n==-1:
                out.append(f'[원본 본문 블록 {i+1} · {self.heading_at(i)}]')
                out.append(self.para(self.blocks[i])); continue
            rows=self.blocks[i].findall(W+'tr')
            out.append(f'[원본 표 {self.table_numbers[i]} · 데이터 행 {n} · 본문 블록 {i+1} · {self.heading_at(i)}]')
            out.extend([self.row_text(rows[0]),self.row_text(rows[n])])
        return '\n\n'.join(out)

    def render(self, indices):
        out=[]
        for i in sorted(indices):
            b=self.blocks[i]
            if b.tag==W+'p':
                t=self.para(b)
                if t.strip():
                    heading=next((level for j,level,_ in self.headings if i==j),None)
                    out.append((('#'*heading+' ') if heading else '')+t)
            elif b.tag==W+'tbl':
                out.append(f'[원본 표 {self.table_numbers[i]} · 본문 블록 {i+1} · {self.heading_at(i)}]')
                out.extend(self.row_text(row) for row in b.findall(W+'tr'))
        return '\n\n'.join(out)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('doc',choices=['01','02','03','catalog'])
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--list',action='store_true',help='절 목록 (본문 미출력)')
    g.add_argument('--section',action='append',help='정확한 절 번호/기능 ID, 반복 지정 가능')
    g.add_argument('--table',type=int,action='append',help='원본 표 번호 1부터, 반복 지정 가능')
    g.add_argument('--physical',action='append',help='03 물리 테이블의 정확한 행 (반복 가능)')
    g.add_argument('--action',action='append',help='02 행위 카탈로그의 정확한 행위 ID (반복 가능; 여러 원천 행 모두 표시)')
    g.add_argument('--find',help='본문/표 검색; 위치만 표시')
    g.add_argument('--scene',help='02 시안 ID, 이미지 경로와 바로 앞 절 표시')
    g.add_argument('--extract-image',help='01/카탈로그 그림 관계의 원본 경로')
    p.add_argument('--depth',type=int,default=3,help='--list 최대 제목 깊이')
    p.add_argument('--out',type=Path,help='--extract-image 출력 경로 (필수, 기존 파일 덮어쓰기 금지)')
    args=p.parse_args()
    c=Contract(args.doc)
    print(f'원천: {c.path.relative_to(ROOT)} / SHA-256 {c.hash}',file=sys.stderr)
    print('주의: 본문 원문 선택 출력. 최신 보완 계약과 해당 D 수용 조건을 REQUIREMENTS §1/§6.1에서 함께 확인. 이 출력은 전체 정본이 아니다.',file=sys.stderr)
    if args.list:
        for i,l,t in c.headings:
            if l<=args.depth: print('  '*(l-1)+f'[{i+1}] {t}')
    elif args.section:
        chosen=set()
        for key in args.section: chosen.update(c.section(key))
        if args.doc == '01' and any('yyyy-MM-dd.log' in c.plain(c.blocks[i]) for i in chosen):
            print('현행 정정 C242: 아래 01 §2.5의 구 파일명은 사용 금지. docs/reference/operational-ui-contract.md FL06의 <name>_yyyyMMdd.log를 적용. 나머지 계약 유지.',file=sys.stderr)
        print(c.render(chosen))
    elif args.table:
        require(all(1<=n<=len(c.tables) for n in args.table),'표 번호 범위 오류')
        print(c.render({c.tables[n-1] for n in args.table}))
    elif args.physical or args.action:
        kind='physical' if args.physical else 'action'
        print(c.render_rows([pair for key in (args.physical or args.action) for pair in c.row_matches(kind,key)]))
    elif args.find:
        for i,b in enumerate(c.blocks):
            if args.find.casefold() in c.plain(b).casefold():
                suffix=f' / 표 {c.table_numbers[i]}' if i in c.table_numbers else ''
                print(f'본문 블록 {i+1}{suffix} / {c.heading_at(i)}')
    elif args.scene:
        matches=[(target,s) for target,ss in c.scene.items() for s in ss if s['id']==args.scene]
        require(len(matches)==1,'02 시안 ID 확인 필요')
        target,s=matches[0]
        positions=[i for i,t in c.images if t==target]
        require(positions,'원본 그림 연결 없음')
        path=ROOT/'.jag-local/ui-preview'/s['path']
        require(hashlib.sha256(path.read_bytes()).hexdigest()==s['sha256'],'시안 파일 해시 불일치')
        print(f'{s["id"]} / {s["title"]}\n{path.relative_to(ROOT)}\n{s["description"]}')
        for i in positions: print(f'본문 블록 {i+1} / {c.heading_at(i)}')
    else:
        require(args.out is not None,'--out 지정 필요')
        require(args.extract_image in {t for _,t in c.images},'원본 관계에 없는 이미지')
        with ZipFile(c.path) as z: data=z.read(posixpath.normpath(posixpath.join('word',args.extract_image)))
        with args.out.open('xb') as f: f.write(data)
        print(args.out)

if __name__=='__main__':
    try: main()
    except (ValueError,OSError,KeyError) as e:
        sys.exit(str(e))

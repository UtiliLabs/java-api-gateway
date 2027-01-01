#!/usr/bin/env python3
"""C233 모듈 추천 설계의 소유권 및 D별 참조를 검사한다. 제품 동작 시험이 아니다."""
import argparse
from design_sources import package_owners
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def stage_numbers(text):
    result = set()
    for start, end in re.findall(r'D(\d{2})(?:~(\d{2}))?', text):
        result.update(range(int(start), int(end or start) + 1))
    return result


def validate(core, req, ui, packages):
    section = core.split('## 7. 모듈별 권장 구현 청사진 (C233)', 1)[1]
    blocks = re.split(r'(?m)^#### (A\d{2}) `([^`]+)` — ([^\n]+)\n', section)
    records = list(zip(blocks[1::4], blocks[2::4], blocks[3::4], blocks[4::4]))
    require([r[0] for r in records] == [f'A{i:02}' for i in range(1,20)], 'A01~19 누락/순서/중복')
    require(set(r[1] for r in records) == packages and len(records) == len(packages), '소유 패키지와 추천 설계 불일치')
    dsections = re.split(r'(?m)^### D(\d{2})\. [^\n]+\n', req)
    refs = {}
    for num, text in zip(dsections[1::2], dsections[2::2]):
        lines = re.findall(r'(?m)^\*\*내부 구현 추천:\*\* (.*)$', text)
        require(len(lines) == 1, f'D{num} 추천 참조 누락/중복')
        if int(num)==12:
            require('A01~A19 전수' in lines[0], 'D12 전체 모듈 참조 누락')
            refs[int(num)] = {f'A{i:02}' for i in range(1,20)}
        else:
            refs[int(num)] = set(re.findall(r'A\d{2}', lines[0]))
        require('core-engine-design.md#7-' in lines[0], f'D{num} 실제 문서 연결 없음')
        require(refs[int(num)] <= {r[0] for r in records}, f'D{num} 미등록 A번호')
    require(set(refs)==set(range(1,13)), 'D01~12 누락')
    for id_, package, heading, body in records:
        require(re.search(r'^\*\*추천(?: \(04 U\d+ 갱신\))?:\*\*', body, re.M) and '**확장/검증:**' in body, f'{id_} 구현 또는 검증 구획 누락')
        require(all(id_ in refs[d] for d in stage_numbers(heading)), f'{id_} 담당 D 연결 누락')
    require('## 5. 기능 추가와 운영 비용을 줄이는 권장 구현 (C233)' in ui, 'UI 추천 설계 누락')
    require(all(x in section for x in ('일반 구현 세부 선택','사용자 확인을 먼저','별도 승인 대상','성능 우위는 가설')), '추천/강제/미검증 경계 누락')
    return {'module_blueprints':len(records),'development_stages':len(refs),'module_stage_references':sum(len(v) for v in refs.values()),'module_ids':{r[1]:r[0] for r in records}}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path); p.add_argument('--design-only',action='store_true'); args=p.parse_args()
    core=(ROOT/'docs/reference/core-engine-design.md').read_text(encoding='utf-8'); req=(ROOT/'REQUIREMENTS.md').read_text(encoding='utf-8'); ui=(ROOT/'docs/reference/admin-ui-architecture.md').read_text(encoding='utf-8')
    packages=package_owners(args.design_only)
    result=validate(core,req,ui,packages)
    mutants=[('모듈 ID 중복',core.replace('#### A19 `notification`','#### A18 `notification`'),req,ui,packages),('소유권 오기',core.replace('#### A19 `notification`','#### A19 `other`'),req,ui,packages),('필수 구획 누락',core.replace('**확장/검증:**','**기타:**'),req,ui,packages),('D 참조 누락',core,req.replace(' A05·A06·A13.',' A05·A06.'),ui,packages),('UI 추천 누락',core,req,ui.replace('## 5. 기능 추가와 운영 비용을 줄이는 권장 구현 (C233)','## 5. 기타'),packages)]
    failed=[]
    for label,*inputs in mutants:
        try: validate(*inputs)
        except ValueError: failed.append(label)
        else: raise ValueError('부정 검사 미검출: '+label)
    result.update(java_structure='NOT_RUN' if args.design_only else 'PASS',scope='추천 설계의 모듈/개발 단계/참조/구획 구조 검사. 성능 및 제품 구현 미검증.',status='PASS',negative_checks=failed)
    text=json.dumps(result,ensure_ascii=False,indent=2)+'\n'
    if args.output: args.output.write_text(text,encoding='utf-8')
    print(text,end='')

if __name__=='__main__': main()

#!/usr/bin/env python3
"""D07 rolling dispatch 상한의 독립 설계 모델 검산. 제품 구현·부하 시험이 아니다."""
from collections import deque
from random import Random
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[2]
# 가상 시험값. 실제 제품 정책 수치나 단위 선택을 승인하지 않는다.
windows=(1_000_000,60_000_000)
rng=Random(107)
checks=0
for caps in [(1,3),(2,7),(3,15),(7,31)]:
    for seed in range(12):
        queues=[deque(),deque()]; accepted=[]; last=0
        # 동일 timestamp·경계 직전/정확 경계·시계 역행·정책 변경을 포함.
        for i in range(400):
            raw=last+rng.choice([-1,0,1,999999,1000000,59999999,60000000,rng.randrange(100000)])
            t=max(last,raw); last=t
            limits=caps if i<200 else tuple(max(1,v-1) for v in caps)
            for q,w in zip(queues,windows):
                while q and q[0]<=t-w: q.popleft()
            actual=all(len(q)<c for q,c in zip(queues,limits))
            expected=all(sum(t-w<a<=t for a in accepted)<c for w,c in zip(windows,limits))
            assert actual==expected
            if actual:
                for q in queues:q.append(t)
                accepted.append(t)
            checks+=1
result={'scope':'가상 정수 microsecond 시간·dispatch 단위의 순차 참조 모델 대 독립 구간 계산; 다중 노드 DB 경합/정책 수치 승인/제품 성능 아님','conditions':checks,'passed':checks,'status':'PASS'}
(ROOT/'docs/artifacts/r107-rolling-design.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(result)

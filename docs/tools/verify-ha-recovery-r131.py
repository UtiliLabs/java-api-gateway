from pathlib import Path
from docx import Document
import hashlib,json
root=Path(__file__).resolve().parents[2]
paths=[next(root.glob(f'JAG-Phase1-0{i}*.docx')) for i in (1,2,3)]
a,b,c=map(Document,paths)
standard=(root/'docs/reference/development-standards.md').read_text()
section=standard.split('**HA-004 단일 writer·복구 epoch 전환 계약',1)[1].split('#### 3.3.4',1)[0]
physical={r.cells[0].text:r.cells[1].text for t in c.tables[:8] for r in t.rows if len(r.cells)>1}
trace=next(' | '.join(x.text for x in r.cells) for r in c.tables[44].rows if r.cells[0].text=='HA-004')
ui='\n'.join(' | '.join(x.text for x in r.cells) for r in b.tables[302].rows if r.cells[0].text.startswith(('INS-06','INS-07')))
checks=[]
def check(name,source,terms):
 missing=[x for x in terms if x not in source];checks.append({'id':name,'pass':not missing,'missing':missing})
check('01 HA-004', '\n'.join(a.paragraphs[i].text for i in range(398,401)),['단일 primary','VIP/multi-host','읽기 replica','커밋 불명','이전 primary 차단','복구 epoch','연결 재생성','replica 지연'])
check('02 관리 변경',b.paragraphs[385].text,['같은 멱등 키','결과 미확인','commit 확인'])
check('02 INS-06/07',ui,['ACK 전 적용 완료 금지','boot','유실 동일 작업 결과 조회','lease'])
check('03 trace',trace,['system_setting','operation_job','audit_event','node_instance','복구 epoch'])
for name,terms in {'system_setting':['cluster_id','recovery_epoch','recovery_required','안전 재개 증거'],'operation_job':['recovery_epoch','idempotency_key','digest','approval_id'],'node_instance':['boot_id','recovery_epoch','ready'],'active_release':['generation','readiness'],'concurrency_lease':['recovery_epoch','fencing_token','UNKNOWN'],'transaction_attempt':['dispatch_state','UNKNOWN'],'idempotency_record':['request_digest','key_hash'],'async_job':['fence','transaction_attempt'],'audit_event':['outcome','operation_job_id']}.items():check('03 '+name,physical[name],terms)
for name,terms in {'연결 전':['TLS','primary','replica','차단'],'장애 감지':['checkout','readiness','격리','물리 연결 예산'],'외부 전환/복원':['이전 primary','복제/복원','recovery_required','새 epoch','CAS'],'커밋 불명':['digest','확정 미실행','새 실행/송신/ACK/permit 반환 금지'],'재준비·재개':['recovery_epoch','UNKNOWN','ACK','readiness','late']}.items():
 row=next(x for x in section.splitlines() if x.startswith('| '+name+' |'));check('정본 '+name,row,terms)
check('P11/D12 실제 인수',section,['P11/D12 필수 실물 증거','replica 거절','commit 응답 유실','새 효과 0','RPO/RTO','PASS 처리하지 않는다'])
result={'scope':'A 정적 원문-결정표 추적 검토; 문자열 검사 자체는 의미/제품 동작 증명 아님','sources':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},'checks':checks,'passed':sum(x['pass'] for x in checks),'total':len(checks),'manual_review':['단일 writer와 외부 HA 소유권 일치','장애 시 신규 권위 차단 및 미확정 효과 보존','외부 fencing/복제 증거 및 새 epoch의 기존 권위 연결','commit 불명 동일 키 조회, 부재 단독 재실행 금지','새 pool/노드 ACK/readiness 후 재개, 구 epoch 격리'],'product_acceptance':'NOT_RUN: P11/D12; P10 실제 수치/DDL 및 외부 증거 검증 수단 별도'}
result['status']='PASS' if result['passed']==result['total'] else 'FAIL'
(root/'docs/artifacts/r131-ha-recovery-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(result['status'],result['passed'],result['total']);assert result['status']=='PASS'

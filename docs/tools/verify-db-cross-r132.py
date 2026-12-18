#!/usr/bin/env python3
"""정본 전 원천 위치/관계 추적; 완전 의미 및 제품 실행과 구분한다."""
from pathlib import Path
from docx import Document
from hashlib import sha256
import json,re,zipfile
R=Path(__file__).resolve().parents[2]; A=R/'docs/artifacts'
def read(p):return json.loads(p.read_text())
def digest(t):return sha256(t.encode()).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
d=Document(next(R.glob('*03-Database*')))
mp={x['table']:x for x in read(R/'docs/reference/db-ui-mapping.json')['tables']}
old={x['table']:x for x in read(A/'r117-db-review.json')['sources']}
physical={}; logical={k:[] for k in mp}; features={k:[] for k in mp}; screens={k:[] for k in mp}
for ti in range(2,9):
 for ri,row in enumerate(d.tables[ti].rows[1:],2):
  key=row.cells[0].text.replace('schema_migration (논리)','flyway_schema_history'); assert key not in physical
  physical[key]=(ti+1,ri,row.cells[1].text)
assert set(physical)==set(mp)==set(old) and len(physical)==48
aliases={k:[k] for k in mp}; aliases['error_policy']=['config_version']
for ti in range(9,22):
 for ri,row in enumerate(d.tables[ti].rows[1:],2):
  name,target=map(str.strip,row.cells[0].text.split('→')); targets=target.split(' / '); assert set(targets)<=set(mp); aliases[name]=targets
  for k in targets:logical[k].append({'name':name,'table':ti+1,'row':ri,'sha256':digest(row.cells[1].text)})
for ti,col,store,count in [(44,2,features,96),(45,1,screens,42)]:
 assert len(d.tables[ti].rows)-1==count
 for ri,row in enumerate(d.tables[ti].rows[1:],2):
  for token in set(re.findall(r'\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b',row.cells[col].text)):
   assert token in aliases,(token,ti,ri)
   for k in aliases[token]: store[k].append({'id':row.cells[0].text,'table':ti+1,'row':ri})
# source-level closure: managed library history has no custom column/constraint design or mutable UI action.
config=(R/'docs/config/configuration.md').read_text(); assert all(s in config for s in ['Flyway history는 `flyway_schema_history` 단일 권위','runtime DDL','자동 `repair`','읽기 전용','별도 migration history/설치 상태 테이블은 만들지 않고'])
assert 'Flyway schema history의 version/checksum/installed_on/success' in physical['flyway_schema_history'][2]
assert mp['flyway_schema_history']['operation'].startswith('읽기 전용')
for k in ('oauth_consent','oauth_authorization_code','oauth_token_family'):
 assert 'OAU-002: 1차 자체 OAuth에서는 후속 범위 전용' in physical[k][2]
 assert '현재 조작 없음' in mp[k]['ui']
 for a in logical[k]:assert '후속 범위 전용' in d.tables[a['table']-1].rows[a['row']-1].cells[1].text
# These 3 are still open: conditional future subject/constraint design and all forbidden input paths not independently verified.
remaining={
 'admin_user':'로그인 ID 정규화·검색과 권한 회수 전용 조회/변경 계약 대조', 'admin_ui_preference':'허용 JSON 필드·환경/화면 코드 검증 및 UI 저장 경계','admin_role':'보호 그룹·마지막 관리자 및 권한 범위 변경의 정확 상태 제약','admin_role_permission':'정규화 UQ 및 NULL scope·DENY와 고정 action 연결','admin_user_role':'중복/기간 경합·회수 권위와 범위 교집합','admin_session':'kind별 필수/금지 필드와 세션/RESET 인가', 'config_object':'kind/코드·활성 포인터 및 scope root 조건부 제약','config_version':'전체 typed schema와 영향 API digest/closure','api_access_grant':'활성 grant/기간·scope·조건의 권위 및 조회 범위','approval_request':'전체 digest canonicalization 및 승인 정책/영향 API 결박','audit_event':'보호 메타 목록과 역사 조회/삭제 보존','release_snapshot':'전체 manifest/hash 및 활성 전환 불변조건','config_reference':'관계 슬롯별 UQ/NULL·환경/소속·순환 의미','active_release':'활성 전환과 회수/복구 epoch 트랜잭션 연결','operation_job':'kind별 typed payload와 결과/멱등 권위','operational_override':'대상 유형/기간·메시징 실패 처리 및 권한','endpoint_health':'관측 유형/TTL·상태·UI 미관측 구분','operational_event':'인증 사건과 incident의 타입별 안전 메타','rate_counter':'scope/mode/window의 권위 키·상한 및 UI 의미','concurrency_lease':'점유/종료 증거와 UNKNOWN 복구·권한','oauth_client':'전체 Client 조건부 정책 및 Excel/이관 계약','oauth_client_secret':'비밀 발급/교체/폐기 권한·동시 변경과 UI 전체 조작','oauth_consent':'후속 주체 FK 및 현재 금지 경로 전체 검수','oauth_authorization_code':'후속 조건 유지 및 현재 금지 경로 전체 검수','oauth_token_family':'후속 조건 유지 및 현재 금지 경로 전체 검수','oauth_token':'형식별 CHECK/회수·발급/조회 권한','oauth_external_cache':'cache key scope·fence와 갱신 명령 전체 계약','crypto_key_ref':'목적·버전·보존/키 회전 권위 및 UI 매핑','certificate_profile':'용도별 필수/금지/XOR·교체와 참조 보호','transaction_trace':'시점·원천/대상 상태·OFF 권한·전체 조회 필드','transaction_step':'선택 기록 정책·복합 참조·상세 조회 계약','transaction_attempt':'송신 의도/증거·leg별 status·원천 완료/결과 불명','async_job':'kind별 제약·복구/실패 격리와 전체 동작','async_payload':'암호화 envelope/TTL/보호 조회와 상한 계약','idempotency_record':'MESSAGE_SOURCE 정확 namespace/identity와 충돌·결과 참조','reprocess_request':'재처리 증거·승인·권위 상태 및 실행 경계','transaction_payload_log':'leg/attempt 및 mode별 CHECK·검색/보호','runtime_log_event':'보호 상세와 mode·보존/조회 의미','retention_hold':'scope별 보호 기간·정리 경합 및 권한','node_instance':'복구 epoch/boot/readiness·노드 제어/조회 전체','node_deployment_status':'영역별 ACK/attempt 상태와 안전 표시','system_setting':'bootstrap/권위 설정 vs 불변 revision 구분 및 key별 계약','operation_artifact_chunk':'manifest 완성·보호 chunk/TTL 및 권한','admin_menu':'트리/route/revision·보호 그룹·삭제 검증','admin_menu_action':'고정 catalog/action와 역할 인가 및 migration 교차 검증','config_change':'증분 manifest/RETIRE/세대·closure 검증','node_cache_state':'영역/boot/세대/digest 및 최신 ACK·권한'}
rows=[]
for k,(ti,ri,txt) in physical.items():
 row={'id':k,'source':{'table':ti,'row':ri,'sha256':digest(txt)},'mapping':mp[k],'logical_rows':logical[k],'feature_trace':features[k],'screen_trace':screens[k],'prior_semantic_observation':old[k]['checked_contract'],'state':'PARTIAL','remaining':remaining.get(k,'')}
 if k=='flyway_schema_history':row.update(state='PASS',remaining='',reason='03 §6.3/6.4 및 설정 §3 단일 Flyway 소유 스키마·version/checksum/success, 별도 테이블 금지, migration 전용 role/잠금, runtime 읽기 전용과 실패 기본 차단, 설치 CLI/관리 진단 읽기 전용. 라이브러리 소유 컬럼/제약은 임의 설계하지 않으며 실제 Flyway DDL은 QS-11/P01/D01 인수.')
 rows.append(row)
assert len(remaining)==47
mnotes=['Adapter protocol별 조건부 필드·보호 자산·전체 typed DTO','9 조합 및 route compiler·전체 참조 및 승인 digest','안정 원천 namespace·identity 및 dedup/outcome 권위','송신 의도/확정·원천 완료와 선택 진단/로그 OFF','실패 payload/재처리 권위와 DLQ/DLT 확인','엄격 scope/점유 및 bounded memory 관측','boot/generation/TTL·노드 제어/ACK와 복구','승인·RBAC·감사·Excel/직접 호출 권한','결과 확인/재처리/원천 완료·노드 명령 종단']
mt=(R/'docs/reference/db-ui-mapping.md').read_text(); cross=[]
for i,note in enumerate(mnotes,1):
 mid=f'M{i:02}'; assert mid in mt; cross.append({'id':mid,'state':'PARTIAL','source':'db-ui-mapping.md '+mid,'remaining':note})
docs=[]
for f in sorted([*R.glob('*.docx'),R/'docs/reference/catalog-ui-design-r106.docx']):
 with zipfile.ZipFile(f) as z: assert z.testzip() is None; media=[n for n in z.namelist() if n.startswith('word/media/')]
 doc=Document(f); docs.append({'file':str(f.relative_to(R)),'sha256':sha256(f.read_bytes()).hexdigest(),'paragraphs':len(doc.paragraphs),'tables':len(doc.tables),'media':len(media),'container_integrity':'PASS','full_visual_semantic':'OPEN'})
result={'scope':'G11 48 물리/79 논리/96 기능/42 조회 구조 및 기존 의미 관찰의 현재 원문 위치 재연결; 9 M 잔여 명시. 실제 DB/운영 UI 실행 아님','physical_sources':rows,'cross_contracts':cross,'physical_count':48,'logical_count':sum(len(d.tables[i].rows)-1 for i in range(9,22)),'feature_trace_count':96,'read_trace_count':42,'documents':docs,'passed_G11':1,'remaining_G11':56,'product_execution':'NOT_RUN'}
dump(A/'r132-db-cross-review.json',result)
print('48 physical, 79 logical, 96 feature, 42 read, 9 cross; 4 Word containers; G11 static 1/57')

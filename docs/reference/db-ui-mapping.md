# DB 물리 테이블–업무–관리 화면 연결 계약

03 §6.3~6.3.3의 물리 원천 60개를 연결한다. 기존 48개(제품 47개와 Flyway 이력)와 통계·저널·실행 원천 11개와 관측 이력 1개를 합산한 수다. 이 표는 **화면/소유권 설계**이며 실제 화면 구현·권한 승인·DDL 인수 증거가 아니다. 관리 UI는 테이블 편집기가 아니다. 행위의 서버 권한·보호·감사·revision 및 기존 01~03의 업무 계약을 적용한다. 화면명이 기존 원천과 다르면 동일 업무의 기존 상세/탭/조작으로 구현하고 별도 메뉴를 임의 생성하지 않는다. 설치 상태는 Quick Start CLI/관리자 시스템 진단의 읽기 전용 상태로 연결한다. 원문 비밀, 내부 lock, hash, 암호문, lease 및 이력에는 직접 등록/수정/삭제 버튼을 제공하지 않는다.

| 물리 테이블 | 책임 패키지 (io.utililabs.jag 하위) | 연결할 UI/설치 경로 | 허용 관리 형태 | 일관성 경계 |
|---|---|---|---|---|
| dashboard_observation | operations.monitoring | 대시보드 날짜별 이력·내려받기 | 권한 범위 내 조회만 | 환경·대상·지표·UTC 5분별 확정 표본, 중복 거절·기간 만료 |
| admin_user | admin | 관리자 계정 / 내 계정 | 관리 명령 | 보안 epoch |
| admin_ui_preference | admin | 목록 컬럼·개인 설정 | 본인 범위 변경 | 사용자별 캐시 폐기 |
| admin_role | admin | 권한 그룹 | 관리 명령 | 보안 epoch |
| admin_role_permission | admin | 권한 그룹 상세 | 인가된 권한 변경 | 보안 epoch |
| admin_user_role | admin | 관리자 계정 / 권한 그룹 | 인가된 배정·회수 | 보안 epoch |
| admin_session | admin | 내 계정 / 관리자 계정 세션 | 보호 조회·종료 | 세션 fence |
| config_object | configuration | Adapter·거래·정책·공통 코드/메시지 | 후보 등록/참조 | release |
| config_version | configuration | 각 설정 상세 / 변경 이력 | 새 revision 후보 | release |
| api_access_grant | apicatalog | 거래 사용 권한 / 신청 승인 | 승인된 부여·회수 | 권위 grant/fence |
| approval_request | approval | 거래 신청 내역 / 승인 관리 | 승인·반려·취소 명령 | 권위 상태 |
| audit_event | audit | 관리자 작업 이력 | 보호 조회 | 이력 불변 |
| release_snapshot | configuration | 설정 적용 이력 | 불변 manifest 조회 | release |
| config_reference | configuration | 설정 상세의 참조 관계 | 후보 참조 검증 | release |
| active_release | configuration | 설정 적용 이력 / 인스턴스 | 전용 활성화 명령 | release |
| operation_job | operations | 설정 적용 이력 / 이관 / 업무별 시험 | 유형별 명령·결과 조회 | 권위 job/fence |
| operational_override | operations | 서비스 통제 | 통제·예약·취소 | 통제 epoch/fence |
| endpoint_health | operations | Adapter 운영 상태 / 인스턴스 | 관측 조회·승인된 재검사 | 관측 TTL |
| operational_event | operations | 운영 상태 / 알림 이력 | 안전 조회 | 관측/이력 |
| rate_counter | traffic | 호출량·부하 관리 / 운영 상태 | 집계 조회 | 권위 counter |
| concurrency_lease | traffic | 호출량·부하 관리 / 운영 상태 | 점유·진단 조회 | 권위 lease/fence |
| oauth_client | oauth | Client 관리 | 인가된 등록·변경·회수 | 보안 epoch/release |
| oauth_client_secret | oauth | Client 관리 상세 | 일회 발급·교체·폐기 | 보안 epoch |
| oauth_consent | oauth | 후속 자체 OAuth 전용; 현재 조작 없음 | 1차 생성·변경·회수 금지 | 후속 권위 인증 상태 |
| oauth_authorization_code | oauth | 후속 자체 OAuth 전용; 현재 조작 없음 | 1차 발급·소비·조회 조작 금지 | 후속 권위 일회 소비 |
| oauth_token_family | oauth | 후속 자체 Refresh 전용; 현재 조작 없음 | 1차 생성·폐기 조작 금지 | 후속 보안 epoch |
| oauth_token | oauth | 토큰 관리 | 보호 조회·폐기 | 권위 폐기 상태 |
| oauth_external_cache | oauth | Adapter 인증 상태 / 인증 이력 | 안전 메타·허용된 갱신 | TTL/credential version |
| crypto_key_ref | keymaterial | 키·인증서 관리 | 보호 등록·교체·폐기 | release/보안 epoch |
| certificate_profile | keymaterial | 키·인증서 / Adapter 참조 | 허용된 참조 설정 | release |
| transaction_trace | transaction | 거래 로그 | 권한 내 조회 | 필수 기록 권위 |
| transaction_step | transaction | 거래 상세 처리 단계 | 권한 내 조회 | 이력 불변 |
| transaction_attempt | transaction | 거래 상세 송신 시도 | 권한 내 조회 | 이력 불변 |
| async_job | asyncjob | 거래 상세 / 비동기 전달 | 허용된 취소·재전송 | 권위 job/fence |
| async_payload | asyncjob | 거래 상세 보호 데이터 | 제한 보호 조회 | 내구성 원천 |
| idempotency_record | asyncjob | 거래 상세 / 작업 결과 | 안전 결과 조회 | 권위 멱등 |
| reprocess_request | transaction | 거래 상세 재처리 | 인가된 별도 요청 | 권위 상태 |
| transaction_payload_log | transaction | 거래 로그 상세 | 기록 모드별 보호 조회 | 이력 불변 |
| runtime_log_event | logconfig | 로그 설정 관리 / 운영 진단 | 제한 조회·보존 명령 | 이력 불변 |
| retention_hold | logconfig | 로그 보존 및 정리 | 인가된 보존 예외 | 권위 보존 상태 |
| node_instance | operations | 인스턴스 관리 | 상태 조회·허용 조작 | boot/fence |
| node_deployment_status | configuration | 설정 적용 이력 / 인스턴스 | 노드별 ACK 조회 | 권위 ACK |
| flyway_schema_history | bootstrap | 설치 상태 / 시스템 진단 | 읽기 전용; CLI migration | migration 권위 |
| system_setting | configuration | 환경 공통 설정 / 설치 상태 | 형식화된 설정 명령; bootstrap 비밀 제외 | 유형별 release/권위 |
| operation_artifact_chunk | operations | 설정 이관 / 시험 상세 | 권한 내 완성 산출물 | 권위 manifest |
| admin_menu | admin | 메뉴 관리 | 표시·배치 변경 | 관리자 탐색 캐시 |
| admin_menu_action | admin | 메뉴 / 권한 그룹 상세 | 읽기 전용; 제품 migration | 불변 행위 계약 |
| config_change | configuration | 설정 적용 이력 | 증분 manifest 조회 | release |
| node_cache_state | configuration | 인스턴스 / 설정 적용 이력 | 영역별 세대·digest·상태 조회 | 권위 ACK |
| journal_gap | transaction | 거래 로그 조회 / 인스턴스 관리 | 회수 불가 범위·사유 조회 | I2 · 노드·부팅 세대·저널 순번 구간 |
| api_usage_hourly | transaction | 거래 통계 | 시간별·시간대별 집계 조회 | I7 · 최초 결과 확정과 같은 적재 트랜잭션 |
| api_usage_daily | operations | 거래 통계 | 일별 집계 조회 | I7 · 날짜별 단일 집계와 지연 적재 재집계 |
| api_usage_monthly | operations | 거래 통계 | 월별·연별 집계 조회 | I7 · 일 집계 보정 후 해당 월 재집계 |
| api_usage_gap | transaction | 거래 통계 | 누락 구간·사유 조회 | I7 · journal_gap의 시간 구간 투영 |
| schedule_fire | asyncjob | 스케줄 관리 / 실행 현황 조회 | 회차·누락 확인 | J3 · 스케줄과 예정 시각으로 회차 중복 차단 |
| job_run | asyncjob | 실행 현황 조회 / 거래 로그 조회 | 실행·중지·취소·재처리 | J3 · 실행 키·슬롯·임대·세대 검증 |
| job_run_event | asyncjob | 실행 현황 조회 | 소유권·인계 이력 조회 | J3 · 실행 ID와 세대별 불변 사건 |
| job_run_file | asyncjob | 실행 현황 조회 | 파일 결과 확인·승인된 범위 재처리 | J4 · 파일 중복 수집 방지와 완료 확인 |
| job_run_record | asyncjob | 실행 현황 조회 | 레코드 결과·대사·재처리 | J5 · TGT 결과와 SRC 갱신 분리 |
| job_record_key | asyncjob | 실행 현황 조회 | 중복 판정 결과 조회 | J5 · 레코드 멱등 키와 처리 증거 대조 |

**C228~C232 추가 연결:** [용량 계약 §5](adapter-capacity-contract.md)의 설정은 기존 config/release 및 traffic_policy 논리 원천, 엄격 전역 업무 한도는 기존 rate_counter/concurrency_lease, 설정 ACK는 node_cache_state/node_deployment_status를 사용한다. 실시간 local gauge/metric DB 원천 추가 금지. 전역 물리 연결 강제 필요 및 기존 lease 표현·정확한 schema key는 P10 미결. 이 용량 계약에 따른 물리 원천 추가는 없다.

## 검수
D01에서 물리명/컬럼/제약과 소유 Repository를 고정하고 D02~D11에서 각 행을 실제 route/action/API·권한·조회/명령·시험 ID에 연결한다. 동일 물리 테이블을 여러 업무가 사용하는 것은 가능하지만 쓰기 권위는 하나다. 실물 migration, 실제 UI 접근/보호, 참조 무결성, 동기화 결과는 D12에서 확인한다. 기존 G11의 48행은 이력 비교 기준이다. 추가 11행도 해당 묶음에서 실제 인수하고 I8에서 누락 여부를 대조한다. 6.3 물리와 6.4 논리 사전의 누락을 따로 해석하지 않는다. 동일 원천의 권위/보호는 6.3의 최신 조건과 6.4의 상세 필드를 함께 적용하며 중복 저장을 만들지 않는다. OAU-002 3개 원천(인가 상태·Refresh Family·업무 IdP 연계)은 04 U66으로 1차 운영 원천이며 Client·인증 정책·토큰 관리 화면이 조작한다. [r132 교차 검수](../artifacts/r132-db-cross-review.json).


### 원천 명칭 및 세대 재구성 검수(r107)

- 03 §6.3 `error_policy`, §6.4 `response_policy`, UI-13 읽기 모델의 `error_policy`는 같은 응답 정책의 논리 명칭이다. 물리 `config_version`과 기존 RESPONSE 계열 계약을 재사용한다. 별도 테이블/중복 정책 엔진을 만들지 않는다. 화면 표기는 기존 “응답 코드 관리”를 유지한다. `python docs/tools/verify-db-trace.py`로 79개 논리 매핑, 96개 기능 행, 42개 조회 원천 참조를 검증한다. 전체 열/제약의 의미 또는 물리 DB 검수와 구분한다.
- **거래 ID의 환경 공통 원천(C246, r117 03 §6.3 직접 정정):** 현재 `system_setting` 값에서 과거 세대를 재구성하지 않는다. 기존 `config_object/config_version`과 `config_reference`의 불변 환경 설정 revision을 사용한다. 검증·컴파일·rollback은 아래 기준을 적용하며 물리 테이블을 추가하지 않는다.

**C234 전체 실행 평면:** [통합 표준 §3.3](development-standards.md#33-전체-실행-평면-db-최소화-및-기능별-동기화-계약-c234)을 단일 원천으로 사용한다. Q0~Q5의 DB 접근 사유와 19개 모듈 cache/권위/UI, 노드군 접속·수집 예산을 기존 소유권 및 48개 원천과 함께 적용한다. 새 DB 권위 또는 별도 캐시 모듈을 생성하지 않는다.


**C235~C237:** [용량 보호 §5.6](adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237) NC01~17. node_instance membership/boot/readiness·system_setting/승인 프로파일·config_version 정책·node_cache_state/ACK·rate_counter/concurrency_lease 권위 점유 및 operation_job/audit 연결. 등록 수/계산 용량은 파생값으로 중복 저장하지 않는다. 실시간 projection은 bounded memory, 기존 권위 조회는 별도. 신규 물리 원천 없음.

### C239~C241 운영 보호·파일 로그 원천 연결

[OP01~16](adapter-capacity-contract.md#58-운영-보호-및-설정-추천의-추가-상세화-c240): 업무 설정은 기존 config_object/config_version/config_reference, 실제 membership은 node_instance, 정책/권위는 기존 호출량/lease 및 승인된 attempt, 후보 비교/이관은 operation_job 등 기존 원천만 사용한다. 0대에서 일반 설정 저장 가능, 노드 예외는 실제 인가 대상 필요. 실시간 편중/용량/로그 상태/시각 및 원인 후보는 메모리 projection(기존 허용 사건 기록만 영속); 별도 통계 테이블 없음. [FL01~05](operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241)의 레벨/보존은 기존 논리 log_policy와 operation_job, 파일 상태는 관측, 실제 파일은 노드 파일시스템. 산출·가정·경로·원문/ACK를 설정 업로드로 저장하지 않는다. 48개 물리 원천 유지, 신규 정확 필드 미승인 시 P10 차단 유지.

**C246~C249:** [AP02·AP03·LC02·D246](operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248)의 거래 ID 불변 revision, approval_request 결정·audit, operation_job/operational_override의 노드 명령 권위를 적용. 별도 테이블 추가 없음; exact typed schema/action/P10 인수는 별도.

**C250:** [통합 표준 §3.1.1](development-standards.md#311-공통-설정-동기화-및-안전-폐기-c250)의 권위 원천 및 경합 계약을 기존 48개 원천에 적용한다. 등록 객체 폐기는 현재/후보 참조, 실제 대상 ACK/fence 및 보유 자원 검증 후에만 허용.


## 현행 권위 설계 구체화 — G11/P10 사전 계약 (r117)

기존 48개 물리 원천과 기능 범위를 그대로 사용한다. 아래 필드명·식별 방식은 **권장 구체 구현안**이다. 업무 불변조건은 필수이며, wire·DDL 이름과 형식은 실제 P10 계약 고정 시 호환성과 검증 근거를 확인한다. 승인된 정책을 다시 결정하지 않는다. 별도 캐시 서버/통계 DB/중복 원천은 추가하지 않는다.

| 설계 항목 | 권장 저장 구조·정합성 | 적용/실패 및 UI |
|---|---|---|
| 환경 거래 ID | 기존 환경별 config root에 단일 불변 설정 revision(신규 논리 kind 후보 `ENV_TX_ID_POLICY`, 고정 업무 코드 `DEFAULT`). `document.transaction_id_candidates` 배열에 `item_id`, `item_version_id`, `enabled`, `sort_order`; 동일 item·순위 중복 금지, 요청 방향·허용 용도 검증. 거래의 명시 override는 해당 거래 revision에 별도 저장. 모든 item은 동일 환경의 정확 revision을 config_reference에 연결. | snapshot에 환경 root revision을 필수 포함, 거래 override가 없을 때 해당 순서 컴파일. 미확정/누락된 참조는 준비 실패. 대표 ID 미추출 시 내부 UID 사용. 환경 공통 값 변경→영향 거래 재승인→동기화; 0대는 대기. trace의 extraction_config_revision은 실제 적용된 정의로 해석 가능해야 한다. 과거 system_setting 이관은 검증된 현재 값으로 새 후보를 만들고 이전 불변 이력은 추정하지 않는다. |
| 명령코드별 값 검증 (04 U67) | 03 §6.4의 기존 논리 문서 `cel_script`(→config_version)에 `command_item`(VALUE_ITEM 코드)·`cost_limit`, `cel_rule`에 `commands`[]·`item_code`·`rule_kind`=REQUIRED/ALLOWED/TYPE/LENGTH_EXACT/LENGTH_RANGE/REGEX/COMPOSITE/CEL·`rule_params`(allowed[]·data_type·exact·min·max·length_unit=CHAR/BYTE·regex·logic=AND/OR·terms[2~5]·when{item, op, value})·`expression`·`error_code`·`safe_message`. 구조화 규칙의 `expression`은 서버가 생성해 저장하고 화면은 읽기 전용으로 보인다. 참조 VALUE_ITEM은 정확 revision을 config_reference로 연결. | 후보 검증에서 참조·명령코드 중복·RE2·비용·길이 단위와 항목 인코딩 조합을 검사하고 `명령코드 → 규칙 배열` 불변 맵으로 컴파일해 snapshot에 포함한다. 거래 중 DB 조회·재컴파일 없음. TCP 실패 응답은 SRC Adapter revision의 `errorTemplate`(M01 TCP typed field)을 쓴다. Excel·이관·관리 API는 같은 compiler로 검증한다. |
| 승인 대상 | 별도 저장 없음(04 U102). 승인 대상 메뉴 목록은 제품 코드 상수이고 누가 승인하는지는 `admin_role_permission`의 `approve` 행위다. 환경·메뉴별 승인 정책 revision(`APPROVAL_POLICY`)은 만들지 않는다. 관리 메뉴 저장은 시스템 결정으로 기록한다. | 정책 미확인 상태가 없으므로 승인 필수 폴백도 없다. 권한 판정 실패는 거부. |
| 승인 결정 | approval_request의 불변 요청 payload에는 기준 운영 버전(`base_generation`), 영향 대상 revision/digest, 원천/영향 메뉴 코드를 결박한다. 승인 정책 버전은 없다(04 U102). 요청 digest에 결정 결과를 뒤늦게 추가하지 않는다. 결정 구분용 필드 후보 `decision_kind=HUMAN/SYSTEM`은 미결 NULL, HUMAN은 approver 필수, SYSTEM은 approver NULL 및 기존 audit_event.actor_kind=SYSTEM. `HUMAN`이고 요청자와 승인자가 같으면 즉시 승인이다. 관리 메뉴 저장과 그 영향 거래 재승인은 `SYSTEM`이다. 반려/취소/승인은 CAS. | 승인/적용 권한 독립. 즉시 승인은 그 메뉴의 `approve` 권한만 본다(그룹 이름으로 판단하지 않음). 승인 뒤 참조가 바뀌면 적용할 때 다시 확인한다(엔진 적용 묶음 규칙 R4); 현재 상태에 대한 동일 요청 재조회. 요청·결정·동기화 이력 분리. 보호/회수 우회 금지. |
| 캘린더 | `config_object`(유형 `CALENDAR`, 코드 `CAL-용도-4자리`) · `config_version` document: `weekend_days`[], `extra_holidays`[], `years`{연도: [{`date`, `kind`=BIZ/HOLIDAY/WEEKEND, `name`, `source`=AUTO/MANUAL}]}. 기본값(평일·주말)과 다른 날짜만 저장한다. 스케줄 document가 캘린더 revision을 config_reference로 참조한다. 새 테이블 없음(04 U102). | 저장이 곧 적용. 연도 생성·날짜 지정·엑셀 올리기는 모두 새 revision이고 같은 검증기를 쓴다. 등록되지 않은 연도의 회차는 만들지 않고 알림을 낸다. 쓰는 스케줄이 있으면 사용 중지·삭제를 거절한다. |
| 계정 ID | 기존 login_id VARCHAR(64) UQ 유지. 권장 정규화: ASCII 영문·숫자 1~64자, Locale.ROOT 소문자 기준, 공백/제어문자 거절, 사용자 개인정보와 분리된 계정 코드. 실제 충돌·이관 대상은 사전 검사, 충돌 시 자동 병합/변경 금지. 사번/이름/연락처/조직 AEAD 및 기존 HMAC 정확 검색 유지. | 저장/검색/로그인 동일 정규화, 비개인 코드만 일반 부분 검색. UI는 입력 가능 형식/중복/이관 오류 표시, 원문 PII 노출 금지. 기존 비밀번호·MFA·세션 fence는 유지. 기존 계정의 자동 변경은 금지. |
| 권한/참조 키 | admin_role_permission은 기존 role_id·action_code·menu_code·scope_kind·scope_ref의 정규화 identity에 ALLOW/DENY를 결합, 동형 중복 및 NULL 우회 방지(UQ 또는 정규화 키). 권한 그룹/행위/범위 교집합과 DENY 우선은 기존 권위. config_reference는 SNAPSHOT 항목(snapshot_id,object_id) 및 관계(from_version_id,relation_kind,slot,object_id,to_version_id)의 구분 CHECK·별도 고유 제약 후보; 대상 revision의 실제 root/환경 일치. | 한 그룹에서 가져온 행위와 다른 그룹에서 가져온 범위를 곱집합으로 허용하지 않는다. 참조 및 스냅샷 행의 구분 위반·타 환경·잘못된 revision 거절. 참조의 역사 보존과 현재 실행 사용처를 구분. 실제 SQL 제약과 NULL 경합은 P05/P10. |
| 엄격 rolling | 기존 rate_counter의 scope_key+mode에 대해 rolling 창별 단일 연속 권위 행을 권장(고정 window_start 표현, 달력 quota와 분리). 정책 버전은 새 row로 한도를 초기화하는 키가 아님. DB 단조 논리 시각으로 최근 1초/60초의 허가 이력 유지; 실제 송신 시도 직전 모든 강제 scope의 교집합을 원자 결정. 승인된 상한에서 필요한 이력 크기와 DB 접근 비용 검증. | 1초/60초는 서로 다른 상한, ingress token bucket/일월 quota와 독립. 낮아진 정책으로 교체 시 기존 창 허가를 유지하고 새 허가 중지. 결과 불명/이미 송신한 시도는 임의 환불 금지. 관측 카운터는 권위 아님. 예약 최적화는 안전성 입증 전 비활성. UI에 범위·단위·실효 상한·현재 관측과 권위 상태 구별. |
| 노드/Health | node_instance의 node_id/boot_id/환경/세대, endpoint_health의 endpoint_id/node_id/adapter_version_id/boot_id/generation/valid_until을 모두 대조. 노드의 실시간 probe/연결/활성 상태는 메모리 projection을 우선하고 기존 endpoint_health는 승인된 권위 복구/필수 상태 변경·제한 checkpoint만 사용한다. | UI 조회/거래 요청마다 DB나 노드 fan-out 금지. 이전 boot·revision·TTL·시험 결과는 현재 Health 성공으로 취급하지 않는다. 최초 적용 전 node_instance.applied_snapshot_id/generation NULL, Ready=false 및 ACK 없음(03 r121). 준비 실패는 현재 안전 세대 유지, DB 권위 상실은 해당 강제 기능 fail-closed. |
| 중지/폐기 | SD01~09의 활성 root, config_reference, 실제 대상 boot/generation/digest ACK, domain 상태, 진행·미확정·보호 자원을 권위에서 재검사. 폐기 후보/승인 및 적용은 기존 config_change RETIRE/tombstone 경로. 물리 이력 삭제나 임의 ACK 위조 금지. | 관리 UI의 사용중지/동기화/삭제를 각각 구분. 0대, 부분 ACK, heartbeat 유실, 신규 노드 미적용, 참조 추가 경합, 권한 회수는 폐기 차단. 보안 즉시 회수는 기존 별도 fence. |
| 제한 운영 조회(복구 조치) | 기존 transaction_trace/async_job/transaction_attempt/concurrency_lease의 안전 메타만 읽는 별도 인가 projection; payload/일반 로그 원문 조인 금지. 필요한 별도 읽기·조치 권한은 기존 catalog에서 P10 고정(일반 log.read로 대체 금지). | 거래 로그 제한 운영 탭과 거래 상세의 인가 이동. 상세 로그 OFF여도 최소 거래 이력 행은 일반 목록·검색·Excel에 보이며 상세만 '상세 없음'(04 U81). 원업무 결과 불명과 Callback 전달 실패 분리, 증거 없는 permit 반환/재처리 금지. |

**DB 설계 검수 기준:** `docs/artifacts/r117-db-review.json`의 48개 원천별 설계 관찰과 확인 조건을 참조한다. 실제 DDL 실행·인덱스 경합·권한 부정 시험은 D/P 인수이며, 기존 정본의 물리 컬럼 정의와 신규 정확 wire에 미결이 있으면 해당 범위만 개발 차단한다. 위 표는 기존 03의 상반된 저장/정책 표현보다 최신이며 기존 03의 다른 컬럼·제약·보존을 삭제하지 않는다.

## 메시징 권위 스키마 및 API 계약 (C255~256)

01 MSG-01~11, 02 4.02~05/4.13~14의 상세 연결이다. 물리 원천은 기존 48개 우선 재사용; 아래는 정적 필드/권위 계약이며 DDL/API 경로/정확 권한 catalog는 P10에서 확인한다. 기존 저장 트랜잭션, revision, 요청 멱등, 승인·감사·동기화를 재사용한다.

| ID | 권위 원천 / 정적 값 | 관리자 행위 및 실패 경계 |
|---|---|---|
| M01 | config_object/config_version/config_reference: Adapter direction, protocol HTTP/HTTPS/TCP/KAFKA/RABBITMQ 불변(검토 UI의 HTTP는 HTTP/HTTPS 계열 선택이며 저장값 구분 유지), endpoint 목록, credential/certificate ref, 설정 revision/digest. Kafka SRC topic/group/offset/worker/batch, TGT topic/key/confirm; Rabbit SRC vhost/queue/prefetch/consumer, TGT vhost/exchange/routing key/persistent/confirm; TCP(04 U66) 공통 framing/length 위치·크기·형식·byte order·범위/delimiter/fixed length/payload format/charset/max frame/frame timeout/TLS·mTLS 인증서 ref, SRC 전문 코드 위치·길이/CIDR/최대 연결/ack frame/오류 응답 전문(`{CODE}` 1회, 04 U67), TGT endpoint 1~16/연결 방식·풀/응답 매핑·거래 ID 추출 ref/in-flight/분산/연결·응답 timeout/keepalive/재연결 간격/Health 방식·Heartbeat frame(기존 typed adapter config 재사용, 신규 테이블 없음). 반대 유형 필드 금지; 비밀 원문 없음. | 공통 등록/수정/복사/Excel/이관. 복사 ID/비밀 ref 재선택, 수정 시 유형 불변. connection test는 업무 송수신 금지. 필드 오류·충돌은 전건 미저장. |
| M02 | 거래 config_version + config_reference: source/target ID+revision, destination/topic/queue 및 유형별 match, 업무 인가와 정책 refs. HTTP-only field는 해당 leg만. | 16개 조합(04 U66), 참조/route 충돌·비활성 후보 검증, 모든 변경 승인. 데이터에 의해 임의 broker/destination 변경 금지. |
| M03 | idempotency_record: 안정 source namespace/identity + digest, 결과 상태/attempt ref; 기존 UQ에 정확 scope 포함. | 같은 완료는 source 완료만 재시도, 충돌/UNKNOWN 차단. tag/offset 단독을 전역 키로 사용 금지. |
| M04 | transaction_trace: source UID·protocol·identity·원천 완료 권위; transaction_attempt: 실제 송신별 intent/outcome·confirmation evidence·epoch. 필요한 루트/attempt 상태는 동일 권위 트랜잭션으로 반영. transaction_step은 선택 진단만. | NOT_SENT/CONFIRMED/FAILED/UNKNOWN과 source ACK/commit 결과 구분; OFF에서도 필수 복구 상태 유지. |
| M05 | async_job/async_payload: 기존 내구 작업·보호 payload, 명시 수용/송신 결과; reprocess_request: 원 UID, digest, 새로운 attempt, 증거/승인. | 실패 조회/재처리, 미확정은 권위 증거 없는 실행 금지. DLQ/DLT 확인 전 원천 완료 금지. 민감 데이터 권한 및 보존. |
| M06 | rate_counter/concurrency_lease: strict 범위/소유 generation·점유 상태; local gauge/lag/depth는 메모리. | 실시간 UI는 snapshot 재사용; 관측 불가와 0 구별, 권위 결과 없는 점유 반환 금지. |
| M07 | node_instance/node_deployment_status/node_cache_state/endpoint_health: boot/generation/valid_until, 준비/ACK. operational_override: 제어 대상 node+Adapter. | 중지/drain/flush/restart와 설정 사용 중지 구분, 부분 적용·재합류 표시, shared resource 영향 확인. |
| M08 | approval_request/operation_job/audit_event 및 기존 RBAC catalog: 변경·시험·제어·재처리 별도 action/scope/권위 결과. | 메뉴 표시와 서버 인가 분리, 직접 호출/Excel 우회 거절. 승인 대상 규칙(AP01)/동기화/안전 폐기 적용. |

오류는 검증/권한/충돌/미적용/결과 미확인/관측 불가를 분리한다. 이 표는 물리 제약의 실행 검증이나 신규 권한 부여가 아니다. P10에서 기존 UQ/FK/필드 용량의 수용성 실패 시 사용자 확인 후 변경한다.

**업무 유형 공통 거절 경계:** 물리 코드 allowlist는 HTTP/HTTPS/TCP/KAFKA/RABBITMQ(TCP는 04 U66, TLS 여부는 TCP 설정의 연결 보안으로 구분), 검토 계열은 HTTP/TCP/KAFKA/RABBITMQ로 제한한다. 누락·미지원 값은 단건/Excel/이관/설정 compiler에서 오류로 반환하고 기존 활성 객체 유형은 불변이다(비활성 후보도 포함). 거래의 두 Adapter 참조는 각각 확인된 방향·유형·revision으로 해석하며 미확인 참조를 HTTP로 치환하지 않는다. 기존 읽기 전용 HTTP 표본은 원문 행과 일치하는 경우에만 검토 계열을 표시하며 완전한 typed 권위·수정 가능성의 증거는 아니다. 실제 DB CHECK/UQ 및 관리 API 직접 호출·활성 설정의 오류 주입은 D02/D03/D12 실물 인수로 유지한다.

**M01/M02 정적 입력·조건 계약 — UI/Excel/이관/관리 API 공통 검증 (R123-12/13/14):** 아래는 기존 MSG-03~05의 이름/타입·조건을 확정하는 정적 계약이다. 운영 DTO의 신규 필드명이나 미승인 거래 route를 강제하는 것이 아니다. 각 경계에서 같은 의미로 validate/normalize하고 오류는 저장 확인 이전에 필드 위치와 원인을 반환한다.

| 필드/조건 | Kafka SRC | Kafka TGT | RabbitMQ SRC | RabbitMQ TGT |
|---|---|---|---|---|
| destination | 정확한 Topic 이름의 비어 있지 않은 중복 없는 목록 | 정확한 Topic 하나 | 등록된 Queue 하나 | 등록된 Exchange(기본 Exchange의 빈 값 가능)와 routing key |
| 이름 검증 | ASCII 영문·숫자·`.`·`_`·`-`, 1~249자, `.`/`..` 금지; 배열의 빈/중복 항목 거절 | SRC와 동일, 한 개만 | 승인된 Queue 이름, 공백/길이/바이트 및 예약 이름은 broker 규약/승인 대상과 대조 | Exchange/routing key의 빈 값 의미를 구분, Queue 이름 필드를 대신 사용하지 않음 |
| group/offset | group 필수, 초기 위치 기본 none; 명시 정책만 허용, 수동 offset | 해당 없음 | 해당 없음 | 해당 없음 |
| 실행 예산 | 양의 정수 workers·batch, 기존 byte/time/노드 예산 | 유한 producer buffer·timeout·재시도 | 양의 정수 consumer·prefetch, manual ACK | 유한 confirm·buffer·timeout·재시도, persistent/mandatory |
| 보호 및 목적지 | endpoint 목록·환경/승인 broker identity·credential/trust 참조 | 동일 | endpoint·vhost·credential/trust 참조 | 동일 |
| HTTP 전용 필드 | 적용 안 함 | 적용 안 함 | 적용 안 함 | 적용 안 함 |

Topic UI의 쉼표 표기는 입력 편의를 위한 표시 형식이며 정적 논리 값은 개별 이름 목록이다. 구분자 양끝 여백만 제거하고 이름 자체의 내부 공백/대소문자를 변경하지 않는다. 빈 항목 및 중복은 자동 삭제하지 않고 거절한다. 실제 broker existence/ACL/identity 확인은 정적 유효성 검사와 구분한다. 반대 방향/프로토콜 전용 필드는 저장·이관·Excel에서 제외하거나 오류로 반환한다. 비밀 원문 금지 및 복사 시 자산 재선택을 유지한다.

03 §6.4 api_definition/api_method/route_policy/route_rule와 동일하게, 원천 경로 선택(어느 거래인지)과 거래 내부 대상 분기(어느 TGT인지)를 분리한다. 메시징 TGT 목적지는 승인된 TGT revision에서 유도하며 HTTP 전용 상대 경로를 저장하지 않는다. HTTP 전용 Method/URI/Status를 비HTTP 거래에 합성하지 않는다. 거래 원천 route key의 논리 범위는 SRC+HTTP method/path 또는 SRC+승인된 Topic/Queue. broker 원천은 해당 타입에서 허용된 Header/Key/Property 정확 일치 및 기본 경로를 표현한다. 조건 name/value, 우선순위는 조건형에서 필수이며 보호 Header 금지; KEY는 이름 필드 불필요. 같은 원천에서 기본 경로는 하나, 조건형 먼저 평가(작은 우선순위 먼저), 미매칭은 기본 경로 또는 승인 실패 정책. 동일 조건 중복 거절, 같은 원천의 서로 배타적인 정상 조건은 공존, 겹칠 수 있는 조건의 동순위는 컴파일 단계 거절. 확정된 기존 고급 조건의 충돌 의미를 단순 문자열 비교로 축소하지 않는다. 승인·활성 참조 및 실제 업무 인가 정책은 별도 서버 검증; Excel/복사/이관도 동일 compiler와 후보/승인/동기화 계약을 사용한다. 미일치/인가 실패에 성공 ACK 금지. UI 표적 조작은 `review/messaging-model.ts`와 `review/ApiRouteReview.tsx`, `docs/tools/verify-messaging-route-r125.py`에 연결한다. Excel 정적 조건부 열은 기존 양식 표의 비메시징 필드를 보존하면서 아래 공통 계약을 적용한다. `review/excel-messaging.ts`는 M01/M02 핵심 열의 조합별 검토 projection이며 전체 운영 DTO/Workbook schema는 아니다. `review/ExcelReview.tsx`에서 핵심 열을 펼치지 않아도 행 검증을 적용한다. 실제 신규/수정 양식, 기존 전체 열/상세 시트의 완전 매핑과 서버 권위 검증은 별도 미결이다.

| 공통 입력 경계 | 현행 설계 계약 |
|---|---|
| Adapter NEW/EDIT | direction/protocol에 따라 허용 열을 선택; NEW는 새 ID, EDIT는 기존 ID와 expected revision, 프로토콜/방향 불변. HTTP Bind/Endpoint 전용 값과 Broker endpoint·Topic/Queue/Exchange 전용 값 혼재 금지. 참조 가능한 환경의 활성 정책·TLS/인증 자산 ID+revision만 사용; 비밀 원문/실제 ACK/운영 counter 열 금지. |
| 거래 NEW/EDIT | 기존 거래 목적/전송 유형/형식/크기/정책 및 상세 참조 시트 유지. source/target protocol은 선택 참조에서 유도; SRC/TGT ID+revision, HTTP leg의 method/path 및 broker leg의 승인 destination/조건·업무 인가. 전송 대상은 활성 TGT 참조에서 읽고 데이터에 의해 임의 변경하지 않음. 모든 변경 재승인 계약 유지. |
| 오류/결과 | 한 행·상세 시트라도 오류 시 전건 미저장. 종류/열/행 위치·사유 표시, 보호 필드와 반대 유형 열 거절. 확인 취소는 입력 보존. 권한 회수/경합은 저장 직전 재검증. 동일 요청 결과 미확인은 새 저장 차단 및 동일 요청 조회. 양식 내려받기/등록/수정 권한 및 데이터 범위 별도. |

검토 증거는 `docs/tools/verify-messaging-excel-r126.py`와 기존 공통 Excel 하네스에서 제공하며 실제 XLSX/DB/인가 실행 합격으로 사용하지 않는다.

**파일 및 비동기 조건 (기존 HTTP-004/API-002/MSG-05~06):** HTTP 파일 전송(UPLOAD/DOWNLOAD)은 HTTP 양쪽 leg의 SYNC만 허용하며 본문 영속화/로그 수집 금지. 메시징 leg에 HTTP 파일 전송 입력을 강제하지 않는다. HTTP 원천 일반 거래의 명시 ASYNC는 현재 승인된 비동기 정책 revision 참조 필수, SYNC는 전용 참조 없음. 메시징 원천은 HTTP 202 접수 방식으로 대체하지 않고 기존 원천 완료 계약 적용. 등록·Excel·이관·관리 API는 저장/적용 직전 같은 조건을 재검증한다. `api_definition.transfer_type/comm_mode`와 typed config_reference의 권위, `async_payload`의 파일 제외, D06/D08/D09/D12를 적용. 검토 시안의 문자열 ID는 예시이며 운영 revision/DDL/제품 실행의 증거가 아니다.

**적용 closure:** 기존 현재 세대 검증에 더해 승인 후보 전체가 반영된 단일 다음 generation에서 활성 참조와 타입/방향, 원천 Topic/Queue 가입 집합, route 충돌, 비동기 정책을 재검증한다. 한 항목이라도 위반이면 새 활성 세대를 발행하지 않는다. 사용 중지·폐기·참조 fence 및 승인 digest를 완화하지 않는다. 등록 시점의 유효 참조만으로 적용을 허용하지 않는다. 실제 원자적 전환/권위 트랜잭션은 기존 개발 인수에 따른다.

### M09. 실패 메시지·원천 완료·노드 명령 정적 계약

MSG-07/09/10의 기존 필수 조건을 구체화한다. 기존 48개 물리 원천을 재사용하며 아래 이름은 논리 action/DTO의 권장 이름이다. 정확 route/권한 코드/기존 컬럼 수용 여부는 P10에서 고정한다. 새로운 기능·테이블·자동 재처리 정책을 추가 승인한 것으로 해석하지 않는다.

| 행위 | 권위 입력·필수 조건 | 저장·실패·UI 결과 |
|---|---|---|
| 실패 목록/상세 | 환경+Adapter 범위, 기간 [start,end), outcome, 안정 cursor(received_at,tx_id); 최신 조회 권한. 상세는 tx_id/attempt_id 및 관계 확인. | transaction_trace/attempt + reprocess_request의 안전 projection. step은 기록된 선택 진단에만 사용하고 권위 판정에서 제외. 선택 로그 OFF도 안전 상태만 조회. 본문/인증 비밀 없음; 민감 조회는 기존 별도 권한. 미관측/권한 없음/검색 0건 구분. |
| 결과 확인 | original_tx_id, attempt_id, expected outcome/epoch/revision, reason, request key; UNKNOWN 또는 확인 미완료. | operation_job의 권위 결과 확인 유형을 재사용; 증거 조회만, 대상 송신 없음. 결과 불명 유지 가능. 조회는 원거래 결과를 임의 확정하지 않음. |
| 재처리 | 위 공통 식별자 + evidence_ref, 승인된 payload 참조/digest, 현재 소유·정책·대상 확인; 미송신 또는 승인된 멱등 보장 및 재전달 선점 경쟁 차단. | reprocess_request.original_tx_id 불변, new_tx_id는 새 업무 거래가 실제 생성된 경우만 연결. attempt는 해당 tx의 UQ(tx_id,attempt_no) 사용. 요청 생성/승인/선점/송신/확정 분리, 원거래 이력 수정 금지. UNKNOWN 자동 재송신 금지. 동일 요청은 결과 조회만. |
| 원천 완료 복구 | 대상 CONFIRMED 증거와 현재 source identity/digest/ownership epoch, Kafka 연속 watermark 또는 Rabbit delivery tag/channel 확인. | transaction_attempt의 대상 확정 증거와 transaction_trace의 원천 완료 권위로 기존 완료 경계 실행; 새 대상 송신 없음. 구 epoch ACK/commit 금지. source 재전달까지 기다려야 하면 대기 표시. 원격 점유 반환은 별도 종료 증거. |
| DLQ/DLT 처리 | 등록된 승인 destination, 원천 identity, 대상 실패 확정 및 명시 정책, 보호 payload/digest. | 격리 발행의 confirm/return 또는 Kafka metadata를 별도 attempt 증거로 보존. 확인 실패/불명 시 원천 완료 금지. DLQ/DLT 재처리는 동일 권위 선점/승인 경로 사용. |
| 제어 | environment, node_id, boot_id, adapter_id/version, generation, action, reason, request key; 권한/최신 적용/잔존 용량/공유 자원/종료 증거 재검증. | operation_job 권위 명령 및 operational_override(지속 통제 필요 시). 신규 수신/송신 중지 → drain → 재시작 → readiness/probe → 재개. Kafka poll/rebalance·Rabbit channel epoch 확인. 실패 시 이전 안전 상태 유지 또는 미확인; 다른 노드 자동 상한 완화 금지. |

**원천 완료의 논리 상태 및 키 (M03/M04/M09 공통):** 대상 `NOT_SENT/CONFIRMED/FAILED/UNKNOWN`과 원천 `SOURCE_PENDING/SOURCE_UNKNOWN/SOURCE_UNOBSERVABLE/SOURCE_CONFIRMED`를 독립 projection으로 유지한다. HTTP 원천에는 broker 원천 완료 상태를 적용하지 않는다. 원천 완료 호출 조건은 `(environment, source namespace/identity, digest, transaction UID, attempt ID, active generation, current source owner epoch)` 일치 및 대상 또는 승인 격리의 필수 내구 결과 확정이다. Kafka의 실제 record 순서/next offset·Rabbit의 정확 delivery tag는 해당 owner 수명에 귀속한다. source 완료 명령은 target 송신/새 attempt를 생성하지 않는다. ACK/commit 미확정은 조회/운영 확인만으로 보류 가능하며 성공 강제 변경 조작은 제공하지 않는다. 정확한 논리 타입: UID/참조는 기존 ID 형식, digest는 기존 불변 digest 형식, offset/sequence/delivery tag는 프로토콜의 정수 범위를 손실 없이 보존(브라우저 부동소수점 수로 변환 금지), epoch는 현재 권위의 불투명 식별자. 기록 시점과 조회 cursor는 기존 UTC/안정 키 계약 유지. DB 물리 제약/권위 선점의 전체 수용 및 기존 컬럼 대응은 아직 미종결이며 새 테이블을 추가하지 않는다.

공통 명령 결과는 기존 멱등 namespace와 request digest에 결박한다. 403이면 보호 상세·조치 버튼 제거, 422이면 오류 필드·사유 및 입력 보존, 409이면 최신 revision/epoch/outcome 재조회, 응답 유실이면 동일 request key로 권위 상태 조회. 실제 실행 중 duplicate 요청은 기존 작업으로 귀결되고 독립 attempt를 생성하지 않는다. 조회/재처리/노드 제어/민감 조회 권한은 각각 별도이며 감사·보안 회수는 기존 공통 계약을 적용한다. 가정 데이터는 DB 원천, 작업 요청 또는 운영 결과로 이관하지 않는다. M09의 표적 UX는 Adapter 상세의 통신 설정 운영과 [거래 로그 조회]에 연결한다. 전체 RBAC/실제 거래/DDL 및 재전달 경합은 개발 인수에 남긴다.


C259의 거래/환경/Client typed revision, node 모드 권위, 가상 거래 원천·캐시/점유 구분은 [VR-05](virtual-response-contract.md#vr-05-dbapi-및-정합성)를 적용한다. 기존 48개 물리 원천 유지.

## C260 수신 mTLS·양방향 TLS 원천 매핑 (TLS-01~10)

| 기존 물리 원천 | 논리 확장/권위 및 제약 | UI 및 관리자 명령 |
|---|---|---|
| config_object / config_version | SRC/TGT revision의 transport_security enum, listener certificateVerification, CA/key ref + rev, revocation policy; 거래 require_client_certificate/require_oauth optional bool(누락은 기존 상속); 환경/용도/참조 검증, 불변 revision | 기존 Adapter/API 후보 등록/수정/검증 |
| certificate_profile / crypto_key_ref | purpose enum 5종, SHA-256 DER fingerprint 32 bytes, issuer/serial/SAN 공개 metadata, not_before/not_after UTC, active/revocation/observed_at/valid_until; key ref는 INBOUND_SERVER_KEY/OUTBOUND_CLIENT_KEY만. 공개 SRC leaf에 private key 금지 | 기존 키·인증서 조회/교체/폐기, 비밀 write-only |
| oauth_client / api_access_grant | 기존 Client identity와 동일 환경의 cert profile refs+revision, 활성/overlap_until, fingerprint 유일성(환경별 다른 Client 중복 금지), 거래 grant 별도. 기존 OAuth 비밀/토큰 형식 유지 | Client 인증서 연결/교체/중지·권한 조회 |
| config_reference / approval_request / release_snapshot / active_release | listener·CA·key·cert·Client·거래 typed closure와 digest, 변경 영향 재승인, 충돌/누락/구버전 거절 | 기존 검증/승인/동기화/이관 |
| node_instance / node_cache_state / node_deployment_status | 인증된 관측의 listener identity·cert/trust digest·security epoch·boot·ACK·TTL; 관리자가 실효 상태 쓰기 금지 | 기존 노드/서버 운영 조회·rolling |
| operational_event / audit_event / transaction_trace | handshake 전 실패는 독립 event 및 connection correlation; HTTP 이후 거래 연계 가능; 공개 fingerprint 제한 표출, secret 원문 금지 | 기존 운영 이벤트·거래 조회 |

신규 물리 테이블 없음은 우선 설계 방향. 다중 Client 인증서 매핑의 동시성 유일 제약을 현재 48 원천에 안전하게 표현할 정확 물리 구조(관계/인덱스/DDL)는 미확정이며 구현 단계에 임의 위임 금지. 활성 manifest 컴파일 시도에서도 전체 매핑 유일성을 원자 검증. 신규 DB 원천 필요성이 확인되면 별도 설계 승인. 관리 요청은 기존 auth/approval/expected revision/idempotency 및 400/403/409/422/503 오류 계약. 개인키/비밀번호 export 금지, Excel 공용 DTO로 보안 값 덮어쓰기 금지. 상세는 [실행 계약](core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260).

## C261 기존 자원 보호 원천 및 조회 계약

[C261 단일 컨테이너 보호 계약](adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)의 CAP/F/OP를 기존 48 물리 원천에 연결한다. 신규 통계 DB나 상태 저장 원천을 추가하지 않는다.

| 물리 원천 | 소유·보호 계약 | 관리 화면/명령 |
|---|---|---|
| config_object/config_version/config_reference/active_release | 기존 traffic_policy·SRC/TGT·거래의 상속 및 hard cap, scope/그룹 참조와 세대; 환경별 활성 typed 계약 및 이전 권위 | 기존 후보·검증·승인·동기화; 직접 runtime 값 수정 금지 |
| `operational_override` | 수동 통제·예약/취소의 권위 및 fence, 자동 상태와 독립 | 기존 서비스 통제 관리; 자동 복구로 수동 통제 해제 금지 |
| endpoint_health/operational_event | TTL 있는 endpoint 상태, 전환·원인·지표·실효값·시각/epoch 및 복구 이력의 보호된 관측/사건 | Adapter 운영 상태, 대시보드, 호출량·부하 관리, 서비스 통제 조회 |
| rate_counter/concurrency_lease | 엄격 전역 rate·원격 점유의 기존 원자 권위; UNKNOWN은 실제 종료 증거 전 유지 | 집계 조회만; 자동 반환/재전송/직접 CRUD 금지 |
| transaction_trace/transaction_attempt, audit_event | 미송신/송신 후 결과 불명, 물리 정리와 업무 결과 독립, 필수 기록·감사 | 기존 거래 로그/복구 조회 및 승인된 결과 확인 |
| node_instance/node_cache_state/node_deployment_status | boot·세대·ACK·관측 TTL, 실패 노드 보호 및 현재 적용 상태 | 기존 인스턴스·설정 적용 이력 |

메모리 admission 및 관측 ring은 DB counter의 대체 권위가 아니다. 정확 로컬 credit와 기존 엄격 전역 `rate_counter`/`concurrency_lease` 및 통계 근삿값을 분리한다. 보호 평가 및 이력은 bounded 기존 관측/전환 이벤트를 사용하고 필수 감사/거래 기록을 임의 폐기하지 않는다. 보호 강화 자체의 거래별 SQL/외부 통신은 0건이며 기존 엄격 권위/내구 처리는 유지한다. 관리 조회는 공통 page/cursor·상한·권한으로 제한한다. 정상 거래 설정 SQL 0; 필요한 권위/필수 기록은 기존 Q1~Q5. 세부 필드/물리 DDL·정확 wire 권한은 기존 P10에 남으며 위 논리 원천을 다시 설계하지 않는다.

### 로그 등록일시의 독립 권위

거래 루트 `transaction_trace.stored_at`, 인증 사건 `operational_event.stored_at`, 관리자 감사 `audit_event.stored_at`, 설정 적용 `operation_job.created_at`(DB 최초 삽입 보장 시) 또는 독립 `stored_at`, 노드 결과 `node_deployment_status.stored_at`을 기존 조회 DTO의 `storedAt`으로 제공한다. 사건/업무 시각과 분리하고 기존 저장 commit에 결합한다. DB 실제 최초 저장 시각을 보존하지 않은 과거 기록은 미확인으로 구분한다. 논리형 TIMESTAMPTZ; 운영 마이그레이션 DDL/index는 P10. 02의 거래 밀리초·일반 초 표시 및 로그 기본 끝 등록일시를 따른다.

## 통합 Adapter 통신 설정 원천 매핑 (04 U79)

새 물리 원천을 추가하지 않는다(48개 유지). [Adapter 관리] 한 화면의 모든 값은 기존 원천에 다음과 같이 연결된다.

| 화면 값 | 논리 원천 | 비고 |
|---|---|---|
| Adapter ID·이름·설명·프로토콜 계열 | `config_object`(유형 ADAPTER, 불변 object key·protocol family, `object_code` = Adapter ID) · 활성 `config_version` | 프로토콜 계열은 수정 불가(바꾸려면 새 Adapter). 신규 ID = 환경·접두별 최대 번호 + 1(0001~9999), `UQ(object_type, object_code, environment)` 충돌 시 재채번 3회 후 409, 9999 소진 시 `ADAPTER_ID_EXHAUSTED`. 이전 형식 ID는 읽기·수정·참조만(신규·복사·엑셀 신규 행 금지), 이관은 원본 ID 유지(04 U81) |
| 통신 설정 목록 | 활성 `config_version` document의 `channels[]` = {`channel_key`(서버 생성·불변), `seq`(방향별 순번 → 통신 설정 ID `Adapter ID-IN01`/`-OUT01`, 04 U80), `name`(Adapter 안 고유·최대 40), `function`, `enabled`, `endpoint`, `servers[]`(송신 1~16), typed 설정(tls·tcp·messaging·file·jdbc, 기존 typed schema 재사용)} | 별도 channel 테이블 없음. 비밀은 `crypto_key_ref`·`certificate_profile` 참조만 |
| 통신 설정 ID 순번 보관(04 U80) | Adapter `config_object` document의 방향별 최대 순번(`channel_seq_max.in`·`.out`) — 설정 삭제 후에도 줄이지 않음 | 새 테이블 없음. 순번 재사용·변경 거절 |
| 거래의 SRC·TGT 통신 설정 | 거래 `config_version` document의 source/target {adapter object key, `channel_key`} + `config_reference`(`object_id` = Adapter, `detail_key` = channel_key, `slot` = SRC#n·TGT, `UQ(from_version_id, relation_kind, slot)`, 역참조 인덱스 `(object_id, detail_key) WHERE from_version_id IS NOT NULL`) | 거래 저장·승인·활성화는 대상 Adapter `config_object` 행 `FOR SHARE`, Adapter의 설정 삭제·비활성·기능 변경은 `FOR UPDATE` 후 역참조 검사 — JSONB `channels[]` 변경과 참조 재계산을 같은 트랜잭션에서 commit(04 U81). 존재·소유 Adapter·환경·계열·기능·사용·revision·자기 호출·순환은 `TradeLinkValidator`가 검사 |
| 운영 상태(설정별·대상 서버별) | `endpoint_health` 기존 PK(node_id, endpoint_id — 설정 안 대상 서버·리스너 UUID) + `channel_key` 열 · (adapter_version_id, channel_key) 인덱스 · 메모리 projection | 상태 7종(`CHANNEL_STATE`: 정상·일부 장애·장애·사용 중지·설정 없음·미관측·적용 실패). 설정·Adapter 상태는 파생 요약(저장 안 함), '적용 실패'는 `node_deployment_status` 설정별 ACK에서 온다 |
| 접속 테스트 | 저장 없음 · `admin_audit`(실행 사실·요약) | 결과·응답 값 미저장, 운영 `endpoint_health`·Circuit 불변 |
| 재접속·재구동 | `operation_job`(kind 운영 명령, payload = adapter object_id·channel_key·대상 node 목록·action·reason·요청 시 adapter revision, `UQ(kind, idempotency_key)`) · `admin_audit` · 인스턴스별 결과(성공·실패·건너뜀) | 설정 version 불변. 실행 직전 revision 불일치·진행 중 명령/반영은 거절. 명령 종류는 프로토콜별 표(HTTP Server·로컬 디렉터리 없음, 04 U81) |
| 거래 로그 SRC/TGT 통신 설정·실제 대상 서버·설정 버전 | 거래 저널·`transaction_trace`의 src/tgt adapter·`channel_key`·기록 당시 통신 설정 ID·config version, `transaction_attempt`의 adapter_version_id·`channel_key`·endpoint_id | 표시 이름은 기록 당시 'Adapter ID · 설정명'. **최소 거래 이력은 상세 로그 모드와 무관하게 항상 기록**(04 U81) |
| 대시보드 역할/Adapter 기준 | 실시간 관측 캐시 및 dashboard_observation(날짜별 관측 이력) | Adapter 기준은 설정 행의 파생 집계 |
| 통계 SRC/TGT 통신 설정·Adapter 기준 | `api_usage_hourly/daily/monthly` 차원 `src_adapter_id`·`src_channel_key`·`tgt_adapter_id`·`tgt_channel_key`(집계 UQ에 포함, 화면·조회 값은 통신 설정 ID로 변환) | 설정명 변경 후에도 같은 키로 집계 연속 |
| Adapter 상세 '사용 거래' | 설정별 `config_reference` 역참조 COUNT(활성·후보 revision, 권한 범위) | 거래 목록을 상세에 복제하지 않는다. 건수 링크 = [거래 등록 관리] SRC/TGT 조건(04 U81) |
| 실행 이력 ↔ 거래 로그 | `job_run.run_id`·`tx_id`·`origin_run_id` ↔ `transaction_trace`의 실행 ID·원거래 ID | 건너뛴 실행(`SKIPPED`)은 `job_run`에만 남고 거래·통계로 세지 않는다 |

## 거래 정의 하나·실행 계기 매핑 (04 U89)

새 물리 원천을 추가하지 않는다. 실시간·배치로 나뉘던 거래 정의를 하나로 읽고, 처리 방식별 상세는 기존 typed document·상세 원천에 둔다(거대 테이블 금지).

| 화면 값 | 논리 원천 | 비고 |
|---|---|---|
| 거래 코드·이름·SRC·TGT·처리 방식·사용·개정 | `config_object`(유형 `TRADE` 하나, `object_code` = 거래 코드 `TRX-시스템-4자리`, `UQ(object_type, object_code, environment)`) · 활성 `config_version` | 요청·메시지 거래와 처리 단계 거래가 같은 유형·같은 채번(JOB- 없음). 기존 유형 `API`·`JOB`은 같은 코드 체계로 읽는 이관 별칭이며 새로 만들지 않는다 |
| 처리 방식(`TRADE_KIND`)·처리 단계 유형(`JOB_TYPE`) | 서버가 SRC·TGT 통신 설정 종류로 계산해 `config_version` document에 저장(입력값 불신) | 동기 요청·응답·비동기·메시지 수신·처리 단계 / DB → DB 등 6종 |
| 요청·메시지 거래 상세(SRC Endpoint·전문 코드·정책·가상 응답) | 거래 `config_version` document의 수신 상세(기존 typed schema) + `config_reference` | 처리 단계 칸 없음 |
| 처리 단계 거래 상세(SQL 단계·선점·파일 옵션·실행 제어·실행 허용) | 거래 `config_version` document의 처리 단계 상세(기존 job typed schema) | 수신 경로 칸 없음 |
| 스케줄 대상·요청 값 | 스케줄 `config_version` document `target`(거래 object key 하나, 대상 구분 없음) + `request`{`headers`·`params`·`body`}(변수·`{secret:…}` 참조 문자열만, 비밀 원문 거절) | 한 거래에 스케줄 여러 개. 실행 직전 대상 거래 활성 revision·사용 여부·내부 실행 가능 여부 재확인 |
| 실행 계기·실행 주체 | 거래 저널·`transaction_trace`의 `trigger_type`(공통 코드 `TRIGGER_TYPE` 코드)·`actor`(Client ID·`SCHEDULER:스케줄 ID`·관리자 ID) · `job_run.trigger_type`·`actor`·`schedule_id`·`origin_run_id` | 거래 로그 검색 조건 '실행 계기'·'실행 주체'(목록 열과 1:1) |
| 통계 실행 계기 | `api_usage_hourly/daily/monthly` 차원 `trigger_type`(집계 UQ에 포함) | 거래 통계 조건·구분 '실행 계기' |
| 거래 ID 예약 | `node_instance.boot_generation`(SMALLINT, 기동마다 CAS +1)·`txid_hwm`(BIGINT[10], 세대 자리별 예약 밀리초) + 노드 로컬 예약 파일 | 거래마다 SQL 없음. DB 장애 중 로컬 예약으로 계속, 둘 다 없으면 기동 거절(04 U81) |


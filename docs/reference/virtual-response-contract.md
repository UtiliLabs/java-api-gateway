# 거래 가상 응답 및 서버 운영 모드 — C259 (승인된 1차 추가 계약)

현행 소유 보완편. 기존 01의 HTTP/API/인증/자원/로그/HA 기능, 02 서버·거래·Client·거래 업무, 03 §6.3~6.4, 현행 59개 물리 원천과 함께 적용한다. 가상 응답은 사용자 업무 기능이며 UI 오프라인 Mock 데이터와 무관하다. 별도 Mock Adapter/API 메뉴, 자체 broker, 외부 스크립트 런타임 또는 데이터 저장 엔진을 추가하지 않는다. 아래 세부 명칭·상한은 신규 계약 내 설계 선택이며 실제 수치/호환/권위 시험은 D12에서 증명한다.

## VR-01 실행 모드 권위 및 환경 분리

환경 관리의 기존 불변 환경 식별자에 DEV/TEST/PROD 분류를 연결한다(개발/검증/운영 표출). UI의 환경 선택은 조회 범위이지 실행 모드 변경 명령이 아니다. 각 배포의 보호된 bootstrap 설정 `JAG_RUNTIME_MODE`는 정확한 enum 필수; JVM 실행 중 변경 금지. 배포 운영 주체가 관리 API와 분리된 OS/배포 권한으로 설정하고, 보호된 노드 identity/환경 바인딩의 등록된 모드와 대조한다. DEV/TEST 배포 자격·설정 서명/신뢰 앵커와 PROD 자격을 분리한다. 단순 환경변수 변경만으로 기존 PROD identity를 DEV/TEST로 인증할 수 없다. PROD → 비운영 변경은 기존 identity 재사용 금지, 별도 비운영 환경·새 노드 자격으로 구축 및 기존 안전 폐기 절차 적용. 관리 API/Excel/설정 이관/DB row는 bootstrap 권위를 변경하지 못한다. 권위 증거 미확인/불일치/만료 시 가상 응답 차단. 기존 Readiness/boot/fence 규율을 유지하고 일반 처리 허용 여부는 기존 장애 계약에 따른다.

## VR-02 서버군 및 거래 권한

기존 환경 공통 versioned 설정에 서버군 허용 `virtual_response_allowed:boolean=false`, 필요 시 기존 등록 node identity별 제한 override `DENY`(상속 기본, 군 OFF를 ON으로 덮지 못함). PROD는 강제 OFF, enable 명령 자체 거절; UI disabled만으로 보호하지 않는다. 승인/동기화 및 실제 유효 노드 ACK 필요. 대상군의 모든 필요 노드가 동일 환경/모드/boot/active release/digest/유효 관측을 가진 경우만 가상 응답 가능. 제외 노드는 기존 fence 증거 필수; 누락·부분 적용·이전 ACK·권위 불명은 차단. 그룹 OFF 변경은 가상 응답 권위 철회로 동작하고 해당 활성 거래는 실서버 전환 없이 차단한다. 비상 차단은 기존 운영 통제와 감사 경로로 적용; 재허용은 정상 승인/동기화.

기존 Client 권위(환경·인증 주체·거래 access grant)에 `virtual_response_allowed:boolean=false` 제한을 추가한다. DEV/TEST 전용 인증 주체, 동일 환경, 기존 거래 권한 및 명시 가상 권한이 모두 필요하다. 기존 Client 또는 운영 자격의 ID/헤더만으로 승인하지 않는다. 승인 거래의 명시 허용 Client 목록과 권위 grant의 교집합을 사용하며 목록 비어 있으면 활성화 거절. Client 권위 철회/만료/인증 실패는 기존 권위 검사로 차단하며 캐시가 철회 후 성공을 허용하지 않도록 기존 보안 fence 적용. 복사등록·환경 이관 시 가상 응답 사용 및 허용 Client 권한은 OFF/빈 목록으로 초기화하고 별도 승인; 운영 활성 설정을 은밀히 OFF로 바꿔 성공 이관하지 않고 활성 원본 이관을 거절한다.

## VR-03 거래 설정 및 데이터 계약

거래 typed revision의 `virtual_response` optional object. 미존재 = disabled(기존 데이터 호환). enabled=false 기본, 편집된 비활성 설정은 비밀 보호 및 형식 검증을 거치되 실행하지 않는다. enabled=true이면 실거래 전환에 필요한 논리 TGT 경로/인가/정책 참조를 보존하되 실제 대상 서버의 기동·접속 성공은 요구하지 않으며 해당 환경의 활성 서버군 허용/Client grant 참조와 아래 조건을 검증한다. 거래 전 변경 재승인 및 digest 결박, 활성/후보 분리, rollback/이관/Excel 동일 검증. 사용 중지 명령은 해당 거래를 실제 연계로 되돌리는 명시적 변경으로만 허용.

| 논리 필드 | 타입 및 조건 |
|---|---|
| enabled | boolean, default false |
| allowed_client_refs | immutable Client object/version + access grant identity, unique, 같은 환경, enabled일 때 1개 이상 |
| rules | 순서가 유일한 조건별 응답 0개 이상, 공통 승인 조건/값 추출 항목 revision 참조, 최초 일치 하나 |
| default_response | enabled 시 필수, 모든 조건 불일치 시 선택; 실제 TGT fallback 금지 |
| response.status | integer 200~599, HTTP 최종 응답 또는 아래 모의 결과 판정값. 204/205/304 및 HEAD는 Body 금지/억제, 실제 HTTP writer 규약 적용 |
| response.headers | 대소문자 무관 중복 금지, token 이름, CR/LF/NUL/제어문자 거절; hop-by-hop, 인증/쿠키, Host/Content-Length/Content-Type/Content-Encoding 및 예약 식별 Header 사용자 입력 금지 |
| response.content_type / charset | 기존 허용 MIME/codec 목록, 미입력 기본 application/json / UTF-8; charset 실지원/변환 불가 거절, 별도 인코딩 엔진 금지 |
| response.body | FIXED 또는 TYPED_BINDINGS. 고정 텍스트/JSON; 동적은 승인된 요청 추출 항목 → 공통 값 설정 목적지(JSON scalar/기존 허용 Header) 연결. raw 문자열 치환·임의 코드·파일/네트워크 접근 금지. JSON은 파싱/구조/타입·이스케이프 검증, 비밀/인증정보 항목 사용 금지 |
| response.delay_ms / simulate_timeout | 정수 ms ≥0 기본 0, boolean 기본 false; 상호 조건 및 deadline 검증. timeout은 기존 Gateway timeout 계약(가상 원천), 실제 원격 장애/송신 결과로 기록 금지 |

제안 초기 보호 상한: 고정/렌더링 Body 1 MiB, Header 전체 16 KiB, 조건 32개, Header 32개, 동적 binding 32개, 지연 0~30,000ms 및 기존 거래 deadline 이하, 서버군/노드별 bounded 가상 실행 동시 한도 기본 32(기존 더 엄격한 상한 우선), 대기열 기본 0. 더 큰 값은 승인된 기존 자원 한도 안에서도 별도 명시적 수치 승인 및 시험 전 적용 금지. 조건/표현식은 기존 컴파일 비용 제한 적용. 보호 상한은 UI, 후보 검증, 적용 컴파일, 실행 최종 렌더링에 공통 적용. P10/P11에서 heap·타이머/부하 수치 실측 전 확정 성능 주장 금지.

### 수신 방식에 따른 가상 결과 (U92)

모의 지점은 타깃 호출이다. SRC 수신·인증·정책과 기존 [허용 조합](core-engine-design.md#221-메시징-adapter-실행-계약-c255256)을 유지한다. 거래 설정에서 기본 응답과 조건별 응답을 정의한다. 업무 TGT의 연결·준비 상태·Health·Circuit은 가상 거래의 성공 조건이 아니다. 가상 거래만 참조하는 송신 연결·점검을 열지 않는다. 같은 TGT를 실제로 쓰는 다른 거래의 상태는 변경하지 않는다.

| 수신 방식 | 호출자가 받는 결과 | 완료와 장애 처리 |
|---|---|---|
| HTTP/HTTPS 동기 | 규칙이 만든 상태·Header·본문을 기존 응답 작성기로 전송한다. | 지연·모의 Timeout·권위 철회는 같은 deadline과 단회 종료 규칙을 쓴다. |
| HTTP/HTTPS 비동기 | 기존 비동기 정책과 멱등 검증을 거쳐 접수 내구화 후에만 202와 작업 식별자를 반환한다. 접수 실패에는 202를 주지 않는다. | 설정한 상태·본문·지연·Timeout은 최종 결과에만 적용한다. 결과 조회 또는 기존 정책에서 허용한 같은 비운영 환경의 등록 Callback으로 전달한다. 결과 전달 재시도는 거래를 재실행하지 않는다. |
| Kafka·RabbitMQ 수신 | HTTP 응답을 보내지 않는다. 모의 상태 2xx는 성공, 그 외와 모의 Timeout은 실패다. 결과 본문은 모의 처리 결과이며 별도 발행하지 않는다. | 성공 증거를 기존 실행 권위에 남긴 뒤에만 Kafka 연속 완료 offset commit 또는 동일 channel epoch의 RabbitMQ ACK를 수행한다. 실패는 원천의 유한 재시도·격리 정책, 불명은 완료 보류·대사다. 가상 설정 해제 후에도 이전 실패 건을 실제 송신으로 재처리하지 않는다. |
| TCP 수신 | 동기만 사용한다. 같은 연결의 승인된 프레임·길이·문자셋으로 결과 본문을 작성한다. 메시징 대상의 접수 확인은 기존 확인 전문을 쓴다. | 모의 상태 2xx 외 오류·Timeout에는 기존 오류 전문/연결 종료 정책을 적용한다. 유효한 프레임을 만들 수 없으면 거절한다. |
| HTTP 파일 중계 | 기존 HTTP 간 동기 계약을 유지한다. 업로드는 제한 내 스트림 검사 후 폐기하고 다운로드는 설정한 표본 본문을 반환한다. | 원본 전체 버퍼링·로그·영속화와 원격 파일 접근을 금지한다. 용량 초과·중단 시 스트림을 정리한다. |

HTTP 이외의 모의 상태 코드는 판정용이며 HTTP Header를 입력하거나 내보내지 않는다. 전송 표식은 HTTP에서만 쓰고 다른 원천은 거래 추적에서 가상 여부를 표시한다. 비HTTP 수신도 등록된 동일 환경의 인증 주체와 Client grant를 확인한다. 검증되지 않은 메시지 필드만으로 Client를 지정할 수 없다. 파일·DB 처리 단계의 실제 쓰기, 별도 모의 브로커나 파일 서버는 이 거래 응답 기능에 포함하지 않는다.

비동기 접수와 메시지 재시도는 기존 실행 권위에 VIRTUAL, 환경·거래 revision·digest 및 요청 식별을 고정한다. 워커의 최초 실행·재기동·재전달·결과 반환 때마다 현재 권한과 고정된 원본을 확인한다. 철회·만료·원본 손실 시 차단하고 현재 실거래 설정으로 대체하지 않는다. 이미 존재하는 완료 증거는 재사용한다. 가상 상태에서 실연계로 바꾸려면 실제 경로 준비 상태를 별도로 검증하며 전환 실패 시 이전 안전 상태를 유지한다.

## VR-04 실행 분기 및 안전 불변식

1. 수신 제한 → 기존 인증/인가/API 매칭/Client 권한 → 요청 검증·추출·기존 적용 가능 미터링 수행. 인증 실패를 가상 응답으로 성공시키지 않는다.
2. 활성 거래 revision에서 가상 여부 조회. 명시 false이면 기존 실연계 그대로. 활성 값/스키마 불명·손상·불완전은 실패(OFF로 파싱하지 않음).
3. true이면 실행 모드/등록·환경 일치, 서버군/노드 허용, Client 환경 및 grant, 활성 snapshot/version/digest/boot/ACK·fence·TTL, 응답 컴파일 및 한도 전부 검사. 한 조건이라도 실패하면 `VIRTUAL_RESPONSE_DENIED`(논리 코드; 기존 안전 오류 매핑, 권한 거절 403, 권위/설정 불명 503)로 종료. 실제 TGT 호출 수 0. 응답에는 민감 상세 미표출, 안전 감사·경고 남김.
4. 조건 선택 → 승인된 요청값으로 가상 응답 렌더링 → Gateway 자체 permit/메모리/타이머 확보 → 필요 시 비차단 scheduler와 deadline/cancel 연계 → 기존 안전 응답 작성기. TGT endpoint 선택/연결 pool/외부 인증 토큰 취득/송신/원격 lease/재시도/회로 차단 호출 없음. 실패/timeout/포화도 실연계로 넘어가지 않는다.
5. Gateway 소유 단회 완료/자원 반환; 지연 중 권위 철회, 설정/모드/노드 변경 시 최종 응답 전 안전 재확인 또는 기존 종료 fence 적용. 실연계 장애에서 가상 분기로 재진입 금지.

예약 응답 Header `X-JAG-Virtual-Response: true`는 실제 가상 분기에서 Gateway가 최종 쓰기 단계 강제 삽입. 거절/timeout도 가상 분기 진입 후 생성된 경우 식별하되 인증 전 정보 노출 금지. 실제 TGT/사용자 Header/공통 응답 매핑에서 대소문자 무관 해당 이름 제거 또는 설정 거절, 실제 응답에 동일 표식이 나타나지 않도록 한다. Cache-Control: no-store를 가상 응답에 강제(사용자 override 금지). 클라이언트가 보낸 식별 Header는 권위/모드/분기 입력에서 제외. 표식만으로 운영 안전을 보장하지 않는다.

## VR-05 DB/API 및 정합성

| 기존 원천 | 추가 논리 계약 |
|---|---|
| config_object / config_version | 기존 환경 공통 설정의 mode 분류 및 server-group allow/노드 deny override, 거래 typed `virtual_response`, Client 제한; 불변 revision/동일 환경·참조·digest 포함, 신규 root 유형/테이블 없음 |
| node_instance / node_deployment_status / node_cache_state | 기존 node identity/boot/환경에 등록/관측 모드와 신뢰 판정·유효기한 연결; 관측은 인증된 노드 채널만 쓰기, 적용 ACK는 mode+identity+snapshot+generation/digest 확인. 관리 일반 수정 불가 |
| oauth_client / api_access_grant | 기존 Client 및 거래 권한의 제한 flag, 활성 version 참조; 비운영 인증/환경 및 scope·grant 확인, 보호 비밀 중복 저장 금지 |
| config_reference / approval_request / release_snapshot / active_release | Client·조건·추출·그룹 참조 및 버전/승인 digest 결박. PROD 또는 모드 불명 활성 payload의 검증/prepare/publish/rollback/복구 전부 거절. 기존 승인 권위 재사용 |
| async_job / async_payload | 기존 접수·결과 원천에 가상 분기와 원본 revision을 결박한다. 202 접수, 작업 완료, 결과 전달 상태를 구분한다. |
| transaction_trace / transaction_step / transaction_payload_log | 논리 origin REAL/VIRTUAL 및 결과(성공/실패/모의 timeout/거절), 원본 환경·거래 revision, 보호 로그 정책 준수. TGT 시도 row 없음. 기존 행은 근거 있을 때만 REAL로 분류, 미확인 기록은 UNKNOWN으로 유지 |
| rate_counter / concurrency_lease / operational_event / audit_event | Gateway 가상 자원 namespace 및 기존 보안/미터링; TGT 점유·처리량·Health와 분리; 권위 실패·이관 거절·변경 감사. 신규 통계 저장 없음 |

관리 API는 기존 환경 설정/서버 조회/API 상세·후보/Client grant/승인/적용/이관 명령의 typed 필드 확장만 한다. 동일 필드에 대한 독립 저장 거래·새 메뉴 금지. 조회는 등록/실행 관측 mode, 실효 허용 및 사유/시각/적용 상태를 분리; mode 변경 입력은 read-only/서버 write schema 거절. 쓰기는 기존 환경·객체·행위 권한 및 예상 revision/요청 멱등키, 변경 사유, 감사, 공통 400/403/409/422/503 계약을 적용한다. preview/validate는 기존 거래 설정 검증 명령의 response-only 모드로 입력 샘플과 후보 revision/digest에 결박; 저장/권한/실제 호출 효과 없음. Excel에서는 가상 응답 필드 누락=기존 설정 유지(등록 기본 OFF), 명시 disable/replace만 허용, 복합 JSON은 기존 typed 양식 지원 전 변경 거절. 권한은 기존 메뉴·행위 키를 사용한다. 새 endpoint를 만들지 않는다.

## VR-06 성능·기록·운영

설정 후보에서 공통 규칙/응답 템플릿 컴파일; 불변 실행 계획에서 O(1) 거래/Client/환경 정책 조회, bounded 규칙 순회. 정상 거래 설정 SQL 추가 0회(Q0); 기존 권위·필수 기록 Q1~Q5 유지. 가상 응답은 실제 응답 캐시를 조회/적재하지 않고 별도 response cache도 기본 OFF; 컴파일된 템플릿 캐시는 환경/API revision/digest/모드 전용 namespace. 같은 거래에서 실제/가상 캐시 전환 누출 금지. 로그 OFF·암호화·민감 데이터 정책을 준수하며 최소 필수 감사/실행 권위 유지. 모의 timeout과 실제 timeout, 가상 처리량/지연/실패 및 TGT 호출량을 분리하고 Gateway 총량에는 포함. 기존 운영 지표·거래 목록에서 origin 검색/상세 표시; 신규 통계 메뉴/테이블 없음. 지연마다 blocking sleep/전용 스레드 생성 금지, bounded 타이머·취소·종료 단회 처리; 포화 시 즉시 기존 안전 오류, 실서버 fallback 금지.

## VR-07 관리자 업무 및 표시

서버 운영 관리: 환경, 등록/실행 모드(읽기 전용), 검증 상태, 허용/차단, 후보/적용 상태, 차단 사유, 노드별 ACK. 그룹 허용 후보는 기존 승인·동기화·감사. PROD/미확인에 enable 금지. 거래 목록/검색은 활성 가상 사용, 후보 및 차단 상태 분리. 거래 등록·수정·상세에 가상 응답 섹션, 실제 경로 보존, 조건/기본/요청값 binding/지연/timeout, 샘플 preview, 허용 Client·환경·영향 확인. Client 관리 기존 권한에서 DEV/TEST 가상 이용 부여/철회. 일반 업무에 QA 모드 강제 토글·가짜 성공 표시 금지. 복사·Excel·이관·승인·동기화 재사용. 실제 UI 포트 및 Mock 데이터 분리 유지. 화면 조작 검수는 설계 단계 A, 실권위/실제 전송은 개발 뒤 D12.

## VR-08 독립 수용 조건

| 묶음 | A 설계에서 확인 | D12 실제 제품 독립 시험 |
|---|---|---|
| VR-01/02 | 부정 모드, PROD 권한, 직접 요청, 이전 ACK, Client 범위 및 승인 조건 | 관리 API 우회, DB 강제 수정, bootstrap 위조, 재기동/다중 노드/철회 경합, 인증/권한/이관 |
| VR-03/04 | 타입/금지 Header/JSON/조건 우선순위/preview/실제 경로 보존, 실패 분기 표 | 비동기 접수 실패·202 이후 최종 실패·재기동·철회, 메시지 연속 commit/ACK·재배달·격리, TCP 프레임·파일 상한, 실제 TGT spy 호출 0, 기존 인증·OAuth/요청 정책, no fallback, 응답 marker 및 spoof 방지 |
| VR-05/06 | DB authority·참조·digest·로그/cache/미터링 경계·상한 설계 | 실제 migration/rollback/복구, 캐시 격리, 실측 SQL, 장시간 부하·타이머/취소/포화/메모리 및 회귀 |
| VR-07/08 | 전체 관리자 조작·권한·육안·업무 종단·문서 일치 | 실제 UI/API/권한/감사 및 릴리스 회귀 |

모든 VR 세부 단위는 별도 승인 추가분으로 기존 원장에 연결. 일부 시험 통과를 전체 기능 통과로 적지 않는다.

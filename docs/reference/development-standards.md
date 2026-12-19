# JAG 프로젝트 통합 설계·개발 표준 (C220~C225)

**적용:** 01~03 기존 계약 및 REQUIREMENTS와 결합하는 r106 사용자 승인 보완 계약. 실제 설계·DDL·API·UI·테스트·릴리스가 같은 기준을 사용한다. 01~03 본문 중 기존 30개 화면 색인, MESSAGE 업무 응답 템플릿 및 기존 단일 WAR/물리 모델은 보존하며 이 문서에 명시된 신규 공통 카탈로그 기능과 표준을 추가 적용한다. 불일치 발견 시 개발자가 임의로 해석하지 말고 PM에게 판정 근거를 남긴다. 기존 미결 P/T 정책은 유지한다.

## 1. 원천과 외부화 기준

| 유형 | 권위 원천 | 변경 및 실행 방법 |
|---|---|---|
| 운영 정책/설정·메뉴 표시·업무 코드·메시지·상한 | DB의 승인 typed 설정, 기존 환경 공통 설정 | 관리 UI로 검증·후보·승인(해당 업무)·동기화. 실행은 불변 메모리 스냅샷. |
| 제품 식별자·프로토콜 값·권한/상태 전이·보안 규칙·DB schema | 코드의 타입/enum·제품 manifest·versioned migration | 배포로 변경. 고정 의미는 DB의 사용자 문자열로 치환하지 않는다. |
| 초기 기동·DB 접속·키 참조 | 외부 설정/보호 비밀 주입 | DB에 접속하기 위한 설정을 DB에 넣지 않는다. 운영 자격 정보 하드코딩/로그 금지. |
| UI 디자인·레이아웃·고정 구조·문자 리소스 | 중앙 디자인 토큰, 공통 component, 기본 리소스 | CSS/코드 복제 금지. 운영자에게 화면 구조를 임의 스크립트로 변경하게 하지 않는다. |
| 실행 상태·트랜잭션·카운터·감사 | 기존 권위 도메인과 DB | 사용자 편집 금지. 안전 조회/허용 명령만. |

Java, TS/TSX, SQL, CLI, 배치, YAML, HTML 모두 같은 기준이다. 반복 문구·코드값·운영 환경·timeout/limit/주소·role/상태 비교의 매직 리터럴 금지. 필요한 불변 상수는 의미 있는 이름·타입·단일 소유 위치로 관리한다. 기본값은 typed schema/리소스에서 1회 정의하고 문서·UI·검증을 같은 원천에 연결한다. 임시 검토 값은 review fixture 전용이다. 무조건 DB화 또는 모든 숫자를 상수로 빼는 기계적 변경은 하지 않는다. 실제 운영 데이터는 승인·감사·권한 및 변경 위험에 맞는 경계에서만 관리한다.

## 2. 공통 코드와 메시지 관리

### 2.1 메뉴와 데이터 계약

- 시스템 관리 → 공통 설정 관리 → **공통 코드 관리** (`common-codes`), **공통 메시지 관리** (`common-messages`). 기존 공통 정책의 응답 코드 관리(중계 응답 변환, `response-mapping`)와 독립이다. 현행 메뉴·업무 영역·화면 및 G04 분모는 REQUIREMENTS §3의 단일 기준을 적용한다. 신규 2개 업무는 현행 G04에 포함하고 기존 G04 이력을 보존한다. 검토 모드에만 있는 메뉴 ID를 운영 코드로 단정하지 않는다.
- 신규 테이블을 추가하지 않는다. 기존 `config_object`, `config_version`, `config_reference`, release/operation 계열을 이용한다. 제품 논리 종류는 `COMMON_CODE`, `COMMON_MESSAGE`를 **기존 OBJECT_KIND의 확장**으로 설계한다. 기존 업무 응답용 `MESSAGE`와 혼용 금지. 이 두 이름은 신규 설계 선택이며 실제 kind CHECK/catalog/migration은 P05/P10에서 기존 reference 및 타입 호환을 검증한다. 기존 object_code 64자 제한을 적용한다(기존 Scope 예외 유지). 환경 범위·식별자 불변·UQ(object_type,object_code,environment)·revision/digest·참조를 재사용한다. 시스템 보호 그룹과 업무 정의 그룹을 분리하고 화면에서 고정 코드의 의미/식별자/사용 가능 상태를 변경하지 않는다. 표시명·설명·문구만 새 revision으로 변경 가능. 사용자 정의 코드는 업무 카탈로그가 명시적으로 소비하는 유형만 등록한다. 등록만으로 서버 기능/권한/새 실행 규칙이 생기지 않는다.
- 공통 메시지는 메시지 ID, 사용 영역, 표시명, 문구, 승인된 변수 schema, 활성 여부, 참조 및 revision을 관리한다. `UI`, `GW`, `API`, `OPS`, `CLI` 영역은 설계 분류; 실제 ID는 도메인 소유자와 기존 오류 코드 계약을 대조해 고정한다. 메시지 변수의 타입/민감도/허용 길이/escape는 배포 계약이다. 임의 HTML·JS·SQL·템플릿 평가 금지. 보호 메시지의 비활성화 및 참조 중 비활성화 거절. 현재 적용값과 후보값을 따로 표시한다. 공통 검색/페이지/컬럼/등록·수정·복사/검증/확인/취소/오류·복귀를 재사용. Excel은 §2.1.1의 기존 공통 설정 원칙을 적용한다. 신규 권한 식별자는 P10에 고정하고 그 전 운영 API 기본 거부.

**활성값·후보 비교 및 권위 경계:** 목록의 표시값은 후보가 있으면 후보, 없으면 현재 활성값이며 적용 상태를 항상 함께 표시한다. 상세 비교에는 이름·사용 여부·설명/문구를 활성/후보 각각 표시하고 미적용 신규(활성 없음)와 후보 없음(변경 없음)을 구별한다. 식별 코드·그룹·변수 schema·보호 분류는 편집 시 불변, 참조 수는 서버의 조회 파생값이며 저장 DTO의 권위 입력이 아니다. 후보 검증/저장은 활성값·generation을 바꾸지 않는다. 동기화는 기존 release/operation의 권한·base generation/digest·참조 closure·해당 승인·prepare/ACK 계약을 적용한다. 결과 불명은 동일 작업 조회, 권한 회수·준비 실패·경합은 안전 차단 및 이전 활성 보호. 검토 모드의 `version`/`generation`은 로컬 모델이며 서버 job/노드별 ACK를 대체하지 않는다. 현행 UI에서 이 비교가 작동하는지 검수하고 실제 권위/노드 인수는 개발 후 수행한다(C227).

### 2.1.1 카탈로그의 단일 권위·행위 계약 (C220~225)

01 DB-001/ARC-001~002, 02 §3/§4.0/UI-48, 03 §6.1/6.2/6.3의 `config_object`, `config_version`, `config_reference`, `release_snapshot`, `active_release`, `operation_job`, `node_deployment_status`, `node_cache_state`를 결합하는 현행 보완 계약이다. 03의 이전 OBJECT_KIND 열거표에는 아래 2개 종류를 추가 적용한다. 신규 물리 테이블, 별도 캐시 엔진, 별도 적용 엔진을 만들지 않는다. 02 기존 화면은 그대로 유지하고 `common-codes` / `common-messages`의 검토 React 소스와 생성 HTML을 이 계약의 추가 UI 원천으로 사용한다. 02의 [공통 카탈로그 화면 보완편](catalog-ui-design-r106.docx)은 동일한 현행 검토 화면의 시각 색인이다. 아래 행위 계약이 단일 의미 원천이며 별도 중복 행위표를 만들지 않는다. Excel 공통 검토 흐름(16양식+카탈로그 2종)은 연결했다. 실제 파일/업무별 전체 권한 및 삭제 전수 검수는 잔여다.

| 논리 항목 | DB 저장·조회 권위 및 검증 |
|---|---|
| 식별자 / 그룹 | `config_object.object_type` = COMMON_CODE 또는 COMMON_MESSAGE, `object_code` = 그룹과 코드의 안정적 조합(전체 64자 이하), `environment`와 UQ 조합. 내부 UUID와 화면 식별 코드를 구별한다. 그룹 및 ID는 등록 후 불변. 기존 MESSAGE와 참조 가능한 유형을 혼용하지 않는다. |
| 표시명 / 문구 | `config_version.document`의 형식화된 이름과 설명/문구, 사용 여부. JSON schema version·revision·digest 및 변경 이력 사용. 검토 값의 이름 80자·문구 1000자 제한은 현재 UI 검토 계약이며 운영 schema/API 상한은 P10과 일치시킨다. Unicode·길이·제어문자·변수 validation은 서버에서도 수행한다. |
| 실효 사용 여부 | 배포된 보호 코드 및 참조 중인 항목은 비활성화 금지. 일반 항목의 실효 사용 여부는 활성 revision의 typed document에서 읽는다. 루트 enabled/state는 객체 생명주기와 적용 자격을 나타내며 독립적인 실효 플래그로 수정하지 않는다. 활성 여부와 사용 여부를 구분한다. |
| 보호 / 변수 schema | 제품 고정 카탈로그 및 선언된 소비 계약에서 도출. 등록 요청이 보호 여부, 참조 수, 배포 변수 schema, 적용 상태를 결정하지 않는다. 텍스트 치환 전용 `{name}` 형태의 승인 변수만 허용; 표현식·HTML·임의 속성 접근 금지. 변수형 보호 메시지를 사용자 정의로 복제하여 schema를 우회하지 않는다. |
| 참조 수 / 상세 | 동일 환경·유형의 실제 config_reference closure 및 배포 소비 계약에서 조회 시 계산. 단순 UI의 0건 표시가 삭제/중지 허용 증거가 아니다. 신규 항목과 변경 후보 및 현재 활성 각각의 ID/revision/digest를 구분한다. |
| 저장 후보 / 활성 | 승인된 불변 revision 및 현재 root는 기존 release 계약 사용. 현재 적용값과 후보의 비교는 표시명·사용 여부·문구/설명 전체. 제품 API는 대상 ID, base revision/digest, 허용 입력만 수신하고 서버 권위 값으로 나머지를 구성한다. 검토 Port의 전체 Entry와 숫자 version을 실제 API DTO로 그대로 사용하지 않는다. |
| 캐시 / 적용 | 환경·활성 generation·digest를 포함한 불변 카탈로그. Gateway 거래의 설정 소비는 시작 시 고정 세대 기준이며 신규 세대에서만 새 표시 문구 사용. 권위 보안 fence는 별도 즉시 적용. 메모리 소비에서 임의 DB 조회 금지. |

두 업무 모두 아래 조작을 공통화한다. 권한은 기존 route/action 카탈로그의 승인된 행위 코드와 환경 범위를 사용하고, 실제 신규 식별자 확정 전 운영 접근은 기본 거부한다. 아래 표의 read/create/edit/clone/export/execute는 **필요 능력의 의미**이며 임의로 발급할 권한 문자열이 아니다.

| 조작 | UI 진입·권한/조건 | 결과·오류 및 복귀 |
|---|---|---|
| 목록/상세 | read, 식별 코드 정확 일치/그룹/사용 여부/적용 상태, 공통 검색·페이지·컬럼 | 후보 우선 표시 시 적용 상태 명시. 상세의 활성/후보 독립 표출. 목록 조건·포커스 유지, 권한 회수 시 보호 조회 차단. |
| 신규 | read+create, 사용자 정의 그룹/식별자/이름/문구/사용 여부 | 신규 ID 고유·형식 검증 후 후보만 저장. 활성 없음 표시, 중복/참조 위반 거절. |
| 수정 | read+edit, 현재 revision; 불변 ID·그룹·보호·변수는 편집 금지 | 허용 표시값/사용 여부만 후보로 저장. 활성값·세대 유지. 보호/참조 중 사용 중지 차단. |
| 복사등록 | read+clone+create, 새 식별자·허용 그룹; 변수 schema가 있는 배포 메시지는 복사 진입 차단 | 허용 표시 데이터만 새 입력 양식으로 복사, 기존 ID·보호·참조·revision·활성값·이력은 미복제. 사용자 코드의 그룹은 재사용 가능. 보호 원본의 일반 표시 데이터 복사는 사용자 정의 그룹으로만 허용. |
| 검증/저장/취소 | 변경 전 read+해당 쓰기 권한, 유효 revision/digest, 확인 후 재검증 | 검증은 무변경. 동일 후보 또는 활성값 저장은 no-op. 기존 후보를 명시적으로 현재 활성값으로 되돌리는 경우 확인 후 후보만 철회하고 기존 불변 이력은 보존한다. 새 generation/운영 적용 작업을 만들지 않는다. 취소·경합·잘못된 입력 시 활성/후보 보존. 결과 불명은 권위 재조회. |
| 동기화 | read+배포 조회/실행 권한, 변경 후보 존재 및 필요한 승인·참조 검증 | §3.1 공통 operation/release를 사용. 로컬 검토 적용과 실제 노드 ACK를 구분. 실패·부분·미확인 및 복구는 공통 계약, 재조회 없이 무조건 재실행 금지. |
| Excel/직접 내려받기 | C166/C170과 기존 UI-48: 설정 객체의 기존 자료 read+export, 빈 신규 양식 read+create, 업로드 행별 create/edit; 권위 불변 필드는 읽기 전용 | 신규 카탈로그도 공통 양식·검증·원자 후보 저장을 재사용하도록 설계한다. 보호/변수/참조/활성값·권한을 파일로 변경 금지. 운영 seed와 구분. 02 표12의 기존 16양식과 카탈로그 2종을 공통 검토 시안에 연결한다. 단일 META NEW 또는 EDIT, 전건 검증·확인·원자 후보 저장, 응답 유실 동일 요청 조회를 구분한다. 실제 XLSX 및 권위 저장은 개발 인수; 기존 16종 원천을 임의 변경하지 않는다. |
| 삭제/중지 | 신규 미적용 미참조 초안 삭제 가능 여부와 정확 권한은 기존 공통 삭제 적용표에 신규 유형을 정합화한 후 확정 | 그 전 삭제 API/버튼 기본 거부. 보호 코드·활성/참조·과거 revision의 물리 삭제 금지. 허용 사용자 정의 코드의 중지는 후보→동기화 계약 사용. |

검토 포트는 CAS 값 누락·비정상 자료형, 지원하지 않는 kind, 미승인/추가 필드, ID·변수·참조 위조를 거부한다. 동일값 비교는 JSON 필드 순서와 무관해야 한다. 현재 적용값으로 되돌리는 후보 철회는 확인 후 후보 상태만 갱신하고 운영 세대를 증가시키지 않는다(실제 개발 시 immutable 후보 이력·audit 보존, 정확한 상태 명칭은 기존 03/P10 적용). 검토 모드에서 후보 변경 결과와 활성화 결과가 구분됨을 직접 포트 및 HTML로 검증한다. 실제 DB 권한·감사·승인·노드 ACK는 D02/D10/D11/D12 실행 인수로 연결하며 모의 결과를 서버 성공으로 해석하지 않는다.

### 2.2 서버·UI의 실제 소비

Java Gateway/관리 API/CLI/배치/알림은 동일한 typed `MessageId`와 안전한 resolver를 사용한다. 서버 관리 API 오류는 기존 HTTP/업무 오류 의미를 보존하고 안정적 machine code·안전한 변수·trace ID와 표시 문구를 구별한다. RFC 9457 구조의 관리 API 적용은 기존 API 계약과 호환을 검증해 고정; 중계 원본 응답 또는 OAuth 표준 오류 형식은 바꾸지 않는다. UI는 안정적 코드로 분기하고 화면 공통 메시지 resolver에서 지역화·안전 표시한다. 운영 응답과 로그는 동일 코드/발생 당시 generation을 기록하되 사용자별 민감 원문을 반환하지 않는다. UI가 오류 원문/stack trace로 메시지를 만들지 않는다. 세부 구현의 권위는 서버에 있고 UI 검증은 조작 보조다.

정상 기동 후 메시지 조회는 해당 RuntimeSnapshot의 불변 map, 또는 관리 조회의 권한별 제한 캐시. 메시지마다 DB 조회 금지. 활성 누락/손상은 준비 단계에서 거절한다. 설치/초기 접속/DB 장애/로그인 이전에는 제품에 포함된 최소 안전 메시지 리소스를 사용하며 부정확한 성공을 표시하지 않는다. UI와 Java의 코드/변수 schema는 D01에서 한 권위 manifest와 생성/대조 검사로 관리한다. 현재 TS 기본 리소스는 UI 검토 기반이며 Java 소비·migration seed는 아직 미구현이다.

### 2.3 선택 값 계약 — 하드코딩 금지 (04 U61)

선택 상자(검색 조건·등록/수정 양식·개별 화면)의 값은 화면 코드에 적지 않는다. **조회된 목록 몇 건을 보고 선택지를 만들지도 않는다** — 오늘 목록에 없는 값은 고를 수 없게 되고, 서버가 아는 값과 어긋난다.

| 값의 성격 | 예 | 화면 | 값의 원천 | 서버 |
|---|---|---|---|---|
| 시스템이 정한 값 | 승인 상태, 처리 결과, 프로토콜 | 선택 상자 | 공통 코드 그룹 | 같은 그룹으로 재검증, 없으면 400 |
| 등록된 대상 | API, Adapter, Client, 인스턴스, 인증 서버 | 고르거나 직접 입력(참조) | 등록 목록 API(권한·환경 범위 적용) | 참조 존재·적용 자격 확인 |
| 상대가 정하는 열린 값 | 응답 코드, 원본 오류 코드, 거래 ID | 입력 칸(제안만) | 없음 | 형식·길이·범위만 검증 |

**구현 규칙:**

1. `shared/codes/code-book.ts`의 `codeGroups`에는 **그룹 ID·이름·보호 여부만** 둔다. 값·표시 이름·순서·사용 여부는 DB(`config_object` 종류 `COMMON_CODE`, 새 테이블 없음)가 정하고, 서버가 활성 스냅샷에서 `CatalogPort.activeCodes()`로 준다(로그인 때와 공통 코드 적용 후 다시 읽음).
2. 화면은 검색 항목·양식 명세의 `codeGroup`, 또는 `<CodeOptions group="…" only={[…]}>`로만 선택지를 그린다. `options`에는 서버가 준 등록 목록 함수만 넣을 수 있다(배열은 타입 오류).
3. **보호 그룹**은 서버의 상태·프로토콜 의미와 1:1이다. 운영자는 표시 이름만 바꿀 수 있고 코드 추가·삭제·중지는 배포로만 한다. Java는 같은 코드의 `enum`을 두고 기동 때 DB 활성 코드와 대조해 다르면 기동을 거절한다. **업무 그룹**은 운영자가 값을 늘릴 수 있다.
4. 그룹이 없거나 비어 있으면 선택 상자를 비활성화하고 이유를 보인다. 값을 지어내지 않는다.
5. 값이 아닌 안내(전체·선택하세요·상속·직접 입력)와 화면 조작용 선택(보는 시간 폭·페이지당 건수·빠른 기간)은 예외다. 검사 도구의 허용 목록에 이유와 함께 적는다.
6. 초기 값은 Flyway 기본 자료 migration으로 넣는다. 검토 화면의 `admin-ui/review/code-groups-seed.ts`가 그 원본 표이며 D02에서 같은 그룹·코드로 옮긴다.

**코드 그룹 108개** (화면 등록부에서 추출):

- **업무 그룹 12개(값 추가 가능):** `CHANNEL` 채널 · `SYSTEM_CODE` 연계 시스템(등록 ID 가운데 코드와 같은 값) · `AUDIENCE` Audience · `TIME_ZONE` 시간대 · `IDEMPOTENCY_KEY` 멱등 키 Header · `ALERT_EVENT` 알림 이벤트 · `ALERT_CHANNEL` 알림 전달 채널 · `REVEAL_PURPOSE` 원문 조회 목적 · `CONTENT_TYPE` Content-Type · `CHARSET` 문자셋 · `EXTRACT_ENCODING` 추출 인코딩 · `LANGUAGE` 언어
- **보호 그룹 96개(표시 이름만 변경):** `VIRTUAL_USE` Client 가상 응답 이용 · `TX_ORIGIN` 거래 구분(실제·가상) · `USE_YN` 사용 여부 · `USE_STATE` 사용 상태 · `APPLY_STATE` 적용 상태 · `CANDIDATE_STAGE` 변경 후보 단계 · `INSTANCE_APPLY` 인스턴스 적용 · `DEPLOY_STATE` 설정 적용 상태 · `APPROVAL_STATE` 승인 상태 · `REQUEST_TYPE` 신청 유형 · `PROTOCOL` 프로토콜 · `VIRTUAL_STATE` 가상 응답 상태 · `AUTH_POLICY_TYPE` 인증 정책 유형 · `COMM_POLICY_TYPE` 통신 정책 유형 · `KEY_USAGE` 키 용도 · `KEY_ALGORITHM` 키 알고리즘 · `KEY_STATE` 키 상태 · `SIGN_ALGORITHM` 서명 알고리즘 · `TOKEN_FORMAT` 토큰 형식 · `TOKEN_TYPE` 토큰 유형 · `TOKEN_STATE` 토큰 상태 · `CLIENT_AUTH_METHOD` Client 인증 방식 · `CONTROL_TYPE` 통제 유형 · `CONTROL_STATE` 통제 상태 · `CONTROL_RESPONSE` 통제 응답 방식 · `VALUE_DIRECTION` 값 방향 · `VALIDATION_STATE` 검증 상태 · `ASSIGN_TARGET` 값 설정 위치 · `OVERFLOW_ACTION` 초과 처리 · `LOG_SCOPE` 로그 범위 · `LOG_STORE` 로그 저장 방식 · `LOG_TARGET_KIND` 로그 대상 구분 · `LOG_LEVEL` 로그 레벨 · `LOG_SOURCE` 로그 설정 출처 · `ENV` 환경 · `TRANSFER_STATE` 이관 검증 상태 · `TRANSFER_REFS` 참조 설정 포함 · `TRANSFER_CONFLICT` 이관 충돌 처리 · `DIAG_ITEM` 진단 수집 항목 · `TRANSFER_SCOPE` 이관 대상 메뉴 · `UNKNOWN_CONFIRM` 결과 미확인 확인 결과 · `NODE_STATE` 인스턴스 운영 상태 · `NODE_MATCH` 설정 일치 · `NODE_ROLE` 실행 역할 · `NODE_VIRTUAL` 인스턴스 가상 응답 · `ACCOUNT` 계정 상태 · `TX_RESULT` 거래 처리 결과 · `OUTCOME` 처리 결과(성공·실패) · `AUTH_RESULT` 인증 결과 · `AUTH_ACTION` 인증 행위 · `AUDIT_ACTION` 관리 작업 행위 · `AUDIT_RESULT` 관리 작업 결과 · `CATALOG_STATE` 공통 코드·메시지 적용 상태 · `MENU_KIND` 메뉴 유형 · `MENU_LEVEL` 메뉴 단계 · `MENU_VISIBILITY` 메뉴 표시 여부 · `LOG_CAPTURE` 로그 수집 범위 · `PROTECT_SCOPE` 자동 통제 범위 · `PROTECT_STATE` 자동 통제 상태 · `PROTECT_MODE` 자동 장애 통제 방식 · `ADAPTER_PROTOCOL` Adapter 프로토콜 · `HTTP_METHOD` HTTP Method · `API_TRANSFER` API 전송 유형 · `API_MODE` API 처리 방식 · `ROUTE_MATCH` 메시지 경로 조건 · `OFFSET_RESET` Offset 초기 위치 · `MESSAGE_KEY_MODE` 메시지 Key 정책 · `BROKER_SECURITY` Broker 연결 보안 · `MESSAGE_ORDER` 메시지 처리 순서 · `MESSAGE_RESULT` 메시지 결과 상태 · `TLS_MODE` 연결 TLS 방식 · `CLIENT_CERT` Client 인증서 요청 · `PORT_KIND` 포트 용도 · `APPROVAL_MODE` 승인 정책 · `SYNC_SCOPE` 동기화 범위 · `GRANT_STATE` 권한 부여 상태 · `VALUE_TYPE` 값 타입 · `VALUE_REQUIRED` 값 필수 여부 · `VALUE_SENSITIVITY` 값 민감도 · `VALUE_PURPOSE` 값 허용 용도 · `OVERRIDE_RULE` API별 재정의 · `EXTRACT_SOURCE` 값 추출 출처 · `LENGTH_UNIT` 길이 단위 · `MISSING_ACTION` 누락 처리 · `MULTIPLE_ACTION` 다중값 처리 · `CONDITION_KIND` 검증 조건 유형 · `HEADER_ACTION` Header 동작 · `BODY_ACTION` Body 동작 · `ASSIGN_SOURCE` 설정 값 출처 · `ASSIGN_CONFLICT` 값 충돌 처리 · `FORWARD_BASE` 기본 전달 방식 · `BODY_TRANSFER` 본문 전송 유형 · `RESPONSE_POLICY_KIND` 응답 정책 종류 · `ERROR_STAGE` 오류 발생 위치 · `POLICY_SCOPE` 정책 적용 범위 · `THRESHOLD_UNIT` 임계 단위

**검사:** `node docs/tools/verify-select-codes.cjs` — 제품·검토 화면의 선택지 하드코딩 0건, 모든 그룹에 값 있음, 목록 표본 값이 모두 그룹에 있음. 서버 완료 조건: 그룹 밖 값 저장·조회 400, 표시 이름 변경이 동기화 후 전 화면에 반영, 보호 코드 중지·삭제 거절.

## 3. 성능 중심 캐시·동기화 계약

기존 01 §2.1, ARC-002, T18, §9.3과 03 §6.3을 강화한다. Caffeine 3.x(제한된 보조 캐시)와 `AtomicReference<RuntimeSnapshot>`(완전한 불변 활성 설정)만으로 시작한다. Redis·MQ·별도 캐시 서버를 기본 설치에 추가하지 않는다. 도메인별로 cache를 중복 구축하거나 transaction마다 DB를 읽는 공통 helper를 만들지 않는다.

| 영역 | 읽기 전략 / 소유자 | 캐시 키·수명·무효화 | 장애/일관성 |
|---|---|---|---|
| route/API/Adapter/정책/공통 코드·메시지/로그/알림 설정 | configuration 불변 snapshot 전체 참조 closure | 환경+generation+digest; 활성 항목은 TTL/eviction 없음; 새 세대로 교체 | 미완성 후보 거절. 기존 세대 유지, 실제 권위 불명 신규 거래는 01 HA 계약으로 차단 |
| CEL/정규식/변환 계획 | policy 준비 단계 compile once | version+schema+digest+엔진 버전; 비활성 보조 캐시 weight 제한 | 실행 중 컴파일/실행 폭주 금지. 불량 후보 거절 |
| 공개 JWKS·외부 OAuth 토큰 | oauth 제한 Caffeine/single-flight | 환경+issuer+client/credential/키 version+scope/audience 등 전체 신뢰 경계; TTL은 실제 유효기간/승인 상한 이내 | 폐기/회전/epoch 무효화. 만료·미확인 토큰 사용 금지; 오류 캐시로 권한 부여 금지 |
| Health/운영 관측 | operations 노드/Endpoint 관측 캐시 | node+boot+endpoint+adapter version+generation; observed_at/valid_until | 미관측/STALE 구별. 이전 설정 관측으로 새 Endpoint 정상 판정 금지 |
| 세션·권한·API grant/보안 회수 | admin/oauth/apicatalog 권위 fence/epoch | 허용된 보조 캐시만; 사용자·환경·권한 epoch로 구분, 즉시 회수 | 오래된 긍정 결과로 허용 금지. 최신 확인 불가 시 거절 |
| 엄격 전역 호출량/동시성·멱등·비동기 선점/필수 로그 | traffic/asyncjob/transaction DB 권위 | 정책 해석만 snapshot; counter/lease/fence/commit은 기존 원자 계약 | 캐시로 권위 갱신/필수 기록을 생략하지 않는다 |
| 관리자 목록·상세·코드 표시 | 서버 제한 조회 캐시 및 UI 승인된 Query 캐시 | 환경+권한 epoch+사용자 범위+조건+페이지+generation, 안전 DTO만 | 로그아웃/환경·권한 변경 폐기, stale 시각 표시, 변경 후 권위 재조회 |

**hot path 절대 조건:** 설정/라우팅/정책/메시지/컴파일 캐시 조회의 정상 활성 경로 DB select 0회, 설정 parse/compile 0회(최초 로드·후보 준비·명시 재적재는 별도). 권위 인가/점유/필수 내구성 쓰기는 기존 계약에서 필요한 최소 접근만 수행한다. SQL 종류별 횟수/latency를 분리 측정하고 단순 거래 전체 DB 0회로 왜곡하지 않는다. N+1, 무제한 결과, 무한 큐, 매 요청 polling/전체 설정 reload, 전역 lock 경합, 외부 API 캐시 stampede를 금지한다. 가변 보조 캐시는 maximumWeight/size·TTL·single-flight·bounded executor·실패 backoff·격리; 단순 TTL로 보안 회수 또는 권위 일관성을 대체하지 않는다. 활성+후보+참조 중인 이전 세대의 peak heap, pool/queue/버퍼 예산을 함께 산정하고 초과 후보는 활성화 전에 거절한다. 정확한 TTL/heap/풀/timeout 수치 및 성능 SLO는 01의 승인 상한·PoC 측정으로 확정한다. 임의 운영 기본값은 추가하지 않는다.

**캐시 자원·조회 최적화 세부 계약**

- 활성 root는 환경별 하나의 권위 포인터로 관리한다. 한 거래는 ingress에서 정확히 한 번 계획 handle을 획득하고 응답/비동기 완료·취소의 단회 종료 경계에서 반환한다. 계획 획득과 retire가 경합해 이미 종료된 자원을 재참조할 수 없도록 한다. 진행 거래의 참조가 남은 상태에서 TTL, 관리자의 캐시 삭제, 준비 실패로 이전 세대 연결/키/버퍼 자원을 강제 종료하지 않는다. 기존 안전 fence 및 승인된 종료 조건은 우선 적용한다. 설정을 매 요청 복사/직렬화하지 않는다.
- 증분 동기화는 변경 객체와 역참조 closure를 계산하고, **동일한 환경·권위 버전·내용 digest·컴파일러/스키마·보안 의존성**이 확인된 불변 결과만 재사용한다. 참조 변경이나 삭제를 놓치지 않도록 후보 전체 참조 무결성은 활성화 전 검증한다. 증분 검증 실패 시 제한된 전체 재준비 또는 후보 거절; 현재 활성값에 부분 patch 금지. 새 세대에 구세대 캐시를 단순 복사하지 않는다.
- 전체 메모리 예산에는 active + 준비 중 후보 + 모든 참조 중 retired generation + Caffeine 보조 cache + in-flight loader/queue + 연결/직접 버퍼를 포함한다. 보조 캐시 weight는 힙 사용량 추정치이지 전체 JVM 메모리 상한이 아니다. 가변 값은 불변 교체하여 weight를 재산정한다. 지연 정리 및 동시 miss의 순간 peak도 측정하고, 후보 예산 부족 시 신규 준비를 제한/거절한다. 활성 필수 계획을 eviction해서 메모리를 확보하지 않는다.
- 보조 cache refresh는 데이터 유효기간 연장 또는 폐기 상태 무효화를 의미하지 않는다. 외부 인증·키는 승인된 유효 시간 및 권위 회수를 다시 확인하고, 실패한 갱신에서 만료/회수된 이전 결과를 반환하지 않는다. 동일 키 요청은 제한된 single-flight; 전체 loader 수와 대기열도 별도 제한한다. 보안상 서로 다른 환경/issuer/credential/권한 경계끼리 캐시를 공유하지 않는다.
- DB 최적화는 설정 조회 제거에 그치지 않는다. 권위 grant/fence/admission/필수 기록은 기존 트랜잭션 의미를 보존하는 범위에서 인덱스, 필요한 컬럼 projection, 동일 트랜잭션의 불필요한 중복 read 제거, bounded batch(원자성·내구성 허용 범위)를 검토한다. 로컬 quota 예약 예산은 기존 승인 전 비활성. DB pool을 업무 권위/설정 준비/관리 조회·배치 용도별 예산으로 격리하고, 전체 connection 예산을 넘지 않도록 한다. 관리자 목록·Excel·보존 작업이 Gateway 요청의 권위 DB 접근을 고갈시키면 실패다. 필수 기록의 지연 flush/임의 샘플링으로 성능 목표를 맞추지 않는다.

C228~C232의 정확 제어/근사 관측·메모리 상한·노드/군 한도·로그 및 동기화의 세부 설계는 [용량 보호 §5](adapter-capacity-contract.md)에 단일 관리한다. 기존 S01~12에 결합하며 새 시험 ID나 모듈을 중복 생성하지 않는다.

### 3.0 설정 반영 기본 원칙 — DB 먼저, 재시작 없이 (04 U47·U48)

![설정 반영 6단계](../images/config-sync.svg)

**한 줄 원칙:** 운영 콘솔의 모든 변경(등록·수정·복사·사용 중지·재사용·삭제·엑셀·이관·롤백)은 **DB 권위 저장이 먼저 commit되고, 그 다음에만** 실행 중인 각 인스턴스의 메모리에 **재시작 없이** 반영한다. DB 저장이 실패하면 어떤 인스턴스에도 반영하지 않는다. 설정값 때문에 서버를 내렸다 올리는 운영 절차를 만들지 않는다.

**반영 경로 3종(모든 메뉴는 이 중 하나):**

| 경로 | 적용 메뉴 | 순서 | 운영자가 보는 결과 |
|---|---|---|---|
| ① 설정 동기화 | SRC·TGT Adapter, API 목록, API 정책 6종, 인증 정책, Scope, Client(일반 속성), 키·인증서(등록·교체), 알림 설정·수신 그룹, 로그 설정 관리(DB·파일), 공통 코드·메시지 | 변경 후보 저장(DB) → 승인(정책에 따라 자동/수동) → [동기화] 한 건·선택·메뉴·전체 → 새 설정 버전 commit → 각 인스턴스가 변경분을 준비해 원자 교체 → 인스턴스별 적용 확인(ACK) | 상세 '최근 적용'(적용 ID·버전·시각·결과), 설정 적용 이력 1건(인스턴스별 적용 버전·시각·실패 사유), 인스턴스 관리 '설정 버전·설정 일치' |
| ② 보안 즉시 반영 | 관리자 계정(사용 중지·비밀번호/MFA 초기화·세션 종료), 권한 그룹, 메뉴 권한, Client 차단, Secret 교체, 토큰 폐기, 키 폐기 | DB 권위 commit + 보안 세대(epoch) 증가 → 각 인스턴스가 다음 요청부터 새 권한으로 판정. 승인·일반 동기화 대기로 지연하지 않음 | 처리 결과 즉시 표시, [권한 반영 상태 확인]·작업 이력 |
| ③ 운영 명령 | 서비스 통제(점검 예약·긴급 차단·해제), 인스턴스 재적재·Drain·복귀·로그 레벨, 승인 정책 | DB에 명령·상태 기록 → 대상 인스턴스가 즉시 수행(예약은 시각 도래 시) → 결과 기록 | 해당 화면 상태 열, 작업 이력 |

조회·기록 메뉴(대시보드, 거래 로그, 인증 이력, 관리자 작업 이력, 설정 적용 이력, API 신청 내역)는 반영 대상이 아니다.

**유실·불일치 방지 규칙:**

1. **DB가 유일한 기준:** 인스턴스 메모리는 DB 활성 설정 버전의 사본이다. 사본과 DB가 다르면 언제나 DB 쪽으로 맞춘다(인스턴스 관리 '설정 일치', [재적재]).
2. **알림은 힌트, 확인은 대조:** 변경 알림(LISTEN/NOTIFY)이 유실돼도 각 인스턴스는 주기 대조(reconcile)로 DB 활성 버전과 자기 버전을 비교해 스스로 따라잡는다. 알림만 믿고 끝내지 않는다.
3. **원자 교체·실패 시 유지:** 새 설정은 거래 처리 밖에서 전부 준비·검증한 뒤 한 번에 교체한다. 준비가 실패하면 기존 설정으로 계속 처리하고 실패 사유를 적용 이력에 남긴다(반쯤 바뀐 상태 없음). 처리 중 거래는 시작 시점 설정으로 끝낸다.
4. **기동·복귀 시 최신 적재:** 새로 뜨거나 장애에서 돌아온 인스턴스는 DB 활성 버전을 먼저 적재한 뒤에만 거래를 받는다(readiness). 꺼져 있던 동안의 변경을 놓치지 않는다.
5. **부분 적용은 성공이 아니다:** 일부 인스턴스만 적용되면 '일부 적용'으로 표시하고 미적용 인스턴스를 [재적재]로 맞춘다. 결과를 모르면 '미확인'으로 두고 같은 작업 ID로 재조회한다(새 요청으로 재실행하지 않음).
6. **DB 장애 중:** 인스턴스는 마지막으로 적용한 설정으로 거래를 계속 처리하고, 운영 콘솔의 변경은 저장 실패로 거절한다(메모리에만 반영하는 우회 금지).

**재시작이 필요한 항목은 기동 설정뿐이다:** 실행 역할(`jag.node.roles`), DB 접속 정보·풀 상한, 보호 키 저장소 위치, 관리 콘솔·업무 Connector의 Tomcat 수준 설정. 이 항목도 [Drain] → 재기동 → [복귀]로 한 대씩 바꿔 서비스 중단이 없게 한다. 그 외 운영 콘솔에서 바꾸는 값을 재시작 대상으로 설계하지 않는다. SRC Adapter 수신 주소·포트 변경은 새 수신을 연 뒤 기존 수신을 Drain하는 순서로 반영하며, P01/P02 실측에서 무중단 교체가 불가한 조합이 확인되면 그 조합만 사용자 승인으로 예외 처리한다.

### 3.1 무중단 변경 절차

1. 관리 UI에서 권한·참조·revision·변수·타입·보호 검증 후 후보 저장. 현재 활성 불변.
2. 선택/영역/전체 동기화 요청은 기존 `operation_job`/`release_snapshot`/`config_change`를 통해 고유 작업과 manifest를 기록한다. 승인 필요한 변경은 승인 digest만 준비한다. 이미 활성 세대 재적재와 새 후보 활성화를 구별한다.
3. 모든 필요한 참조·키/정책·컴파일·메모리/풀 준비를 거래 처리 thread 밖에서 수행한다. 실패하면 활성 참조를 유지하며 원인/시각/job 표시. 일부 준비 완료는 성공 아님.
4. 기존 01/03 원자적 `active_release`/generation 계약에 따라 활성 root를 교체한다. 각 노드는 완전 검증한 로컬 snapshot을 atomic swap하고 실제 `node_cache_state`/`node_deployment_status` ACK를 기록한다. 새 거래는 일관된 세대, 진행 중인 거래는 시작 시 고정된 세대 및 자원 참조를 유지한다. 즉시 회수 보안 fence는 별도 우선 적용. 권위 세대를 충족하지 못하는 노드는 기존 HA/readiness 규칙에 따라 신규 트래픽을 차단/격리하며 안전하지 않은 구세대 서비스를 강제 지속하지 않는다.
5. PostgreSQL LISTEN/NOTIFY는 commit 이후 변경 신호로만 사용한다. 전용 수신 connection의 LISTEN 등록을 먼저 commit하고 별도 권위 조회로 기준 generation을 취득한 후 이후 신호를 처리한다(재접속도 동일). 수신 connection의 장기 transaction 및 신호별 전량 reload 금지. 영속 manifest+generation/digest reconciliation이 권위. 신호 중복/누락/순서 역전/재시작/재접속 시 최신 권위 조회로 수렴한다. 기존 활성 복원도 별도 승인된 generation 전이; 단순 mutable map 교체 또는 부분 적용 금지.
6. UI는 요청 접수/준비/적용/부분/실패/미확인, 대상 노드, desired/applied generation, digest 일치, 마지막 시각·오류 코드·job ID를 표시한다. 모든 변경형 업무 화면에서 현재/후보 비교 및 적합한 동기화 진입점을 공유한다. 계정·권한·긴급 보안 회수는 보안 epoch/fence 전용 상태로 표시(일반 업무 동기화 지연 허용 금지). 메뉴 개인 설정/이력 조회/런타임 작업은 의미 없는 전체 동기화 버튼 금지. 실제 적용 권한 없으면 실행 버튼 미표시/직접 API 거부. 결과 미확인 작업은 권위 상태를 조회하며 무조건 재실행 금지.

### 3.1.1 공통 설정 동기화 및 안전 폐기 (C250)

**적용 범위:** 기존 02 §3·§4 공통 적용표(29개), 부록 A, 01 ARC-002/API-007/OPS-003, 03 §6.3, 공통 코드/메시지 및 Shell. 모든 설정형 메뉴에 공통 적용한다. 기존 유형별 더 엄격한 보호·권한은 유지하며 조회/이력·즉시 보안 명령에 가짜 동기화/삭제 기능을 신설하지 않는다. 최신 C250이 기존 문서의 사용 중인 등록 객체 직접 삭제 또는 적용 완료 전 폐기 허용으로 해석될 수 있는 부분을 대체한다. AP01~03 승인 정책 및 C235~239의 0대 사전 설정은 유지한다.

| ID | 필수 계약 및 UI 조작 |
|---|---|
| SD01 범위 | (2026-12-18 사용자 결정 04 §16.8 U18로 화면 위치 변경) 일반 설정 목록에는 동기화 버튼을 두지 않는다. 상세 [동기화] = 해당 레코드(및 영향 API 재승인 묶음) 단건, 관리자 권한. 선택한 레코드 / 메뉴 전체 / 시스템 전체 = **설정 동기화 관리** 메뉴(후보 목록 체크박스로 복수 선택). 인스턴스별 재적재(NODE_RESYNC) = 인스턴스 관리 > 운영 조치. 아래 범위 규칙은 그대로 적용: 페이지와 검색 범위를 구별(메뉴 전체는 검색/페이지 필터와 무관한 전체 적격 후보; 권한 밖 대상을 조용히 제외한 뒤 전체 완료로 표시 금지). 기존 SYNC scope OBJECT(한 개 또는 여러 ID)/DOMAIN/ALL 사용; NODE_RESYNC는 활성본의 대상 노드 재적재이며 후보 적용이 아니다. 메뉴/시스템 전체는 승인·검증 자격을 충족한 후보만 포함하고 미승인·미검증 제외 건수와 권한 내 사유를 사전 표시한다. 명시 선택 묶음에 미승인 후보가 있으면 전건 차단한다. 보호·잘못된 참조·권한/최신 revision 불일치 등 실행 전제 오류가 적용 대상에 있으면 전체 활성 전환 금지. 제외 후보는 변경하지 않고 완료 결과에도 범위를 표시한다. 권한에 의해 범위 전체 실행이 불가능하면 개별/선택 범위를 사용하도록 안내. |
| SD02 실제 적용 | 사용 중지는 수정 후보 → 현행 승인 정책(AP01, API 모든 변경 재승인) → 동기화. 권위 root commit 및 해당 노드 atomic swap 이후 신규 거래를 차단/기존 참조를 변경한다. 단순 저장·승인·요청 접수는 적용이 아니다. 진행 거래의 존재 자체로 신규 유입 중지까지 막지 않는다. 진행 거래는 기존 세대와 안전 종료를 유지하며 미확정 거래/점유 해소 전 폐기 금지. SRC/TGT 참조 중지 제한, 서비스 긴급 차단, 보안 즉시 회수는 기존 더 엄격한 계약을 적용. 사용 중지와 물리 listener stop, DB/file 로그 OFF와 예외 상속은 서로 다르다. |
| SD03 확인 | 확인창은 현재/후보 revision, 대상 건수·참조 closure·영향 API 재승인, 대상 노드/boot·목표 세대·진행 거래, 적용 가능/차단·사유를 표시한다. 권위 확인 시점의 manifest/digest·revision·권한·노드 집합을 실행 요청에 결박. 준비 실패는 현재 root 불변; 권위 전환 후 일부 ACK는 부분/미확인, 재조회/실패 노드 격리·재적재. 새 부팅, 증설, 재합류는 최신 승인 설정 확인 후만 readiness. 최신 대상 집합의 일치 확인 없이는 완료/폐기 가능으로 표시 금지. |
| SD04 삭제 전제 | 이미 등록된 설정의 사용자 삭제(논리 폐기)는 **실효 미사용/중지(또는 유형별 안전 대체 상태) AND 최신 권위·대상 노드 적용 확인 완료 AND 현재/후보의 실행 참조 없음 AND 이전 세대 진행·미확정 거래/권위 점유·키/기록 보존 등 안전 보유 없음 AND 기존 권한·보호·revision 검사 통과**일 때만 가능. 대상 노드 하나라도 실패/STALE/응답 없음/이전 boot ACK/미확인/신규 미적용이면 차단. 노드가 사라졌다는 이유만으로 안전 확인을 대신하지 않는다. 공식 제외 노드는 기존 fencing·실행 종료 및 미확정 점유 해결 증거가 모두 있어야 하며 단순 heartbeat 만료는 불충분. 미사용 후보가 저장되었어도 현재 활성 사용 중이면 차단. |
| SD05 삭제 실행 | 사용 중지 → 동기화 완료 → 사용처/진행/보호 확인 → 삭제 확인(사유·영향·권한) → 권위에서 모든 조건·revision/참조·대상 membership/ACK를 다시 검증하고 원자적 논리 폐기 후보 저장/승인/적용. 이미 중지된 실효값은 폐기 적용 전에도 중지 유지. 폐기 후 최신 세대/ACK 및 이력 확인; 물리 row·불변 version/manifest·감사/업무 이력 자동 삭제 금지. 복수 삭제는 전건 원자 검증/저장, 일부 오류 시 전건 미변경; 분산 적용 결과는 별도로 표시. 이전 snapshot에 실행 참조가 없는 과거 이력은 삭제 차단 사유가 아니며 그대로 보존. 폐기 후 새 참조·재활성화·이전 세대 rollback으로 우회 금지(기존 명시 복원 승인 조건 유지). |
| SD06 사전 설정/초안 | 서버 0대에도 등록·검증·승인 후보·예상 용량 가능. 실제 적용은 `대상 서버 없음 / 적용 확인 대기`, 완료가 아니다. 과거 활성 등록 객체의 폐기는 노드 적용/종료 안전 증거 전 금지. 입력 중 취소는 저장하지 않으며, 미신청·미참조·미적용·실행 이력 없는 초안의 전용 폐기/철회는 기존 승인된 해당 권한에서만 가능(등록된 운영 설정 삭제와 구별). 승인/신청/실행 이력의 삭제 및 미승인 draft 권한 추가 금지. |
| SD07 보안/탐색 | 계정·권한·Client·키·토큰의 즉시 회수는 승인 대기나 일반 release 동기화로 지연하지 않는다. 계정/그룹의 사용 중지 및 모든 해당 노드의 최신 보안 epoch/fence·세션/배정 해소 확인은 삭제 전제의 보안 대응물이다. 메뉴 그룹은 숨김→관리 탐색 캐시의 권위 revision 무효화 확인→빈 그룹/참조 없음→삭제; 일반 거래 release 불필요. 모든 경우 상태 미확인 시 삭제 차단, 보호 객체 금지. 독립 보안 처리/탐색 캐시 확인을 성공으로 위조하는 ACK 신설 금지. |
| SD08 공통 UX | 목록/상세에 현재 사용 여부·후보·동기화 상태를 분리 표출, 사용 중지는 수정 흐름, `삭제`는 권한 없거나 실행 전제 미충족이면 버튼 숨김(C181 유지), 권한 내 사유+사용처/적용 이력/인스턴스 이동; 요청 진행 중만 일시 비활성(필터·선택 유지). 확인 전 영향 요약과 권한 내 상세, 비권한 사용처는 정보 노출 없이 차단 사유만 표시. 403 권한 회수/409 경합/422 검증/응답 유실 후에는 기존 요청 조회, 임의 재실행 금지. Excel·직접 API도 같은 서버 판정기를 사용. |
| SD09 구현 추천 | configuration application에 범위 해석→역참조 closure→typed 검증→승인 manifest→기존 전환 서비스를 조립. 공통 lifecycle eligibility 판정은 유형별 capability/보호/ref/retired handle 검사 port와 합성, 화면별 CRUD 복제 금지. admin/security와 menu는 기존 소유자가 같은 확인 결과 모델만 제공. UI는 기존 SyncSummary·공통 확인창 재사용; 관리 작업에서만 권위 조회, 거래별 추가 DB 접근 없음. |

**권위 원천 및 경합:** `config_object.current_version_id`는 독립 권위가 아니며 `active_release` + `release_snapshot`/`config_reference`의 활성/후보 closure와 `config_version.document.enabled` 등 타입별 상태를 사용한다. `operation_job`의 기존 SYNC scope 및 manifest, `node_instance`의 node/boot/readiness, `node_deployment_status`와 `node_cache_state`의 최신 세대/digest/ACK를 사용. UI 카운터나 TTL만으로 삭제 가능 판단 금지. 이전 runtime handle·실제 송신 미확정·비동기 job/lease/키 hold는 각 소유 서비스에서 확인. 적용과 폐기/참조 추가를 기존 revision/권위 트랜잭션 및 fence로 직렬화; 무한 분산 락이나 거래별 설정 SQL 금지. 정확한 wire key/권한 신규 부여·제약은 기존 P10 확정 조건 유지. 테이블·메뉴·권위 엔진 추가 없음.

**전체 업무 적용표:** 아래는 기존 허용 행위에 C250을 합성한 설계 계약이다. `중지/상속/교체`는 유형별 안전 상태이며 권한 신설이 아니다. 동일한 공통 판정기를 사용하되 읽기 전용/보안/운영 명령 구분을 유지한다.

| 업무 영역 | 동기화 / 권위 확인 | 삭제 전 단계 | 유형별 보호/기존 행위 |
|---|---|---|---|
| 대시보드 | 해당 없음 | — | 관측 대상 선택 및 새로고침만; 설정 적용 아님 |
| Adapter 목록 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | ADP-15/adp.retire; API 참조·리스닝/pool/미종결 송신·점유 보호; SRC/TGT 공유 자원 영향 |
| API 목록 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | API-16/api.retire+api.submit; 모든 변경 재승인, grant/진행 거래/참조 보호 |
| API 신청 내역 | 후보는 해당 설정 메뉴에서 적용 | 초안 폐기 | REQ-08 취소; REQ-DELETE 제안은 기존 승인 권한 확정 전 금지; 신청/승인 이력 불변 |
| 인증 정책 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | OAP-11/auth.retire; Client·발급/검증·유효 토큰 보호 |
| 키·인증서 관리 | 설정 동기화 + 보안 확인 | 교체·폐기 | KEY-10/auth.retire; 실제 사용처·회전·이전 기록 복호/검증 hold; 폐기 권위 및 ACK, 원문 물리 삭제 아님 |
| Client 관리 | 설정 동기화 + 보안 확인 | 중지 | CLI-11/client.retire; grant·token·session 회수 및 보안 fence+설정 ACK |
| Scope 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | SCP-09/auth.retire; Client/API/발급 범위 참조 보호 |
| 토큰 관리 | 보안 epoch/회수 확인(단건·허용 선택) | 폐기 | token.revoke만; 즉시 폐기, 물리 삭제·release 동기화 없음 |
| 인증 이력 | 해당 없음 | — | 조회 전용, 승인 보존만 |
| 거래 로그 조회 | 해당 없음 | — | 일반 로그 조회 전용, 승인된 비동기 조치 별도; 삭제 금지 |
| 인스턴스 관리 | 객체/영역/전체/노드 재적재 또는 작업 재조회 | — | 자동 등록 노드, ALL/DOMAIN/OBJECT 적용 및 NODE_RESYNC; 임의 삭제 금지 |
| 서비스 통제 관리 | 후보는 해당 설정 메뉴에서 적용 | 초안 폐기 | CTRL-09/07 해제/복구; CTRL-DELETE 제안 확정 전 금지; 실행/감사 불변 |
| 로그 설정 관리 — DB | 레코드·선택·메뉴 전체·시스템 전체 | 상속 | LGC-09/proc.retire; 예외만, OFF는 미사용 아님, 공통 기본 및 로그 데이터 보호 |
| 로그 설정 관리 — 파일 | 레코드·선택·메뉴 전체·시스템 전체 | 상속 | FLC-DELETE/proc.retire; 예외만, 파일 OFF와 구분; 실제 파일 삭제 아님 |
| 알림 설정 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | ALT-10/alert.retire; 채널/그룹/규칙 참조·진행 발송 보호 |
| 값 추출 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | HDR-10/hdr.retire; 거래 ID 후보·추출/정책/API 참조 |
| 값 검증 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | VAL-12/hdr.retire; 필수 검증 및 참조 보호 |
| 값 설정 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | HDP-10/hdr.retire; 참조 보호 |
| 응답 코드 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | ERR-11/resp.retire; 기본 오류 응답 및 참조 보호 |
| 호출량·부하 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | MTR-10/traffic.retire; 필수 상한·공유 그룹·점유/참조 보호 |
| 통신·비동기 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | PRC-11/proc.retire; 시스템 기본·활성 job 및 참조 보호 |
| 관리자 계정 관리 | 보안 epoch/회수 확인(단건·허용 선택) | 중지 | ADM-12/admin.retire; 자기/마지막 관리자·세션 폐기·보안 fence 확인 |
| 권한 그룹 관리 | 보안 epoch/회수 확인(단건·허용 선택) | 중지 | RBAC-09/rbac.retire; 배정 없음·기본 그룹·마지막 관리자 및 보안 epoch 확인 |
| 관리자 작업 이력 | 해당 없음 | — | 불변 감사, 삭제 금지 |
| 승인 관리 | 해당 없음 | — | 승인/반려 권위 결정; 불변 이력 삭제 금지 |
| 설정 적용 이력 | 객체/영역/전체/노드 재적재 또는 작업 재조회 | — | 결과 조회·허용 재시도/롤백; 이력 삭제 금지 |
| 설정 이관 | 후보는 해당 설정 메뉴에서 적용 | 작업 취소 | 가져오기 후보는 원래 메뉴 계약; 임시 작업 TTL/취소, 원천 설정 삭제 금지 |
| 메뉴 관리 | 탐색 캐시 무효화 확인 | 숨김 | MENU-05/menu.delete; 빈 사용자 그룹만, 탐색 cache 무효화 확인·보호 route 금지 |
| 공통 코드 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | 공통 코드 보호 종류/값·모든 사용처; 기존 승인 범위에만 폐기 허용 |
| 공통 메시지 관리 | 레코드·선택·메뉴 전체·시스템 전체 | 중지 | 공통 메시지 필수 코드·변수·사용처/기본값 보호 |
| 공통 Shell / 내 계정 | 세션/권한 즉시 적용만 | — | 본인 계정/세션 전용; 임의 삭제 또는 전체 release 없음 |

**검수/인계:** D02 공통 lifecycle 판정·권위 검증, D03~09 도메인 조건, D10 범위/manifest/노드 ACK·복구, D11 전 메뉴 UI, D12 S06~12 및 통합 회귀. [공통 UI 조작 시안](configuration-lifecycle-preview.html)은 32개 영역의 적용/비적용, 레코드/선택/메뉴/전체 동기화, 승인·부분 ACK·0대·참조·미확정·권한 및 보안/탐색 대응을 검토한다. 실제 권위 DB/런타임 시험은 개발 이후이며 독립 시안이 제품 구현을 증명하지 않는다.

### 3.2 성능·장애 인수 체크 (P03/P05/P10/P11/D12)

| 인수 ID | 주 시험 소유 D / PoC | 실제 자극 및 관측해야 할 독립 합격 증거 |
|---|---|---|
| S01 | D02 / P03 | warmed 정상 거래에서 설정·route·policy·message SQL SELECT 0회, parse/compile 0회. 실제 JDBC 실행과 compiler 호출을 분리 계측하고 결과/권위 기록 일치. |
| S02 | D02 / P03 | 빈 캐시 기동·증분/전체 후보 준비에서 DB 조회 수·시간·계획 수를 별도 기록. 변경 없는 불변 결과 재사용과 삭제/역참조 closure 정확성 확인. 준비 중 거래의 반복 로드 없음. |
| S03 | D02 / P03 | 보조 cache의 크기/weight/TTL 한계, 대량 키·가변 크기·동시 miss, eviction 이후 로드 결과 검증. active snapshot eviction 0; 실제 peak heap과 설정 예산 대조. |
| S04 | D05 / P04 | 동일/서로 다른 신뢰 키로 동시 외부 인증·JWKS miss/실패/refresh. 동일 키 중복 load 억제, bounded executor/queue·backoff, 만료/실패한 긍정 결과 사용 0. |
| S05 | D05 / P04·P05 | 환경/issuer/credential/권한 epoch가 다른 키 및 회수와 동시 요청. 교차 cache hit·회수 이후 무권한 허용 0; 권위 불명 차단. |
| S06 | D02 / P03·P11 | 거래가 이전 세대 handle을 보유한 상태에서 연속 후보 적용/취소. 참조 중 자원 조기 반환 0, 단회 반환, active+candidate+retired+loader peak 예산 및 종료 후 회복. |
| S07 | D10 / P11 | 동일 부하·노드·DB·로그 조건에서 적용 전/중/후 CAP-Q 기준, p95/p99/GC/오류·기록 유실/중복·권위 접근 수 대조. 준비 실패가 정상 활성 거래에 영향 없음. |
| S08 | D10 / P05·P11 | prepare 실패·ACK 부분/유실·DB 단절·listener 최초 등록 경합/재접속·신호 중복/역전. 실제 권위 세대/digest와 ACK 일치, 안전 격리 및 복구; 접수만으로 성공 표시 0. |
| S09 | D07 / P05·P06·P07 | 다중 노드 엄격 카운터/lease/fence·멱등/접수·필수 감사 및 기록. 한도 초과·중복 원업무·확정 기록 유실 0, 권위 DB 생략 0; D08/D09와 함께 검증. |
| S10 | D02 / P03·P10 | 메시지/보호 코드 누락·잘못된 변수·권한 회수 중 동기화. 불량 후보 활성 0, 안전 오류/권위 fence, 서버·UI 동일 코드와 세대. |
| S11 | D10 / P05·P11 | 재기동/rollback 및 여러 구세대의 자원·pool·스레드 추적. 현재 권위 포인터/digest 일치, 참조 종료 후 누수 0; rollback은 새 세대. |
| S12 | D11 / P08·P10 | 후보→준비→활성→노드별 실제 ACK, 부분·실패·미확인·권한 회수·재조회. 서버 증거와 UI 상태/시각/job ID 비교, 허위 성공 0. |

위 12개는 제품 인수 시험이다. 실행 결과는 [QA 상태](../artifacts/qa-status.md)에만 기록하며 D12에서 최종 전수 실행한다. D별 구현 시 관련 시험을 먼저 수행하고, 실제 시험 위치·환경·명령·원천 기대값·결과를 기존 QA 원장에 연결한다. 새 시험 번호나 중복 원장을 만들지 않는다. CAP-Q 및 P10의 승인된 환경·한계 수치는 01 원문을 적용하며 이 표에서 임의 확정하지 않는다.
- 단일/다중 노드에서 기존 승인 성능 수용 기준을 적용한다. 동일 입력·노드·DB·로그 설정·동시성·warmup을 고정하고 cold/warm, 설정 적용 전/중/후, 오류/부하 회복을 별도로 보고한다. throughput, p50/p95/p99, CPU, heap/GC, connection/pool/queue, cache hit/miss/eviction/weight, DB select/write/lock wait, 오류율·거래 누락/중복을 직접 계측한다. 임의 높은 hit ratio만 성공 기준으로 삼지 않는다. 지표 tag에 거래 ID·토큰·원문 개인정보를 넣지 않는다.

### 3.3 전체 실행 평면 DB 최소화 및 기능별 동기화 계약 (C234)

**필수:** 실시간 업무 경로는 Memory-First. DB는 설정의 영속 원천, 승인된 권위 검사/상태 전이, 내구성 기록 및 관리 조회로 한정한다. 정상 거래에서 설정 SELECT/파싱/컴파일, 관측 SQL, 연결·활성·대기 count 적재는 각각 0회. 요청별로 권위 확인이 필요한 구간은 그 이유·소유자·트랜잭션·실패 응답을 명확히 하고 실제 SQL과 왕복 수를 분리 계측한다. DB 접근을 줄이기 위해 권한 회수·strict 전역 한도·필수 기록·원격 UNKNOWN을 약화하지 않는다. 현재 승인된 dispatch fence 및 내구성 계약은 유지한다. 새로운 DB/Redis/MQ/운영 서비스/외부 API/메뉴/권한/테이블을 추가하지 않는다. 아래 유형과 내부 포트 명칭은 설계 분류이며 외부 schema가 아니다.

#### 3.3.1 실행 경로와 권위 분리

```text
관리 plane: 권한/후보 CAS → DB revision/manifest → 변경 신호 → 준비/컴파일 → 원자 적용/실제 ACK
거래 plane: local admission → immutable plan handle → 승인된 인증/인가·정책/route
           → 필요한 전역/보안 권위 허가 및 송신 의도 → 비동기 transport → 단회 종결
기록 plane: 필수 권위 commit/spool(승인된 경계) | 보호된 선택 로그 유한 sink
관측 plane: 정확 local gauge + 관측 counter → 공유 5초 sampler/ring → 노드 수집 cache → UI/알림/파일
```

위 흐름은 책임 경계이며 01의 승인된 실제 평가 순서·송신 전 fence·응답 commit 순서를 대체하지 않는다. DB transaction/connection을 원격 HTTP/TLS/파일 I/O 또는 대기열 대기 동안 보유하지 않는다. 관리·관측 작업은 업무 경로의 실행 자원 및 권위 풀을 침범하지 않는다.

| 접근 분류 | 허용 트리거와 최적 구현 | 비용·실패 경계 |
|---|---|---|
| Q0 설정·관측 | 준비된 typed plan / gauge / 집계 snapshot만 소비 | 요청당 SQL 0, UI 자동 갱신으로 SQL/노드 fan-out 0. cache miss를 DB lookup으로 자동 전환하지 않음 |
| Q1 권위 인가·fence | 기존 계약이 요구하는 보안/dispatch 권위 확인; 소유 포트로 결합 가능한 검사를 같은 짧은 transaction에서 수행 | 필수 검사 시점 유지. 불명은 기존 안전 거절/격리. 캐시 TTL·NOTIFY 수신 자체로 허용하지 않음 |
| Q2 엄격 한도 | 해당 scope가 전역 제한을 실제 사용하는 경우에 한해 원자 rate/lease/CAS | 로컬 선차단으로 낭비 감소. 기존 필수 fence는 별개. 권위 실패 시 신규 허가 불가 |
| Q3 내구성 | 필수 trace/attempt는 **로컬 내구 저널 fsync**(U59), 접수·멱등/작업 선점·종결/감사·보안 변경은 DB commit(Tier A) | 의미가 동일할 때만 batch/통합. 필수 commit 실패를 성공으로 반환하거나 원업무 재실행 금지 |
| Q4 선택 기록 | 실효 저장 정책에 따라 보호 변환 후 제한 sink; OFF면 해당 선택 경로 미생성 | 기록 실패/디스크 포화의 기존 안전 계약 유지. 배치 때문에 권위 기록 손실 금지 |
| Q5 관리·백그라운드 | 초기 로드, 후보 준비, 설정 변경·ACK, 권위 reconciliation/heartbeat, 허용된 Health/작업·보존, 권한 내 상세 조회·Excel | 사용자/요청 TPS가 아니라 변경·노드 수·주기·실제 관리자 작업에 비례. 각 목적별 제한·backoff·cursor/페이지 |

**추천 구조:** 각 소유 모듈에서 기존 typed repository/port를 사용하고 bootstrap에서 제한된 DB 실행 자원을 주입한다. 분류 Q0~Q5는 계측 태그/검토 규칙이지 거대 공통 Repository나 새 프레임워크가 아니다. 동일 transaction 안에서 읽은 동일 권위 값을 재사용하되 commit 이후 또는 다음 송신의 필수 검사까지 생략하지 않는다. 동기 거래·strict 거래·비동기·거절·재시도·Callback·로그 OFF/평문/암호화의 SQL 수는 서로 다른 시나리오로 기록한다. 네트워크 왕복과 JDBC statement/commit 수는 동일 지표가 아니다. 캐시 적중률만으로 DB 최적화 합격 금지.

#### 3.3.2 19개 소유 모듈 — 실행 캐시·DB·동기화·화면 연결

| 소유 모듈 | 실행 메모리 / 추천 자료구조 | DB 사용 및 동기화의 권위 | 기존 UI 연결 / 예외 표시 | D 책임 |
|---|---|---|---|---|
| bootstrap | 기동 시 자원 조립, readiness 상태 | 설치·기동 검사, 노드 등록, 종료; 거래별 없음 | 인스턴스/설치 진단; 준비 미완료는 미가동 | D01/D02 |
| shared | 불변 코드/메시지·검증기·DTO | 별도 저장/조회 없음; configuration 세대 소비 | 공통 메시지·오류·Excel; 실제 적용 세대 | D01/D02 |
| configuration | immutable root, typed index, 역참조 closure, handle | config/release/manifest/ACK; 후보·재조정만 읽기, LISTEN+reconcile | 설정 적용 이력·인스턴스·모든 변경형 화면; 활성/후보/노드 ACK | D02/D06/D10 |
| admin | 권한 projection·메뉴·제한 조회 cache | 계정/session/권한 권위 및 즉시 회수, 사용자 설정 변경 | 관리자·권한·메뉴·내 계정; 권한 회수와 일반 sync 구분 | D02/D11 |
| adapter | 세대별 connector/pool handle, local 정확 gauge | 설정은 root; 기존 endpoint_health의 (endpoint,node) 최신 관측·사건 기록만, 업무 요청별 Health 조회 금지 | Adapter 상세/운영 상태; 물리 연결과 업무 처리 분리 | D03 |
| gateway | plan handle, request context, 단회 종료 | 소유 port의 필수 fence·기록 호출만; 자체 설정 repository 없음 | 거래 로그/Adapter 운영 상태; 미송신·UNKNOWN 구분 | D03/D04/D06/D07/D08/D09 |
| apicatalog | 사전 컴파일 route index·정책 참조 | 후보 revision 및 grant 권위, 즉시 해지 fence | API·신청·사용권한; 실효값/영향 API | D06 |
| approval | 요청 digest와 참조 projection | 승인·반려·취소의 원자 상태, 감사; 운영 거래에서 조회 없음 | API 신청·승인 관리; 승인과 적용 분리 | D06/D10 |
| transfer | 제한된 package parse·검증 plan | 허용 export 권위 조회, 전건 후보 commit; 자동 활성화 금지 | 설정 이관; 대상별 검증/오류/복구 | D06 |
| oauth | 제한 token/JWKS cache·키별 single-flight | token 발급·폐기·회수, 기존 외부 갱신 권위 및 보호 기록; TTL≠권위 | 인증 정책·Client·Scope·토큰·인증 이력; 만료/회수/갱신 실패 | D05 |
| keymaterial | 세대/키 version별 보호 handle, 제한 TLS 자원 | 승인 키 참조/회전·폐기와 권위 fence; 요청별 키 원문 DB 조회 금지 | 키·인증서 및 Adapter 참조; 원문/비밀 미표시 | D05/D09 |
| policy | typed extraction/compiled CEL·regex/response/assignment | 후보 저장·준비만; 정상 실행 lookup SQL 0 | 추출·검증·설정·응답·통신 정책; 참조/실효 버전 | D04/D03/D08 |
| traffic | 정확 local permit·bounded queue, 집계 분리 | 필요한 strict rate_counter/lease·UNKNOWN 권위만; 변경은 기존 release | 호출량·부하 관리/Adapter; 로컬·군·권위 점유·누락 구분 | D07 |
| asyncjob | 제한 worker와 wake-up 힌트, 준비된 정책 | durable 접수/claim/lease/fence/결과/전달; DB 없는 성공 접수 금지 | 통신·비동기 관리/거래 상세; 접수·실행·전달 상태 분리 | D08 |
| transaction | 안전 metadata, 제한 기록 queue/spool | 필수 trace/attempt 및 허용된 선택 상세, 실제 로그 조회 | 거래 로그/상세; 기록 당시 모드·지연·보존·권한 | D09 |
| logconfig | generation별 실효 DB/파일 로그 설정 | 설정 변경·보존 권위, 선택 저장은 정책에 따라 | DB/파일 로그 설정; 현재/후보/실효·실제 노드 반영 | D09/D10 |
| audit | 사건 metadata/보호된 제한 전달 | 필수 불변 감사/인증 사건; 선택 진단과 분리 | 관리자 작업/인증 이력; 현재 정책과 발생 당시 구별 | D02/D05/D09 |
| operations | 5초 bounded ring, 공유 노드 view cache, Health scheduler | membership/heartbeat, 기존 endpoint_health 최신 행, 승인 override 및 사건/작업 권위; TPS/active 등 metric raw/집계 DB 금지 | 대시보드·인스턴스·서비스 통제·Adapter 운영 상태; freshness/coverage | D10 |
| notification | 상태 전이, 억제 cache, 제한 발송 자원 | 규칙은 snapshot; 권위 발송 작업·기록과 중복 처리 계약 유지 | 알림 설정/발송 결과; 관측 불명·발송 불명 분리 | D10 |

각 D는 위 표와 A01~A19의 해당 소유권을 함께 읽는다. 기존 DB 물리 원천 표와 실제 기능 ID는 그대로 사용한다. 자체 동기화 버튼/스케줄러/DB 테이블을 기능마다 복제하지 않는다. 활성 설정은 불변 세대로 동기화하고, 보조 캐시·권위 명령·관측 조회·이력 조회는 각 수명에 맞는 별도 처리 유형으로 구성한다.

#### 3.3.3 다중 노드 비용·자원 예산 및 장애

**필수:** 단일 노드와 다중 노드는 동일한 권위 의미를 사용한다. 노드 수 증가에 따라 DB connection·Health 호출·작업 polling·로그 적재가 증가하는 비용까지 산정한다. 전체 DB 안전 접속 예산은 `B = DB 운영 승인 상한 - DBA/장애복구/다른 업무 예약`; 모든 실제 물리 pool의 최대 connection과 전용 LISTEN/설치·배치 connection 합은 B 이하. 풀 내부 논리 semaphore는 중복 합산하지 않되 실제 connection은 반드시 포함한다. 1/2/3/N 노드, rolling upgrade 중 구·신 노드 동시 기동, 노드 실패·재접속 폭주에서도 동일 상한을 검증한다. B와 노드별 할당, 외부 DB 공유 예약, 재시작 여유의 실제 수치는 P05/P10에서 확정한다. 기존 03 `node_instance.reserved_db_connections` 및 node/boot CAS와 01의 군 접속 상한을 재사용한다. 실제 DB 예약이 남은 장애 노드의 물리 connection을 종료 확인 전 재할당하지 않는다. 안전한 고정 pool 예산 + 신규 노드 기동 전 권위 예약 및 배치/설치 검증을 기본 추천하며, 자동 pool 재분배/분산 quota 권위 신설을 승인 없이 구현하지 않는다. 노드가 임의로 전체 DB 여유를 자기 몫으로 설정하지 않는다. 업무 권위와 필수 기록에 예약 용량을 두고 관리 조회/Excel/설정 준비/보존은 별도 제한, 대기 및 timeout을 적용한다. 연결 실패 시 제한 backoff/jitter, 동시 재접속 상한, 새 거래의 승인 실패 경계를 적용한다.

**용량 산식(설계 검산용):** 업무 DB 작업률은 `Σ(시나리오 TPS × 해당 Q1~Q4 실측 SQL/commit 수)`와 백그라운드/관리 작업률의 합으로 산정한다. 서버군 업무 TPS를 다시 N배 하지 않는다. 노드별 pool 상한은 각 노드 부하·DB 왕복 대기와 함께 산정하되 DB 전체 상한과 별도로 검증한다. 관측 수집은 공유 수집기 하나/노드(활성 작업 중첩 금지), 자기 노드 로컬 읽기 및 나머지 대상별 제한 수집. N개 노드가 모두 수집 주체일 경우 최악의 원격 대상 읽기 상한은 구간당 N×(N−1)이며 관리자 수와 무관해야 한다. 5초 내 전체 수집 불가 시 승인된 제한 안에서 순회하고 미관측/오래됨/coverage를 표시한다. 규모가 커지면 기존 보호 관리 경로를 통한 공용 집계 주체/재사용 방식을 P09 비교 후보로 평가하되 신규 HA 권위·중앙 단일 장애점·외부 인프라는 승인 없이 추가하지 않는다. 사용자 화면 1개/100개에서 수집 횟수가 증가하지 않는지 검증한다. 내부 5초 관측과 브라우저 자동 갱신은 다르며, 01/02의 OFF 기본/ON 30초 후보를 준수한다.

Health 검사 DB 최신 행은 03의 endpoint/node·boot/generation/seq·valid_until 계약을 유지하며 실시간 Gauge/TPS 이력 적재와 구별한다. 업무 경로는 메모리 관측을 소비한다. 주기별 최신 행 upsert와 제한된 batch, 늦은 결과 CAS 거절을 권장하며 승인 freshness를 훼손하는 생략은 금지한다. 외부 OAuth의 `oauth_external_cache` 권위 보호 저장 및 갱신 fence도 유지하고 노드별 cache hit마다 조회를 새로 추가하지 않는다(기존 즉시 무효화/권위 검사 우선).

**권위 장애 결정:** 설정 준비 실패→이전 활성 유지; 권위 fence 불명→해당 신규 송신 차단; strict DB 불명→새 permit 거절; telemetry 단절→N/A 및 자동 회복의 승인 안전 경계, 관측 자체로 거래 종료 금지; 선택 로그 장애→해당 mode/기록 계약의 유한 실패 경계; 필수 기록 실패→기존 commit/spool/차단 계약; 노드 재합류→현재 manifest/digest·보안 fence·실제 ACK/readiness. DB 장애 전체 허용/전체 차단이라는 단일 스위치로 구현하지 않는다. 진행 거래/원격 UNKNOWN 및 보안 회수는 기존 안전 계약이 우선한다.

**업무 유형별 DB 장애 적용 결정표 (R123-01/02, R121-08/13):** 아래는 기존 Q0~Q5의 실행 경계를 구체화한 것이며 DB 장애 시 fail-open을 신설하지 않는다. 로그 모드 OFF/PLAIN/ENCRYPTED는 선택 상세만 바꾸고 필수 권위 상태는 바꾸지 않는다.

| 권위/경로 | 신규 허가 | 진행/응답·원천 완료 |
|---|---|---|
| Q0 설정 준비 장애, 활성 snapshot 유효·필수 fence 확인 가능 | 해당 준비/변경만 중단; 기존 활성에 따라 기존 허가 | 현재 generation 유지, 새 apply 성공 금지. 보안 회수/fence 불명으로 바뀌면 아래 차단. |
| Q1 보안/회수/환경 권위 불명 | HTTP 및 broker 신규 실제 송신/재처리 모두 해당 경로 차단; cached principal로 우회 금지 | 송신 전 거절; 이미 전송된 거래는 결과 증거 처리만 허용하며 미확정은 UNKNOWN. 새 Callback/ACK 허가로 간주하지 않음. |
| Q2 strict ON의 권위 허가·점유 불명 | 해당 strict scope 신규 permit 거절. 다른 scope는 독립 권위가 확인된 경우만 유지 | 미확정 점유 회수 금지. strict OFF라도 Q1/Q3 등 필수 조건은 유지. |
| Q3 송신 전 intent 저널 내구화 실패/필수 멱등 claim commit 불명 | HTTP sync/HTTP→broker/broker→HTTP/broker→broker 실제 송신 모두 차단 | HTTP는 계약 오류/미확인 반환, broker는 신규 소비 제한 및 안전 미ACK 상태; 새 시도 대신 동일 키 조회. |
| Q3 송신 후 필수 결과 저널 내구화 실패 | 해당 경로 신규 실행은 안전 계약에 따라 차단/제한 | HTTP 성공을 조작하지 않음; 대상 증거 복구만, broker ACK/offset 금지; async worker 상태를 성공으로 확정하지 않음. |
| async 접수/claim 권위 장애 | 접수 commit 전 202 금지; 새 worker claim 차단 | 이미 접수된 작업은 영속 상태로 보존. 실제 송신된 작업은 공통 outcome 표 적용; 결과 전달/Callback 신규 송신도 동일 fence. |
| Q4 선택 기록만 장애: OFF/PLAIN/ENCRYPTED | OFF는 선택 상세 경로 없음; ON 모드는 기존 제한 큐/보호 및 기록 실패 정책 준수 | 승인된 기록의 유실 방지 우선. 암호화 실패 시 평문 저장 금지. Q3/감사 실패와 분리, 허용되지 않은 유실/성공 표시 금지. |
| Q5 관측만 장애, Q1~Q3 정상 | 신규 허가를 관측 집계값으로 결정하지 않음 | 미관측/오래됨 표시, 자동 운영 조치의 안전 근거 미확인 시 조치 금지. |
| DB 복구·노드 재합류 | single writer/fence/최신 config·권한·job identity 및 실제 readiness 확인 전 권위 송신 차단 | 이전 결과/점유/ACK는 동일 키와 epoch로 확인; 신규 세대로 일괄 초기화 금지. |

P05는 양산 코드 작성 전 핵심 경합 검증이다. 1/2/3/N 노드, 하나의 hot scope 및 여러 독립/겹치는 scope, strict ON/OFF, 실제 send intent/fence 결합 및 OFF/PLAIN/ENCRYPTED를 동일 부하 조건에서 비교한다. scope별 성공/거절/UNKNOWN, SQL 및 commit·roundtrip/업무, lock wait p95/p99, pool wait, CPU/IO/WAL, 실제 허용·전송 수와 `(t-W,t]` 상한을 함께 측정한다. P09는 HTTP·메시징 혼합 부하/관리 대량 작업을 추가, P11은 DB failover 및 commit 응답 유실을 검증, D12는 전체 회귀다. S09/CAP 후보 미달 시 §3.3.5 최적화 순서로 대응하며 안전성 검증 없는 예약 quota 활성화, hard limit/필수 기록/보안 완화는 금지한다.

**HA-004 단일 writer·복구 epoch 전환 계약 (01 HA-004 / UI-37~38, 03 표45):** 외부 DBA/HA가 primary 선출·replication·이전 writer 격리 및 복원 수행을 소유한다. JAG는 기존 DB/키/환경 식별과 검증된 외부 증거를 확인하고 준비·실행 차단을 소유한다. 단일 주소/VIP/multi-host는 동일한 권위 검사로 조립하며 연결 성공이나 읽기 가능한 replica를 쓰기 권위로 간주하지 않는다. DB 전환용 별도 master/브로커/물리 테이블을 신설하지 않는다.

| 단계 | 허가 및 실패 처리 | 기존 권위와 증거 |
|---|---|---|
| 연결 전 | 승인된 cluster/env·DB/schema·TLS CA/hostname·runtime 권한을 검증하고 현재 쓰기 primary만 채택. 여러 주소는 선택 후보이지 여러 writer가 아님. replica 또는 역할/대상 불명은 신규 권위 처리 차단. | 외부 bootstrap·system_setting.cluster_id, 승인 접속/pool 예산; 비밀 없는 연결 진단. |
| 장애 감지 | 기존 pool 세대 신규 checkout 차단, readiness/새 admission·claim·권위 변경 중단. 기존 실행 결과 증거는 보존하며 원격 효과를 rollback/취소했다고 단정 금지. 이전 접속은 제한 시간 내 종료·격리, 종료 미확인 물리 연결 예산 유지. | node_instance의 boot/lease/recovery_epoch, operation_job 및 해당 거래 attempt/lease. Q0의 순수 읽기 관측은 결측 표시, Q1~3은 상기 결정표. |
| 외부 전환/복원 | 외부 확인에서 이전 primary의 쓰기 차단, 목표 primary 식별·복제/복원 일관성·손실 범위 및 승인된 복구 증거 확보. 확인되지 않으면 recovery_required 유지. DB 단독 복원값으로 이전 epoch 재사용 금지; 신뢰 가능한 복구 이력에서 이전 발행 epoch와 충돌하지 않는 새 epoch를 확인한 뒤 기존 system_setting 권위에서 CAS. 증거 누락/불명/승인 실패는 차단. | system_setting.recovery_epoch/recovery_required 및 안전 재개 증거 참조, operation_job.recovery_epoch와 복구 작업/approval_id, audit_event. 복원 이전 기록은 기존 외부 보호 백업/검증 증거 참조로 대조. |
| 커밋 불명 | 연결 오류를 rollback으로 추정하지 않는다. 관리 변경/비동기 접수/업무 송신 의도·결과/permit의 기존 요청 키·digest·거래 ID·attempt·fence로 동일 권위 결과 조회. 일치하는 확정 commit이면 해당 결과만 반환, 확정 미실행이면 기존 재시도·인가 조건을 다시 검증, 불명 또는 복제 손실 가능성이 있으면 새 실행/송신/ACK/permit 반환 금지. | operation_job 멱등 키·digest, idempotency_record, transaction_attempt/trace, async_job, concurrency_lease. 과거 결과 없음은 단독 미실행 증거 아님. |
| 재준비·재개 | 새 pool/접속에 승인된 TLS/권한 및 새 recovery_epoch 결박, 최신 schema/key/보안 fence/active manifest와 기존 UNKNOWN·멱등·lease의 정합성 확인. 노드별 boot/epoch/generation/digest ACK 및 실제 readiness 후 해당 노드 신규 허가. 구 epoch의 late 결과는 역사적 증거일 뿐 신규 권위 전이/ACK 불가. 검증 실패면 격리 유지. | system_setting, active_release, node_instance, node_cache_state, node_deployment_status, operation_job, audit_event; 기존 pool/loader 상한 및 Q1~Q5 결합. |

운영자는 기존 서버 운영 UI-37/38 추적 행위에서 DB/TLS/schema 연결 진단(읽기 전용), 외부 승인 복구 작업의 환경·백업 세트·검증 절차·사유·epoch/불명 거래 처리·실제 복구 시각 및 검증 증거를 조회·기록한다. 미실행/실패/미확인과 실제 PASS를 분리하며 인스턴스 INS-06/07 및 설정 적용 이력으로 최신 노드 ACK/격리/Drain 확인을 연결한다. 임의 DBA 명령/primary 전환 버튼/복원 실행/강제 permit 반환을 추가하지 않는다. GUI가 접근 불가한 DB 단절 상태에서는 외부 승인 절차를 사용한다. 재접속 제어는 공통 DB infrastructure에서, 설정 권위/worker/보안/traffic은 각 소유 서비스에서 동일 epoch를 확인한다. 평상시 거래마다 새 설정 조회 SQL을 추가하지 않으며 기존 필수 권위 검사를 생략하지 않는다.

P11/D12 필수 실물 증거: 단일/VIP/multi-host 각각의 TLS·잘못된 cluster/replica 거절, primary 전환·이전 writer fencing 실패, 복제 지연/손실·이전 epoch 복원, 구 connection/late callback/ACK·재접속 폭주, 관리/async/송신 의도/송신 후 결과의 commit 응답 유실(동일 키 재조회·새 효과 0), 부팅/키/manifest/권한 불일치, 기존 UNKNOWN·lease 유지, 노드별 Ready 재개 및 전체 1/N 회귀. 실제 RPO/RTO 및 외부 증거 검증 수단, wire/DDL/P10은 승인된 실물 시험에서 확정하며 설계 검산으로 PASS 처리하지 않는다.

#### 3.3.4 관리자 UI 및 Codex 인수 연결

- 기존 변경형 화면의 후보 저장/검증과 동기화 진입, 설정 적용 이력의 작업 상태, 인스턴스 관리의 실제 노드별 desired/applied/digest/ACK를 공통 컴포넌트와 기존 API로 연결한다. 실제 적용 전 성공 금지. 일반 운영 화면의 새로고침은 공유 snapshot 조회만 수행하며 DB reload/재동기화/권위 명령을 암묵 실행하지 않는다. 권한 회수는 일반 설정 적용과 독립적인 권위 명령 및 노드 결과를 사용한다.
- 목록/상세/설정/이력의 읽기 유형을 구별한다. 일반 목록은 권한 제한 서버 조회/Query cache, 이력은 기간·페이지 제한 원천 조회, 활성 실효값은 계획 projection, 운영 상태는 snapshot. 캐시 hit/miss·크기/eviction·수집 결측·DB pool 사용/대기·Q별 SQL 지표는 기존 인스턴스 진단 및 파일 로그의 허용 관측에 연결한다. 거래 ID/원문/비밀을 metric label로 사용하지 않고, 캐시 진단 때문에 DB table scan이나 대량 dump를 하지 않는다. 신규 UI route/API/권한/수치의 정확 계약은 기존 P10과 화면 정본의 확정 범위만 사용한다. 신규 시안과 검토 UI 조작은 G04/G06/G08/G09 잔여에서 확인한다.
- D01/D02/D03/D04/D05/D06: S01~06/S10에 Q0 SQL 0, scope/credential/권한/세대 격리, 준비·갱신 폭주 및 권위 fence 비용을 연결. D07/D08/D09: S09에 Q1~Q4별 SQL/commit·lock·UNKNOWN/기록/로그 OFF 대조, DB 부하가 다른 그룹에 전파되지 않는지 추가. D10/D11: S07/S08/S11/S12에 1/2/3/N 노드·rolling 교체의 pool 합, 변경/재접속/증설 때의 Q5 비용, 관리자 1/100 세션의 공유 수집량, 독립 polling/실효·ACK/권한 오류 UI를 연결. D12: 기존 P05/P09/P10/P11 및 CAP-Q 조건에서 SQL 왕복·pool wait·CPU/heap/native/GC·p95/p99·처리/거절·기록 정합성을 함께 측정. 실제 성능, 정확한 DB 상한과 PoC 수치는 현 설계 검산 결과로 확정하지 않는다.
- 신규 기능 PR에서 변경된 소유 모듈·Q 분류·권위 이유·캐시 키/수명/무효화·노드/자원 예산·기존 UI 적용/비해당 사유·S/D 시험을 확인한다. 정상 경로 DB 접근 증가 시 먼저 캐시/사전 컴파일/동일 transaction 재사용/집계로 제거 가능한지 비교한다. 승인 계약 변경은 PM 승인, 더 효율적인 내부 방식은 동일 계약과 실측 비교로 허용한다. 단순 지표 증가나 독립 로그 저장을 이유로 별도 캐시/모듈/테이블을 신설하지 않는다.

### 3.4 서버 2차 검증 — UI를 믿지 않는다 (04 U56)

화면의 비활성 버튼·입력 제한·숨긴 메뉴는 사용 편의일 뿐 보안·부하 보호가 아니다. 모든 관리 API는 UI와 같은 규칙을 **서버에서 다시** 적용하고, 하나라도 어긋나면 저장·조회 없이 거절한다. 화면별로 따로 짜지 않고 공통 요청 가드(`admin` 모듈 인가 + `shared` 입력·조회 상한 정의) 한 곳을 쓴다.

**요청 처리 순서(고정):**

1. **인증:** 세션 유효, CSRF, 보안 세대(epoch)·세션 fence. 실패 401.
2. **인가:** 현재 권한 그룹 기준으로 `메뉴 ID:행위` 권한 키를 서버가 다시 판정(UI가 보낸 권한·역할 값 무시). 대상 객체 범위, 본인 신청 승인 금지(AP01 시스템 관리자 예외), 즉시 승인 = approve + 시스템 관리자 자격(U54), 권한 그룹 부여·계정 조치는 대상의 실효 권한이 요청자의 실효 권한 안에 있을 때만(U64). 실패 403, 존재를 숨겨야 하는 경로는 404.
3. **입력:** 허용 필드 화이트리스트(서버 관리 필드·감사 필드 바인딩 금지), 타입·길이·형식·코드 그룹(§2.3)·범위·참조 존재·상태 전이·revision(낙관적 잠금 409). 실패 400/409/422.
4. **부하 상한:** 아래 표. 초과는 400(범위)·429(동시성)·503(풀 포화)으로 거절하고 화면은 이전 결과를 유지한다.
5. **실행 직전 권위 재확인:** 승인 digest·fence·대상 상태를 실행 트랜잭션 안에서 다시 확인.
6. **감사:** 주체·대상·결과·사유. 오류 응답은 코드+메시지 카탈로그만(SQL·stack trace·내부 주소 금지).

**관리 조회 부하 상한(장애 방지 고정값 — 운영 콘솔에서 늘리지 않는다):**

| 대상 | 서버 상한 | UI 동작 |
|---|---|---|
| 거래 로그·인증 이력·관리자 작업 이력 | 기간 필수, **최대 24시간** [from,to), 페이지 기본 15·최대 100, 허용 열만 정렬, 쿼리 `statement_timeout` 5초, 사용자별 동시 조회 2, 관리 조회 풀 상한 | 24시간 초과 시 입력 즉시 오류·[조회] 비활성(사유)·날짜 선택기 상·하한 |
| 같은 이력의 엑셀 다운로드 | 같은 24시간 + 최대 100,000행 + 사유, 별도 bounded 작업(streaming), 사용자별 동시 1건 | 사유 입력 후 진행 상태 표시 |
| Header·Body 원문 | 거래 1건 단위 지연 조회, 민감 정보 권한·사유·감사 | 상세에서만 |
| API 사용 통계 | 시간 최근 35일 안 7일·일 93일·월 36개월·연 10년, 구분별 상위 100행, 집계 테이블만 | 초과 시 즉시 오류·[조회]·[엑셀 다운로드] 비활성 |
| 목록 검색어 | 길이 ≤ 100, LIKE 와일드카드 escape, 정규식 입력 불가. 문자 조건은 **포함 검색**(설정 목록, `LIKE '%값%'`)이 기본이다. 거래 로그·인증 이력·관리자 작업 이력의 ID 조건(거래 ID·이력 ID·감사 ID·대상 ID·호출 IP)은 **앞부분 일치**(`LIKE '값%'`, B-tree `text_pattern_ops` 색인)로 대용량 테이블 전체 훑기를 막는다. 거래 로그의 API 이름·API ID·수신 URI는 카탈로그 메모리 스냅샷에서 포함 검색으로 API ID 목록을 먼저 구해 `api_id = ANY(…)` 색인 조회로 바꾼다(로그 본문 LIKE 없음). 응답 코드는 열린 값이라 입력 + 결과 코드 제안이며 앞부분 일치('5'·'5xx' = 500~599, '50' = 500~509)를 서버가 정수 범위 `status_code BETWEEN`으로 바꾼다 | 입력 길이 제한, 안내 문구 '포함 검색'·'앞부분 일치' |
| 엑셀 업로드 | 파일 크기·행 수·셀 길이·압축 해제 비율(기존 엑셀 정책) | 업로드 전 안내 |

**부정 시험(완료 조건):** UI를 거치지 않은 직접 호출로 권한 없는 행위 403, 25시간 기간 400, 페이지 크기 1,000 → 400, 알 수 없는 필드 400, 다른 사람 revision 409, 동시 조회 3번째 429, 시스템 관리자가 아닌 즉시 승인 403(저장도 안 됨), 운영자가 시스템 관리자 그룹을 주거나 시스템 관리자 계정의 비밀번호를 초기화 403(U64).

### 3.5 기술 사용 통제 (04 U59)

- 승인 기술과 기능 그룹별 OSS–자체 개발 경계는 [런타임 아키텍처 §2·§7](runtime-architecture.md#7-기능-그룹-계약-카드)이 단일 원천이다. 그 표에 없는 라이브러리·버전은 추가하지 않는다(Gradle version catalog·dependency lock·verification 실패).
- 선정 프레임워크의 기본 기능(SCG 라우팅·헤더 필터, Spring Security 인증, Resilience4j 격리, Spring Kafka/AMQP container, Flyway, POI 등)을 다시 만들지 않는다. 같은 목적의 공통 컴포넌트를 두 개 만들지 않는다(ArchUnit 규칙).
- 신규 기술·버전 변경은 [런타임 아키텍처 §8.1](runtime-architecture.md#81-기술구조-변경-절차-agents-1-item-7과-동일) 8단계 절차와 사용자 승인 후, 정본을 먼저 고친 다음 구현한다.

## 4. 용어·명명·계약 표준

| 영역 | 표준과 예 |
|---|---|
| 제품 / 경로 | JAG / java-api-gateway, `admin-ui`, `src`, `docs`; Java namespace `io.utililabs.jag` 및 기존 19개 소유 패키지. 기능 폴더는 의미 단위 kebab-case, Java 패키지 lowercase. |
| DB | 기존 singular lower_snake_case (`config_object`, `node_cache_state`), PK/FK/UQ/CHECK/index는 `pk_`, `fk_`, `uq_`, `ck_`, `ix_` + 의미 명확한 축약 이름(63 byte 제한 내 충돌 검사). 내부 UUID와 공개 업무 코드 구분. 동일 개념에 새 synonym 금지. |
| Java / React | 클래스·컴포넌트 PascalCase, 함수/메서드/변수 lowerCamelCase, 상수/enum UPPER_SNAKE_CASE, 업무 route kebab-case. 업무 의미를 이름에 사용(Manager/Utils/Data 등 포괄 이름 남용 금지). 한국어 Javadoc/주요 처리 이유·책임 명시. |
| REST / DTO / 설정 | 기존 endpoint와 HTTP 의미 유지; 신규 경로는 리소스/행위 계약 명확히, JSON lowerCamelCase 및 DB snake_case는 명시 mapper. 시간 UTC instant 및 표시 TZ, 기간 시작 포함/종료 제외, duration/size 이름에 단위 또는 typed 값. null/빈/미설정 구별. |
| 코드·메시지·권한 | 코드 namespace+stable ID; 화면 라벨과 저장 ID 분리. 권한 문자열은 서버 카탈로그와 1:1. 승인되지 않은 임의 alias·권한 코드/DB type 생성 금지. |
| migration·파일·리소스 | 기존 `V<순차>__<lower_snake_case>.sql`, 적용 migration 불변, UTF-8·EditorConfig, docs/guide·reference·config·examples, 테스트는 소유 경계/행위 ID. |

용어 사전: Adapter=전송 연결 및 프로토콜 경계(SRC/TGT), API=업무 중계 정의, Client=등록 호출자, Scope=인증 범위, Grant=실제 API 사용권한, Revision=객체 불변 버전, Generation=환경 활성 설정 세대, Snapshot=해당 세대 완전 실행 계획, Candidate=미적용 변경, ACK=노드 실제 적용 증거, Sync=검증된 적용/재적재 명령, Cache=권위 원천의 제한 복제, Trace=내부 거래 추적, Unknown=결과 미확인(실패 아님). UI 제목/필드, DTO, DB, 개발 문서, 로그/지표 용어를 연결하고 번역 때문에 상태 의미를 바꾸지 않는다. 승인 전 기존 이름 일괄 rename 금지. 신규 이름 선택 시 영향표 및 이행 계획을 남긴다.

## 5. 개발 시작 전 표준 및 하네스 게이트

| 표준 영역 | 개발 필수 검사/산출물 |
|---|---|
| 요구·범위·ADR | 요구 ID→소유 모듈→DB→API→UI→시험→문서; 주요 설계 선택·대안·변경 영향·근거. 승인 없는 범위 확장 차단. |
| 의존성/구조 | Java package/TS import 방향·순환·중복 책임·운영 mock 참조·실제 classpath 검사. 공개 interface와 내부 구현 분리. |
| API 계약 | version/호환, HTTP status/안전 오류 code, 입력 schema, idempotency/revision, pagination/search, 취소/결과 불명. OAuth/중계 원본 계약 유지. |
| DB 모델 | 실제 FK/UQ/CHECK/인덱스/트랜잭션, 시간·단위·보호·migration·재실행, 48개 원천의 UI 매핑 및 단일 write owner. SQL injection/동적 명령 금지. |
| 보안 | OWASP ASVS 기준에서 인증/인가/입력/세션/암호/비밀/SSRF/로그·의존성 해당 요구를 추적. 외부 코드/템플릿 실행 금지, 권한 기본 거부, 보호 원문 0건. |
| 관측/성능 | OpenTelemetry 의미 규칙 참조(신규 운영 의존성 강제 아님), trace/correlation/error code·낮은 cardinality, hot path SQL/compile·부하/장애/동기화 계측. |
| UI/접근성 | 공통 디자인 토큰·업무 Feature·카탈로그 resolver·검색/권한/후보/상태/복귀·키보드·zoom·실제 브라우저 전체 흐름. 정본–React–HTML 동기화 및 화면별 원천 기대값. |
| 품질/설치/배포 | Gradle/npm 버전·lock/SBOM/라이선스, 정적/단위/통합/e2e/부하/장애/회귀, Quick Start 재현, 운영 WAR 내부 문서/시험 계정/mock 0건. |

D01에서 Java lint/정적 경계/메시지 코드·리터럴 검사, DB 명명/제약/마이그레이션 검사, TS typecheck/lint 및 화면 공통 카탈로그 검사를 실제 build/test gate로 연결한다. 변경 가능 설정·사용자 표시 문자열이 비승인 위치에 있는 경우 실패 처리하되 HTTP 표준값·enum·테스트 fixture·bootstrap 최소 리소스 등 정당한 예외는 경로/사유/소유자를 명시한다. 정적 검사는 동적 보안/실제 성능/업무 시뮬레이션을 대신하지 않는다. 새 도구나 라이브러리 추가는 기존 승인 기술로 가능한지 확인한 후 결정한다.

## 6. 관련 원천·참고 기준

- 01 §2.1/ARC-002/T18/§9.3/P03, 02 공통 기능/화면 계약, 03 §6.1~6.5 및 04 결정대장.
- [Caffeine Eviction](https://github.com/ben-manes/caffeine/wiki/Eviction), [Refresh](https://github.com/ben-manes/caffeine/wiki/Refresh): weight 기반 제한과 refresh/expiration의 독립성.
- [PostgreSQL 17 NOTIFY](https://www.postgresql.org/docs/17/sql-notify.html), [LISTEN](https://www.postgresql.org/docs/17/sql-listen.html): 변경 신호와 영속 권위 분리.
- [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html): 관리 API 안전 오류 계약 참고.
- [OpenTelemetry HTTP metrics](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/): 관측 지표 명명/단위 참고.
- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/): 보안 인수 기준 참고.
- [DB–UI 전체 연결](db-ui-mapping.md), [핵심 엔진 설계](core-engine-design.md), [관리자 UI 아키텍처](admin-ui-architecture.md), [설치 계약](../config/configuration.md).


**C235~C237:** [용량 보호 §5.6](adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237)의 공통 projection은 Q0 거래와 분리하고 공유 수집 캐시로 계산한다. node/boot/세대의 중복·누락·STALE 관리, 권위 점유 및 실제 허가와 UI 이론값의 분리, 인스턴스 증감의 자동 반영을 D02/D07/D10/D11에 적용한다.

### 운영 확장 공통 계약 (C239~C241)

[OP01~16](adapter-capacity-contract.md#58-운영-보호-및-설정-추천의-추가-상세화-c240), [0대 사전 구성](adapter-capacity-contract.md#57-인스턴스-0대에서-사전-구축운영-복구-c239), [FL01~05](operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241)를 동일 cache/DB/Q0~Q5 및 기존 승인 경로에 연결한다. 신규 화면별 계산/권위/로그 엔진 복제 금지. 실시간 업무 경로에 신규 설정/지표 조회 SQL 0; 필수 권위/영속 처리 이외 DB 추가 근거가 없으면 반려. 설계 모델·HTML 시험과 실제 운영 권위 시험 분리.

**파일 로그 C242:** [FL06](operational-ui-contract.md#fl06-파일명식별자시각-계약-c242) 경로·파일명·시각 및 회전 계약을 적용하고 거래별 DB 조회 없이 snapshot에서 계산한다.

**C246~C248 공통 연계:** [메뉴별 승인·개별 Adapter 제어](operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248)의 AP01~LC02 및 D246을 적용한다. 기존 승인·동기화·검증·감사 공통 기능 재사용, 서버별 상태/정책은 파생 표출, 거래별 추가 DB 접근 금지.

**C255~256 메시징 공통 적용:** Kafka/RabbitMQ는 선택적 업무 연계 대상이며 내부 필수 큐/인프라로 추가하지 않는다. 기존 후보·승인·동기화·보호 폐기와 Q0~Q5 DB 경계, 부하 및 안전 기록을 모든 프로토콜에 적용한다. Kafka offset/Rabbit ACK와 대상 confirm을 구분하며 공통 실행기 §2.2.1, DB–UI M01~08을 재사용한다. 실제 제품 시험은 9개 조합과 broker 미설치 HTTP 회귀를 포함한다.

### 3.3.5 실시간 DB 왕복·기록·보존 예산 모델 (R121-08/16)

수치는 **설계 검산 후보**이며 실제 CAP-Q 합격값이 아니다. P05/P09/P10/P11에서 실행 환경 및 실제 SQL·WAL을 측정해 승인한다. Q0는 항상 0 SQL이고 Q1~Q3의 필수 권위 작업은 생략하지 않는다. 아래 그룹은 동일 DB 트랜잭션에서 가능한 경우 결합하는 권장 실행 예산이다. 실제 SQL 수는 scope 수, 갱신/잠금 방식, trace 단계, 이력 및 보호 기록에 따라 증가한다. 비동기 I/O/파일/외부 broker 대기 중 DB connection 보유 금지.

| 경로 | 권위 트랜잭션 그룹 (최소 설계 분리) | 계측/비용 |
|---|---|---|
| HTTP 동기 strict OFF | 송신 전 intent → 필수 결과/종료 기록 | U59: 둘 다 저널 fsync(그룹 커밋), 거래 경로 DB 왕복 0, DB는 적재기가 묶음 반영; Q1/Q3 실제 statement·왕복 수 측정. ingress 거절은 송신 A를 생성하지 않되 필수 감사/거절 기록 유지. |
| HTTP 동기 strict ON | A에 Q2 scope 허가/lease 및 송신 전 fence/intent 결합 가능성 검증 → B 결과·종료·안전 permit 반환 | 공유 scope 수 s에 따라 비용 증가. 잠금은 고정 scope 순서, 외부 I/O 전 commit. 불명/미종결 permit 보존. 별도 transaction이 필수면 비용 별도 계상. |
| broker 원천 → HTTP/broker | A 앞에 안정 identity/digest 권위 claim(동일 안전 트랜잭션으로 결합 가능성 검증) → B → 원천 ACK/commit → C 원천 결과 확인·필수 복구 증거 | broker 왕복과 DB 왕복 분리. 중복 수신은 확인된 멱등 결과만 사용. 원천 완료 실패에 대상 송신 반복 금지. |
| 영속 비동기 및 Callback | 접수 commit → worker claim → 실제 시도 A/B → 완료/전달 상태; Callback은 독립 claim/A/B | 접수 202는 실제 접수 commit 뒤. 업무/전달/알림의 실패율·시도율·상태 갱신 각각 계측. |
| 파일 동기 스트리밍 | A/B 및 승인된 필수 spool/metadata; 파일 stream 대기와 DB connection 분리 | 실제 body bytes/시간 및 버퍼 상한 별도; 파일 비동기 제외 유지. |
| Q4 OFF / PLAIN / ENCRYPTED | OFF 선택 상세 0; PLAIN 보호 정책의 선택 sink; ENCRYPTED 암호화 후 선택 sink | batch b건이면 선택 sink commit 후보 ceil(n/b), 최종 기록/복구·유실 방지 계약 우선. 키/로그 정책 Q0 조회 0, 암호화 비용 별도. |

정량 산식: 각 프로파일 i의 업무 TPS `T_i`, 송신 시도 배율 `a_i`, 실제 권위 transaction/attempt `c_i`, SQL/attempt `q_i`, roundtrip/attempt `r_i`에 대해 `commit/s = Σ(T_i*a_i*c_i)+접수/원천/Callback/Q5 별도`, SQL·roundtrip도 각각 q_i/r_i를 대입한다. 동일 그룹이 두 항목에 중복 합산되지 않도록 측정 label을 고정한다. 1,000 TPS/노드 지속 및 2,000 TPS/노드 피크 **후보**로 단순 A/B 2 commit 가정이면 2,000/4,000 commit/s/노드, 3대 전체 6,000/12,000 commit/s(전역 제한 및 다른 부하 미반영). 3그룹이면 9,000/18,000 commit/s. A/B 각각 4 statements, 2 roundtrip이라는 예시 가정에서는 3대 지속 24,000 statements/s, 12,000 roundtrip/s. 이는 DB 성능 실측이 아니며 공유 scope·Q4/Q5·실제 재시도/claim 등을 별도 더해야 한다. 관리/관측 SQL을 거래 TPS에 곱하지 않는다.

보존 산식: 전체 평균 거래율 T(피크 아님), 보존 D일, root/거래 u(기본 1), attempt/거래 a, 선택 로그 수집률 p, 상세행/수집거래 d, 측정된 행+인덱스 평균 크기 b_root/b_attempt/b_detail. N_root=T×86400×D×u; N_attempt=T×86400×D×a; N_detail=T×86400×D×p×d. 각 보존 기간이 다르면 따로 계산하고 legal hold/미종결은 추가한다. 저장 예산은 각 N×b 합 + TOAST/free space/bloat/운영 여유; WAL은 pg_stat_wal 실제 bytes/업무를 측정하여 일일 거래량과 배경 작업을 곱함, 복제·보관 정책 및 백업/복원 시간 별도. 예: T=1,000 평균 TPS, D=30일이면 root만 2,592,000,000행; 실제 root+index 512B 가정 시 약 1.327 TB(십진). 선택 상세 10%, 2행, 2KiB 가정 시 518,400,000행, 약 1.062 TB 추가. 해당 가정은 권장 보존 기간이나 실제 DB 크기가 아니다. 기존 비파티션 UUID root와 파티션 상세 원천의 목표 규모 타당성을 P05/P07/P10에서 검증한다.

**동시 관리 부하의 예약·취소·disk full:** [OP02/03/09 동시 물리 보호](adapter-capacity-contract.md#58-운영-보호-및-설정-추천의-추가-상세화-c240)를 Q5 및 P09/S07~11에 적용한다. 권위·필수 기록의 보호 예약을 관리 조회/Excel/정리 작업에 넘기지 않는다.

정리 순서: 미확정/멱등/보호 참조 및 legal hold 검사 → 선택 상세·spool·작업 결과의 승인 TTL 및 FK 선행 의존 해소 → 종료 확인 및 멱등/lineage 보호를 충족한 root만 정리. 단순 오래된 날짜로 root 삭제 금지. 소량 batch/cursor, 짧은 transaction, 제한된 DB pool, 피크 시 보존 작업 감속 및 WAL/replication lag 확인. 실제 FK/partition drop/DDL/backup restore는 D12 인수. CAP-Q 미달 시 먼저 Q0/중복 SQL 제거→동일 의미 내 권위 결합/batch→공유 scope 경합·노드/DB pool 예산 비교→안전 예약 후보 검증. hard limit/필수 기록/보안 완화·새 파티션 구조·외부 인프라 도입은 별도 승인 없이 금지한다.


C259의 Memory-First, 자원 한도 및 실제 인수는 [VR-06/08](virtual-response-contract.md#vr-06-성능기록운영)에 연결한다.

## C260 공통 보안 수용

D03/P02 표준 Connector 및 송신 SSLContext, D05 keymaterial/PKIX, D04~D06 Client·OAuth·grant·현재 fence, D07 자원 제한, D09 감사, D10 노드 rolling, D11 기존 UI, D12 실제 handshake/회전/부하/우회 및 전수 회귀. mTLS 필수 실패 후 실연계 또는 C259 가상 응답으로 전환 금지. [TLS-01~10](core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260).

## C261 기존 P/D 수용 계약 강화

[C261 단일 컨테이너 보호 계약](adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)의 상태·소유권·자원별 예약·거래 안전성·성능 비교를 기존 D03/D07/D08/D09/D10/D11/D12, P02/P05/P09/P10/P11에 적용한다. A에서 scope/상위 통제 이유, 상태와 수동/보안 fence, 자원 owner/실제 cleanup 및 UNKNOWN 유지, 각 업무·관측 API의 권한·실효값·미관측·복구 이력을 검수한다. 실물 시험은 단일 JVM 동일 workload 기준선과 각각/복합 장애 중 무관한 정상 업무의 성공률/TPS/P95/P99·자원 및 정합성을 비교한다. 숫자 산출/모델/브라우저는 실제 격리/부하/GC/DB/브로커 보장 근거가 아니다. 정상 TPS 감소 ≤1%, P95/P99 증가 각각 ≤2%, 추가 거래별 SQL/외부 통신 각각 0, 반복 장애 자원 누수 0 및 bounded 상태는 사용자 승인 C261 목표로 고정한다. 기존 보호 유지 A/B paired workload·warm-up·오차·할당·경합·CPU/GC까지 해당 계약대로 검증한다. 장애 중 별도 미확정 SLO 및 실제 운영 예산만 P10에서 고정. 목표 미달은 소스/구조 개선, 변경은 사용자 승인 필요. 별도 엔진, 새 메뉴, DB 관측 원천 및 임의 강제 반환 금지.

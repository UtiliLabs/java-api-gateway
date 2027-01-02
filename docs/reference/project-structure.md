# 프로젝트 구조·소유권 및 파일 표준

REQUIREMENTS §7.1~7.6의 유일한 상세 계약. 절 번호는 기존 인계 및 정본 참조 호환을 위해 유지한다. [개발 시작 안내](../guide/00-development-start.md)와 [통합 설계·개발 표준](development-standards.md)을 함께 적용한다. 파일 경로 예시는 저장소 ROOT 기준이다.

### 7.1 ROOT 기준 경로와 개발 환경

VS Code에서 저장소 **ROOT 자체**를 `File > Open Folder`로 연다. ZIP에 별도 상위 폴더나 중첩 프로젝트를 만들지 않는다. `AGENTS.md`와 `README.md`는 표준 파일명을 사용한다(`AGENT.md`, `READM.me` 등의 복제본 금지). Java는 기존 확정 JDK 25, 외부 Tomcat 11, Spring Boot/Gradle, React는 TypeScript/Ant Design 및 npm 빌드 전용 구조를 따른다. 제품은 단일 WAR이며 별도의 Node 운영 서버나 추가 배포 모듈을 만들지 않는다. 세부 의존 버전은 P01 및 해당 PoC로 확정한다.

```text
ROOT/
├── AGENTS.md                         개발 작업 규율 (관리 저장소 전용)
├── README.md                         제품 소개·사용 안내 (공개 가능)
├── REQUIREMENTS.md                    개발 실행·구조 표준 (관리 저장소 전용)
├── JAG-01-Functional-Spec.docx         기능·기술 정본 (로컬 전용)
├── JAG-02-Admin-UI-Contract.md        관리 UI 개발 계약 (로컬 전용, 운영자 안내는 화면 도움말)
├── JAG-03-Database-Design.docx         DB 정본 (로컬 전용)
├── JAG-04-Decisions.md                 사용자 결정·검수 원장 (로컬 전용)
├── .gitignore                        내부 문서·비밀·생성물 제외
├── .editorconfig                      UTF-8·들여쓰기 등 공통 규칙
├── .gitattributes                     운영체제별 Git 줄바꿈 일관성
├── .vscode/                          로컬 VS Code 설정·추천 확장
├── src/
│   ├── main/java/io/utililabs/jag/   Java 제품 코드
│   ├── main/resources/               제품 리소스 (db/migration 포함)
│   ├── main/webapp/                  필요한 WAR 전용 리소스
│   ├── test/java/io/utililabs/jag/   운영 코드의 패키지 대응 시험
│   └── test/resources/               합성 시험 데이터
├── admin-ui/
│   ├── src/app/                       UI 초기화·Shell·라우팅
│   ├── src/features/                  업무별 페이지·컴포넌트·거래·모델
│   ├── src/shared/                    공통 UI·전송·권한·양식 모듈
│   ├── src/styles/                    공통 스타일·디자인 토큰
│   ├── src/assets/                    승인된 이미지·아이콘
│   └── tests/e2e/                     실제 브라우저 시나리오
├── docs/                              가이드·설정·예제·참조·검수 산출물
└── .jag-local/ui-preview/             로컬 시안 열람 (제품 소스/빌드 제외)
```

- `build.gradle`, `settings.gradle`, `gradle.properties`, `gradlew`, `gradlew.bat`, `gradle/wrapper/`, `admin-ui/index.html`, `admin-ui/package.json`, `admin-ui/package-lock.json`, `admin-ui/tsconfig*.json`, `admin-ui/vite.config.ts`(승인된 번들러가 Vite일 경우)는 예약 위치다. 실제 빌드 도구/설정/lockfile은 D01·P01에서 검증한 뒤 생성한다. 임의의 빈 빌드 파일, 가짜 실행 코드 또는 추정 의존성을 먼저 커밋하지 않는다. Java 빌드 방식·Groovy/Kotlin DSL 선택은 D01에서 단일 방식으로 고정하고 중복 생성 금지.
- Gradle 루트 프로젝트 1개를 유지하고 `admin-ui/`는 UI 빌드 입력이다. UI 생성물은 `admin-ui/dist/` 및 Gradle `build/generated-resources/admin-ui/`를 사용한다(실제 도구가 다른 출력 디렉터리를 요구하면 §7.6에 따라 명시적으로 조정). WAR packaging은 이 생성물을 01/02의 관리 UI 경로 계약에 맞춰 한 번만 포함한다. 생성물을 `src/main/resources` 또는 `src/main/webapp`에 복사해 원본으로 관리하지 않는다. 개발 편의 프록시나 HMR이 운영 인증·인가/CSRF 경계를 우회하지 않도록 한다.
- VS Code 설정은 머신 독립 UTF-8·LF·편집 규칙만 제공한다. JDK 위치, Gradle 캐시, DB 접속값, 인증서, 토큰 등 개인/운영 환경은 하드코딩하지 않는다. Java·Gradle·ESLint·Prettier 확장은 추천만 제공한다. 설치 여부와 실사용 버전은 D01에서 확인하고, 포맷·lint 설정은 승인된 도구로 고정한다. 운영 DB 접속 정보와 키는 소스 및 WAR에 포함하지 않는다.

**로컬 시안 열람:** `.jag-local/ui-preview/index.html`을 브라우저로 직접 연다. 02 원본 이미지와 색인에서 생성한 정적 열람 도구로, 실제 React 구현·Mock 시험·제품 인수를 대체하지 않는다. 이 경로 및 이미지/manifest는 Git·npm 입력·WAR·배포물에서 제외한다. r93 사용자 승인으로 `admin-ui/index.html`과 React 선행 소스, `review.html` 및 별도 `preview.html`을 제공한다. 기존 `frontend/`가 빈 골격일 때만 `admin-ui/`로 이름을 바꾸며 파일이 존재하면 무단 삭제·덮어쓰기 없이 이관 계획을 확인한다.

**착수 시 ROOT 확인:** `src/main/java/io/utililabs/jag`와 `src/test/java/io/utililabs/jag`를 운영·시험의 source root 하위 패키지로만 사용한다. VS Code의 Java source root는 각각 `src/main/java`, `src/test/java`이며 제품 패키지 폴더 자체를 별도 프로젝트로 열거나 소스 루트로 등록하지 않는다. Gradle 단일 ROOT import 및 admin-ui npm 작업 위치를 분리한다. 신규 파일 생성 시 Java package 선언과 상대 경로, React 파일명 대소문자와 import 경로를 실제 대조한다. Windows에서만 성공하는 대소문자 오기·절대 경로·기기별 설정을 금지한다. 사용자 머신의 기존 코드를 이동하거나 설정을 덮어쓰기 전에 차이를 확인한다.

### 7.2 Java 패키지 소유권과 계층

**핵심 모듈 구현 강제 기준(C215):** [핵심 엔진 설계 및 개발 인수 계약](core-engine-design.md)을 본 절의 세부 개발 기준으로 적용한다. D01~D12 착수 전 해당 엔진의 권위 소유, 불변 계획, 호출/실패/자원 경계, 확장 경로 및 필수 시험을 확인한다. 개발 편의를 이유로 엔진 경계를 바꾸거나 기능별 실행 엔진을 복제하지 않는다. 정본의 기존 기능·DB·권한·수치를 변경하지 않고, 미결 PoC와 정책은 차단 상태를 유지한다. 실제 코드 위치/시험 결과를 docs에 연결한 뒤에만 엔진 구현을 종결한다.

**기본 namespace: `io.utililabs.jag`**. 사용자가 확정한 제품 고유 namespace다. GitHub 등 저장소·호스팅 서비스의 이름을 제품 Java 패키지에 넣지 않는다. 저장소 이전과 무관하게 이 namespace를 유지한다. 로컬 Gradle group은 `io.utililabs`, artifact 이름은 `jag`로 고정한다(공개 Maven 좌표 등록 또는 DNS 소유 주장이 아님). package/import, Spring scan, 로깅 카테고리, reflection 및 설정 메타에도 저장소 서비스명을 사용하지 않는다. `src/main/java` 및 `src/test/java` 바로 아래 동일 namespace를 사용한다. 기능별 모듈을 하나의 저장소·WAR 내에서 분리한다. 화면별 중복 서비스, 최상위 `controller/service/dao/entity/util` 식 수평 통합 패키지, 거대 `GatewayService`/`AdminService`, 임의 `common2`, `impl2`, `temp`, `new`, `v2` 복제 패키지 금지.

| 하위 패키지 | 책임 및 하위 분리 기준 | 구현 단계 |
|---|---|---|
| `bootstrap` | Spring 구성, lifecycle·조립; 제품 진입점은 루트에 단일 배치, 업무 로직 없음 | D01/D02 |
| `shared` | 업무에 독립적인 오류·검증·공통 DTO·시간·상관 식별자·Excel 기반; 도메인 역참조 금지 | D01/D02 |
| `configuration` | 권위 설정 객체·version/참조, 검증/스냅샷, 활성 release와 노드 적용 계약. ConfigurationTopology는 거래와 통신 설정 참조, ConfigurationPolicyService는 단건 설정 편집의 공통 진입점 | D02/D06/D10 |
| `admin` | 관리자 계정·세션/MFA·권한 그룹/데이터 범위·메뉴/내 계정; `identity`, `rbac`, `menu` | D02/D11 |
| `adapter` | SRC/TGT/Endpoint·Connector·HTTP 클라이언트·TLS·연결 시험; `source`, `target`, `transport` | D03 |
| `gateway` | 업무 요청 수명주기, context/deadline·중계 조립·원본/streaming·단회 종료; 도메인 권위 상태 재구현 금지 | D03/D04/D06/D07/D08/D09 |
| `apicatalog` | 거래 정의/라우팅·허용 조건·별도 Client 사용권한/해지, 실제 인가 경계; `routing`, `authorization` | D06 |
| `approval` | 신청/승인/취소/반려/재신청, snapshot/digest, 간접 변경 영향 계약; 각 도메인의 실행 계약을 호출 | D06/D10 |
| `transfer` | 설정 이관 package·schema·참조 매핑·전건 후보 저장; 비밀 제외 및 대상별 재인가 | D06 |
| `oauth` | 자체 인증 서버·Client·Scope·토큰·폐기, 외부 송신 인증/캐시와 인증 사건 생성; `internal`, `external`, `token` | D05 |
| `keymaterial` | 키·인증서·JCK 연동·회전·암호화/검증 경계; 비밀 핸들·권한만 전달 | D05/D09 |
| `policy` | 등록 VALUE_ITEM 추출·CEL 검증·명시 값 설정·응답 코드/메시지·통신 정책; `extraction`, `validation`, `assignment`, `response`, `communication` | D04/D03/D08 |
| `traffic` | 호출량·전역 동시성·대기/permit·UNKNOWN 격리; 실제 권위 카운터·점유 책임 | D07 |
| `asyncjob` | 내구성 접수/작업·Polling/Callback·재전송·보존; 원업무 재실행 금지 | D08 |
| `transaction` | 거래 기록·조회·추적·보호 저장·저널·직접 반환; 인증 사건과의 실제 UID 연결 | D09 |
| `logconfig` | DB/파일 로그 정책·상속·보존·실효 레벨; `db`, `file` | D09/D10 |
| `audit` | 관리자 작업/인증·운영 사건의 불변 저장, 안전 조회·권한·보존; `admin`, `event` (인증 원천 발행자는 oauth) | D02/D05/D09 |
| `operations` | Dashboard/인스턴스·관측·서비스 통제; `monitoring`, `control`; 실제 ACK는 configuration 권위 사용 | D10 |
| `notification` | 채널·그룹·규칙/발송·억제·시험 | D10 |

내부 알고리즘·자료구조·권장 클래스 책임은 [핵심 엔진 §7](core-engine-design.md#7-모듈별-권장-구현-청사진-c233)의 A01~A19를 참조한다. 클래스명과 레이어 수는 예시이며 승인 경계와 시험을 유지하면서 필요한 구조만 구현한다.

각 패키지는 소유 업무를 기준으로 필요한 경우 아래 레이어를 사용한다. 작은 응집 기능을 억지로 5개 층으로 복제하지 않는다. 초기 설계 골격 ZIP은 확정 업무 부모/하위 폴더만 마련한다. 실제 파일은 해당 D 단계에서 만든다.

| 상대 패키지 | 역할 | 허용 의존 |
|---|---|---|
| `web` | 관리자 HTTP Controller, request/response DTO, HTTP 경계 검증·에러 매핑 | 자기 `application`/`contract` 및 shared 공통 웹 규약 |
| `application` | 업무 use case, 트랜잭션 경계·서버 권한 확인·명령/조회 조합 | 자기 domain/port, 다른 모듈의 루트 공개 타입 |
| `domain` | 권위 비즈니스 규칙·값 객체·상태 전이·불변조건 | JDK와 허용된 공유 값 타입; Controller/DB/UI 의존 금지 |
| `application.port` | 실제로 교체·시험·외부 연동에 필요한 소유 모듈의 인터페이스 | 자기 domain/contract |
| `infrastructure` | JDBC/PostgreSQL, 외부 HTTP, crypto, 파일·프레임워크 구현 | 자기 port/domain/contract, 외부 승인 라이브러리 |
| `contract` | 자기 모듈 내부의 인터페이스·불변 DTO. 다른 모듈에 공개하는 타입은 업무 패키지 루트에 배치 | 자기 공개 값 타입/shared; 내부 구현·비밀 반환 금지 |

**프로토콜 확장 표준(C201, SCP-006):** 1차는 HTTP/HTTPS·TCP·Kafka·RabbitMQ 업무 중계 16개 조합과 OFF/TCP/HTTP Health를 구현한다(04 U66). 메시징 client와 TCP(Camel Kafka·Spring RabbitMQ·Netty Component, 04 U73)는 해당 transport에 한정하며 외부 broker는 선택적 업무 대상이다. `adapter.transport` 내부의 프로토콜별 연결/송수신·framing/codec·인증·오류 매핑을 기존 transport port/capability로 격리하고 `gateway`의 거래 context·라우팅·admission/permit·deadline/취소·추적·종료·로그/감사를 재사용한다. HTTP 전용 URI/Method/Status/Header와 향후 프로토콜별 업무 필드는 공통 실행 계약에 무조건 강제하지 않고 capability가 검증한다. HTTP 객체를 다른 프로토콜의 공통 필드로 위장하거나 프로토콜 분기를 전역에 복제하지 않는다. TCP listener·전문 경계는 `adapter` 패키지 안의 TCP transport로만 두고, 별도 모듈·플러그인 프레임워크·운영 의존성은 만들지 않는다.

- Health는 등록된 endpoint와 활성 revision을 사용하는 공통 제한 스케줄러·주기/timeout·실패/회복·관측/STALE·노드/CB 정책과 TCP 연결 검사기/HTTP 검사기를 분리한다. TCP는 주기적 연결 검사(Polling)이며 업무 처리 정상이나 장시간 업무 세션을 의미하지 않는다. OFF는 능동 probe 없음; 시험 결과·업무 관측·실제 적용 상태 분리. 중복 probe/무한 큐·자원 누수 금지, 동일 등록 주소/권한·보호 경계 유지.
- 02 field/action/capability 및 기존 UI 공통 폼, 03 config_version/schema_version·기존 revision과 참조를 재사용한다. 지원하지 않는 업무 프로토콜은 UI/API/Excel/복사/이관/적용에서 서버 거절; 현재 TCP Health 설정과 혼용 금지. 새 프로토콜 승인 이후 typed schema/codec·adapter 구현·필요 migration 및 전용 시험만 추가할 수 있도록 변경 경계를 유지한다.
- D03의 실제 인수: HTTP 회귀 및 기존 D07/D09 공통 계약, mock transport로 동일 admission/context/trace/단회 종료/취소·실패를 검증; 공통 스케줄러의 TCP/HTTP 검사기 교체 및 timeout/중복/STALE/세대 변경 시험, 미지원 업무 TCP 설정 거절. mock capability는 실제 TCP 업무 구현이나 합격 증거가 아니다. P02/P05/P10 및 D12에서 실제 제품 계약을 확인한다. 01 SCP-006/TGT-004, 02 A.02~04/UI-06-03, 03 target_endpoint/endpoint_health/config_version 참조.

- 기본 호출 방향 `web → application → domain`, infrastructure는 port를 구현하고 bootstrap이 결합한다. 업무 실행 hot path(gateway/adapter/policy 등)에서는 불필요한 Controller·관리 DTO·프레임워크 프록시를 경유하지 않고 승인된 불변 snapshot/compiled policy/port를 재사용한다. 관리 권위 DB/업무 권위 admission·기록 경계는 기존 01·03을 적용한다. 모듈 간 직접 Repository/SQL/내부 mutable entity 접근 금지. 다른 모듈이 필요한 데이터는 실제 소유 계약을 호출하고, 환경/권한/참조 검증을 우회하지 않는다.
- `configuration`은 설정 저장/활성 원천, `approval`은 승인 상태, `apicatalog`는 거래 정의·grant, `oauth`는 OAuth, `keymaterial`은 암호 자산, `traffic`은 권위 permit, `transaction`은 거래 기록, `audit`은 감사 저장의 소유자다. 다른 패키지가 같은 테이블의 별도 저장 권위나 동일 설정 cache를 만들지 않는다. 기존 03의 물리 원천·권위 트랜잭션이 우선하며 이 패키지 구분이 새로운 DB나 프로세스 신설을 뜻하지 않는다. 단순 양방향 호출 의존이 생기면 공개 contract/port 또는 기존 orchestration 소유자를 활용하고 임의 전역 이벤트 버스나 동적 reflection으로 숨기지 않는다.
- `shared`의 하위 후보는 `error`, `validation`, `context`, `time`, `web`, `excel`이다. 공통화는 두 개 이상 업무가 같은 불변 계약을 실제로 재사용하거나 보안·공통 기능 단일 원천인 경우에만 한다. 업무별 규칙은 소유 모듈에 남긴다. 공통 God class, 범용 Map/JSON 무타입 계약, 과도한 base class/추상 Factory 남발 금지.
- 관리 API prefix/method·field/action ID·상태·DB 컬럼은 02/03 및 P10에서 확정한다. 패키지 구조 때문에 외부 경로·DTO field·DB schema·승인된 권한 코드를 바꾸지 않는다. 인증·인가·트랜잭션·멱등·감사·비밀 보호는 UI 호출 여부와 관계없이 서버에서 검증한다.

**기동 조립 및 모듈 검색 범위:** 제품 루트 `io.utililabs.jag.JagApplication`을 유일한 제품 진입 클래스로 둔다(외부 WAR의 Servlet initializer 연결 포함). `bootstrap`은 Spring 구성·조립·lifecycle 전용이다. 별도 실행 애플리케이션, 중복 initializer 또는 임의 전체 namespace scan을 만들지 않는다. 실제 WAR의 기본/명시 검색 범위는 `io.utililabs.jag` 내부의 운영 구성으로 한정한다. 외부 Tomcat 11의 운영/관리 Connector 및 포트 권한 계약을 보존한다. P01/D01에서 실제 설치·재배포, 모든 필요한 Bean/Servlet/route 및 보안 필터 등록, 형제 업무 모듈 누락 여부, 운영/관리 Connector 경계, 종료 시 자원 반환을 검사한다. `shared.context`는 공통 불변 식별/문맥 값 타입만 소유하며 거래 수명주기·deadline·종료 상태·발급 책임은 `gateway`에 유지한다. 공개 contract에 JDBC Connection·Spring 내부 구현·mutable entity를 노출하지 않는다. 참가 모듈은 기존 트랜잭션 경계에 참여하며 동일 트랜잭션 보장은 프레임워크/port 구현에서 처리한다. DB commit 또는 보안 검증을 개별 모듈에서 독립 실행하여 원자성을 깨지 않는다.

**Java 명명 및 분리 규칙**

| 대상 | 규칙과 예시(설계용 파일명, 미생성) |
|---|---|
| package | 소문자 영문 단일 단어 또는 붙여 쓴 의미 있는 단어, 예약어·한글·숫자 버전 금지. `notification.rule`, `policy.extraction` |
| 파일/클래스 | `UpperCamelCase.java`, public 최상위 타입 하나와 파일명 일치. `ApiDefinitionController.java`, `ApiDefinitionService.java`, `ApiRouteMatcher.java` |
| DTO/명령/조회 | `CreateApiRequest`, `ApiDetailResponse`, `CreateApiCommand`, `ApiSearchQuery`; 경계별 필요한 타입만 사용. 공통 field/action 계약과 불일치하는 중복 DTO 금지 |
| persistence | `ApiDefinitionRepository`(소유 port), `JdbcApiDefinitionRepository`(구현) 등 실제 책임으로 명명. 승인된 접근 기술만 사용; 새 ORM 의존 임의 도입 금지 |
| 값/상태 | 변수/메서드 lowerCamelCase, 상수·enum 값 UPPER_SNAKE_CASE. 코드·ID·단위(`timeoutMs`)·시간 의미 명확화. 상태 enum은 하나의 원천을 참조 |
| 시험 | `ApiRouteMatcherTest.java`, `ApiDefinitionRepositoryIT.java`, `ApiApprovalConcurrencyTest.java`; 대상 또는 시나리오 이름과 연결 |

클래스는 하나의 책임, 메서드는 하나의 작업, 중복 구현 대신 조합을 우선한다. Java 소스 300줄, TS/TSX 250줄을 넘거나 분기/IO/검증/상태가 혼재하면 분리 검토를 실시한다. 줄수 자체를 기능 수용 기준으로 삼지 않는다. 500줄 초과는 생성 코드 또는 응집된 카탈로그 등 구체적 사유와 시험을 기록하고 검수한다. 크기를 맞추려고 빈 위임 클래스·무의미한 1줄 파일·거대 추상화로 대체하지 않는다.

**다중 도메인 기능 소유권 — 실제 개발 전 중복 방지 표준**

아래 표는 기존 01/02/03의 권위 모델을 변경하지 않는 소스 배치·호출 책임이다. DB 소유 모듈은 권위 쓰기와 읽기 계약을 한 곳에서 제공한다. 다른 모듈의 controller/repository/entity를 직접 호출하거나 같은 SQL·검증·캐시를 복제하지 않는다. 교차 도메인의 트랜잭션은 기존 계약의 조립 책임자가 소유하고, 참가 모듈은 공개 contract와 동일 연결/트랜잭션 문맥으로 참여한다. 별도 트랜잭션·비동기 이벤트로 원자성을 분해하지 않는다.

| 업무 경계 | 단일 소유 / 재사용하는 역할 | 금지할 중복 구현 |
|---|---|---|
| 거래 정의·라우팅·실제 grant | `apicatalog` / `oauth`는 발급 주체·Scope, `gateway`는 승인된 결과 소비 | Scope 검증을 실제 거래 grant로 간주하거나 두 모듈에 grant 저장소 생성 |
| SRC/TGT 통신과 외부 인증 | `adapter`가 전송/Connector, `oauth.external`이 외부 인증 수명주기, `keymaterial`이 키 참조·보호 | 송신 시험에서 별도 HTTP client/비밀 캐시/권한 우회 |
| 설정 후보·승인·활성화 | `configuration`이 revision/활성/ACK, `approval`이 요청·승인, 도메인이 업무 검증 | 각 도메인 별도 승인 원장/활성 캐시/임의 generation |
| 이관·엑셀·단건·복사 | `transfer`가 패키지 검증/조립, `shared.excel`이 공통 파일 처리, 대상 도메인이 동일 검증·후보 저장 | 직접 import SQL, 양식 전용 CRUD, 승인 생략 |
| 호출량/동시성 및 비동기 | `traffic`이 admission/permit, `asyncjob`이 접수/전달 작업, `gateway`가 거래 수명주기 | 중복 permit 카운터·업무 재송신·독립 실행 상태 사전 |
| 거래 로그·관리/인증 감사 | `transaction`이 거래 기록, `audit`이 감사 사건, `logconfig`가 실효 저장/레벨 정책 | 모듈별 거래 ID 생성, 별도 로그 보안/필수 감사 우회 |
| 운영 조회·통제·알림 | `operations`가 관측·통제, `notification`이 발송, `configuration`이 실제 ACK | 화면별 상태 저장, 관측 지연을 확정 적용 성공으로 변경 |

다중 도메인 의존성은 실제 use case의 공개 contract 호출만 허용한다. 다른 모듈의 내부 package 참조는 빌드 경계 검사에서 실패하도록 D01에서 검증 기준을 고정한다. 모듈의 공개 contract 간에도 순환을 금지하고, 순환 발견 시 소유권과 호출 조립을 수정한다. 관리 트랜잭션 조립과 거래 hot path 조립은 별도로 유지한다. 실제 검사 도구·타입·파일은 승인 후 구현하며 지금 생성하지 않는다.

**교차 도메인 호출·조립·트랜잭션 표준 (D01에서 실제 그래프를 고정):** 다음은 물리 의존성의 기준이며 업무 정책 또는 신규 DB 트랜잭션을 신설하지 않는다. 직접 호출 방향은 소비자 application→제공자의 공개 contract만 허용한다. 양방향 호출이 필요한 경우 소비자가 소유한 port를 사용하고 `bootstrap`의 좁은 연결 어댑터/구성에서 제공자를 주입한다. port는 소비자 계약에만 의존하고 제공자의 내부 타입을 노출하지 않는다. 조립 모듈은 최외곽이며 도메인이 bootstrap을 참조하지 않는다. use case의 업무 판단과 트랜잭션 시작/종료는 아래 소유자의 application에 남기고 bootstrap에 넣지 않는다.

| 업무 | 조립·트랜잭션 소유자 / 참가 port | 성공 조건(01~03 원천 유지) |
|---|---|---|
| 후보 저장·승인·활성화 | 해당 업무 application이 후보 저장; approval이 결정, configuration이 활성화. approval/설정의 영향 검증은 소비자 port로 apicatalog/oauth 공개 계약 연결 | 불변 후보 및 승인 digest 일치; 기존 활성과 ACK 구분, 미승인 활성화 금지 |
| 최초 Scope closure 및 거래 grant | apicatalog application이 거래/grant use case; oauth의 Scope/Client 검증, approval·configuration의 동일 closure 참가 | 빈 Scope 허용 0건, 필요 거래 재승인·Scope 관계 동일 적용 단위; grant 별도 승인 |
| 업무 송신·admission·필수 기록 | gateway application이 실행 조립; traffic·transaction의 권위 port, adapter 전송 | 전역 permit/attempt 및 필수 기록 기존 순서 보존, 원격 UNKNOWN 격리, 단회 반환. 네트워크 IO를 DB 트랜잭션에 억지로 포함하지 않음 |
| 비동기 접수·Callback | asyncjob application이 영속 접수/전달; gateway 실행 port·traffic/transaction·adapter 참가 | 내구성 commit 뒤 202, 안정 전달 ID/새 전달 job, 원업무 재실행 금지 |
| TGT 외부 인증 | gateway/adapter 소비자 port→oauth.external 토큰 계약, oauth.external 송신 port→adapter의 승인 전송 구현을 bootstrap이 연결 | 업무 송신과 인증 시험 구분, 공통 TLS/SSRF·캐시·revision 안전 경계 |
| 키 교체 및 감사 | keymaterial의 자산 후보 및 보호 계약, oauth/adapter 사용처 검증; 각 변경 use case가 기존 원자 감사 저장 port 호출(audit 소유) | 동일 환경/용도·새 revision/issuer 검증, 기존 회전·폐기 조건; 필수 감사 실패 시 업무 계약의 안전 거절 |

D01의 실제 검사에는 Java package/module cycle(공개 contract 포함), cross-domain internal import, shared 역참조, web→repository 직접 참조, UI feature→타 feature 내부 import, shared→app/features, 중복 route/action 및 migration version을 포함한다. 각 검사마다 의도적 위반의 격리된 시험 fixture로 검사 자체가 실패하고 정상 구조는 통과하는지 증명한다. 승인 기술·라이선스·PoC 범위에서 도구를 선정하며 문서/리뷰만으로 실행 합격 처리하지 않는다. 현재는 그래프·검사 계약만 확정하며 구현 코드는 만들지 않는다.

#### 백엔드 경로와 파일명 기준

자체 Java 코드는 `io.utililabs.jag.<소유 모듈>.<세부 업무>[.<하위 기능>][.<역할>]` 순서로 찾는다. 최상단에서 기술을 먼저 고르지 않는다. 계정 로그인 문제라면 `admin.identity`에서 시작한다. 비밀번호 비교만 바꿀 때는 그 아래 `password`로, 계정 SQL만 바꿀 때는 `infrastructure`로 들어간다. 서비스별 분리는 변경 이유가 다른 업무를 기준으로 한다. 모든 메뉴가 공통으로 쓰는 세션·감사·설정 엔진을 메뉴마다 만들지 않는다.

| 변경하려는 동작 | 경로와 대표 파일명 | 함께 바뀌면 안 되는 부분 |
|---|---|---|
| 설치 인자·무인 승인 | `bootstrap.setup.SetupOptions` | 외부 Tomcat 요청 처리 |
| Tomcat 설치·기동 대조 | `bootstrap.node.TomcatConnectors` | 서버 설정 읽기·업무 수신 정보만 제공 |
| 거래·사건 추적 출력 | `logconfig.TraceFieldConverter`·`bootstrap.node.TraceConfiguration` | 세대와 예약은 configuration.node가 담당 |
| 관리·업무 Connector 분리 | `bootstrap.web.ConnectorBoundaryFilter` | 계정·메뉴 정책 |
| 로그인 순서·인증 완료 | `admin.identity.AdminAuthenticationService` | TOTP 라이브러리·HTTP 쿠키 |
| 계정 조회·로그인 실패 기록 | `admin.identity.infrastructure.JdbcAdminAccountRepository` | 화면·비밀번호 해시 알고리즘 |
| 관리자 비밀번호 인코딩 | `admin.identity.password.AdminPasswordEncoder` | 세션 발급·외부 Client 인증 |
| OTP 재사용·복구 코드 소비 | `admin.identity.mfa.AdminMfaService` | 키 파일·키 버전 판독 |
| 세션 발급·유휴 만료·폐기 | `admin.session.AdminSessionService` | 권한 그룹 SQL |
| 유효 권한과 명시 거부 | `admin.rbac.AdminAccessQuery` | 메뉴 순서와 표시 이름 |
| 키 저장소 형식 | `keymaterial.protection.ProtectionKeyStore` | 계정 상태 전이 |
| 요청마다 하는 권한 재판정·트랜잭션·중복 요청 | `admin.guard.AdminRequestGuard` | 업무 규칙·응답 형식 |
| DB 설치 상태 대조 | `configuration.installation.SchemaStateInspector` | 설치 CLI의 출력 형식 |
| 공통 실행 순서·기한 | `gateway.core`의 `ExchangeEngine` 등 | HTTP·TCP 등 특정 전송 방식 |
| TCP 전문 경계 | `adapter.tcp`의 `TcpFrameDecoder` 등 | 다른 전송 방식·공통 실행 순서 |
| 공통 검증 오류 표현 | `shared` 공개 값 타입과 `shared.validation`의 공통 검사 | 특정 메뉴 업무 규칙 |

**이름을 정하는 순서**

1. 동일한 기능 명사는 경로·파일·시험에서 동일하게 쓴다. 파일명은 **업무 대상 + 세부 동작 또는 구분 + 역할** 순의 단수 UpperCamelCase다. `AdminSessionService`, `AdminSessionController`, `RevokeAdminSessionCommand`, `AdminSessionServiceTest`처럼 프로젝트 전체 검색에서 구별되게 한다. 요청·명령은 동사를 앞에 둘 수 있다. 약어도 `Api`, `Mfa`, `Http`, `Jdbc`, `Tcp`로 쓴다. 내부 클래스는 소유자에만 의미 있는 결과·상태에 사용한다.
2. `Controller`는 HTTP 변환, `Filter`는 요청 경계, `Service`는 한 업무의 실행·트랜잭션 조합, `Query`는 읽기, `Policy`는 정책 결정, `Validator`는 입력 검증, `Repository`는 저장·잠금, `Configuration`은 Spring 조립에 쓴다. 기술별 구현은 `Jdbc…Repository`, `Http…Client`처럼 구분한다. 대체 구현 필요가 없으면 단독 클래스로 둔다. 접미사만 다른 인터페이스·구현체 쌍을 만들지 않는다.
3. 공통 엔진은 실행 수명주기를 소유할 때만 `Engine`으로 부른다. `Compiler`는 설정 준비, `Matcher`는 선택, `Decoder`·`Encoder`는 형식 변환이다. 프레임워크 설정·콜백은 해당 모듈의 조립 또는 전송 경계에 둔다. 라이브러리 내부 구조를 제품 패키지로 복제하지 않는다.
4. 다른 모듈에 필요한 타입만 모듈 루트에 둔다. 같은 모듈에서도 세부 업무의 저장 구현은 그 업무 전용이다. 다른 기능은 실행 계약을 사용한다. 공통화 전에는 사용처와 책임 소유자를 먼저 확인한다. `common`, `util`, `misc`, `impl` 같은 잡다한 폴더, `Manager`, `Helper`, `Utils`, `BaseService`, `…Impl`, `…V2`처럼 책임이나 변경 이유를 찾기 어려운 이름을 쓰지 않는다.
5. 경로와 package 선언·파일명과 최상위 타입·패키지 설명·단방향 의존을 함께 확인한다. 운영 코드의 최상위 타입은 프로젝트 전체에서 고유한 파일명을 쓴다. JavaSourceLayoutTest와 ArchitectureTest가 경로·타입 이름과 의존 방향을 검사한다. 시험은 같은 경로에 두고 동작 변경 시 해당 기능과 직접 소비자의 계약을 확인한다. 공통 엔진·공개 계약을 바꾸면 모든 소비자의 영향 범위를 다시 산정한다.

#### 기능을 늘릴 때의 하위 패키지 지도

Java 패키지 루트는 `io.utililabs.jag`다. 표의 경로는 바로 위 19개 업무 안에서 책임을 찾는 기준이다. 실제 클래스가 생길 때만 폴더를 만든다. 같은 명사로 시작하더라도 **변경을 결정하는 주체**가 다르면 나눈다. 예를 들어 관리자 계정은 `admin`, 외부 업무 Client는 `oauth`, 거래 허가는 `apicatalog`가 소유한다.

| 모듈 | 하위 업무와 변경을 모을 위치 |
|---|---|
| `bootstrap` | `setup` 명령·설치 환경, `node` 역할·모듈, `web` Connector·화면 조립. 제품 진입점은 상위 `JagApplication` 한 곳 |
| `shared` | `context` 상관 ID, `time` 시간, `error` 안전 오류, `validation` 공통 값 검사, `excel` 파일 형식, `http` 클라이언트 공장 |
| `configuration` | `installation` DB 사전 확인·migration, `catalog` 공통 코드·메시지, `revision` 버전·참조·구성 저장, `snapshot` 구성 계산·교체, `deployment` 준비·전환·인스턴스별 확인, `node` 인스턴스 등록·임대·거래 ID 예약. 다른 모듈은 루트의 `ConfigurationAuthority`로 저장하고 `ActiveConfiguration`으로 읽는다 |
| `admin` | 아래 관리자 변경 지도 적용. 관리자 인증·세션과 업무 OAuth를 섞지 않는다. |
| `adapter` | `source` 수신, `target` 대상, `transport` 전송 계약, `http`·`tcp`·`kafka`·`rabbitmq`·`file`·`jdbc` 구현, `health` 상태 확인 |
| `gateway` | `core` 독립 실행 순서·시간 예산·단회 종료, `http` Servlet·SCG 연결. 프로토콜별로 공통 실행기를 만들지 않는다. |
| `apicatalog` | `routing` 거래 매핑, `authorization` 사용 권한·해지 |
| `approval` | `request` 신청·재신청, `decision` 승인·반려, `impact` 연관 영향 검증 |
| `transfer` | `manifest` 묶음 스키마, `mapping` 참조 변환, `application` 대상 환경 전건 검증 |
| `oauth` | `internal` 자체 발급, `external` 외부 IdP, `token` 폐기·갱신·세대 |
| `keymaterial` | `mfa` 관리자 OTP, `protection` 필드 보호, `certificate` 인증서, `rotation` 버전·교체. 키를 읽고 사용하는 경계 |
| `policy` | `extraction` 값 추출, `validation` 조건 검사, `assignment` 명시 설정, `response` 응답 매핑, `format.edi` 형식 해석 |
| `traffic` | `admission` 수용 여부, `quota` 호출량, `permit` 점유·반환, `circuit` 장애 격리 |
| `asyncjob` | `acceptance` 영속 접수, `delivery` 결과 전달, `execution` 실행권·체크포인트, `schedule` 회차 확보 |
| `transaction` | `journal` 필수 기록, `ingestion` 적재, `query` 조회·추적, `statistics` 집계 |
| `logconfig` | `db` 보호·보관 정책, `file` 분리·회전·레벨 |
| `audit` | `admin` 관리자 변경, `event` 운영 사건. 외부는 공개 기록 계약만 호출한다. |
| `operations` | `monitoring` 관측, `control` 통제·Drain, `instance` 노드 상태·명령 |
| `notification` | `rule` 조건·억제, `channel` 수신 경로, `delivery` 발송·결과 |

#### 관리자 변경 지도

| 고칠 기능 | Java 소유 위치 | React에서 먼저 확인할 위치 | 경계 |
|---|---|---|---|
| 최초 관리자·로그인·비밀번호 | `admin.identity` | `features/session` 및 `features/my-account` | 설치는 같은 암호 처리기를 사용하고 기존 계정을 초기화하지 않는다. |
| 세션·세대·로그아웃 | `admin.session` | `features/session`·`app/shell` | 쿠키는 서버 경계, 화면은 세션 전이와 늦은 응답 폐기만 수행한다. |
| 권한 그룹·범위·부여 | `admin.rbac` | `features/admin-accounts/model`·`app/router/permissions.ts` | 서버가 요청 때 재인가한다. 버튼 표시나 역할 이름으로 인가하지 않는다. |
| 메뉴·표시 순서·개인 설정 | `admin.menu` | `features/menu-management`·`app/router/catalog.ts` | 표시 트리와 행위 카탈로그는 분리한다. 메뉴 이동으로 권한을 바꾸지 않는다. |
| 관리 요청 실행 경계 | `admin.guard` | `shared/api` | 세션·권한 재판정, 트랜잭션, 동시 실행 상한, 중복 요청과 거절 감사를 공통으로 적용한다. 업무 모듈은 `ManagementGuard` 계약만 쓴다. |
| 관리 HTTP 경계 | `admin.web` | `shared/api`와 업무별 포트 | 보안 체인과 안전 오류 응답만 맡는다. SQL·인증 정책·키 접근을 Controller에 두지 않는다. |
| MFA·개인정보 | `admin.identity` → `keymaterial` | `features/session`·`features/my-account` | 인증 단계는 계정 업무가 정하고, 보호 원문·키·회전은 키 모듈이 맡는다. |
| 공통 코드·메시지 | `configuration.catalog` | `features/catalog-management`·`shared/codes`·`shared/messages` | 저장은 그룹(메시지는 한 건) 단위로 `ConfigurationAuthority`를 거친다. 초기 자료는 `admin-ui/tools/installation-codes.mjs`로만 만든다. |
| 저장한 설정의 적용·확인 | `configuration.deployment` | `shared/api`의 적용 결과 조회 | 운영 버전은 `ActivationCoordinator`만 바꾼다. 업무 모듈과 화면은 결과를 조회할 뿐 직접 전환하지 않는다. |
| 필수 기록 | `admin` → `audit` | `features/history-query` | 변경과 동일 트랜잭션을 사용한다. 감사 조회 권한은 변경 권한과 분리한다. |

- 작은 업무는 위 하위 패키지 안에 둔다. HTTP·SQL·외부 연동이 늘면 해당 업무 안에서 `web`, `application`, `domain`, `infrastructure` 중 책임이 생기는 경로만 추가한다. 업무마다 같은 이름의 공백 레이어를 미리 생성하지 않는다.
- 업무 모듈 외부에서 호출할 계약은 그 모듈 루트에 둔다. 조립을 위해 하위 구현을 외부에 공개하지 않는다. 한 업무의 내부 구현은 다른 업무의 저장소를 직접 호출하지 않는다. 생성자에 필요한 포트만 전달한다.
- 시험은 `src/test/java`에 같은 하위 패키지로 대응시킨다. 예외 입력·권한 회수·원자성·자원 해제와 화면 복귀를 한 조건으로 인계한다.

### 7.3 React 기능별 구조와 파일 표준

공통 계약은 `shared/api/contracts`에 둔다. `app`에서 기능을 조립하고, 기능 간 공유 컴포넌트는 소유 기능의 `index.ts`로 공개한다. `docs/tools/verify-ui-boundaries.cjs`가 공통·기능·조립부 역참조와 다른 기능 내부 의존을 검사한다.

라우트 ID로 `app/router/menus/<업무>/<id>.ts`에서 목록과 탐색 규격을 찾고, 해당 메뉴의 등록·조치는 같은 폴더의 `<id>-record.ts`에서 찾는다. `catalog.ts`와 `record-specs.ts`는 공개 등록부다. 화면 고유 기능은 아래 표의 `features/<기능>/pages`, `components`, `model`이 소유한다. 여러 화면을 묶는 탐색·로그인 상태는 `app/shell`에, 공통 목록·입력·팝업은 `shared/ui`에 둔다. 기능 간 이동은 라우트 ID와 명시한 포트로 연결한다.

기능 화면은 기존 `features/<업무>/pages`에 배치한다. 반복되는 입력·단계 영역은 그 기능의 `components`, 화면 상태·검증·업무 포트는 `model`, 서버 연동은 기존 API 포트 구현에 둔다. `app/main.tsx`에서 실포트를 조립하고 `app/App.tsx`에는 세션과 화면 전환만 남긴다. 서버별 URL·요청·재시도·세션 무효화는 공통 전송 경계가 맡는다. 다른 화면을 가져와 사용하는 대신 공개 모델·공통 UI·라우터를 통해 연결한다.


공통 Select·닫기·이동·펼침·경고는 실제 벡터 또는 승인 아이콘을 재사용하고 폰트 대체 글리프에 의존하지 않는다. 제목·설명·폼·footer의 겹침/잘림과 키보드 포커스를 D11에서 전수 검사한다(UI69-01, COMMON-02/10). Client 등록·수정은 02 UI-15-01/4.09/A.09의 현행 승인 범위 및 필수 필드 사전을 공유한다.

`admin-ui/src`의 책임을 `app`, `features`, `shared`, `styles`, `assets`로 고정한다. `app`은 앱 진입·Provider·라우팅·Shell·오류 경계·세션 부팅을 조합하고 업무 폼/목록의 실제 구현을 소유하지 않는다. 메뉴·라우트는 02의 승인 카탈로그를 연결한다. 각 기능의 `pages/`는 화면 조합과 진입/복귀, `components/`는 해당 업무 폼·목록·팝업·상세, `api/`는 그 기능의 관리 API 호출/DTO 매핑, `model/`은 타입·상태·필드/행위 참조 및 순수 검증을 소유한다. `hooks/`, `styles/` 등은 실제 역할이 생기면 §7.6에 따라 추가한다. `session`과 `my-account`는 공통 로그인/계정 흐름이고 28개 업무 메뉴를 늘리지 않는다.

| 업무 영역(02) | feature 디렉터리(kebab-case) | Java 주 소유 영역 |
|---|---|---|
| 4.01 대시보드 | `dashboard` | operations |
| 4.02 Adapter 목록 / 4.03·04·14 내부 | `adapters` | adapter, operations |
| 4.05 거래 목록 | `apis` | apicatalog |
| 4.06 거래 신청 내역 | `api-requests` | approval, apicatalog |
| 4.07 인증 정책 관리 | `auth-policies` | oauth |
| 4.08 키·인증서 관리 | `keys-certificates` | keymaterial |
| 4.09 Client 관리 | `clients` | oauth, apicatalog |
| 4.10 Scope 관리 | `scopes` | oauth, apicatalog |
| 4.11 토큰 관리 | `tokens` | oauth |
| 4.12 인증 이력 | `auth-history` | audit, oauth |
| 4.13 거래 로그 | `transaction-logs` | transaction, asyncjob |
| 4.15 인스턴스 관리 | `instances` | operations, configuration |
| 4.16 서비스 통제 관리 | `service-controls` | operations, approval |
| 4.17/18 로그 설정 관리(DB/파일) | `log-settings` | logconfig |
| 4.19 알림 설정 관리 | `notifications` | notification |
| 4.20 값 추출 관리 | `value-extraction` | policy.extraction |
| 4.21 값 검증 관리 | `value-validation` | policy.validation |
| 4.22 값 설정 관리 | `value-assignment` | policy.assignment |
| 4.23 응답 코드 관리 | `response-mapping` | policy.response |
| 4.24 호출량·부하 관리 | `traffic-control` | traffic |
| 4.25 통신·비동기 관리 | `communication-policies` | policy.communication, asyncjob |
| 4.26 사용자 관리 | `admin-accounts` | admin.identity |
| 4.27 권한 그룹 관리 | `role-groups` | admin.rbac |
| 4.28 작업 이력 | `admin-audit` | audit.admin |
| 4.29 승인 관리 | `approvals` | approval |
| 4.30 설정 적용 이력 | `deployment-history` | configuration |
| 4.31 설정 이관 | `config-transfer` | transfer |
| 4.33 메뉴 관리 | `menu-management` | admin.menu |
| 4.32 로그인/MFA/내 계정 등 | `session`, `my-account` | admin.identity |

Adapter 내부의 endpoint/인증/운영 상태는 `adapters/components/endpoints`, `authentication`, `operational-status`에 둔다. DB/파일 로그는 `log-settings/components/db`, `file`로 나누고 하나의 승인 메뉴를 유지한다. UI 폴더명이 실제 운영 메뉴명 또는 거래 URL을 바꾸지 않는다.

```text
admin-ui/src/features/apis/
├── pages/ApiListPage.tsx               목록 조합·필터 복귀
├── pages/ApiDetailPage.tsx             상세·관련 기능 연결
├── pages/ApiEditPage.tsx               등록/수정/복사 공통 양식 조합
├── components/ApiTable.tsx             업무 열/행위 연결
├── components/ApiForm.tsx              업무 입력·검증 조합
├── components/ApiRouteEditor.tsx       독립 라우팅 입력 단위
├── components/ApiApprovalDialog.tsx    승인 계약의 업무 입력만
├── api/api-definition-api.ts           원천 거래 호출·타입 매핑
└── model/api-definition-model.ts       승인 field ID·타입·순수 규칙
```

위는 파일 분리 예시이며 실제 기능 파일을 생성한 것이 아니다. 편집/복사/상세에서 동일 필드 사전·폼 섹션을 재사용하고, 팝업을 별도 전체 페이지로 만들거나 중복 관리 API를 신설하지 않는다. 업무 구성에 불필요한 파일은 만들지 않는다.

| 파일 종류 | 표준 |
|---|---|
| 페이지/컴포넌트 | PascalCase `.tsx`: `ApiListPage.tsx`, `ApiForm.tsx`, `ScopeSelectDialog.tsx`; 기본 export 정책은 named export 우선, 프레임워크가 요구할 때만 default |
| Hook | `useXxx.ts` 또는 JSX가 필요할 때 `.tsx`, 예 `useApiList.ts`; 전역 상태와 UI 로컬 상태의 역할 분리 |
| 거래/모델/유틸 | 의미 있는 kebab-case `.ts`: `api-definition-api.ts`, `api-search-model.ts`, `permission-rules.ts`; DTO와 실제 서버 field ID 일치 |
| 스타일 | 컴포넌트 전용 `Component.module.css` 또는 승인된 동일 scoped 방식. 전역 CSS는 `src/styles/`의 토큰·공통 레이아웃에 한정 |
| 단위/컴포넌트 시험 | 대상 파일과 같은 폴더의 `*.test.ts`/`*.test.tsx`; 브라우저 `tests/e2e/<feature>.spec.ts` |
| 리소스 | 파일명 소문자 kebab-case, 의미 있는 이름; 공통 리소스는 assets, 기능 전용은 소유 feature. 원본 아이콘/이미지 중복 복사 금지 |

공통 UI의 재사용 기준:

- `shared/ui/{tables,forms,dialogs,selectors,feedback,viewers}`: 검색·페이지·컬럼설정/초기화·엑셀 조작·등록/수정/상세/복사·확인·오류·다중 선택·긴 값 보호를 공통 UI에서 조합한다. 공통 컴포넌트가 특정 업무 거래를 호출하거나 업무 권한을 결정하지 않는다. 상세 동작은 02 §3·§4·UI-48 및 각 A절과 결합한다.
- `shared/api`: 실제 공통 HTTP 전송, CSRF/인증·안전 에러 변환·취소/타임아웃·권한 회수 처리. 업무 쓰기 요청의 무조건 자동 재시도 금지. 화면이 fetch/HTTP client를 개별 재구현하지 않는다. `shared/auth`는 세션/권한 표출 보조이며 서버 인가를 대체하지 않는다. `shared/excel`은 공통 파일 UI/반환 처리만 소유하고 양식의 권위와 검증은 서버 및 해당 기능의 원천 계약을 사용한다.
- `shared/model`은 업무 무관 공통 페이지/오류/식별 값 등만, `shared/hooks`는 실제 공통 hook만 소유한다. `shared`가 `features`/`app`을 import하지 않는다. `app → features → shared` 방향이며 같은 feature의 page → components/api/model/hook 단위로 조합한다. feature 간 내부 파일 깊은 import 금지; 실제 공유 필요 시 소유 feature의 명시적 공개 export 또는 공통 기능으로 승격한 경계를 사용한다. 무조건적인 모든 파일 barrel export·순환 import 금지. `@/` alias는 B1에서 프런트엔드 도구에 설정하고 D01에서 통합 확인하며 `admin-ui/src`로 단일 정의(IDE·TS·번들러·시험 동일).
- 한 파일에 전 메뉴, 라우트, 모든 폼과 팝업을 구현하지 않는다. `App.tsx`는 조립만, 업무별 Page는 배치/상태 연결만 담당한다. 업무 폼 필드와 서버 DTO/API 호출, 복잡한 조건·상태를 분리한다. 설정·메뉴·권한 catalog는 02의 field/action ID를 그대로 연결한다. 반복되는 CRUD를 코드 복사로 만들지 말고 실제 공통 기능과 도메인 차이만 확장한다. 동시에 지나친 범용 화면 DSL/새 상태 관리 프레임워크를 도입하지 않는다.
- UI 성능은 필요한 화면 단위 코드 분할, 안정적인 key, 취소 가능한 조회 및 권한/환경 전환 시 cache 폐기를 적용한다. 관리 데이터에 권한 없는 prefetch·무제한 메모리 cache·비밀 localStorage 저장 금지. 일반 목록 내부 세로 스크롤 금지 등 기존 UI 규격을 유지한다. 키보드/포커스/오류/복귀/권한 회수와 실제 서버 연결 시험 없이 화면만 완성 처리하지 않는다.

**UI 분리 단위와 변경 경계:** 페이지는 검색·선택·복귀·폼 호출을 조합하고, 테이블/폼/팝업을 독립 컴포넌트로 분리한다. 등록·수정·복사등록은 동일 업무 폼과 검증을 사용하며 상세는 읽기 전용 공통 필드를 재사용한다. 공통 컴포넌트는 전달된 데이터/행위 콜백만 사용한다. 목록의 서버 필터·페이지 상태와 미저장 편집 상태를 구별한다. 한 화면 변경이 다른 업무의 권한·컬럼·거래를 변경하지 않도록 feature 내부 소유권을 유지한다. 다른 업무로 이동할 때 route와 식별자만 전달하고 상대 업무의 내부 상태를 직접 변경하지 않는다. 기능별 데이터 요청 키에는 환경/인증 범위/조회 대상이 반영되어야 하며 권한 변화나 로그아웃 때 기존 계약대로 폐기한다. 공통 양식은 업무별 필수 조건·보호 필드를 덮어쓰지 않는다. 유지보수성은 파일 줄 수만으로 판단하지 않고, 독립 시험 가능성·응집도·변경 범위 및 중복 제거를 우선한다.

**업무 공통화의 실제 선택 기준:** 공통 양식의 레이아웃·검색·페이징·복귀·오류·엑셀 전송은 shared에서 재사용하되 feature마다 원천 field/action ID와 조건부 필수·권한·보호 규칙을 소유한다. 등록/수정/복사/조회별 전체 폼을 복제하지 않고 동일 업무 폼의 모드·허용 행위로 조합한다. 상태를 서버 권위 데이터, URL에 보존 가능한 안전 검색 조건, 화면 내 임시 편집 상태, 비밀 일회 입력으로 구분한다. 보호 검색값·토큰·비밀번호를 URL/공용 캐시에 넣지 않는다. 공개 feature 진입점은 실제 필요한 경계만 제공하며 양방향 import·공통 거대 파일·중복 거래 호출을 금지한다. UI 페이지·부품·거래·모델별 책임을 독립 시험한다. 승인되지 않은 상태 관리 도구를 새로 도입하지 않는다.

**D02 공통 필드·행위 권위:** 서버의 도메인별 field/action/권한/schema 카탈로그를 권위로 두고 UI·단건·복사·Excel은 동일 서버 검증을 사용한다. UI는 해당 field ID와 타입/표시·조건만 재사용하며 별도의 인가 규칙을 발명하지 않는다. Scope 선택은 `scopes` 공개 선택 계약, 키 선택은 `keys-certificates` 공개 선택 계약을 사용하고 서버가 환경/issuer/용도/권한을 재검증한다. 복잡한 거래 폼은 기본/라우팅/인증/값 처리/운영 제한 등 응집 섹션으로 분리한다. App은 route·Provider·Shell·feature lazy boundary 조립만 담당한다. 단계 B2에서 서로 다른 승인 메뉴 두 개의 Mock 수직 CRUD를 먼저 확인하고 단계 C의 D02에서 동일 두 메뉴의 실제 수직 CRUD·동일 검증/선택/엑셀·권한 거절·복귀를 재사용 시험한 뒤 D11 전체 기능을 연결한다. 공통 컴포넌트는 독립 단위 시험, 기능별 페이지/폼/서버 연계는 feature 시험, 주요 정상/오류/권한/복귀는 e2e에서 검증한다.

**UI 선행 Mock/실 거래 경계 (C203):** feature `api/`에 업무 client/DTO 매퍼와 명시적 계약을 두고 `model/`의 순수 타입/규칙을 공유한다. 실제 필요한 경우 해당 feature `api/mock/` 내부에 `*-mock.ts` 및 결정적 fixture `*-fixtures.ts`를 둔다. 여러 feature의 가상 상태를 연결하는 개발 전용 조립은 `app`의 실제 필요 하위 폴더 `mock/`에 두며 shared가 feature를 역참조하지 않는다. B1에서 명시적인 별도 mock 실행 entry/조립과 실제 entry를 정의하고 두 모드가 동일한 화면 거래 interface를 주입받도록 한다. UI 컴포넌트에서 fixture import, 직접 fetch, 임시 전역 mutable 데이터 사용 금지. Mock 개발 서버/fixture·인증 대역은 실제 production entry의 import graph에서 분리하고 운영 번들/WAR 검사 및 실제 모드 미구현/오류 거절 시험으로 확인한다. 브라우저 환경 플래그 하나로 운영에서 Mock 모드로 전환할 수 없어야 한다. 경로 예시는 새 빈 디렉터리를 선행 생성하라는 뜻이 아니다. 실제 URL/DTO가 미정이면 내부 업무 계약과 임시 매퍼를 기록하고 승인된 endpoint로 단정하지 않는다. Mock에는 실제 비밀·실계정·외부 송신 없음. 데이터 참조·revision·동시 변경·권한 회수·시간·난수는 제어된 fixture로 재현한다.

**디자인·접근성:** 02 §3.6의 기존 색·타이포·밀도·Shell/폼/테이블 규격을 `styles/`의 중앙 theme/token과 Ant Design ConfigProvider에 적용한다. 차트·코드 뷰어·상태·오류·포커스까지 동일 시각 언어. 기존 UX 규격 보존, 공통 원천 변경 및 전체 적용 회귀, 화면별 임의 색/치수/스타일 복제 금지. 대표 실제 UI(B2)에서 캡처·조작·접근성·1024/1440px 및 125%/150% 확대를 검증하고 기준선을 확정한다. 시안과 실제 화면은 기능·정책·사용성으로 대조하고 픽셀 회귀는 승인된 실제 구현 캡처 간 동일 조건에서만 적용한다. 실제 구현 화면·Mock 응답·실제 연동 증거는 분리한다.

**전수 추적·인수:** 04 §15.1에서 연결한 단일 시안 색인(현재 303개) 및 02 A/B 원천을 사용하여 업무·화면/시안 ID, route/feature/파일, field/action/권한/상태, 공통 적용·예외, 거래/Mock, 캡처·테스트, 차이/이전 피드백·재검증을 연결한다. B 단계의 실행 명령·환경·날짜·실패/수정/재시험과 실제 캡처를 내부 docs/에 보존하고 단일 로컬 인계에서 위치를 가리킨다. 실 UI 소스·lockfile·설정·테스트는 ROOT ZIP에 포함하되 node_modules/dist·개발 비밀·.git은 제외한다. 사용자가 승인한 UI 범위와 실제 BE 권위 계약을 별도 관리한다.

### 7.4 저장소 리소스·시험·품질

- Flyway SQL은 `src/main/resources/db/migration/`에 한 번만 관리하고 승인된 실제 schema에 맞게 `V<단계>_<세 자리 순번>__<lower_snake_case>.sql`로 명명한다(단계 번호 대역, [런타임 §2.4](runtime-architecture.md#24-단계별-flyway-migration-04-u71)). 동시 작업 시 같은 단계 안에서 충돌 없는 순번을 배정한다. 적용된 migration을 수정하거나 SQL을 UI/Controller/시험 전용 스키마에 중복 정의하지 않는다. 이전 버전 인스턴스를 켠 채 적용해도 되는 변경(새 테이블·비어 있을 수 있는 새 열처럼 이전 버전이 읽고 쓰는 데 영향이 없는 것)만 파일 첫 10줄 안에 `-- jag:rolling`을 적는다. 표시가 없으면 `jag setup upgrade`가 실행 중인 인스턴스가 있을 때 거절한다. 운영·개발 환경 구성은 `src/main/resources`의 승인된 기본/프로필 및 외부 비밀 주입 계약으로 구성하고 환경별 실제 비밀 파일은 커밋 금지. 테스트 환경 격리 및 합성 데이터만 사용한다.
- Java 시험 경로는 `src/test/java/io/utililabs/jag/<소유 패키지>/`로 운영 구조를 미러링한다. 단위·통합·경합·장애 시험의 분류 및 실행 task는 D01에서 고정하고 통합 시험을 미실행으로 숨기지 않는다. `src/test/resources`는 안전한 합성 fixture만. UI 테스트는 해당 feature/shared 파일 근처, 실제 브라우저 시나리오는 `admin-ui/tests/e2e/`에 둔다. 제품 요구사항 ID, UI 행위 ID 및 정상·예외·권한·취소/복귀 조건을 시험과 연결한다. 승인된 외부 환경이 필요한 P01~P11/D12는 실제 증거와 별도로 관리한다.
- 공통 `.gitattributes`와 `.editorconfig`를 함께 유지하며 Gradle 셸 Wrapper/소스는 LF, Windows `.bat`/`.cmd`는 CRLF를 적용한다. 기존 저장소와 병합 시 추적 중인 모든 파일을 일괄 정규화하거나 변경하지 않는다. 공통 `.editorconfig` 기준은 Java 4칸, TS/TSX/JSON/YAML/CSS 2칸, UTF-8/LF/파일 끝 개행이다. Markdown의 의도된 줄바꿈은 보존한다. UI lint·format·typecheck는 B1에서, Java 코드/SQL 규칙은 D01에서 명시적으로 잠그고 CI에서 검사하도록 구성한다. 서로 다른 포맷터가 파일을 반복 변경하지 않게 한다. 실제 hot path 성능·보안·안전 경계는 §3/§5 및 01/03의 승인 요구를 따른다.
- 중복 class/동일 기능 route·repository·검증기, 순환 패키지/import, dead code, 임의 전역 mutable 상태, 승인 없는 의존성·테이블·거래·권한은 품질 실패다. D01에서 source/test 경로·의존 방향·명명 검사 기준을 마련하고, 이후 변경에서 실제 lint/build/test/import/패키지 경계 검사를 수행한다. 검사 도구의 도입 및 버전은 승인 기술과 라이선스를 확인한다. 실제 제품 구현 전에는 이를 통과했다고 표시하지 않는다.

**D01 구조 시험 필수 조건:** 운영/시험 source set이 실제 ROOT 경로를 사용하고 테스트·로컬 문서가 운영 WAR에 포함되지 않는지 확인한다. WAR의 UI 자산은 승인된 빌드 출력만 포함하며 소스 지도·비밀 설정·정본·개발 캐시의 의도하지 않은 배포를 차단한다. 제품 WAR 구성, 공개 API/권한, DB schema를 바꾸지 않고 검사한다. 빌드/IDE/번들러/시험의 경로와 case-sensitive import 일치를 Linux 또는 대소문자 구분 환경 및 Windows에서 검증한다. 현재는 실행 가능한 빌드가 없으므로 프런트엔드 검사는 B1~B4, WAR/Java 통합은 D01/D12에 남긴다.

### 7.5 개발 자료 보안 및 Git 규칙

- 루트의 문서 중 공개 대상은 `README.md`다. `AGENTS.md`·요구사항·설계 정본·진행 기록을 포함한 나머지 루트 Markdown과 DOCX는 별도의 비공개 관리 저장소에서 관리한다. 로컬 제품 작업 폴더에는 원본을 유지하고 공개 Git에서는 제외한다.
- `docs/`는 두 저장소에 동일하게 공급한다. 내부 원문이나 인증 정보는 이 경로로 복사하지 않는다. 공개 안내 문서는 비공개 파일 링크에 의존하지 않는다. `.jag-local/`·개인 설정·비밀·생성 캐시는 어느 저장소에도 게시하지 않는다.
- **기존 추적 파일 주의:** `.gitignore`는 이미 Git index에 들어간 파일을 제외하거나 과거 기록에서 지우지 못한다. ZIP을 기존 저장소에 복사하기 전에 기존 `.gitignore`를 보존하고 신규 규칙을 병합한다. 같은 경로의 기존 파일도 백업/차이를 확인한다. `git ls-files`로 추적 여부를 확인하고 `git check-ignore -v --no-index -- REQUIREMENTS.md <실제 정본 파일명>` 및 `git status --short --ignored`로 제외 상태를 검증한다. 금지 자료가 이미 추적되면 해당 Git 작업을 중단하고 사용자 승인을 받아 로컬 파일을 보존한 index 제거 계획을 제시한다. 임의 `git rm`, `git add -f`, history rewrite, commit/push 금지. 과거 원격 노출 여부는 별도 조사 대상이다.
- Git 작업 승인 후에도 staging 전과 commit 전 `git diff --cached --name-only`에서 금지 경로/비밀이 없는지 실제 확인한다. 새 확장자/새 디렉터리의 개발 산출물도 제외 정책에 반영한다. 사설 설계 문서가 WAR나 배포 ZIP에 섞이지 않도록 build include 목록을 명시하고 검사한다. Git 제외는 접근 통제나 암호화를 대체하지 않는다.

**추가 보호 범위:** 대소문자가 다른 내부 문서/압축/키 확장자, ROOT 및 하위의 `secrets/`, `local-config/`, `.jag-local/`, 비밀 키 파일(`.jwk` 등), 외부 라이브러리 원본 JAR도 기본 제외한다. Gradle Wrapper JAR만 승인 후 일반 추적 후보이다. 합법적인 공개 시험 fixture에 제외 확장자가 필요한 경우에만 사용자가 특정 경로를 검토·승인한다. 비밀·내부 정본은 예외로 공개할 수 없다. 새 내부 설계 데이터가 CSV/TXT/JSON/YAML/HTML 등 일반 소스/fixture와 같은 확장자를 사용하면 반드시 `docs/` 또는 `.jag-local/`에 둔다. 확장자만으로 임의 경로의 비밀을 탐지할 수 없으므로 기존 승인 전 index·내용 검사에 의존한다.

**D01 실제 staging/배포 보호 인수:** 승인된 pre-commit/CI 또는 동등한 필수 staged-path·secret 검사로 금지 자료가 staged/index에 있으면 commit/push를 차단한다. 일반 확장자·복제 경로·이미 추적·강제 추가에 대한 부정 fixture를 임시 저장소에서 시험하고, 실제 `git diff --cached --name-only`와 staged 내용 및 최종 WAR에서 내부 정본/비밀 0개를 확인한다. 검사는 공개 문서(README.md와 docs/), 승인 소스·기술 설정, 법적 의무 LICENSE/NOTICE의 승인 최소 경로를 구분한다. 개발 자료 부재를 일반 공개 CI 빌드 실패 사유로 삼지 않는다. 도구 선정·설치·실제 동작은 D01 승인 후 수행; 현재 ZIP은 Git 변경 승인이 아니다.

**ROOT 업데이트 표준:** 기존 저장소에는 ZIP을 임시 위치에서 해제해 `README.md`, `AGENTS.md`, `.gitignore`, `.gitattributes`, `.vscode/` 및 현재 정본을 비교한다. 개인 IDE 설정·기존 파일·Git 규칙을 무단 덮어쓰지 않는다. ROOT에는 현재 01~04를 각 1개만 두고, 지난 개정본이나 변경 이력은 따로 보관하지 않는다(AGENTS §1.4.2). 빈 초기 디렉터리는 ZIP 항목으로 전달하며, Git은 빈 폴더를 추적하지 않는다. 저장소에 `.gitkeep`·빈 가짜 클래스·별도 npm/Gradle 프로젝트를 만들어 구조를 강제하지 않는다. 실제 기능이 추가될 때 표준 위치에 파일을 생성한다. ZIP을 풀었다는 이유로 기존 제품 코드를 삭제·재구성하거나 개발을 시작하지 않는다. r69 이전 골격을 이미 풀었다면 이전 Java namespace 경로는 빈 폴더임을 확인한 경우에만 제거한다. 파일이 존재하면 자동 삭제하지 말고 이관 대상을 확인한다. 새 운영/시험 패키지는 `io.utililabs.jag`로 통일하며 두 namespace를 혼용하지 않는다.

**공개 문서와 기술 설정의 최종 확인:** 제외 규칙은 확장자/경로 기반 보조 수단이다. Git 대소문자 설정에 관계없이 공개 문서 허용 경로는 ROOT `README.md`와 `docs/`다. 다른 대소문자·하위 복제본 및 평문/JSON 등으로 변환한 내부 설계는 금지한다. 신규 문서/키 형식이 생기면 제외 규칙과 index/내용 검사를 함께 갱신한다. 명시 승인 없이 실제 저장소의 추적/이력을 변경하지 않는다.

### 7.6 파일·하위 패키지의 신규 생성 및 확장 절차

지금 확정할 수 없는 구현 세부 폴더/클래스는 빈 이름의 placeholder를 만들지 말고 실제 필요 시 아래 표준에 따라 추가한다. 에이전트는 작업마다 계획을 위한 별도 대형 문서를 만들지 않는다. REQUIREMENTS와 필요한 정본/현재 인계에 짧게 기록한다.

1. 해당 요구 ID·D 단계·02 화면/행위·03 권위 원천을 확인하고 위 표의 **소유 모듈**을 선택한다. 기존 모듈/파일/공통 컴포넌트/검증기/port 검색 후 기존 확장 가능성을 먼저 확인한다.
2. 신규 파일은 한 가지 책임·명확한 이름·입출력 계약·권한·오류/복귀·시험 위치가 있을 때 생성한다. 하위 폴더는 여러 관련 책임을 묶거나 내부 응집 단위를 분명하게 나누는 경우에 생성한다. 승인된 feature/모듈 내부에서 기존 표준을 따르는 추가 파일·하위 폴더는 매 건 별도 사용자 승인 없이 개발할 수 있다(착수 승인 후).
3. 새로운 **최상위 Java 모듈, admin-ui feature, source set, build module, 운영 의존성, 공통 추상화의 새 계층, 외부 거래/권한/DB/제품 범위 변경**은 기존 표준으로 처리 불가능한 근거·영향·테스트를 제시하고 PM/사용자 승인 전 확정하지 않는다. 패키지 및 디렉터리 표준 자체 변경 시 §7과 해당 매핑을 먼저 갱신하고 이동/호환성/전체 회귀를 검증한다. 기능 추가 필요를 이유로 기존 승인 범위를 임의 확대하지 않는다.
4. 변경과 함께 관련 시험과 의존·import·명명·권한·공통 재사용·Git 보호 검사를 준비한다. 시험은 전체 구현 후 마지막에 통합 실행한다. 실제 업무 시나리오/DB/브라우저까지 연결하고 D별 완료 조건의 근거를 인계한다. 미구현/미검증을 완료 표시하지 않는다. 정상 동작의 불필요한 리팩터링, 임시 중복 코드·폴더 누적을 금지한다.
5. 한 번 쓰고 버릴 파일(조사·변환 스크립트, 중간 결과, 캡처, 실행 로그)은 프로젝트 밖 OS 임시 폴더에 만들고 쓰고 나면 바로 지운다. 조건을 끝내거나 작업을 멈추기 전에 `git status --short --ignored`로 더 쓰지 않는 파일·폴더와 대체된 소스를 확인해 정리한다. 직접 만들지 않은 파일은 내용과 참조를 먼저 확인하고, 판단이 서지 않으면 지우지 않고 소유자에게 묻는다(04 U120).

**정본 전달 전 선제 검수 (PM):** 사용자에게 보내기 전에 ① 승인 범위·제품 독립성·명명, ② 실제 디렉터리와 7종 문서의 경로/소유권, ③ 최초 개발·빌드·운영·시험·갱신 흐름, ④ 공통 기능 중복/누락·실패·보안 경계, ⑤ 압축 해제·Git 제외 및 내부 문서 참조·해시를 교차 대조한다. 발견한 공통 원인은 영향을 받는 곳까지 수정하며 이미 통과한 파일은 영향 없음 근거로 승계한다. 제품/설계/실행 검수 결과를 분리하고 변경 전후의 미결 조건·수정 위치·재검수 근거를 04에 기록한다. 사용자가 지적해야 할 문제를 발견만 하고 넘기지 않는다. 실제 근거가 부족하거나 정책 승인이 필요한 사항은 임의 확정하지 않으며, 그 조건만 분리하고 독립 가능한 검수를 종결한다.

**착수/인수 판정:** ZIP 자체의 ROOT 배치, 실제 경로와 §7 매핑, UTF-8, 내부 정본 해시 및 Git 제외는 설계 전달물 검수에서 확인한다. 실제 VS Code 환경의 Java import/빌드, npm build, 외부 Tomcat WAR, DB migration, 실행 시험과 아키텍처 경계 검증은 착수 승인 이후 D01 및 관련 D에서 종결한다. 제품 설계 G01~G12 합격률과 초기 개발 골격 검수는 분리한다.


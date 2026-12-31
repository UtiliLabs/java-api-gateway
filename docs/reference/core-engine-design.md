# 핵심 엔진 설계 및 개발 인수 계약

JAG 핵심 엔진의 책임·상태·자원·오류·시험 계약이다. 패키지 소유권은 REQUIREMENTS §7.2, 기능은 01, 화면은 02, 테이블은 03, 결정은 04를 따른다. 본문의 타입 이름은 내부 이름이며 외부 거래가 아니다. 구현 골격과 라이브러리 경계는 [런타임 아키텍처](runtime-architecture.md)가 단일 원천이다.

## 0. 설계 최우선 원칙 — 안정성·성능 (04 U58)

게이트웨이는 모든 연계의 단일 경로다. 게이트웨이 한 곳의 잘못된 오류·자원 고갈은 연결된 모든 업무의 장애가 된다. 그래서 기능 편의보다 **죽지 않고, 느려지지 않고, 문제를 그 범위 안에 가두는 것**을 먼저 설계하고 시험한다. 아래는 모든 모듈·기능의 완료 조건이다.

| # | 원칙 | 설계·구현 기준 | 시험(완료 조건) |
|---|---|---|---|
| S1 | 실패 격리 | 한 거래·Adapter·Client의 문제는 그 범위에서 끝난다. Adapter별 연결 풀·동시성 상한(bulkhead), Circuit Breaker, 남은 deadline 전파, 실패한 대상의 대기 거래가 다른 대상의 스레드를 점유하지 않음 | TGT 1개 지연·단절 시 다른 TGT 처리량·응답시간 유지 |
| S2 | 유한 자원 | 모든 큐·풀·버퍼·캐시·맵·로그 버퍼에 상한. 초과는 즉시 거절(429/503)·강등. 무한 대기·무제한 생성·OOM 금지 | 상한 초과 부하에서 heap·스레드 고정, 거절 응답·카운터 확인 |
| S3 | 부가 기능은 거래를 막지 않는다 | 선택 로그·통계·알림·Health·관리 조회는 비동기·유한 버퍼·실패 시 버림/강등. 계약된 필수 기록만 동기 | 로그 DB·통계 저장 실패 중 거래 성공률 불변 |
| S4 | hot path 금지 목록 | 거래 처리 중 설정 SQL 조회·정규식/CEL 컴파일·전역 lock·인가 외 동기 원격 호출·reflection·무제한 문자열 조립 금지. 불변 스냅샷만 읽는다 | 프로파일링·정적 검사·부하 시험 |
| S5 | 관리 평면 장애 무영향 | 관리 노드·관리 UI·DB 일시 장애에도 실행 중 노드는 마지막 활성 설정으로 거래를 계속 처리(보안 fence 계약은 우선). 관리 기능이 업무 스레드·DB 풀을 쓰지 않음 | 관리 노드 종료·DB 단절 중 거래 지속 |
| S6 | 원자적·되돌릴 수 있는 변경 | 설정은 전부 준비 후 원자 교체, 실패 시 기존 유지, 롤백은 이전 release 재활성. 반쯤 바뀐 상태 금지 | 준비 실패·부분 적용·롤백 시험 |
| S7 | 과부하 우선순위 | 거래 > 필수 기록 > 관측(통계·대시보드) > 관리 조회·다운로드. 관리 조회는 별도 풀·statement_timeout·동시성 상한(개발 표준 §3.4) | 과부하 중 관리 대량 조회가 거래에 영향 없음 |
| S8 | 조용한 실패 금지 | 거절·강등·버림·누락은 카운터·알림·화면 표시로 남긴다(예: 통계 누락 구간, 로그 버림 건수) | 장애 주입 후 화면·알림 확인 |
| S9 | 장애 주입 시험 | 기능 시험과 별도로 TGT 지연/단절, DB 단절, NOTIFY 유실, 노드 강제 종료, 과부하, 메모리 압박을 통합 시험 단위로 실행 | 결과를 실제 실행 증거로 인계 |
| S10 | 판단 규칙 | 기능·편의와 안정성·성능이 충돌하면 안정성을 택하고 사용자에게 근거·대안을 확인받는다(AGENTS §1) | — |

## 1. 개발 순서 및 조립 원칙

```mermaid
flowchart TD
  BOOT[bootstrap: 조립과 종료] --> ADMIN[관리 평면]
  BOOT --> RUN[거래 실행 평면]
  ADMIN --> OWNER[업무별 권위 명령과 조회]
  OWNER --> CONF[configuration: 불변 실행 계획]
  CONF --> RUN
  RUN --> CAT[apicatalog: 라우팅 및 grant]
  RUN --> AUTH[oauth: 인증]
  RUN --> POL[policy: 등록된 실행 규칙]
  RUN --> FLOW[traffic: 권위 admission]
  RUN --> TRANS[adapter: 전송]
  RUN --> LOG[transaction: 기록과 결과]
  JOB[asyncjob: 접수 및 전달] --> RUN
  OPS[operations: Health 및 통제] --> CONF
  OPS --> FLOW
```

- 단일 WAR/기존 19개 패키지를 유지한다. D01 조립·빌드·테스트, D02 권위 객체/불변 snapshot 및 서버 인가, D03 거래 수명주기와 전송 포트, D04~D06 실행 규칙·인증·라우팅, D07~D09 권위 점유/내구성/기록, D10 운영, D11 UI 실제 연동, D12 통합의 순서를 적용한다. PoC 최소 경로를 생산 코드로 승계할 때 원래의 검증과 안전 경계를 보존한다.
- 관리용 DTO/JDBC/Spring controller를 거래 hot path에 끌어오지 않는다. 설정 해석·참조·정규식/CEL 컴파일은 후보 준비에서 수행하고 실행은 불변 계획을 사용한다. 거래마다 전체 설정 조회·파싱·정책 컴파일 금지. 단, 권위 fence/grant/permit/내구성 기록 등 계약이 요구하는 검사와 쓰기는 캐시로 생략하지 않는다.
- 실행 조립자는 gateway 하나다. 작은 순서화 단계는 자기 도메인의 공개 계약을 호출한다. 사용자 설정으로 임의 Java 클래스·스크립트·실행 순서를 로딩하는 범용 플러그인 엔진을 만들지 않는다. 각 단계의 입출력과 오류 의미를 명시하고, 기능별 복제 gateway/HTTP client/로그 writer를 금지한다.
- 소유 모듈의 port 구현은 bootstrap이 주입한다. 다른 모듈의 내부 entity·Repository·DB connection·비밀 원문·mutable map을 노출하지 않는다. 기존 §7.2 의존성 검사에 실제 부정 fixture를 추가한다. 연결/스레드/타이머/버퍼/lease 각각에 유일한 반환 소유자를 둔다.

### 1.1 실행 역할 분리 — 같은 WAR, 기동 시 조립 범위 선택 (04 U29)

![서버 배치 세 가지](../images/node-roles.svg)

운영 환경에 따라 관리 기능을 별도 WAS로 떼어 업무 처리 인스턴스에 부하를 주지 않게 하거나, 서버를 나눌 수 없으면 한 인스턴스에서 함께 쓴다. 배포물은 그대로 **단일 WAR**이며 `bootstrap`이 기동 설정 `jag.node.roles`에 따라 위 그림의 관리 평면(ADMIN)과 거래 실행 평면(RUN) 중 무엇을 조립할지만 정한다. 별도 제품·별도 빌드·별도 DB를 만들지 않는다.

| 역할 값 | 조립하는 것 | 조립하지 않는 것 | 운영 메모 |
|---|---|---|---|
| `GATEWAY,ADMIN` (기본 · 겸용) | 관리 Connector·관리 API·관리 UI 정적 자산 + 업무 Connector·거래 실행 평면 | — | 서버를 나눌 수 없는 소규모·단일 서버 환경 |
| `GATEWAY` (게이트웨이 전용) | 업무 Connector, 거래 실행 평면, RuntimeSnapshot 적재·동기화 ACK, Health 스케줄러 | 관리 Connector, 관리 API·UI 경로(요청 시 404, 경로 존재를 드러내지 않음), 엑셀·이관 등 관리 비동기 작업 | 업무 처리 전용. CPU·메모리·스레드를 거래에만 사용 |
| `ADMIN` (관리 전용) | 관리 Connector·관리 API·UI, 승인·동기화 지시·감사·엑셀·이관, 운영 조회 | 업무 Connector(포트 미개방), Adapter 연결 풀·브로커 클라이언트, 거래 실행 스냅샷, Health 스케줄러 | 관리 화면은 DB 권위 원천을 직접 읽는다. 동기화 완료 판정(인스턴스 ACK)·최소 정상 수·용량 산출 대상에서 제외 |

- 값이 비었거나 알 수 없는 역할, 두 평면이 모두 빠진 조합은 **기동 실패**로 처리한다(fail-closed). 잘못된 값으로 업무 포트나 관리 포트가 조용히 열리거나 닫히지 않게 한다.
- 역할은 노드 등록 정보(`node_id`, boot 회차와 함께)로 DB에 기록되어 인스턴스 관리 화면의 '실행 역할' 열과 동기화 대상 산정에 쓰인다. 화면에서 역할을 바꾸는 기능은 두지 않는다. 전환은 [Drain] → 설정 변경·재기동 → [복귀]를 한 대씩 수행한다.
- 관리 전용 노드가 하나도 없고 모든 노드가 게이트웨이 전용이면 관리 화면에 접속할 수 없다. 설치 점검(`jag setup check/verify`)이 관리 역할 노드가 1대 이상인지 경고한다.
- 보안 경계는 역할과 무관하게 동일하다. 서버 인가·세션 fence·감사는 관리 역할 노드에서 그대로 수행하며 역할 분리를 인가 대체로 쓰지 않는다.
- 시험: 역할별 기동 후 열린 포트·경로(관리 경로 404, 업무 포트 미개방), 스냅샷 적재 여부, 동기화 ACK 대상, Drain 최소 정상 수 계산을 D01/D02/D11 실제 시험으로 확인한다.

### 1.2 기능 모듈과 단계별 조립 — 쓰지 않는 기능은 없는 것처럼 (04 U71)

한 저장소·한 WAR·한 엔진을 단계적으로 완성한다(REQUIREMENTS §0.1 단계 0~7). 설치마다 쓰는 기능만 켠다. 모듈 목록과 메뉴·프로토콜·코드 소유는 화면과 서버가 같은 표를 쓴다: 화면 `admin-ui/src/shared/config/feature-modules.ts`, 서버 `bootstrap`의 `FeatureModule` enum(같은 값).

| 모듈 | 단계 | 소유 | 선행 모듈 |
|---|---|---|---|
| `GATEWAY` | 1 | HTTP/HTTPS 수신·송신, 거래·Client·정책·OAuth·거래 기록·운영(항상 켜짐) | — |
| `TCP` | 2 | TCP 수신·송신(Netty), TCP Health, TCP Polling 업무 유형 | — (Polling 실행은 `JOB` 필요) |
| `KAFKA` · `RABBITMQ` | 2 | 메시징 수신·송신 Adapter, Listener Container | — |
| `JOB` | 3 | 실행 엔진(`job_run`), 스케줄러, 영업일 캘린더, 수동·재처리·On-Demand, 선행·후행, [실행 현황 조회] | — |
| `FILE` | 4 | SFTP·로컬 디렉터리 Adapter, 파일 업무 유형, CHK | `JOB` |
| `JDBC` | 5 | JDBC Adapter·Driver, DB 업무 유형, SQL 단계·선점·결과 반영 | `JOB` |
| `EDI` | 6 | EDI 파일 형식(StAEDI), EDI 값 추출 위치 | `FILE` 업무가 쓰는 형식 |

- **설정:** 기동 설정 `jag.modules.enabled`(목록, 기본 `GATEWAY`; Quick Start 프로필은 전체). 실행 역할(`jag.node.roles`)처럼 설치 수준 값이라 운영 콘솔에서 바꾸지 않는다. 같은 환경의 모든 노드는 같은 값이어야 하며, 다르면 늦게 기동한 노드가 readiness를 닫고 인스턴스 화면에 '모듈 구성 불일치'를 표시한다.
- **조립:** 꺼진 모듈은 Bean·스레드·풀·Listener·Consumer·스케줄 tick·Logback Appender를 만들지 않는다. 조건은 `@ConditionalOnExpression("@featureModules.enabled('FILE')")` 하나로 묶고 모듈마다 다른 조건 방식을 쓰지 않는다. 켜진 모듈도 등록된 Adapter·업무가 없으면 자원 0이다(§0 S2, §8.0). CamelContext는 `TCP`·`KAFKA`·`RABBITMQ`·`FILE` 중 하나라도 켜졌을 때만 만든다(GATEWAY 단독은 Camel 자동 구성 제외, [런타임 §2.5](runtime-architecture.md#25-통합-연계-엔진--apache-camel-선택적-결합-04-u73)).
- **거절:** 꺼진 모듈의 관리 API·엑셀 행·이관 항목·스냅샷 후보는 공통 요청 가드가 `MODULE_DISABLED`로 거절한다(화면 숨김은 안내일 뿐). 프로토콜 검증기(`ADAPTER_PROTOCOL` 코드 그룹)도 같은 표로 거절한다.
- **기존 설정 보존:** 적용된 설정이 있는 모듈은 `jag setup check`가 끄기를 거절하고 대상 ID를 보여 준다. 그래도 그 상태로 기동하면 해당 모듈을 켠 채로 두고(거래를 멈추지 않는다) 경고 사건 `MODULE_IN_USE`를 남긴다. 설정을 지우거나 숨기지 않는다.
- **UI:** 로그인 세션 `Session.modules`로 메뉴(App `featureOn`)와 공통 코드 선택지(`codesForModules`)를 거른다. 화면 코드에 모듈 분기를 넣지 않는다. 검토 HTML은 `?modules=GATEWAY` 처럼 설치를 흉내 낼 수 있다.
- **시험:** 모듈 조합별 기동(GATEWAY 단독에서 Kafka·RabbitMQ·SFTP 서버·업무 DB 없이 기동, 스레드·풀 0), 꺼진 모듈 거래 거절, 노드 간 불일치 readiness, 사용 중 모듈 끄기 거절을 단계 1·7 통합 시험에 포함한다.

### 1.3 논리 책임 영역과 초기 고정 공통 계약 (04 U71)

새 최상위 패키지를 만들지 않는다. 확장 기능은 기존 19개 패키지 안의 하위 패키지로 들어간다.

| 책임 | 위치 | 단계 |
|---|---|---|
| 거래 ID 생성·`TransactionContext`·MDC 전파 | `shared.context` | 0 |
| 기능 모듈 표·조건 | `bootstrap.module` | 0 |
| 공통 송신 HTTP client(업무·Health·Callback·OAuth·알림) | `adapter.transport.http` | 1 |
| Camel 경로 생성기(설정 스냅샷 → Route Template, 교체·드레인) | `adapter.transport.camel` | 2 |
| TCP 수신·송신·Health(Camel Netty) | `adapter.transport.tcp` | 2 |
| Kafka·RabbitMQ(Camel Kafka·Spring RabbitMQ) | `adapter.transport.messaging` | 2 |
| 실행 건·임대·fence·재처리 | `asyncjob.run` | 3 |
| 스케줄 회차·영업일 캘린더 | `asyncjob.schedule`, `asyncjob.calendar` | 3 |
| On-Demand 접수 | `asyncjob.ondemand` (관리 API 아님, 업무 Connector) | 3 |
| SFTP·로컬(Camel FTP `sftp:`·Camel File, `IdempotentRepository` 구현) | `adapter.file` | 4 |
| JDBC 연결·Driver·SQL 단계 | `adapter.jdbc` | 5 |
| EDI 형식 | `policy.format.edi` | 6 |
| Adapter별 파일 로그·DEBUG 자동 복귀 | `logconfig.file` | 0(기반)·각 단계(대상 추가) |
| 알림 채널(Email·Slack·Mattermost·Webhook) | `notification.channel` | 1 |

**단계 0에서 고정하고 이후 바꾸지 않는 공통 계약:** 거래 ID 형식과 생성기(§8.3.1), 로그 한 줄 필수 필드(`TX=`·`INST=`·`EVT=`, [FL06](operational-ui-contract.md#fl06-파일명식별자시각-계약-c242)), 오류 코드 체계·`MODULE_DISABLED`, 권한 키 `메뉴 ID:행위`(행위에 `execute` 포함), 공통 요청 가드, 설정 수명주기·스냅샷 세대, 공통 코드 그룹, 실행 상태 코드(`RUN_STATE`)·재처리 범위(`RETRY_SCOPE`), Adapter 프로토콜 코드, 기능 모듈 표. 단계 3 이후 기능이 단계 0·1 계약을 바꿔야 하면 그 단계에서 고치지 않고 AGENTS §1-6 절차로 확인받는다.

## 2. 핵심 모듈별 구현 계약

![모듈 지도](../images/modules.svg)

### 2.1 gateway — 공통 거래 실행기 (D03/D04/D06~09)

**책임:** 거래 UID 발급·실행 문맥·deadline·취소·종료 조립. 인증/인가/라우팅/정책/permit/송신/기록의 권위는 각각 소유 모듈에 있다. 내부 예: `ExecutionContext`, `ExecutionPlan`, `ExchangeOutcome`, `CompletionGuard`. context에는 고정 generation 및 선택된 계획, 식별자, 남은 deadline, 승인된 trace 메타만 둔다. 외부 Header에서 추출한 업무 거래 ID는 내부 UID 및 신뢰된 인증 주체와 별개다.

**흐름:** 수신 경계에서 크기·형식·시간·프로토콜 제한을 확인한다. 승인된 라우팅/인증·인가 및 정책의 정확한 평가 순서는 01의 해당 경로를 따른다. 실제 송신 직전 필요한 통제/permit/fence/필수 기록과 송신 의도를 확인한다. 수신한 응답·실패·결과 불명을 구별하여 명시된 응답 규칙을 적용하고 거래 결과·자원 반환·클라이언트 완료를 한 책임 아래 정리한다. 모든 예외/timeout/cancel 콜백은 같은 단회 종료 경계를 사용한다. 클라이언트 응답 완료와 원격 처리의 종료 증거는 독립이다. UNKNOWN을 단순 실패로 바꿔 재송신하거나 lease를 반환하지 않는다.

**시험:** 성공/인가 거절/규칙 거절/대기 초과/연결 실패/부분 송신/응답 유실/timeout·cancel·중복 callback 경합/로그 실패/노드 종료. 원격 호출 수, UID, 종료 횟수, 자원 반환, 원본 바이트, 권위 점유 상태를 직접 대조한다. 실제 P02/D03/D07/D09/D12에서 검증한다.

**C259 가상 응답:** [VR-01~08](virtual-response-contract.md)의 인증 후 안전 분기·no fallback·TGT 미호출·보호 Header·단회 자원 반환을 gateway에 적용한다. 기존 configuration/policy/traffic/transaction 모듈을 재사용한다.

### 2.2 adapter — 프로토콜과 연결 자원 (D03)

**책임:** `source`는 수신 경계, `target`은 등록 Endpoint·선택과 전송 결과, `transport`는 연결/HTTP client/codec/TLS/streaming. 전송 경계는 승인된 endpoint·프로토콜 capability·남은 deadline·취소 신호를 소비한다. HTTP URI/Method/Header/Status는 HTTP 전용 표현으로 유지하고 프로토콜 중립 결과와 혼동하지 않는다. 등록 설정 외 주소를 요청 입력으로 임의 선택하지 않는다. 외부 OAuth·알림·시험의 전송 정책도 승인된 공통 보호 경계를 사용하되 업무 송신과 측정/재시도/점유 의미는 분리한다.

**자원:** 제한된 pool/대기/동시 송신, 연결·읽기·전체 시간 및 취소를 각각 기존 계약대로 적용한다. streaming에 무한 버퍼·무한 큐·전체 body 복제를 만들지 않는다. 인증서/노드 변경은 해당 세대의 연결 수명과 안전 종료를 추적한다. 한 요청의 retry 가능성은 HTTP 라이브러리 기본 재시도에 맡기지 않는다.

**확장:** 업무 프로토콜은 HTTP/HTTPS·TCP·Kafka·RabbitMQ 네 가지다(04 U66). 프로토콜별 처리(연결·세션, 메시지 경계, 응답·전달 완료)는 각 Adapter의 `source`/`target`/`transport`에만 두고, 공통 처리(인증·접근 통제, 거래 ID, 추출·검증·값 설정, 거래 식별·조건 라우팅, 부하분산, 미터링, Circuit Breaker, 자원 격리, 추적, 로그·개인정보 보호, 오류·결과 불명, 설정 동기화, 관측)는 공통 실행기가 한 번만 구현한다. 공통 문맥은 `IngressEnvelope`(UID·원천 신원·프로토콜 메타·바이트·deadline·세대)와 `DeliveryOutcome`(NOT_SENT/CONFIRMED/FAILED/UNKNOWN)으로 프로토콜 중립을 유지하고, HTTP Method·Status나 TCP 전문 헤더 같은 고유 표현은 해당 Adapter 메타에만 둔다. 새 프로토콜은 Adapter 구현·typed 설정 schema·capability만 추가하며 공통 실행기를 고치지 않는다. **시험:** HTTP/HTTPS 원본 바이트, 다중 헤더, backpressure, 부분 송신, timeout/취소, TLS 교체/검증, pool 고갈, 미지원 프로토콜 거절, Health OFF/TCP/HTTP 격리, TCP 추가 후 HTTP 처리량·지연 회귀 없음.

### 2.2.0 통합 Adapter와 통신 설정 단위 실행 (04 U79)

**모델:** Adapter는 상대 시스템 단위의 설정 묶음이며 프로토콜 계열 하나(HTTP·TCP·Kafka·RabbitMQ·SFTP·로컬 디렉터리·JDBC)를 가진다. 실제 자원의 단위는 Adapter 안의 **통신 설정**(channel)이다: 수신 계열(SERVER·CONSUMER·COLLECT·READ·QUERY)과 송신 계열(CLIENT·PRODUCER·SEND·WRITE·APPLY), Adapter당 최대 16개. 설정마다 불변 `channel_key`(서버 생성)와 Adapter 안에서 고유한 설정명이 있고, 송신 설정 하나 안의 대상 서버 1:N(최대 16)이 분배·장애 제외 단위다. 활성 Adapter는 유효한 설정이 1개 이상이어야 하며, 꺼진 설정·쓰지 않는 기능은 Bean·스레드·풀·리스너·소비자를 0으로 둔다(§1.2와 같은 원칙).

**엔진 경계(중복 구현 금지):** HTTP Server = Tomcat Connector + SCG Server Web MVC 라우트, HTTP Client = 공통 HTTP Client pool · TCP = Camel Netty(§2.2.2) · Kafka = Camel Kafka · RabbitMQ = Spring AMQP 기반 Camel(§2.2.1) · SFTP·로컬 = Camel SFTP/File(§8.8) · JDBC = Spring JDBC + Adapter·설정별 HikariCP(§8.4). 엔진은 통신 설정 하나를 하나의 `ChannelRuntime`(생성 → 시작 → 정상 → drain → 교체/폐기)으로 다루며, 거래 실행기는 거래 스냅샷이 가리키는 (adapter, channel_key)의 런타임만 찾는다(hot path에서 설정 조회·첫 설정 추정 없음).

**격리·교체:** 설정마다 풀·동시성 상한·Circuit·deadline을 따로 두어 한 설정의 장애가 같은 Adapter의 다른 설정으로 번지지 않는다. 설정 변경 적용은 바뀐 설정의 런타임만 새로 만들고(새 세대 준비 → 신규 거래 전환 → 이전 세대 drain → 폐기), 바뀌지 않은 설정·다른 Adapter는 재시작하지 않는다. 같은 인스턴스에서 같은 IP:Port를 쓰는 Server 설정은 저장·적용 단계에서 거절한다(바인드 충돌). Kafka 같은 group·topic 소비자는 인스턴스 간 group 일관성과 rebalance fence, RabbitMQ는 수동 ack·publisher confirm, SFTP·파일은 중복 파일 방지·임시 이름, JDBC는 선점(claim)·레코드별 결과 반영을 유지한다.

**역할은 거래에 있다(04 U81):** Adapter에는 SRC·TGT 역할이 없다. 'SRC'·'TGT'는 거래가 고른 통신 설정의 역할이며, 같은 Adapter의 서로 다른 설정을 한 거래의 SRC와 TGT로 쓸 수 있다(예: TCP Adapter의 Server 설정을 SRC, 같은 Adapter의 Client 설정을 TGT). 이전 'SRC Adapter·TGT Adapter 독립 객체·유형 전환 금지·SRC = listener / TGT = client' 계약은 폐지됐다.

**거래 연결 검증(서버 권위, `TradeLinkValidator` 하나):** 거래는 SRC (adapter, channel_key)와 TGT (adapter, channel_key)를 명시적으로 가진다. 검증 순서 = ① 두 설정이 존재하고 같은 환경·사용 중이며 참조한 Adapter revision에 속함 ② 기능↔역할 적합: SRC는 수신 계열, TGT는 송신 계열(예외: TCP Polling 처리 단계 거래의 SRC는 TCP Client) ③ SRC와 TGT가 같은 설정이 아님 ④ 자기 호출 금지: TGT 대상 주소(호스트·포트·HTTP 경로)가 같은 환경 JAG 수신 설정의 주소이고 그 설정을 이 거래가 SRC로 쓰면 거절 ⑤ 순환 금지: TGT 대상 주소 → JAG 수신 설정 → 그 설정을 SRC로 쓰는 거래 → … 를 저장·승인 시 그래프로 따라가 처음 거래로 돌아오거나 깊이 8을 넘으면 거절(`TRADE_LINK_CYCLE`). 단건 등록·수정·삭제·복사·엑셀·이관·승인·동기화(활성화 직전)가 같은 검증기를 쓴다. 사용 중인 설정의 비활성·삭제·기능 변경은 `config_reference.detail_key` 역참조로 거절한다(§2.2.0 DB 무결성).

**DB 참조 무결성(04 U81):** 새 테이블 없이 `config_reference`에 `detail_key`(= channel_key)를 둔다. 거래 저장·승인·활성화는 같은 DB 트랜잭션에서 대상 Adapter `config_object` 행을 `SELECT … FOR SHARE`로 잠그고 위 ①~③을 다시 확인한 뒤 참조 행을 쓴다. Adapter 변경(설정 삭제·비활성·기능 변경·Adapter 폐기)은 같은 행을 `FOR UPDATE`로 잠그고 활성·후보 revision의 참조가 남아 있으면 거절한다. 그래서 JSONB `channels[]` 변경과 참조 검사 사이에 다른 트랜잭션이 끼어들 수 없다. 참조 재계산은 새 revision commit과 같은 트랜잭션에서 한다.

**운영 명령(재접속·재구동, 04 U81):** 상세 [통신 설정 운영]의 명령은 '운영 명령' 반영 경로로 대상 인스턴스(하나 또는 순차 전체)에 전달된다. 명령은 프로토콜별 실제 연결 자원 표(`channelOperation`, 서버도 같은 표로 재검증)만 허용한다.

| 프로토콜 · 기능 | 명령 | 실제 자원 |
|---|---|---|
| HTTP Server | 없음 | 모든 HTTP 수신 설정이 설치 때 정한 업무 Connector(Tomcat `server.xml`)를 함께 쓴다. 통신 설정은 포트를 입력하지 않고 서버가 보고한 업무 Connector 중 하나를 고른다(값은 `host:port`, 04 U87 BE-05). 전송 방식·인증서 요청 정책(NONE/OPTIONAL/REQUIRED)은 Connector가 정하고 설정의 TLS는 이와 같아야 하며, 같은 Connector를 쓰는 설정끼리는 수신 서버 인증서·신뢰 CA가 같아야 한다(이름별 인증서 SNI는 1차 범위 밖). 요청은 거래의 SRC Endpoint(Method·URI)로 나뉜다. 관리 Connector 포트와 목록에 없는 포트는 저장·엑셀·이관·적용에서 모두 거절 |
| TCP Server | 재구동 | 설정별 Netty 리스너(자기 포트) 닫고 다시 열기, 진행 중 연결 최대 30초 마감 |
| Kafka·RabbitMQ Consumer | 재구동 | 설정별 Camel 소비 경로 정지·시작(그룹 재참여·채널 재생성), 처리 중 메시지는 커밋/ack 계약대로 마감 |
| HTTP·TCP Client, Producer, SFTP 수집·전송, JDBC 조회·반영 | 재접속 | 연결 풀·세션을 새 연결로 교체, 진행 중 거래는 기존 연결로 마감 |
| 로컬 디렉터리 읽기·쓰기 | 없음 | 네트워크 연결 자원 없음(권한·경로는 접속 테스트로 확인) |

명령 처리 계약: 요청마다 멱등 키(같은 키 재요청은 첫 결과 반환) · 대상 = (Adapter, channel_key, 인스턴스) · 실행 직전 설정 revision이 요청 때와 같은지 확인(다르면 `CHANNEL_REVISION_CHANGED`로 거절) · 같은 설정에 진행 중인 명령·설정 반영이 있으면 거절(설정별 직렬화 잠금, §2.2.3) · drain 후 교체 · 인스턴스별 결과(성공·실패·건너뜀·시각)와 부분 결과를 `operation_job`에 남기고 감사한다. '전체'는 인스턴스마다 차례로 실행하고, 다음 인스턴스로 넘어가기 전에 그 설정이 정상인 다른 인스턴스가 1대 이상인지 확인한다(없으면 중단하고 남은 인스턴스는 '건너뜀'). 설정값·세대는 바뀌지 않는다.

**접속 테스트:** 관리 평면이 저장 전 입력값으로 대상마다 DNS → TCP → TLS·인증 → (HTTP는 설정된 Health 경로) 순서로 확인한다. 입력값 검증을 먼저 통과해야 연결을 시도하고, 업무 전문·비밀 원문을 보내거나 화면·감사에 남기지 않는다. 전용 예산(동시 1건·사용자당 분당 6회·대상당 5초)·등록 목적지 검증·권한('등록·수정' 또는 '운영 조치')·감사를 적용한다(§3.4 외부 송신 규칙). 결과는 운영 `endpoint_health`·Circuit 상태를 바꾸지 않으며 실행 평면 자원과 공유하지 않는다.

**관측·상태(04 U81):** 상태 값은 공통 코드 `CHANNEL_STATE` = 정상 · 일부 장애 · 장애 · 사용 중지 · 설정 없음 · 미관측 · 적용 실패. 대상 서버(인스턴스별 `endpoint_health`) → 통신 설정 → Adapter 순으로 요약한다: 설정 없음 → '설정 없음', 모든 설정 사용 중지 → '사용 중지', 사용 중 설정이 전부 장애 → '장애', 일부만 장애 → '일부 장애', 장애는 없고 한 인스턴스라도 새 설정 적용에 실패해 이전 세대로 동작 → '적용 실패', 관측 보고가 없는 설정이 있으면 → '미관측'(정상으로 단정하지 않음), 나머지 → '정상'. 인스턴스별 값은 [인스턴스 관리]·상세 운영 표에서 따로 보인다. 요약 상태는 표시값이며 거래 허용 판정에 쓰지 않는다(허용은 설정별 Circuit·Health 런타임이 정한다). 거래 저널은 src/tgt `channel_key`·실제 대상 서버·설정 버전을 기록해 대시보드·통계의 역할 기준과 Adapter 기준을 같은 원천에서 만든다.

**자원 적용 단위(04 U81):** 연결 풀·Circuit·타임아웃·Health·동시 처리 상한 = 통신 설정(송신 설정 안의 대상 서버별 풀·장애 제외는 서버 단위), 진입 허가·호출량 = 거래·Client·통신 설정, 시스템 상한 = 인스턴스(전체 동시 처리·스레드·메모리·DB 연결 예산). 설정 상한과 시스템 상한을 둘 다 통과해야 진입하며, 한 설정이 상한·장애에 걸려도 다른 설정의 허가량은 줄지 않는다([용량 계약](adapter-capacity-contract.md)).

**통신 설정 ID (04 U80):** 설정마다 방향별 순번으로 `Adapter ID-IN01`(수신 계열)·`Adapter ID-OUT01`(송신 계열)을 한 번 배정한다. 서버가 Adapter별 방향 최대 순번을 보관하므로 지운 순번을 다시 쓰지 않고, 설정명을 바꿔도 ID는 그대로다. 런타임 키는 불변 `channel_key`이며 거래 로그·통계·저널 차원과 화면 표시·검색은 통신 설정 ID를 쓴다.

**HTTP 통신 설정 세부 값 (04 U80):** Server = 요청 본문·헤더 최대 바이트(Connector 한도, 초과 413/431), 유휴 연결 종료, HTTP/1.1 또는 HTTP/1.1 + HTTP/2(HTTPS만), 허용 IP/CIDR(빈 값 = 전체, 거래 인증·인가는 그대로 적용), 값 추출 항목 기반 요청 허용 조건(최대 8, 항목 중복 금지, 불일치는 거래 처리 전 거절). Client = 연결·읽기·전체 제한 시간(연결 ≤ 읽기 ≤ 전체), 대상 서버별 연결 풀 상한·풀 대기 시간, 분배(`TARGET_BALANCE`), 상태 확인(`HTTP_HEALTH`: 없음·TCP 연결·HTTP GET/HEAD 경로와 정상 코드, 주기 > 제한 시간, 연속 실패 횟수로 장애 제외), 송신 인증(`SEND_AUTH`: 없음·원 요청 헤더 전달(허용 목록)·API Key·Basic·OAuth Client Credentials — API Key·Basic·OAuth는 HTTPS만, 비밀은 키·인증서 자산 참조로만 보관하고 원문을 설정 document에 두지 않는다). 인증서·신뢰 CA·브로커 계정도 용도가 맞는 자산 ID만 참조한다. 관리 API는 같은 규칙으로 저장·엑셀·이관·적용 때 다시 검증한다.

**시험(개발 수용):** REQUIREMENTS D03 UA-01~UA-30, 설정 하나 장애 주입 시 다른 설정 처리량·지연 불변, 바인드 충돌, 무관 설정 무재시작, 재접속·재구동 중 진행 거래 무손실·결과 불명 계약, 다중 인스턴스 순차 명령, 명령·설정 반영 동시 요청 거절, 자기 호출·순환 거절, 설정 삭제와 거래 저장 경합.

### 2.2.3 변경 분류와 부분 반영 (04 U81)

설정 동기화가 새 스냅샷을 받으면 configuration 모듈이 이전 세대와 비교해 **변경 분류**를 만들고, 엔진은 분류에 해당하는 자원만 바꾼다. 분류는 서버가 저장 시 계산해 승인 신청·적용 화면에 '영향'으로 먼저 보인다.

| 분류 | 예 | 엔진 동작 | 거래 영향 |
|---|---|---|---|
| 표시 전용 | 이름·설명·설정명 | 메타데이터만 교체, 자원 재생성 없음 | 없음 |
| 정책 | 호출량·보호·타임아웃·응답 규칙 | 해당 설정·거래의 정책 객체만 원자 교체, 연결 유지 | 신규 거래부터 새 정책 |
| 단일 설정 | 대상 서버·풀·TCP 형식·메시징 대상 | 그 `ChannelRuntime`만 새 세대 준비 → 신규 전환 → 이전 세대 drain(최대 30초) → 폐기 | 진행 중 거래는 이전 세대로 마감 |
| 인증서·키 | 서버 인증서·신뢰 CA·클라이언트 인증서 | 그 자산을 참조하는 설정의 TLS 컨텍스트만 갱신(새 연결부터) | 기존 연결 유지, 신규 연결에 새 인증서 |
| 중단 불가피 | TCP Server 바인드 주소·포트, 프로토콜 계열 변경(새 Adapter로만 가능). HTTP Server는 업무 Connector를 함께 써서 리스너 재바인드가 없다 — 다른 Connector로 바꾸는 것은 그 설정의 수신 위치 변경일 뿐이고, Connector 자체의 추가·포트 변경은 설치 작업(`server.xml`·`jag setup check`) | 리스너 재바인드: 화면이 영향(그 설정의 신규 연결이 잠시 거절됨)·절차(인스턴스 순차 적용, L4 제외 후 적용)를 먼저 보이고 확인 후 진행 | 그 설정만 짧은 수신 중단 |

- **준비 실패 보호:** 새 세대 준비(리스너 바인드·풀 생성·TLS 로드)가 실패하면 이전 세대를 그대로 두고 그 인스턴스·설정을 '적용 실패'로 보고한다.
- **전환 묶음 = 참조 closure (04 U87 BE-04):** 한 번의 적용에서 서로 참조로 이어진 변경(인증서·키 → 그 자산을 쓰는 통신 설정 → 그 설정을 쓰는 거래 → 그 거래에 결박된 정책·Client 권한)은 **하나의 전환 묶음**이다. 묶음 안의 변경을 모두 준비한 뒤 한 번에 전환하고, 하나라도 준비에 실패하면 묶음 전체가 이전 세대를 유지한다(예: 인증서 A 적재 실패 → A를 쓰는 통신 설정과 거래도 이전 세대). 참조가 없는 독립 묶음(다른 Adapter B의 변경)은 따로 적용할 수 있다. 바뀌지 않은 설정의 연결·런타임 객체는 그대로다. 결과 응답이 오지 않은 인스턴스는 '미확인'으로 두고 실제 적용 버전을 확인한 뒤 재적용 여부를 정한다(성공·실패로 추정하지 않음).
- **적용 방식 (04 U86):** 기본은 **전체 동시 적용**(모든 대상 인스턴스가 먼저 준비·검증 → 모두 준비되면 전환, 하나라도 준비에 실패하면 어느 인스턴스도 전환하지 않음). **순차 적용**은 한 인스턴스씩 준비 → 전환 → 상태 확인 후 다음 인스턴스로 가며, 실패하면 다음 인스턴스를 멈추고 '부분 적용'으로 남긴다(실패·미확인 인스턴스 재적용 또는 롤백). 인스턴스 간 버전이 잠시 달라도 안전한 변경만 순차 적용을 허용하고, 전역 호출량 한도·Callback 통신 정책·인증 정책·Scope·Client·거래/Adapter 삭제·사용 중지처럼 버전이 섞이면 결과가 달라지는 변경은 사유와 함께 막는다. 어느 방식이든 진행 중 거래는 시작 때 잡은 버전으로 끝나고 새 거래부터 새 버전을 쓴다. 한 인스턴스만 영구히 다른 버전으로 두는 적용과 시험 적용은 없다.
- **재기동 ≠ 적용 (04 U86):** 인스턴스를 재기동하면 DB의 **현재 운영 버전**(마지막으로 적용 완료된 버전)을 적재하고, 그 버전과 일치함을 확인한 뒤에만 준비 상태가 된다. 승인만 되고 적용하지 않은 후보는 재기동으로 반영되지 않는다. 순차 적용 진행 중에 재기동한 인스턴스는 그 인스턴스에 배정된 버전을 적재한다.
- **충돌 방지:** 같은 (인스턴스, 설정)에 대한 설정 반영과 운영 명령은 설정별 직렬화 잠금 하나로 순서를 정한다. 진행 중인 쪽이 끝나기 전 다른 요청은 거절(운영 명령)하거나 대기(설정 반영, 상한 60초 후 '적용 실패')한다.
- **무관 자원 불변:** 바뀌지 않은 설정·다른 Adapter·다른 거래의 런타임 객체는 같은 인스턴스를 그대로 유지한다(시험에서 객체 동일성·연결 수로 확인).

### 2.2.1 메시징 Adapter 실행 계약 (C255~256)

01 SCP-006 MSG-01~11을 단일 기능 원천으로 사용한다. 공통 실행기의 `IngressEnvelope`(권장명: UID, source identity, protocol metadata, bytes/stream, deadline, generation)와 `DeliveryOutcome`(NOT_SENT/CONFIRMED/FAILED/UNKNOWN, evidence, source completion state)을 사용하고 HTTP status를 broker 결과로 재사용하지 않는다. 프로토콜별 client는 adapter의 source/target/transport 내부에 둔다. 사용/적용된 유형만 lazy initialize하고 node/adapter 별 bounded lifecycle을 유지한다. 별도 내부 broker는 금지한다.

**승인된 업무 중계 범위 및 컴파일 경계 (SCP-006/MSG-01, 04 U66):** M01의 물리 코드 `HTTP`, `HTTPS`, `TCP`, `KAFKA`, `RABBITMQ`만 허용한다. HTTP/HTTPS는 하나의 업무 계열이나 실제 저장·TLS 정책은 구분한다. `HTTPS`를 검토 모델의 HTTP 계열로 투영하는 것은 전송 보안 완화가 아니다. 수신·송신 유형은 각각 독립 선택하며 아래 16개 조합을 모두 지원한다. 조합별 파이프라인을 만들지 않고 공통 실행기에서 SRC 완료 방식 × TGT 완료 방식으로 조립한다.

| SRC → TGT | 처리 방식 | 요청·응답 연결 | 거래 완료 판정 | Timeout·오류 | 전달 확인·재시도·중복 | 결과 불명 | 순서 |
|---|---|---|---|---|---|---|---|
| HTTP → HTTP | 동기 기본 · 비동기(202 접수) 선택 | 같은 HTTP 교환 / 비동기는 Callback | TGT HTTP 응답(승인 성공 기준) | 연결·읽기·전체 시간, 504/502 | 확정 미송신만 재시도, 멱등 키 정책 | 송신 후 응답 없음 → UNKNOWN, 자동 재송신 금지 | 요청 단위, 보장 없음 |
| HTTP → TCP | 동기 기본 · 비동기 선택 | HTTP 요청 본문 → 요청 전문, 응답 전문 → HTTP 응답 본문 | 응답 전문 수신(응답 코드 해석은 응답 코드 관리) | 응답 대기 제한 초과 → 504 | 미송신만 재시도 | 송신 후 응답 없음·연결 단절 → UNKNOWN | 연결당 1건 순서 |
| HTTP → Kafka | 동기(broker 수용 확인 응답) · 비동기 | 수용 확인 후 HTTP 응답 | broker record 확인(업무 처리 완료 아님) | delivery timeout → 504 | idempotent producer | 확인 불명 → UNKNOWN | partition key 범위 |
| HTTP → RabbitMQ | 동기(confirm 응답) · 비동기 | confirm 후 HTTP 응답 | publisher confirm + mandatory return 없음 | confirm 대기 초과 → 504 | message_id | confirm 불명 → UNKNOWN | 보장 없음 |
| TCP → HTTP | 동기만(같은 연결로 응답) | 요청 전문 본문 → HTTP POST 본문, HTTP 응답 본문 → 응답 전문 | TGT HTTP 응답 | 초과 시 오류 응답 전문(응답 코드 관리 매핑) | 미송신만 재시도 | UNKNOWN 기록 + 오류 응답 전문 | 연결당 1건 순서 |
| TCP → TCP | 동기만 | 요청 전문 → 요청 전문, 응답 전문 → 응답 전문 | TGT 응답 전문 수신 | 초과 시 오류 응답 전문 | 미송신만 재시도 | UNKNOWN + 오류 응답 전문 | 연결당 1건 순서 |
| TCP → Kafka | 동기(접수 확인 전문) | broker 확인 후 SRC의 접수 확인 응답 전문 반환 | broker record 확인 | 초과 시 오류 응답 전문 | idempotent producer | UNKNOWN + 오류 응답 전문 | partition key 범위 |
| TCP → RabbitMQ | 동기(접수 확인 전문) | confirm 후 접수 확인 응답 전문 | publisher confirm | 초과 시 오류 응답 전문 | message_id | UNKNOWN + 오류 응답 전문 | 보장 없음 |
| Kafka → HTTP | 메시지 단위(원천 완료형) | 소비 → HTTP 호출, 응답은 기록 | 승인 성공 기준 후 offset commit | 실패 정책(재시도 상한 → DLT) | 연속 확정 offset만 commit | UNKNOWN은 commit 보류·격리 | partition 순서(직렬 정책 시) |
| Kafka → TCP | 메시지 단위 | 소비 → 요청 전문, 응답 전문은 기록 | 응답 전문 수신 후 commit | 실패 정책 → DLT | 확정 offset만 commit | UNKNOWN 격리, 자동 재송신 금지 | partition 순서 |
| Kafka → Kafka | 메시지 단위 | 소비 → 발행 | 대상 record 확인 후 commit | 실패 정책 → DLT | idempotent producer + offset | UNKNOWN 격리 | partition 순서 |
| Kafka → RabbitMQ | 메시지 단위 | 소비 → 발행 | confirm 후 commit | 실패 정책 → DLT | message_id | UNKNOWN 격리 | partition 순서 |
| RabbitMQ → HTTP | 메시지 단위 | 소비 → HTTP 호출 | 승인 성공 기준 후 ACK | 실패 정책(재시도 상한 → DLQ) | 같은 channel epoch ACK | UNKNOWN은 ACK 보류·격리 | 직렬 정책 시 큐 순서 |
| RabbitMQ → TCP | 메시지 단위 | 소비 → 요청 전문 | 응답 전문 수신 후 ACK | 실패 정책 → DLQ | 같은 epoch ACK | UNKNOWN 격리 | 직렬 정책 시 큐 순서 |
| RabbitMQ → Kafka | 메시지 단위 | 소비 → 발행 | record 확인 후 ACK | 실패 정책 → DLQ | idempotent producer | UNKNOWN 격리 | 직렬 정책 시 큐 순서 |
| RabbitMQ → RabbitMQ | 메시지 단위 | 소비 → 발행 | confirm 후 ACK | 실패 정책 → DLQ | message_id | UNKNOWN 격리 | 직렬 정책 시 큐 순서 |

- **지원하지 않는 처리 방식과 대체:** TCP·Kafka·RabbitMQ 원천의 HTTP식 비동기(202 접수)는 없다. TCP 원천은 상대가 같은 연결에서 응답을 기다리므로 동기만 지원하고, 업무를 늦게 처리해야 하면 TCP → Kafka/RabbitMQ로 접수 확인 전문을 돌려주는 조합을 쓴다. 메시징 원천은 원천 완료(ACK/commit) 계약이 비동기 역할을 대신한다. 파일 업로드·다운로드는 HTTP ↔ HTTP 동기만이다.
- **원본 보존과 값 설정:** 모든 조합에서 본문은 원본 바이트를 그대로 전달한다. 추출·검증은 원본을 바꾸지 않고, 명시한 값 설정 정책만 새 표현을 만든다. 프로토콜이 바뀌는 조합에서도 본문 변환(전문 매핑)은 하지 않는다.
- **전역 exactly-once는 보장하지 않는다.** TCP·HTTP 송신 성공은 대상 업무 완료가 아니고, broker 확인도 broker 수용일 뿐이다.

동일 broker/cluster 내 또는 다른 broker/cluster 간의 승인된 Topic/Queue/Exchange를 지원한다. 원천과 대상의 cluster·vhost·destination·계정/보안 정책·revision은 각각 별도 typed 참조로 보존한다. 동일 주소 문자열 또는 동일 목적지 이름을 이유로 소유권을 병합하지 않는다. 관리 API, 단건, Excel, 이관, 승인 및 적용 compiler 모두 미등록·미확인·미지원 업무 유형과 기존 유형의 변경을 거절한다. 미확인 값을 HTTP 또는 RabbitMQ로 치환하거나 정상 readiness로 발표하지 않는다. TCP 업무 중계는 [§2.2.2](#222-tcp-adapter-실행-계약-04-u66)를 따른다. IBM MQ, ActiveMQ Artemis(업무 연계 대상으로서) 및 기타 메시징 제품, UDP, 금융기관별 전용 프로토콜의 기술·설계·개발은 제외한다. RabbitMQ는 AMQP 0-9-1 계약만 적용한다.

공식 외부 client는 해당 노드의 활성·사용 중인 승인 업무 경로에 대해서만 준비하고, 비활성 또는 미사용 유형의 consumer/producer/socket/thread/queue/재접속 작업은 0으로 한다. broker 미설치·미등록 환경에서도 기존 HTTP/관리 업무는 정상 기동해야 한다. 외부 broker는 업무 연계 대상일 뿐이며 내부 영속 비동기·재처리 DB 큐를 대체하지 않는다. D01/P01의 의존성·무 broker 기동, D03/P02의 16조합/동일·다른 cluster/실패/순서/자원 보호, D12의 전체 HTTP 회귀·미지원 직접 호출 및 다중 노드·유실/중복 시험을 실물 필수 인수로 유지한다. 기존 96 ID와 MSG-01~11 하위 수용 조건은 그대로 보존한다. C259 가상 응답과 C260 수신 mTLS, C261 자원 보호는 기존 각 계약의 적용 범위를 따른다. 새 업무 유형으로 우회하지 않는다.

| 단계 | Kafka | RabbitMQ | 공통 책임 |
|---|---|---|---|
| 수신 | poll 단일 소유 스레드, read_committed, enable.auto.commit=false; partition별 bounded work, rebalance fence | manual ACK, bounded prefetch, channel 소유 delivery tag/epoch; consumer cancel | 활성 snapshot, 입력/인가 및 stable identity/digest 검증, 허가 획득 전 무한 대기 금지 |
| 송신 | 재사용 producer, acks=all/idempotence, record metadata; delivery timeout | 전용 publish channel, mandatory return + confirm 상관; persistent message, 등록 durable topology 확인 | 실제 송신 시도별 기존 admission/의도 기록; 대상별 명확한 완료 계약; 확인은 broker 수용이지 업무 완료 아님 |
| 완료 | 연속 확정 offset까지만 owner에서 commit; revoke 이후 구 epoch commit 금지 | 같은 channel epoch의 정확한 delivery ACK; 미확정은 조기 ACK 금지 | 대상 성공과 필수 복구 증거 확정 이후 source 완료; commit/ACK 실패 시 원천 재전달만 처리, 성공한 송신 반복 금지 |
| 포화/중지 | partition pause, heartbeat/poll 유지; drain 후 commit/close | prefetch 한도, cancel/drain/close; 미확정 delivery를 안전 재전달 | DB 권위 단절 시 해당 강제 기능 차단, UNKNOWN과 lease 보존; HTTP/관리/로그 자원과 분리 |
| 재처리 | cluster identity/topic/partition/offset + source scope | stable message_id + 승인 namespace; delivery tag를 멱등 키로 금지 | digest 충돌 격리, 확정 미송신 또는 명시 멱등 범위만 재시도; DLQ/DLT 확인 후 원천 완료, 미확정 자동 재송신 금지 |

권장 구현: Kafka consumer별 owner loop + bounded executor + partition별 완료 watermark; RabbitMQ 연결 재사용 및 thread/channel ownership 분리, producer confirm correlation map 상한과 timeout. 연결 자동 복구가 확인되지 않은 송신 재실행이나 이전 epoch ACK로 이어지지 않도록 generation fence를 둔다. 16개 조합은 공통 실행기에서 조립하고 조합별 별도 파이프라인을 만들지 않는다. HTTP→broker sync는 확인된 수용 응답만, async는 기존 영속 접수 후 202; broker→HTTP는 승인 성공 기준에 따라 처리; broker→broker는 대상 확인과 필수 복구 기록 이후 원천 완료. 전역 exactly-once 보장 금지. payload는 명시적 정책 변경 외 보존한다. 원천/대상 identity/group 변경 및 rolling apply는 영향 분석과 미종결 정리 후 수행한다. 정상 설정 조회 Q0 SQL 0, durable 멱등/송신 의도/strict admission/안전 기록의 권위 비용은 숨기지 않는다. P02/P05/P09에서 SQL·commit·경합/메모리·lag·depth·HTTP 회귀 및 crash windows를 실제 측정한다. M01~08은 DB–UI 연결의 단일 원천. TCP는 §2.2.2를 따른다.

#### 공통 실행 계획·전송 확인·원천 완료의 정확한 경계 (MSG-02/03/04/06/08)

설정 적용에서 `environment + active release + 거래 revision + typed SRC/TGT/policy revision 및 digest`를 해석한 불변 실행 계획을 준비한다. 거래 시작 시 계획을 한 번 붙이고 각 전송 직전 현재 권위·안전 fence·deadline을 다시 확인한다. 계획 준비 실패·비활성·참조 미확인에는 새 연결/실행을 허용하지 않는다. HTTP 및 메시징은 동일한 UID·인가·정책·실행 허가·송신 의도/확정 증거·필수 기록/정리 흐름을 사용하며, Adapter의 책임은 프로토콜별 실제 수신/송신/원천 완료와 transport 자원 소유에 한정한다. 원천의 stable identity는 거래 UID와 구분한다. 입력 payload는 기존 참조 수명과 byte 예산을 적용하며 추출/검증은 원본을 바꾸지 않는다. 명시 승인 값 설정만 새 표현을 만들고, 각 소비자가 참조를 해제한 시점에 해당 메모리를 반환한다. 거래별 설정 조회와 별도 메시징 파이프라인·무한 buffer를 만들지 않는다.

| 조건 | 확정된 단계 A 처리 계약 |
|---|---|
| Kafka 연속 완료 | **실제로 전달받은 partition별 record의 순서**를 기준으로 첫 미완료 record 앞까지만 commit 후보를 진행한다. 숫자 offset의 빈 구간은 read_committed의 aborted/control record 또는 compaction 등으로 생길 수 있다. 숫자 `offset+1`의 모든 값이 수신됐다고 가정하거나 빈 offset에 가상 완료를 생성하지 않는다. poll에서 전달된 record와 client nextOffsets/position 근거를 같은 소유 epoch에서 관리하며, 모두 안전 완료된 poll 범위는 그 next offset, 미완료 record가 있으면 최초 미완료의 offset까지(그 record 자체는 완료하지 않음). 미관측 공백·다른 assignment·불명 position은 추측해 넘지 않는다. |
| Kafka 후속 결과/commit | 선행 미확정 record가 있으면 후속 성공을 근거로 넘어가지 않는다. 최신 소유자가 보유한 실제 처리 범위·필수 기록을 검증한다. partition revoke/owner 변경 이후 구 epoch의 commit 및 stale callback으로 신규 안전 watermark 변경 금지. commit 응답 유실은 source UNKNOWN이며 target 재전송 근거가 아니다. |
| Kafka 대상 수용 | 현재 producer 소유와 attempt에 정확히 결박된 metadata·승인 topic/partition/offset 확인 및 필수 결과 기록 이후 CONFIRMED. timeout/연결 종료/응답 유실은 UNKNOWN; 명백한 미송신·미수용 증거만 NOT_SENT/FAILED로 구분. |
| Rabbit 대상 수용 | 동일 publish channel epoch의 publish sequence와 반환 상관 ID를 attempt에 연결하고 mandatory return을 confirm보다 먼저 반영한다. basic.return 이후 basic.ack가 오더라도 원래 목적지 미라우팅을 성공으로 바꾸지 않는다. return/confirm의 상관 또는 관측 순서 보장 실패, 불명 timeout/connection close는 UNKNOWN. broker nack만으로 원격 종료 또는 안전한 재송신을 확정하지 않는다. multiple confirm은 해당 epoch의 outstanding sequence 범위에만 확장한다. |
| Rabbit 원천 완료 | 현재 delivery tag/channel epoch, stable identity/digest, 최신 권위 및 필수 결과 기록을 대조한다. 기본 ACK는 정확한 한 delivery(`multiple=false`)만; 이전 channel tag는 재사용 금지. ACK 거래 호출 성공만으로 broker가 수신했다고 확정하지 않는다. 재전달 시 동일 identity/digest와 대상 결과를 확인하고 현재 delivery에서 원천 완료만 수행한다. |
| 실패 격리 | 대상 실패 확정·승인된 격리 정책·격리 발행의 정확한 confirm/metadata 및 필수 내구 기록이 있을 때만 원천 완료 후보가 된다. RETURNED/UNKNOWN인 격리 전송은 미완료 유지. 대상 송신 확정/격리 확정과 원격 실행 종료·strict 점유 반환은 별도 증거다. |
| 자원 및 기록 | poll/confirm correlation/완료 gap/ACK 제어의 상한은 기존 CAP/F/OP·C261에 귀속한다. 지연 결과는 해당 attempt 증거로 보존할 수 있으나 현재 권위 없이 상태·점유·원천 완료를 변경하지 않는다. 선택 로그 OFF라도 필수 권위 기록을 생략하지 않는다. |

공식 기술 근거: [KafkaConsumer next offset 및 offset gap](https://kafka.apache.org/43/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html), [RabbitMQ consumer ACK와 publisher confirm](https://www.rabbitmq.com/docs/confirms). 정확한 라이브러리 버전 lock과 실제 순서 보장/네트워크 장애는 기존 P01/P02/P11/D12의 실물 인수이며 여기서는 정책 설계만 정의한다. 다음 완료/장애 결정표와 M03~05/M09를 함께 적용한다.

#### 완료 경계 및 장애 복구 결정 (D03/D07~10)

| 대상 결과 | 원천 결과 | 공통 엔진 결정 |
|---|---|---|
| NOT_SENT | 아직 미완료 | 증거와 소유 epoch 확인; 재시도/재처리 정책 내에서만 새 attempt. 동일 원천의 재전달과 운영자 재처리가 경쟁하면 권위 선점으로 한 쪽만 실행. |
| CONFIRMED | 완료 미확인 | 필수 결과 기록 복구 또는 재전달 시 기존 멱등 결과 조회 후 원천 완료만 수행. 대상 재송신 금지. Kafka는 현재 소유 partition의 연속 완료 위치, Rabbit은 현재 channel에서 재수신한 delivery에만 적용. |
| FAILED | 확정 실패 | 승인된 유한 retry/격리 기준에 따라 처리; 대상이 명시적으로 수락하지 않은 경우와 업무 실패를 구분. DLQ/DLT 발행 확인 전 원천 완료 금지. |
| UNKNOWN | 미완료 또는 완료 불명 | 결과 확인/격리 및 보호 점유 유지. timeout, 프로세스 종료, 재연결, lease 만료 자체로 송신 실패나 원격 종료를 확정하지 않는다. |

권장 구현: `DeliveryOutcome`와 source completion의 별도 상태를 M03~05에서 조회·갱신하고, M09로 운영 UI 및 기존 작업 엔진을 연결한다. 원거래 UID와 새 업무 lineage를 보존한다. transaction_trace의 원천 완료 상태와 transaction_attempt의 송신별 필수 증거는 필요한 권위 갱신을 동일 트랜잭션에서 수행하며 OFF에서도 보존한다. transaction_step은 선택 진단이고 복구·재처리·원천 완료의 권위가 아니다. 접수 직후 장애, intent commit 직전/직후, 송신 후 confirm 전, confirm 후 필수 기록 전, 기록 후 원천 완료 전, 원천 완료 응답 유실을 P02/P11 장애 시점으로 각각 주입한다. broker auto-recovery는 transport만 복구하고 업무를 자동 중복 송신하지 않는다. Kafka 멀티 토픽/partition별 순서와 Rabbit 다중 consumer 순서는 동일 의미가 아니며 전체 순서를 약속하지 않는다.

#### 송신/원천 완료 장애 경계 — 기존 MSG-06~10 및 HA/MTR/ASY (R121-13, R123-01/04/05/06/07/08/22)

아래 결정표는 DB에 기록한 의도와 실제 외부 I/O 사이를 원자적으로 묶을 수 없다는 전제를 적용한다. `CONFIRMED`는 승인된 HTTP 성공 응답 또는 broker 수용의 검증된 증거이지 원격 업무 완료를 자동 보장하지 않는다. Q1 권한/회수 fence, Q2 strict admission, Q3 필수 복구 기록의 승인 계약을 우회하지 않는다. 동일한 경계는 HTTP→HTTP/브로커, 브로커→HTTP/브로커 및 async worker/Callback의 실제 송신 시도에 공통 적용한다.

| 장애 시점 | 재기동 후 권위 상태/다음 허용 행위 | 금지 및 운영 표시 |
|---|---|---|
| A 송신 의도 commit 전, 소유 fence가 실제 미송신을 증명 | NOT_SENT; 원천 미완료, 동일 업무 identity 권위 재선점 후 유한 재시도 가능. 보유한 로컬 자원 반환, strict 점유는 권위 반환 확인 | commit 결과가 불명하면 미송신으로 가정 금지. |
| A commit 응답 유실, 외부 송신 전 | 기존 request/attempt 키로 DB 결과 조회. 송신을 아직 호출하지 않았다는 소유 증거와 기존 intent/fence를 재검증; 미송신 확정 또는 보류 | 새 intent/permit 중복 생성·송신 금지. DB 단절이면 신규 실행 차단. |
| A commit 후 프로세스 장애, 송신 호출 여부 미확인 | UNKNOWN; 원격 확인/승인된 멱등 증거가 없으면 실행 금지. 원천 미완료; 동일 UID 및 권위 점유 유지 | intent 존재만으로 원격 송신 성공·실패 판정 금지. |
| 전송 시작 후 응답/confirm 전, client disconnect·timeout·broker/DB 장애 | UNKNOWN 기본; 전송하지 않았다는 증거/명확한 미수용 응답이 있을 때만 NOT_SENT/FAILED. 원격 처리 종료의 별도 증거 전 strict 점유 유지 | transport close, TTL, rebalance, publisher nack 단독을 원격 업무 종료의 보편 증거로 사용 금지. |
| 대상 confirm/응답 수신 후 B 필수 결과 commit 전 | 현재 프로세스의 검증된 증거를 보존하여 B만 복구; 증거 잃었으면 UNKNOWN/권위 재조회. 원천 완료 금지 | B 실패를 대상 실패로 바꾸거나 대상 재송신 금지. |
| B commit 응답 유실 | 기존 attempt/digest로 B 결과 확인. B가 확인되면 대상 재송신 없이 다음 원천 완료 경계만 실행 | DB 불명 상태에서 신규 ACK/offset commit 금지. |
| B 확정 후 원천 ACK/offset 호출 전 | CONFIRMED + SOURCE_PENDING. 현 소유 epoch 및 연속 Kafka watermark/Rabbit 현 delivery 검증 뒤 원천 완료만 | HTTP에는 broker 원천 완료 단계 없음. 완료된 대상 재송신 금지. |
| 원천 ACK/commit 전송 후 응답 유실·노드 장애 | SOURCE_UNKNOWN. Kafka 현재 assignment/committed offset을 조회하되 자신의 연속 안전 범위와 대조; Rabbit ACK에는 별도 성공 응답이 없으므로 재전달 시 stable identity/digest로 완료된 대상인지 확인하고 현재 channel에서만 ACK. 필요시 SOURCE_UNOBSERVABLE 표시 | 이전 delivery tag, 이전 epoch offset commit, 재전달이 없다는 이유만의 원격 성공 확정 금지. |
| 원천 완료의 확인 뒤 C 기록 응답 유실 | 동일 attempt 결과 재조회·C 기록만 복구. 이미 완료된 원천/대상에 새 부작용을 발생시키지 않는다. | 완료 이력/멱등키 임의 삭제 금지. |

위 SOURCE_PENDING/SOURCE_UNKNOWN/SOURCE_UNOBSERVABLE은 원천 완료 단계의 논리적 표시명이다. 물리 enum이나 테이블을 새로 확정하지 않고 기존 M03~05/M09 상태와 매핑하며 정확 schema는 해당 소유 계약에서 검수한다. 각 상태의 복구는 M03~05/M09의 기존 권위 원천, 동일 멱등 request key, 현재 revision/epoch 및 현행 권한을 사용한다. UNKNOWN·SOURCE_UNKNOWN은 일반 업무 실패와 별도로 기존 거래/Adapter 운영 현황에 표출하고 미확정 건수·점유·나이를 집계한다. 운영자는 원거래 증거 확인→권한 및 현재 소유 확인→원천 완료 또는 승인된 적격 재처리만 수행한다. 미확정 장기 점유는 알림과 해당 경로 차단으로 보호하며 다른 서비스 전체를 일괄 중지하지 않는다. DB failover/restore 시 이전 writer 격리 및 새 epoch 확정 전 신규 권위 실행 금지. 모든 crash window는 실제 P02/P05/P11 및 D12 장애 주입 인수에 남긴다.

**멱등 식별·보존:** Kafka identity는 승인된 환경/원천 namespace + 실제 cluster/topic identity + partition/offset. 이름 재사용·topic 재생성·cluster 교체를 동일 namespace로 자동 합치지 않는다. 안정 topic identity를 확인할 수 없을 때 기존 identity 연속성을 운영 확인할 때까지 재활성화 보류. Rabbit은 환경/승인 broker namespace/vhost/queue + 업무 발행자가 안정적으로 부여한 메시지 식별자; delivery tag/redelivery flag/본문 해시 단독은 업무 ID가 아니다. ID가 없거나 신뢰할 수 없으면 엄격 멱등 경로를 실행하지 않고 승인된 실패/격리 경계로 처리; 비엄격 기존 승인 경로에서도 중복 방지를 보장한다고 표시하지 않으며 안전 기준을 완화하는 별도 재전송 정책을 임의 활성화하지 않는다. 동일 ID·상이 digest는 충돌 격리. 보존 만료 후 재전달은 신규 업무로 무조건 판단하지 않고 승인 보존·재처리 정책과 원천 증거를 확인한다. 실제 dedup 보존 기간은 broker replay/retention, 최대 장애·복구 기간 및 승인된 보존을 대조한다. 진행·UNKNOWN·legal hold에는 TTL 삭제를 적용하지 않는다.

**소유권과 세대:** 활성 원천 충돌 키는 Kafka(환경, 승인 cluster identity, group, topic 교집합), Rabbit(환경, 승인 broker identity, vhost, queue). 같은 Adapter의 승인된 다중 노드 경쟁 소비는 정상; 서로 다른 업무 설정의 중복 원천은 후보 단계에서 영향 및 충돌을 표시하고, 기존 승인 공유 규칙으로 유일한 업무 route 결정이 증명되지 않으면 활성화 거절. 교차 환경의 동일 물리 원천 역시 별개 환경이라는 이유만으로 자동 허용하지 않는다. rolling에서 새 세대 준비 실패는 기존 세대 유지, 활성 교체 후에는 이전 소유자의 신규 송신·commit/ACK를 fence한다. 이미 발생한 UNKNOWN은 이전 epoch 이력에서 보존한다. offset 재설정·queue 교체·group 변경은 후보 변경, 영향 검증, 안전 drain 및 승인된 운영 절차로만 처리한다.

**메모리/클라이언트 예산:** 노드 내 HTTP 및 broker 공통 물리 자원 한도와 Adapter별 개별 예산을 동시에 준수한다. 메시징 예약 바이트 = fetch/cache + 해제된 payload + executor 대기/in-flight + 완료 gap metadata + producer buffer + confirm map + TLS/direct/native 여유. 공유된 payload는 참조 수명에 따라 한 번만 계상하고 실제 복제 버퍼는 별도 계상. Kafka `max.poll.records`는 fetch 메모리 제한이 아니며 fetch byte 제한도 첫 oversized batch에 대한 절대 상한이 아니다. 승인된 broker 최대 record/batch·압축 해제 상한 및 사용 가능한 heap/direct 예산을 함께 확인하고 안전하게 제한할 수 없는 원천은 readiness 차단. partition별 미확정 선행 offset 때문에 후속 완료가 쌓이면 gap 건수·바이트·시간 상한에서 pause; owner poll/heartbeat는 지속하고 새 송신을 막는다. Rabbit 노드별 최대 unacked 후보는 `Σ(consumer × prefetch)`; 서버군 합과 메시지 최대 바이트·channel/connection·대기 confirm까지 합산. cancel만으로 미ACK가 종료됐다고 계산하지 않는다. producer buffer/confirm 수·시간 상한, client 내부 재접속 backoff와 node별 동시 연결 한도를 적용한다. 구체 수치·외부 정책은 승인된 예산/P02/P05/P09로 확정하고 자원 포화 시 해당 Adapter를 먼저 제한한다. HTTP/관리/Health/필수 기록 예약 자원을 침범하지 않는다.

**신뢰 경계:** broker 접속 인증은 전송 주체일 뿐 메시지의 업무 주체가 아니다. 거래별 등록된 업무 인가 정책이 승인한 고정 source identity 또는 검증된 issuer/namespace/서명·claim의 업무 주체를 사용한다. 평문 Header/Property/Key는 route/정책 입력일 수 있으나 권한 부여 증거가 아니다. 위조/교차 환경/불명 주체 및 보호 항목을 통한 우회는 거절. Kafka bootstrap 이후 advertised listener 및 DNS 재해석, Rabbit 자동 복구 목적지는 동일 승인 대상/주소 정책·TLS 호스트 검증·자산·환경 제한을 재검사한다. 새 endpoint/신뢰 변경 자동 허용 금지. 업무 재처리 시에도 현재 권한과 목적지 정책을 검사한다.

**외부 보존 경계:** Kafka acks=all/replication/min ISR/retention, Rabbit durable queue/persistent message/confirm/mandatory 및 TTL/overflow/DLQ는 외부 broker 설정에 의존한다. 읽기 가능한 정책만 사전 검사·관측하고 미관측은 정상으로 가정하지 않는다. 승인된 안전 보장이 확인되지 않는 경우 해당 경로의 readiness 또는 보장 상태를 계약대로 제한하고 원인을 표시한다. 영구 보존이나 무조건 유실 0을 약속하지 않는다. poison 메시지는 유한 재시도 후 기존 승인 격리 경로만 사용; 격리 송신 불명 시 원천 완료를 하지 않고 해당 partition/queue 제어와 운영 확인으로 전환한다. 별도 내부 broker나 신규 보장 완화 정책을 도입하지 않는다.

기술 확인 출처: [Kafka consumer 공식 설정](https://kafka.apache.org/43/configuration/consumer-configs/), [RabbitMQ ACK/confirm](https://www.rabbitmq.com/docs/confirms), [RabbitMQ reliability](https://www.rabbitmq.com/docs/reliability), [RabbitMQ queues](https://www.rabbitmq.com/docs/3.13/queues). 버전 채택은 별도 P01/P02이며 이 문서의 외부 기술 근거가 제품 실물 검수는 아니다.

### 2.2.2 TCP Adapter 실행 계약 (04 U66)

TCP 업무 중계는 1차 정식 범위다. 별도 업무 엔진·파이프라인을 만들지 않고 §2.2의 `source`/`target`/`transport` 경계에 TCP 구현만 추가한다. 인증·거래 ID·추출·검증·값 설정·거래 식별·부하분산·미터링·Circuit Breaker·자원 격리·추적·로그 보호·결과 불명·설정 동기화·관측은 공통 실행기(§2.1)와 기존 모듈이 맡는다. 아래는 TCP에만 있는 책임이다.

**기술 선정(U66·U73, [런타임 아키텍처 §3.6](runtime-architecture.md#36-tcp-업무-중계--camel-nettynetty-42-nio-04-u66u73)):** Camel Netty Component(하부 Netty 4.2 NIO)를 쓴다. 리스너 생성·중지·재연결·송신 풀·같은 연결 다중 응답 매핑은 Camel(`correlationManager`)이 맡는다. 전문 경계는 Netty 표준 디코더(`LengthFieldBasedFrameDecoder`·`DelimiterBasedFrameDecoder`·`FixedLengthFrameDecoder`), TLS는 `SslHandler`(JDK SSLEngine), 유휴는 `IdleStateHandler`, 송신 풀은 `FixedChannelPool`, 쓰기 역압은 `WriteBufferWaterMark`를 그대로 쓴다. 자체 소켓 프레임워크·자체 TLS를 만들지 않는다. 이벤트 루프는 TCP 전용 그룹(기본 스레드 = min(CPU, 4))이며 Tomcat·HttpClient 풀과 공유하지 않는다. 이벤트 루프에서는 전문 경계 판별까지만 하고, 완성된 프레임은 기존 admission을 통과한 뒤 공통 실행기의 가상 스레드로 넘긴다. 이벤트 루프에서 DB·원격 호출·blocking 작업을 하지 않는다.

| 항목 | 수신(SRC) | 송신(TGT) |
|---|---|---|
| 연결 | Bind 주소:포트 1개, 동시 연결 상한(Adapter별), accept backlog 상한. 허용 IP/CIDR 밖 연결은 TLS·전문 읽기 전에 끊는다 | 대상 서버 1~16개, 거래마다 새 연결(SHORT) 또는 유지 연결 풀(POOLED, 대상 서버별 상한). 풀 획득 대기는 남은 deadline 안에서만 |
| 전문 경계 | 길이 헤더(위치 0~64B·크기 이진 1/2/4B 또는 숫자 문자 2~10B·바이트 순서·포함 범위 본문/전체) · 종료 구분자(1~4B) · 고정 길이. 길이는 모두 바이트 | 같음(대상 응답 전문에 적용) |
| 전문 형식 | 바이너리 · 텍스트 · JSON · XML · 고정길이 업무 데이터. 바이너리 외에는 문자셋 필수(추출·마스킹 해석에만 쓰고 본문을 변환하지 않음) | 같음 |
| 거래 식별 | 전문 코드 위치(바이트 오프셋·길이)의 값 = 거래의 전문 코드. 같은 SRC에서 코드 하나 = 거래 하나. 미등록 코드는 TGT 미호출 거절 | 해당 없음 |
| 오류 응답 | 미등록 코드·인가·값 검증 실패 시 SRC의 오류 응답 전문(`{CODE}` 한 곳에 오류 코드, 4,096자 이하, 바이너리 제외)을 전문 경계 규칙대로 감싸 같은 연결로 돌려주고 연결을 유지한다. 미정의면 연결을 닫는다([§2.6.1](#261-명령코드별-값-검증--4개-프로토콜-공통-04-u67)) | 해당 없음 |
| 응답 매핑 | 같은 연결에서 요청 1건 처리 후 다음 프레임을 읽는다(연결당 진행 1건). 응답은 같은 연결로 돌려준다 | 기본 연결당 진행 1건(SEQUENTIAL). 거래 ID 매핑(TRANSACTION_ID)은 [값 추출 관리]의 거래 ID 항목이 확정된 경우에만, 연결당 2~64건 |
| 유지·재연결 | 유휴 종료, TCP Keepalive(연결 생존 확인일 뿐 업무 정상 아님) | Keepalive, 재연결 최소~최대 간격(지수 증가 + 무작위 분산), 대상 서버별 재연결 동시 1개 |
| 보안 | TLS·mTLS(서버 인증서·호출자 신뢰 CA, [C260](#수신송신-tls-및-client-신원-통합-계약-c260) 재사용), 허용 CIDR, 전문 기반 접근 조건은 기존 값 검증 정책 | TLS(대상 신뢰 CA·호스트명 검증)·mTLS(송신 Client 인증서) |
| 상태 확인 | 해당 없음(수신 상태는 연결·거절 지표) | 실거래 결과 기반(기본) · TCP 연결 확인 · 합의된 Heartbeat 전문(상대 시스템과 합의한 요청·응답이 있을 때만). 업무 전문으로 Health를 하지 않는다 |

**경계 판별과 메모리 보호:** 길이 필드를 읽으면 본문을 읽기 전에 최대 전문 크기와 비교해 넘으면 거절한다(대용량 선할당 금지, `failFast`). 한 번에 여러 전문이 오면 순서대로 잘라 처리하고(연결당 진행 1건이므로 다음 프레임은 응답 뒤에 읽음), 한 전문이 나눠 오면 최대 크기 안에서만 누적한다. 첫 바이트 이후 전문 완성 제한 시간(기본 5초) 안에 끝나지 않으면(헤더만 오고 본문이 늦는 경우 포함) 연결을 끊는다. 잘못된 길이(음수·숫자가 아닌 문자·0 길이 금지 설정), 불완전 전문 상태의 연결 종료, 바이너리 전문과 구분자 조합(구분자 충돌 위험)은 거절하거나 등록 단계에서 막는다. 거절은 사유 코드와 연결 ID만 기록하고 미완성 본문은 기록하지 않는다. 문자셋 해석 오류는 값 추출 실패로 처리하고 원본 바이트는 그대로 둔다.

**거래 식별과 응답 매핑:** 연결 ID와 거래 UID를 구분해 기록한다. 연결당 진행 1건에서는 응답이 요청 순서와 같다. 거래 ID 매핑에서는 요청 송신 전에 거래 ID를 추출해 연결별 진행 표(상한 = 연결당 동시 진행)에 등록하고 응답 전문의 같은 추출 항목으로 찾는다. 거래 ID가 없거나 진행 중인 ID와 중복이면 송신하지 않고 거절한다. 매핑되지 않는 응답·중복 응답·제한 시간 이후 도착한 응답은 다른 거래에 붙이지 않고 폐기 기록한다. 연결이 끊기면 그 연결의 미송신 거래는 미송신, 송신한 거래는 결과 불명이다. 재연결 이전 연결의 응답은 새 연결에서 받지 않는다(연결 세대 fence). TCP 송신 성공은 업무 처리 완료가 아니며, 송신 후 응답이 없으면 결과 불명으로 남기고 자동 재송신하지 않는다.

**자원 격리:** Adapter별 연결 상한·동시 처리 상한·풀 상한·대기 상한·쓰기 버퍼 상한을 둔다. 느린 수신 연결은 전문 완성 제한 시간과 유휴 종료로 끊는다. 재연결은 대상 서버별 1개로 제한하고 간격을 늘린다. 상태 확인은 기존 공통 Health 스케줄러의 예산 안에서만 실행한다. 자동 장애 통제(관측 및 경고만 / 자동 제한 / 자동 차단 및 복구)는 기존 Circuit Breaker·미터링 엔진을 Adapter·대상 서버 범위로 쓰며, 복구 직후에는 기존 반개방 시험 호출 수만 허용한다. 자동 통제를 끄더라도 연결·버퍼·대기 상한은 항상 유지한다. TCP를 쓰지 않는 노드는 TCP 이벤트 루프·소켓·스레드를 만들지 않는다.

**로그와 보호:** 전문 저장·암호화·마스킹·조회 권한은 기존 거래 로그 정책을 그대로 쓴다. 관리 화면은 16진수와 문자 보기(선언한 문자셋)를 함께 보여 준다. HTTP Header와 TCP 전문 헤더는 다른 항목으로 저장한다. OAuth 토큰 검사는 HTTP 전용이며 TCP에 적용하지 않는다. TCP 업무 주체는 거래의 업무 인가 참조와 허용 CIDR·mTLS 신원으로 판정하고, 전문 안의 인증 값을 쓰는 업무는 해당 전문 규격에 맞춘 값 검증 정책으로 명시한다.

**시험(개발 수용 조건, 설계 단계 미실행):** 분할·병합 수신, 헤더만 수신 후 지연, 최대 크기 초과·잘못된 길이·불완전 종료, 바이너리 구분자 충돌 거절, 문자셋 오류, 연결당 1건 순서, 거래 ID 중복·누락·순서 불일치·지연·중복 응답, 연결 단절 시 미송신/결과 불명 구분, 재연결 폭주 억제, TLS·mTLS 교체, CIDR 거절, 대상 서버 장애 제외·복구, 느린 연결 다수에서 HTTP·Kafka·RabbitMQ 처리량 회귀 없음(P02·P05 실측).

### 2.3 configuration — 설정 컴파일·세대·활성화 (D02/D06/D10)

권위 DB 후보/revision과 runtime 불변 snapshot을 분리한다. 후보 입력→타입·참조·보호·승인 digest 검증→전체 준비→권위 활성 전이→노드별 적용/ACK 순으로 기존 계약을 조립한다. 활성 계획은 부분 변경하지 않는다. 후보 실패·준비 실패는 기존 활성 보호, 활성 후 ACK 누락은 미확인 노드 상태로 표기한다. 현재 세대 재적재와 새 후보 활성화를 별도 use case로 유지한다. 실행 중 거래는 시작 때 취득한 일관된 계획을 참조하고 승인 계약상 즉시 fence/권한 회수는 별도로 검사한다. 이전 snapshot의 연결/자원은 참조 거래 및 승인된 종료 조건 이후 반환한다. 세부 cache key·handle/retire 경합·증분 재사용·메모리 예산·loader 한계·DB 자원 격리는 [통합 표준 §3](development-standards.md#3-성능-중심-캐시동기화-계약)을 적용한다. S01~12의 시험 소유자 및 실제 관측 증거는 동 문서 §3.2를 단일 원천으로 한다. DB 단절/구형 세대 노드의 동작은 01 HA/OPS 계약대로 제한한다.

**거래 영향 승인 closure (API-007):** 공통 설정의 준비 단계에서 현재 활성 및 합성 후보의 typed 역참조 그래프를 순회하여 직접·간접 영향 거래를 중복 없이 확인한다. 영향 거래 후보와 변경 참조 revision·digest를 동일 승인 closure 및 prepare/activate에 결박하고, 미선택/미승인/영향 불명·권한 또는 digest 불일치면 전체 적용을 차단한다. 등록 시점 검증이나 최종 참조 유효성만으로 승인 조건을 대신하지 않는다. 확인창에서 영향 거래와 제외·차단 이유를 권한 범위 내 표시한다. 관리 경로의 그래프 준비만 수행하며 정상 업무의 route index/설정 SQL 0을 유지한다. 현재 검토 모델은 상세가 있는 Adapter/API·업무 처리 정책·비동기 정책의 관계만 연결한다. 실제 모든 정책·Scope·환경 root·승인 digest 및 권위 CAS는 기존 D06/P10/D12 인수와 전체 UI 설계 잔여에서 확인한다.

**시험:** 교차 객체 참조, 후보 동시 편집·승인 race, stale digest, 노드 일부 prepare/ACK 실패, 재시작·재적재·키/스키마 불일치, 활성/롤백 경쟁, 이전 거래의 계획 안정성. 거래 hot path 반복 설정 컴파일/조회가 없음을 계측한다.

### 2.4 apicatalog — 라우팅과 실제 사용 권한 (D06)

거래 정의와 route matcher/Endpoint 참조, 실제 거래 grant를 단일 소유한다. 정본의 우선순위·충돌 판정·동적 값 추출 조건을 불변 계획에 준비하고 입력을 typed 값으로 검증한다. 인증에 성공했다는 사실 또는 발급 Scope만으로 거래 인가하지 않는다. 승인된 revision/grant/환경과 현재 회수 경계를 검사한다. 기본 거부, 모호한 route, 미승인 후보 또는 금지된 실제 시험의 우회 실행 금지. **시험:** 동일·겹치는 패턴, 우선순위·정규화, 비인가/교차 환경/회수 경합, SRC/API/TGT 참조 변경, Scope와 grant 독립.

### 2.5 oauth 및 keymaterial — 인증/키 경계 (D05/D09)

`oauth.internal`은 자체 인증 정책과 토큰 발급/검증, `oauth.external`은 외부 인증 획득/갱신/캐시, `oauth.token`은 토큰 수명·폐기. issuer/client/환경/revision/credential version 등 기존 캐시 구분 기준을 고정하고 동시 갱신을 제한한다. 정책·키·Client 변경/폐기/실효 grant 회수의 유효성 경계를 보존한다. 토큰 원문/Secret/개인키를 일반 DTO/오류/거래 로그에 노출하지 않는다. `keymaterial`만 보호 저장·암호 연동·자산 참조/검증/회전을 소유하며 JCK 실물 PoC로 경계를 확정한다. key/secret의 마스킹 표시를 저장 입력으로 재사용하지 않는다. 미승인 IdP/Code+PKCE/잠금 해제·skew 정책은 별도 차단한다. **시험:** 교차 issuer/audience/Scope, 만료·폐기·회전·이전 유효 키, 동시 갱신·응답 유실, 캐시 세대 변화, 보호 저장/복구, 자격정보 잔존 및 노출 검사.

### 2.6 policy — 제한된 추출·검증·설정·응답 (D04/D08)

`extraction`은 등록 VALUE_ITEM의 요청/응답 값과 원천/타입/결측 결과, `validation`은 승인 CEL 검증, `assignment`는 명시 변경 계획, `response`는 응답 코드 관리 규칙, `communication`은 timeout/Health/비동기 설정을 소유한다. 추출은 읽기 전용, 검증은 부작용 없음, 설정은 명시된 대상에만 적용한다. 결측/null/빈 문자열/형 변환 실패를 분리한다. 규칙 컴파일·참조/순서/형/상한 검증은 후보 단계, 거래 중에는 준비 결과 재사용. 원본 전달은 별도 명시 변경 없으면 원본 byte·encoding·중복 Header 의미를 보존한다. 정책 유형 추가 시 소유 evaluator/schema/UI/Excel/이관/검증을 함께 확장하되 gateway를 유형별로 복제하지 않는다. **시험:** Header/JSON 및 정본 허용 원천별 정상/결측/경계, 형·인코딩, 중복/조건 우선순위, CEL 제한/실패, 정책 변경 후 세대 안정, 원본 보존, 응답 처리 실패.

### 2.6.1 명령코드별 값 검증 — 4개 프로토콜 공통 (04 U67)

[값 검증 관리] 한 화면과 `policy.validation` 하나로 HTTP/HTTPS·TCP·Kafka·RabbitMQ 요청을 검증한다. 프로토콜별 검증 엔진·메뉴를 따로 두지 않는다. 프로토콜 차이는 **값을 어디서 꺼내는가(추출)** 와 **실패를 어떻게 돌려주는가(실패 계약)** 두 곳에만 있다.

| 구분 | 공통 계약 |
|---|---|
| 명령코드 | 검증 규칙 문서의 명령코드 항목은 [값 추출 관리] 항목 ID다. HTTP Header·JSON 경로, TCP 전문 고정 위치(시작·길이, 문자/byte)·구분자, Kafka Header·RabbitMQ Property 어디서 읽든 같은 VALUE_ITEM으로 다룬다. 비우면 규칙은 모든 거래에 적용한다. |
| 규칙 유형 | 필수 · 허용값(쉼표 목록) · 데이터 타입(문자열·정수·소수·숫자 문자열·날짜 yyyyMMdd·일시 yyyyMMddHHmmss·Boolean) · 정확한 길이 · 길이 범위(최소~최대) · 정규식 · 복합(2~5개 조건 AND/OR) · CEL 직접 작성(고급). 규칙마다 적용 명령코드 목록과 선택 적용 조건(항목·비교·값)을 둘 수 있다. 값 없음은 '필수'만 실패로 보고 나머지 규칙은 통과로 본다(필수와 형식 오류를 분리). |
| 길이 단위 | `문자`는 Unicode code point 수(`size()`), `byte`는 추출 항목 문자셋으로 인코딩한 바이트 수(`jag.byteLen()`)다. 문자셋은 추출 항목의 인코딩(UTF-8·EUC-KR·MS949·US-ASCII 등)을 쓰고, 바이너리 항목은 byte만 허용한다. |
| CEL 생성 | 관리자는 조건식을 쓰지 않는다. 서버가 구조화 규칙에서 CEL을 생성하고 화면은 생성 결과를 읽기 전용으로 보인다. 고급 CEL은 등록 항목 변수와 승인 함수(`size`·`matches`·`startsWith`·`jag.byteLen`)만 허용하고 비용 한도(기본 1,000, 최대 10,000)로 검사한다. |
| 정규식 | RE2 문법만 허용한다(역참조·전후방 탐색 금지, 256자 이하). 후보 검증에서 컴파일 실패·과다 패턴을 거절한다. |
| 컴파일·실행 | 후보 준비 단계에서 규칙 문서를 `명령코드 → 규칙 배열` 불변 맵으로 컴파일하고 정규식·CEL을 미리 컴파일해 설정 스냅샷에 넣는다. 거래 중에는 이 맵을 조회만 한다. 거래별 DB 조회, 정규식·CEL 재컴파일, Body 재파싱을 하지 않는다. 추출 결과는 거래당 한 번 만들고 검증·값 설정·라우팅·거래 기록이 같은 결과를 쓴다. |
| 순서 | 규칙은 등록 순서로 평가하고 첫 실패에서 멈춘다. 실패 규칙의 오류 코드·메시지를 거래 기록에 남긴다(값 원문은 기존 마스킹 정책). |
| 시험 | 화면의 [샘플 시험]은 같은 추출 정의로 샘플 전문(Header 줄·빈 줄·Body)에서 값을 꺼내 규칙별 통과·실패·해당 없음과 첫 실패의 프로토콜별 처리를 보인다. 화면 판정은 시안이며 승인 전 서버 후보 검증이 권위다. |

**실패 계약 — TGT로 보내지 않는다.** 검증 실패 거래는 대상 시스템 송신 단계에 들어가지 않으며 재시도하지 않는다.

| 원천 | 실패 처리 |
|---|---|
| HTTP/HTTPS | 400과 공통 오류 본문(오류 코드·메시지·추적 ID). [응답 코드 관리]에 오류 코드 매핑이 있으면 그 상태·본문을 쓴다. |
| TCP | SRC Adapter의 **오류 응답 전문**(`errorTemplate`, `{CODE}` 한 곳에 오류 코드)을 수신 전문 경계 규칙(길이 헤더 등)대로 감싸 같은 연결로 돌려주고 연결을 유지한다. 오류 응답 전문을 정의하지 않았거나 바이너리 전문이면 연결을 닫고 '오류 응답 미정의'로 기록한다. |
| Kafka | 응답이 없으므로 원본을 실패 정책의 DLT로 보내고 offset을 commit한다. |
| RabbitMQ | 원본을 실패 정책의 DLQ로 보내고 ACK한다. |

**저장:** 03 §6.4의 기존 논리 문서 `cel_script`(`command_item`·`cost_limit`)와 `cel_rule`(적용 명령코드·항목·규칙 유형·유형별 값·생성 CEL·오류 코드)을 그대로 쓰고(물리 `config_version`), 참조하는 추출 항목 revision은 `config_reference`로 결박한다. 새 테이블을 만들지 않는다([DB-UI 대응](db-ui-mapping.md#현행-권위-설계-구체화--g11p10-사전-계약-r117)). **시험:** 명령코드별 적용/해당 없음, 문자·byte 경계(EUC-KR 한글 2byte, UTF-8 3byte), 각 규칙 유형 정상/실패, RE2 거절, 4개 원천 실패 계약, 스냅샷 교체 중 거래 안정, 추출 1회 공유(재파싱 없음) 계측.

### 2.7 traffic — 권위 호출량·동시성·대기 (D07)

정책의 상속/범위는 승인된 계획에서 해석하고 실제 rate counter·permit/lease·fence/점유 회복은 traffic 단일 권위로 둔다. 노드별 로컬 카운터를 전역 승인 한도로 오인하지 않는다. 모든 동기/비동기/실제 송신 시험 경로에서 계약이 요구하는 동일 admission을 호출한다. 송신 전 거절과 송신 후 UNKNOWN은 다른 결과다. 허용된 대기/큐 크기/시간과 권위 시간 기준, 승인된 오류 응답 정책을 적용한다. 증거 없는 강제 lease 해제 금지. **시험:** 다중 노드 동시 경계, 지연/시간 변화, permit/lease 중복 및 경쟁, DB 단절·재시작·유실, 대기 제한과 승인 응답, 원격 종료 미확인 유지. P05/P10/P11 및 D12에서 실제 DB/노드로 검증한다.

**rolling 상한의 설계 검산(r107):** 01 MTR-002·2.2 및 03 rate_counter 계약에서 지속 rate/burst와 엄격 Target dispatch 상한을 분리한다. 권위 시간은 DB 시각을 기반으로 scope별 단조 논리 시간으로 보정한다. `(t-W,t]` 구간으로 동일 시각의 허가를 별도 식별하고, 성공한 dispatch 허가 1개를 1건으로 센다. 1초 및 설정된 경우 60초 상한의 교집합을 검사한다. 만료 경계 `<=t-W`만 제거하며, 정책 축소 시 기존 허가 기록을 초기화하지 않는다(새 상한에 들어올 때까지 신규 허가 거절). 대기만으로 dispatch 비용을 차감하지 않는다. 재시도/Callback은 새 송신 시도이며, 접수 quota 중복 차감과 구별한다. 안정된 scope 키, 권위 트랜잭션, 실패 시 기존 UNKNOWN/회수 계약을 유지한다. `python docs/tools/verify-rolling-design.py`의 정수 microsecond 가상 참조 모델과 독립 구간 검산은 19,200조건 통과. 실제 P10 시간/비용 표현 및 정책 수치 결정, P05/P10 다중 scope 경합과 실물 허가·전송 대조를 대체하지 않는다. MTR-002 보류를 임의 해제하지 않는다.

용량 보호·강제 종료·다중 노드의 추가 설계는 [용량 계약 §1~3, §5.5](adapter-capacity-contract.md)를 적용한다. 로컬 정확 permit과 전역 권위·관측값은 서로 대체 불가.

### 2.8 asyncjob — 내구성 접수·실행·전달 (D08)

동기가 기본이다. 승인된 비동기 경로만 내구성 접수 완료 뒤 접수 응답을 반환한다. 작업의 권위 선점/revision·실행·결과와 Polling/Callback 전달 상태를 구별한다. 원업무 실행은 동일 gateway 실행 계약을 사용하고 전달 재시도는 원업무 재실행이 아니다. 동일 요청/작업/전달의 식별 및 멱등 키는 01/03 계약을 따른다. 송신 시작/결과 미확인 작업은 자동 중복 실행 금지. 보존·삭제 및 Callback 보호는 권위 결과와 결합한다. **시험:** commit 전후 crash, 202 응답 유실, 중복 접수/선점, worker fence, 원격 미확인, Polling 범위, Callback 실패·재전송 및 원업무 호출 1회, OFF 미결 경로 거절.

### 2.9 transaction, logconfig, audit — 기록 및 보호 (D09/D02/D10)

`transaction`은 업무 거래·내부 UID·필수 기록/송신 의도·spool/복구와 조회 원천, `logconfig`는 파일·DB 로그 상속/수집/보존/실효값, `audit`은 관리 작업 및 운영 사건 저장을 소유한다. 인증 사건 원천 발행자는 oauth다. **최소 거래 이력은 항상 기록한다(04 U81):** 거래 ID·거래 코드·실행 종류·시작·종료·소요·결과/오류 코드·인스턴스·실제 SRC/TGT Adapter·통신 설정·실행 ID·원거래 연결은 로그 모드와 무관하게 노드 저널 → DB 일괄 적재로 남고 [거래 로그 조회]·통계의 원천이 된다(저널 위험 임계 초과 시 신규 거래 거절). 상세 로그 모드(평문 기본/암호화/OFF)는 선택 상세(Header·Body·추출값·단계 진단·기타 상세)에만 적용하며 필수 감사·필수 내구성 기록과 업무 원문 로그를 혼동하지 않는다. 기록 당시 모드와 현재 설정, 확정 실패와 결과 불명, 업무와 Callback 결과를 분리한다. 비밀 제외·보호 저장·마스킹·권한 내 복호 조회·검색 제한·다운로드/보존을 동일 읽기 원천에서 강제한다. 로그 실패/디스크 포화에 WAS 종료·무한 메모리 증가·필수 기록 유실·가짜 성공이 발생하지 않도록 기존 안전 실패 계약으로 처리한다. **시험:** 로그 모드/상속/회전/인코딩, 저장 실패·spool 포화·재처리 멱등, 필수 감사와 상태 변경 원자성, 권한 회수 후 다운로드, 검색과 상세 일치, 부하·자원 회복.

## 3. 나머지 권위 모듈 (동일 책임을 재구현하지 않는다)

| 패키지 | 구현 경계 및 필수 시험 |
|---|---|
| bootstrap | 유일 진입점·정해진 scan·구성 및 종료. 외부 Tomcat 재배포/Connector/스레드·자원 반환, 운영/관리 경로 격리. |
| shared | 오류·시간·값·Excel 공통 규약만 제공; domain 역참조 금지. 행 단위 권한/보호·전체 후보 원자성은 도메인 명령으로 위임. 오류 형식·UTF-8·악성/부적합 파일·상한·정상 왕복 시험. |
| admin | 세션·MFA·관리자 인가·RBAC·메뉴·본인 계정의 서버 권위. UI 메뉴 숨김과 인가 분리, 임시 인증 운영 금지. 직접 거래/교차 환경·권한 회수/재인증·마지막 관리자 보호. |
| approval | 승인 스냅샷·digest·상태 경합/취소/반려/재신청; 활성화는 configuration. 동시 승인, 후보 변경, 간접 영향·권한/작성자 정책 미결 기본 거부. |
| transfer | 패키지 schema/참조/대상별 검증·보호 제외·전건 후보 저장. 승인·활성화를 자동 실행하지 않는다. 오래된 schema/충돌/권한/실패 원자성. |
| operations | 관측과 서비스 통제, node/boot/세대·coverage 구분. Health scheduler와 검사기 분리. Drain·복귀는 traffic/configuration 권위와 연결, 중첩 통제 유지. 미관측/STALE/OFF와 실패 구별. |
| notification | 승인 Slack/Mattermost 채널, 조건 시험 무송신/실제 시험 발송 구분, 사건 전이·억제·전달 결과. 미확정 발송 주기 저장 의미 추정 금지. 보호 URL·발송 상한·결과 불명/중복 억제·복구 조건 검증. |

## 4. 확장 시 실제 변경 경로

| 승인된 후속 변경 예 | 변경할 소유 경계 | 바뀌지 않아야 하는 것 |
|---|---|---|
| 새 업무 프로토콜 | adapter capability/codec, typed schema, 해당 정책 입력과 UI, 필요 migration | gateway 문맥·단회 종료·traffic 권위·기록 조립 |
| 새 정책 연산 | policy evaluator/compiler와 검증, UI/Excel/이관 schema | 기존 rule의 의미, gateway 전체 및 관리 shell |
| 새 인증 방식 | oauth의 소유 인증 계약, keymaterial/transport의 기존 포트, UI | 거래 grant/라우팅/traffic/기록 단일 권위 |
| 새 운영 관측 또는 통제 | operations의 관측/명령, 권위 도메인 port | 실제 generation/permit의 원천과 업무 전송 구조 |
| 새 UI 업무 | 소유 feature + shared 컴포넌트 + 승인 BE 계약 | 공통 theme/Shell, 독립 객체 화면·공통 권한/오류 흐름 |

새 요구는 먼저 기존 책임으로 구현 가능 여부를 검토한다. 필요 시 변경 전 영향 표(기능 ID→계약→패키지→DB→UI→시험)를 작성한다. 기존 정상 거래/데이터/동작을 변경하는 경우 사용자 승인 및 이행 계획을 받는다. 확장성 증명을 위해 실제 개발 D03에서 승인 범위 내 검증용 두 번째 transport 대역, D04에서 독립 정책 평가 대역을 주입하여 기존 거래 조립자의 분기 복제 없이 동일 종료/오류/로그 계약이 적용됨을 검증한다. 대역은 후속 제품 지원 증명이 아니다.

## 5. 인수 방법 — 코드 양이 아니라 구조와 실제 결과

D별 코드를 대량 생성하기 전에 소유 port·불변 데이터·상태 전이·원격/DB 트랜잭션 경계·오류/자원 반환을 해당 01/03과 대조한다. 설계가 충돌하면 원천 확정 후 구현한다. 구현 후 다음 조건을 모두 검증한다.

1. 패키지 의존 방향·cycle·타 모듈 internal import·중복 권위 repository/상태/캐시·중복 engine 없음. 검사 자체의 실패 fixture 포함.
2. 각 업무 계약 정상·거절·경계·상태 경합·장애·복구 시험. 실제 원격 호출 횟수/권위 DB/결과/자원 상태를 대조. Mock/단위/실물 시험을 분리.
3. 이전 정상 기능, 지원 기술 및 기존 01의 성능·메모리·호환 기준 보존. 병목을 근거로 개선하며 수치·상한을 임의 확정하지 않는다.
4. 핵심 계약별 한국어 Javadoc/TSDoc 및 장애 위치를 운영 문서에 연결. 구현 파일·시험 위치와 명령을 실제 결과로 채운다. 설계·소스·UI·HTML 변경 영향이 일치할 때만 작업 종결.

현재 이 문서는 **설계 계약**이며 Java 파일/DB/실물 PoC를 작성하거나 실행하지 않았다. 현행 설계 관문은 04 §15/15.0(C227)을 적용한다. 기존 P/D 실물 인수 기준은 변경하지 않는다.

## 6. 성능·카탈로그 공통 계약

[통합 표준 §2~3](development-standards.md)을 gateway/configuration/shared/admin/oauth/traffic/transaction 전역에 적용한다. 메시지·코드 lookup을 개별 DB query/별도 mutable cache로 구현하지 않는다. RuntimeSnapshot의 불변 typed catalog와 기존 오류/상태 계약을 조합하며 prepare 단계에서 template/변수/참조를 검증한다. S01~12 실물 인수에서 설정 lookup/compile 0회 및 권위 DB 작업을 분리 계측한다. 기존 HA 차단·권한 fence/필수 기록/전역 점유를 생략하지 않는다.

## 7. 모듈별 권장 구현 청사진 (C233)

**적용 방법:** §1~6은 지켜야 할 책임·권위·안전 계약이고, 이 절은 그 계약을 충족하기 위한 초기 구현 추천안이다. 계약 내 일반 구현 세부 선택은 허용하되 권장 아키텍처 자체에 실질적 이견이 있는 경우 REQUIREMENTS §4 C245의 사용자 확인을 먼저 받는다. 이미 승인된 기술 스택·DB·거래·화면·보안·범위를 바꾸는 것은 별도 승인 대상이다. 추천 이름은 내부 설계 예시이고 외부 DTO/API/DDL을 확정하지 않는다. 수치·필드·상태·순서는 01~03 및 P10에 따른다. **성능 우위는 가설이며 실제 P/D 시험에서 판정한다.** 별도 서비스, 브로커, ORM, 플러그인 프레임워크를 추가하는 방식은 기본안이 아니다.

### 7.1 공통 실행 구조 및 선택 기준

```mermaid
flowchart LR
    A[관리 UI / 거래] --> B[업무 Command / Query]
    B --> C[(DB 권위 revision / 상태)]
    C --> D[검증 / 준비 / 원자 전환]
    D --> E[불변 RuntimeSnapshot]
    I[업무 수신 Async I/O] --> F[Gateway 실행 문맥]
    E --> F
    F --> G[Local admission / 권위 fence]
    G --> H[Target Async I/O]
    F --> J[단회 종료 / 기록]
    G --> K[메모리 계수]
    H --> K
    J --> K
    K --> L[5초 관측 집계]
    L --> M[운영 UI / 알림 / 파일로그]
    J --> N[(필수 권위 기록)]
```

- **설정과 권위 상태:** 구성/라우팅/정책은 준비된 불변 객체, 계수는 정확한 로컬 원자 연산, 관측은 집계용 별도 자료구조, 전역·내구성·보안은 기존 DB 권위. 하나의 `cacheService.get()`으로 네 종류를 섞지 않는다. DB 왕복은 해당 권위의 짧은 transaction만; 불필요한 SQL 0회. 엄격 admission과 권위 fence의 성능 비용은 숨기지 않는다.
- **실행과 자원:** I/O callback은 짧은 비차단 처리만 한다. JDBC, 암호 연산, 정책 컴파일, 파일/압축, UI 조회는 승인된 제한 worker/pool에 배치한다. 요청 스레드나 reactor에서 `join/get`으로 대기하지 않는다. executor/pool은 요청·Adapter·거래마다 생성하지 않고 승인된 자원 그룹별로 공유한다. 큐·스냅샷·풀·직접 버퍼·스풀·임시 파일의 상한, 획득/반납 소유자를 정한다. 각 노드에 고정/공유 예산을 두어 세대와 endpoint 증가로 자원 수가 무한 증가하지 않게 한다.
- **시계와 실패:** 노드 내부 경과 시간/deadline은 monotonic clock, 표시/기록은 기존 UTC/표시 시간대, DB 권위 시간은 기존 계약. 남은 deadline을 하위 단계에 넘기며 재시도마다 초기화하지 않는다. 업무 실패·처리 결과 불명·관측 실패·선택 로그 실패를 분리. 오류는 중앙 카탈로그의 안정 코드와 안전 변수만 소비하고 예외 원문/비밀은 외부 응답에 넣지 않는다.
- **변경 비용:** 작은 typed port 및 도메인 서비스의 조합을 우선하고 별도 추상화는 실제 교체 경계가 있을 때만 사용한다. 같은 규칙을 단건/복사/Excel/이관/시험에서 복제하지 않는다. 공통 레지스트리는 승인된 타입의 명시적 등록에 한정; reflection으로 임의 코드 실행 금지.

### 7.2 19개 패키지의 권장 내부 구현

#### A01 `bootstrap` — 조립·설치·종료 (D01/D02 · P01)

**추천:** 단일 `JagApplication`에서 관리 MVC/Security, 업무 Servlet/Connector, DB pool, scheduler, transport와 자원 그룹을 명시적으로 조립한다. bootstrap은 생성/주입/시작/종료 순서만 소유하고 업무 판단은 use case에 남긴다. 설치 CLI는 동일 WAR의 승인된 진입점 및 Flyway를 호출하고 runtime의 DDL 권한을 갖지 않는다. 준비 상태는 필수 세대·키·DB·Connector의 권위 확인 결과를 조합한다. 기동 실패는 이미 취득한 자원 역순 정리, 종료는 readiness 제외→drain→기존 종료 계약→자원 close. 중복 context/전체 scan/노드별 수동 데이터 등록보다 운영·재배포 비용이 낮은 구조다.

**확장/검증:** 신규 구성은 조립 등록 및 소유 port만 수정. 부분 기동 실패와 반복 WAR 재배포에서 스레드/FD/connection/Bean/route 누수 및 중복 확인. 설치 상태와 장애 진단은 기존 설치/인스턴스 계약으로 표시한다.

#### A02 `shared` — 공통 표현·검증·Excel (D01/D02/D11 · P01/P08)

**추천:** 작은 불변 값 타입(식별자·단위·시간 범위), 공통 오류 envelope, 안전한 오류 매핑, 파일 parser/writer, 필드 schema 도우미를 분리한다. Excel은 승인된 schema로 헤더/타입/행/크기/수식 보호 검사→typed command 변환→소유 도메인의 동일 batch 검증으로 전달한다. 행 오류는 기존 반환 계약에 맞춰 위치·코드로 정리; 실제 저장은 도메인 소유 한 transaction이다. 화면별 parser 및 만능 Map 기반 CRUD보다 수정 전파가 작다.

**확장/검증:** 새 공통 값 타입은 실제 적용처/단위 시험을 추가하고 업무별 validation은 소유자에 둔다. 악성/대용량 Excel·정상 왕복, 다건 중 한 건 오류 및 권한 회수 때 전건 무변경, shared 역참조 부정 시험. 공통 오류와 필드 이름은 기존 카탈로그/UI 계약을 재사용한다.

#### A03 `configuration` — 컴파일·활성 세대·노드 동기화 (D02/D06/D10 · P03/P05/P11)

**추천:** `SnapshotCompiler`는 후보 closure를 읽고 immutable route index, 정책 계획, 로그/표시 카탈로그, 자원 참조를 준비한다. `SnapshotRegistry`는 AtomicReference 단일 root와 사용 중 handle/retire 책임을 소유한다. `ActivationCoordinator`는 기존 revision/digest/승인/CAS 전이를 조립하고 `NodeReconciler`는 LISTEN/NOTIFY 힌트 + 주기 권위 재조회 + 실제 prepare/ACK를 담당한다. 늦은 알림이나 역순 generation은 권위 비교로 무시하고 누락은 reconcile로 복구한다. 준비 실패는 기존 root를 교체하지 않는다. 이전 root의 acquire/retire 경합은 기존 표준 §3 방식으로 보호한다. 변경 없는 컴파일 산출물은 전체 의존 digest 일치 시에만 재사용한다. Caffeine TTL 캐시만으로 활성 세대를 구성하거나 노드 간 객체를 복제하는 방식은 부분 설정·불일치 위험이 크다.

**확장/검증:** 새 설정 타입은 소유 schema/compiler/참조 closure/관리 UI 및 Excel을 추가, 동기화 엔진은 그대로. S01~12, 캐시 메모리·재시작/권한 회수·두 세대 coexist·노드 ACK 실패; 활성/후보/실제 노드 적용을 기존 설정·이력·인스턴스 UI에서 분리한다.

#### A04 `admin` — 관리자 인증·세션·인가·계정 (D02/D11 · P04/P05/P08)

**추천:** Spring Security의 기존 분리된 chain과 `AdminAuthorization`의 action+resource+environment 판정을 중심으로 사용한다. 권위 session/epoch·권한·MFA 상태를 소유 adapter에서 확인하고 repository는 승인된 검증값/보호 저장 방식만 사용한다. 목록/상세/다운로드 조건은 DB 질의 전 서버 범위로 강제하며 UI 메뉴는 안전한 표시 projection만 받는다. 계정/권한 명령은 동일 권위 transaction과 audit에 참여한다. 세션 또는 모든 권한을 TTL cache로만 검증하거나 화면별 권한 SQL을 복제하지 않는다.

**확장/검증:** 신규 업무는 기존 action/resource 정책·메뉴 매핑·권위 범위 predicate에 연결; 새로운 관리자 인증 엔진 불필요. 로그아웃·권한 회수·교차 환경·직접 거래·마지막 관리자·재인증 경쟁 및 보호 cache 제거 시험. 내 계정, 관리자, 권한 그룹, 메뉴 화면은 기존 공통 컴포넌트 재사용.

#### A05 `adapter` — SRC/TGT 연결·전송·프로토콜 (D03 · P01/P02/P05)

**추천 (04 U59 갱신):** HTTP/HTTPS는 Spring Cloud Gateway Server Web MVC(사용자 `RouterFunction`·`HandlerFilterFunction`) + 가상 스레드 Servlet blocking I/O + HttpClient 5 classic Adapter별 풀로 구현한다([런타임 아키텍처 §3](runtime-architecture.md#3-http-중계--scg-server-web-mvc--가상-스레드)). 아래 문장 중 "Async"는 U59 이전 기준이며, 전송 증거·스트림·풀 책임은 그대로 유지한다. 이전 기준: Servlet Async I/O 수신과 HttpClient 5 Async 전송을 사용하고 `TransportPort`의 요청/응답 스트림 및 `AttemptEvidence`로 전송 시작/부분 송신/응답 완료를 분리한다. HTTP metadata/codec은 HTTP 구현 내부에 둔다. 승인된 endpoint 선택과 capability, TLS/trust/credential revision에 따른 제한 공유 pool을 사용; endpoint별 무제한 client 생성 금지. connection/stream/업무 처리 예약은 별개; 승인된 전송 환경에서 multiplex를 사용하는 경우에는 개별 stream 취소를 우선하며 물리 연결 종료 조건은 용량 계약을 따른다. 수신 또는 downstream이 느리면 bounded chunk와 backpressure; 전체 Body 파싱/복제는 명시된 기능 범위와 상한에서만 허용. 라이브러리 기본 retry/redirect는 승인 규칙을 우회하지 않게 제어한다. blocking proxy나 자체 HTTP 파서는 기본안에서 제외한다.

**확장/검증:** TCP는 Camel Netty(Netty 4.2) 기반 transport·codec·capability로 구현하고 공통 gateway/traffic을 재사용한다(§2.2.2). P02에서 실제 Connector·TLS 회전·취소·부분 송신·pool/stream 포화, 기존 HTTP 바이트 회귀. Adapter 등록/시험/운영 상태는 동일 config와 전송 보호를 사용한다.

**U69 추가:** 하위 패키지 `adapter.jdbc`(HikariCP 풀·DB 방언·Driver 허용 목록)와 `adapter.file`(SFTP·로컬 공통 `FileTransport` 포트, 임시 이름 전송·최종 전환·CHK). 요청·메시지 거래의 SRC/TGT로는 쓰지 않고 처리 단계 거래만 쓴다([§8.4](#84-jdbc-adapter-a05-adapterjdbc)·[§8.8](#88-파일-연계--sftp--로컬-디렉터리-a05-adapterfile)).

#### A06 `gateway` — 거래 조립·수명주기 (D03/D04/D06~09 · P02/P03/P05/P07)

**추천:** 요청 시작 시 generation handle/UID/deadline을 취득한 뒤 작은 typed 단계들을 단일 `ExchangeExecutor`가 조립한다. 고정 순서는 01의 경로별 계약으로 정하고 설정에서 임의 실행 순서를 허용하지 않는다. 각 단계는 결과 또는 명시 거절을 반환하고 `CompletionGuard`의 CAS로 응답·로컬 자원 반환을 단회 처리한다. 원격 attempt 종료 증거와 client 완료는 독립 상태; timeout/취소/응답 유실 후 원격 permit은 기존 증거/복구 계약에서만 회수한다. Blocking 권위 작업은 제한 worker로 전달하고 완료 callback의 중복·늦은 도착을 guard로 처리한다. 요청마다 복제된 chain/거대 switch 또는 사용자 스크립트 workflow보다 변경 경계가 선명하다.

**확장/검증:** 신규 추출/인증/transport는 소유 port의 결과를 소비하도록 연결, 동기·비동기·실제 시험의 공통 실행 경계 유지. 모든 종료 경쟁에서 client 완료 1회, 실제 획득 local 자원 1회 반환, 원격 UNKNOWN 유지 및 필수 기록/UID 일치. 거래 상세·오류 진단은 기존 추적 정보를 사용한다.

#### A07 `apicatalog` — route index 및 실제 거래 grant (D06 · P03/P04/P05)

**추천:** 후보 컴파일 시 승인된 정규화/우선순위로 route 충돌을 검사하고 정확 경로는 환경/SRC/HTTP method 등 기존 matcher key의 immutable map, 패턴은 동일 우선순위의 제한 index/정렬 후보로 준비한다. 메시징 원천은 환경/SRC/등록 Topic 또는 Queue의 immutable index를 사용하고 승인된 정확 조건 및 기본 경로를 그 안에서 컴파일한다. 거래 내부 TGT 분기와 원천 거래 선택은 독립 단계이며 비HTTP leg에는 HTTP 전용 필드를 강제하지 않는다. 전체 거래 선형 조회를 기본으로 하지 않는다. route 결과는 해당 revision 및 정책 참조가 붙은 plan handle; 인증 identity/Scope와 grant/fence를 별도 검사한다. 패턴 후보 간 모호성은 임의 첫 번째 match 금지. trie 도입은 기존 패턴 의미를 보존하고 실제 규모에서 유리할 때만.

**확장/검증:** 승인된 새로운 matcher는 compiler/evaluator 및 schema 추가, 실제 거래 grant 의미 변경 없음. 정확/중첩/정규화/미인가/회수 race 및 선형 참조 matcher와 비교. 거래 등록/복사/참조·신청·승인 UI는 기존 공통 검증 결과와 영향 closure를 사용한다.

#### A08 `approval` — 신청·승인 상태 및 간접 영향 (D06/D10 · P05/P10)

**추천:** 중앙 도메인 상태 전이표와 typed command, 승인 digest/revision에 대한 CAS를 사용한다. 요청자가 제시한 대상은 서버에서 참조 closure 및 필요한 간접 영향으로 다시 검증한다. 승인 결정·필수 감사와 기존 권위 상태 변경은 원자적; 실제 활성화와 노드 ACK는 configuration이 별도로 소유한다. 임의 BPM/워크플로 엔진 또는 업무별 승인 상태 복제보다 감사와 경합 확인이 단순하다.

**확장/검증:** 새 승인 대상은 승인 가능 여부 및 영향 검증 port를 등록; AP01~02의 승인 권한 관리자 자체 승인 및 메뉴별 승인 정책을 공통 resolver로 적용; 정책 미확인 및 무권한은 기본 거부. 동시 승인/철회, 수정 후 stale digest, 재신청, 결과 미확인 재조회. UI는 승인/적용/ACK를 하나의 성공 버튼으로 합치지 않는다.

#### A09 `transfer` — 설정 이관·참조 및 검증 (D06 · P05/P10)

**추천:** 승인된 versioned package parser→크기/schema/비밀 제외 검사→대상 환경에서 참조 매핑/의존 순서 검증→전체 typed 후보 plan→동일 도메인 저장 transaction. 순환 참조 또는 미매핑·충돌은 전체 plan 검증에서 발견하고 단건 fallback 저장을 금지한다. 미리보기/실행의 digest·revision을 다시 확인. SQL dump를 그대로 import하거나 이관 전용 CRUD를 만드는 방식보다 업그레이드·오류 해결이 쉽다.

**확장/검증:** 새 객체 타입은 기존 codec/schema/참조 descriptor만 추가. 버전 불일치, 순환/누락 참조, 다건 원자성, 비밀 제외, 승인/활성화 우회 방지. 이관 화면과 Excel의 공통 오류·검증 UI 재사용, 다른 권위 동작은 유지한다.

#### A10 `oauth` — 자체 인증과 외부 토큰 (D05 · P04/P05)

**추천:** 승인 Spring Security Authorization Server/Resource Server/Client를 기본 활용한다. 자체 발급·검증은 hash-only 저장 adapter/권위 family lock·폐기·epoch에 연결하고 JWT/JWKS 검증과 실제 grant를 분리한다. 외부 token은 전체 신뢰 context의 key와 만료 안전 여유를 사용하는 bounded cache, 키별 single-flight 갱신 및 기존 다중 노드 권위 갱신 lock을 조합한다. 느린 token endpoint는 별도 제한 전송 자원, 실패 후 무한 retry 금지. 동일 credential revision이 아닌 token의 재사용 금지; 보호 저장과 캐시 만료는 기존 계약. 자체 OAuth 파서/프로토콜 재구현 또는 기본 JDBC 원문 저장보다 적합하다.

**확장/검증:** 승인 인증 방식은 strategy/typed schema와 공통 키·전송 경계 재사용. refresh/revoke race, issuer/audience 교차, 만료, 회전, 갱신 폭주, 원문 DB/로그 노출. 외부 OAuth 시험은 업무 호출이 아니며 결과와 운영 token 노출은 분리한다.

#### A11 `keymaterial` — 보호 키·인증서·암호 (D05/D09 · P04/P07)

**추천:** JCK 호출을 `CryptoPort`와 용도별 보호 서비스로 한정하고 공개키/TLS metadata는 typed reference로 제공한다. AEAD/AAD/key version·blind index 등은 기존 승인 계약을 한 번 구현, 별도 도메인별 crypto helper 금지. key reference→권한·용도·version 확인→필요 연산→안전 결과만 반환; 원문 키를 UI/공용 DTO에 노출하지 않는다. 회전 시 기존 기록 검증/복호 및 연결 drain을 보존하고 참조가 남은 키를 자동 폐기하지 않는다. JCK 실물 거래 PoC가 선행하며 자체 암호 구현 fallback은 없다.

**확장/검증:** 승인된 키 용도/알고리즘은 소유 schema/port에 제한 추가; 다른 모듈은 같은 보호 계약 이용. 변조/AAD mismatch/nonce·회전/복원·폐기 hold·비밀 잔존 시험. 키 관리/로그 조회는 권한 내 메타와 보호된 명령만 사용한다.

#### A12 `policy` — VALUE_ITEM·CEL·값 설정·응답 규칙 (D03/D04/D08 · P03)

**추천:** 후보 준비에서 typed extractor/validator/assignment/response mapper를 컴파일하고 승인된 실행 순서의 immutable plan으로 전달한다. 한 거래에서 동일 입력 원천과 revision의 추출 결과는 변경 전후 시점을 구분해 제한된 거래 범위 메모이제이션으로 공유할 수 있다. 변형되지 않은 Body는 원본 전달, 읽기가 필요한 경우만 크기·depth·작업 예산 내 접근한다. 명시 변경 단계의 결과로 새 representation을 만들며 stale 추출 캐시를 폐기한다. CEL 제한과 결측/null/빈 값 분리, 파싱 예외/과도 계산을 안정 오류로 정리한다. 범용 스크립트/매번 컴파일/전체 Body 일괄 JSON 변환 금지.

명령코드별 값 검증은 [§2.6.1](#261-명령코드별-값-검증--4개-프로토콜-공통-04-u67)의 `명령코드 → 규칙 배열` 컴파일 맵을 쓴다.

**확장/검증:** 새 규칙 유형은 타입별 schema/compiler/evaluator, UI/Excel/이관 적용; gateway switch 추가 금지. 동일 rule 비교, 원본 byte, 중복 Header·오류·변경 후 재추출, bounded evaluation과 과거 세대 유지 검증.

**U69 추가:** EDI(EDIFACT·X12) 전문 형식 = StAEDI 스트리밍 파싱 1회 공유, 위치 `세그먼트/요소`([§8.9](#89-edi-전문-형식-a12-policy)).

#### A13 `traffic` — local/strict 전역 admission·부하 차단 (D07 · P05/P09/P10/P11)

**추천:** `LocalAdmission`은 승인된 scope의 정확한 semaphore/CAS 예약, 제한 queue 및 monotonic deadline; `GlobalAdmission`은 기존 DB row lock/CAS 및 안정된 다중 scope lock 순서의 짧은 transaction으로 통제한다. 로컬 먼저 확인→필요 전역 권위 예약→필수 fence/기록→송신; 소유 예약 handle과 역순 rollback, 미송신/UNKNOWN 구별. 관측은 LongAdder 같은 집계 전용 counter와 정확 gauge snapshot으로 분리. strict rolling은 기존 §2.7과 1초/60초 교집합, node/군은 용량 계약 §5.5를 따른다. rate limiter와 동시 처리, 연결 수, CB는 서로 다른 의미; CB는 승인 Resilience4j 로컬 breaker/bulkhead 또는 기존 JDK 자원 경계의 중복 없는 조합으로 구현한다. 전역 한도를 로컬 token bucket/TTL/관측 합으로 대체 금지. 노드별 사전 예약 방식은 P05/P10/P11의 안전 증명·승인 전 비활성.

**확장/검증:** 신규 승인 scope를 typed key/상속 compiler에 연결, DB 권위 owner는 동일; lock 경합·시간창·정책 축소·1/2/3/N·장애/미확정·다른 업무 보호, 측정 SQL 왕복과 pool 포화 확인. 호출량/부하 제어와 Adapter 운영 화면은 실효값·관측·권위 상태를 구분한다.

#### A14 `asyncjob` — 영속 작업·Polling·Callback (D08 · P06/P05/P11)

**추천:** 접수 transaction의 멱등/권위 기록 commit 후 202. PostgreSQL 기존 작업 모델의 SKIP LOCKED 선점과 lease/fence로 작업 수명주기 구성, 제한 수의 worker가 필요한 만큼만 claim. BUSINESS/CALLBACK/NOTIFY/operation 자원 그룹은 분리하며 소유 작업 의미도 분리한다. network IO 동안 DB lock/connection 유지 금지; 완료는 fence 조건부 쓰기. 실제 송신 결과 불명은 자동 재실행 대신 기존 UNKNOWN 처리; Callback 재전송은 전달 job의 attempt만 증가. 메모리 queue는 깨워 주기 위한 힌트/작업 전달이며 DB 영속 접수를 대체하지 않는다. 별도 MQ/Quartz/worker 서버보다 단일 운영 체계에 적합하다.

**기존 HTTP-004 실행 경계:** 파일 전송은 동기 스트리밍이며 async_job/async_payload 경로 진입 및 파일 본문 로그를 차단한다. 일반 HTTP ASYNC는 승인된 비동기 정책 revision의 내구 접수 계약으로만 허용한다. 공통 compiler가 전송 유형/처리 방식/참조를 후보 및 적용 시 검증하고 UI/Excel/이관은 같은 의미를 사용한다. broker 원천 완료를 HTTP 202 접수로 바꾸지 않는다. D06/D08/D09/D12에서 실제 전송 및 저장 0건을 검증한다.

**확장/검증:** 승인된 job type에 handler/정책·상태 표시를 추가; 동일 claim/fence/복구를 재사용. crash 전후·중복 접수·오래된 worker·Callback 재전송 시 업무 호출 횟수, queue 포화. 비동기/거래/통신 정책 화면은 접수·업무·전달 결과를 구별한다.

**U69 추가:** 처리 단계 거래 실행 엔진(실행 건·임대·epoch·청크 루프·레코드/파일 결과·재처리)·스케줄러(`CronExpression` + `schedule_fire`)·영업일 캘린더·선행/후행·On-Demand 접수가 이 모듈 소유다. 새 최상위 패키지를 만들지 않는다([§8.2](#82-공통-실행-엔진-a14-asyncjob-확장)).

#### A15 `transaction` — 추적·필수 기록·선택 상세·조회 (D09 · P07/P09/P11)

**추천:** 안전 metadata/UID/attempt를 `TraceRecorder`가 한 번 정리하고 필수 기록/dispatch intent는 기존 내구성 경계에서 commit한다. 선택 상세는 실효 mode 결정 및 비밀 제거/보호 뒤에만 제한 큐·batch writer로 보낸다. OFF에서는 선택 상세 저장 경로만 만들지 않고 최소 거래 이력은 그대로 기록한다(04 U81, 상세 없음 표시). 필수 종료 증거의 승인된 spool은 보호 frame/event ID/sequence/checksum·force·디스크 상한·dedup replay; DB·spool 실패의 차단 기준은 기존 계약. 조회는 metadata 중심의 제한 DB query/페이지, 상세만 필요 시 기록 당시 보호 mode/키로 읽고 다운로드도 같은 권위 필터. 요청 thread마다 전체 전문을 복제/동기 insert하거나 무제한 비동기 로깅 금지.

**확장/검증:** 새 기록 형식은 safe field projection과 기존 writer/read contract를 확장; 거래 UID·암호 정책/검색 의미 유지. 기록 유실·spool 손상·디스크 full·key failure·OFF·회전·혼합 검색·권한 회수 시험; 거래/로그 UI에서 저장 당시 mode 및 미확인 상태 정확 표시.

#### A16 `logconfig` — 로그 모드·상속·보존·파일 로그 (D09/D10 · P03/P07/P09)

**추천:** 환경 공통/허용 예외를 후보 compile 시 effective policy로 계산해 transaction/안전 이벤트 발행기가 읽도록 한다. 설정 소유자는 logconfig, 활성 snapshot은 configuration, 저장은 transaction/audit로 분리. Logback 파일 로그는 bounded appender/rolling과 안전 구조화 이벤트, adapter별 무제한 logger/appender 생성 금지. 보존 정리는 기존 권위 작업과 partition/hold 계약을 적용하고, 새 정책으로 과거 저장 mode를 추정하지 않는다.

**확장/검증:** 신규 허용 로그 항목은 safe event schema/상속·보존 계약을 확장, 개별 모듈 logging 설정 복제 금지. OFF/PLAIN/ENCRYPTED 교집합·선택 보호 실패·보존 경쟁·appender 수·회전·종료 확인. 공통/예외/실효값 미리보기와 파일 로그 UI는 동일 policy를 소비한다.

**U69·U70 추가:** Adapter별 수준·DEBUG 종료 시각 자동 복귀·표준 줄 형식·`TX=` 필수 필드([§8.17](#817-adapter별-파일-로그와-장애-분석)·[§8.3.1](#831-공통-거래-id-생성기와-로그-추적-04-u70)).

#### A17 `audit` — 관리자·인증·운영 감사 (D02/D05/D09 · P04/P05/P07)

**추천:** 각 권위 명령이 typed audit event를 발행하고 audit은 안전 projection/보호 저장/권한 범위 조회를 제공한다. 필수 감사는 해당 권위 transaction에 참여하여 실패 시 기존 안전 거절; 일반 파일 진단으로 대체하지 않는다. 실제 인증 사건 발행자는 oauth 등 기존 지정 owner이며 상관 UID/원천 참조만 전달. 이벤트 비동기 발행만으로 필수 commit을 보장한다고 간주하지 않는다.

**확장/검증:** 새 행위는 action code 및 기존 보호 schema/감사 조회 mapper 추가. 변경과 감사 원자성·권한 회수·비밀 제거·필수 기록 실패·기간/상세/다운로드 일치 시험. 감사/인증 이력은 읽기 전용 공통 테이블 및 권위 필터를 재사용한다.

#### A18 `operations` — Health·제어·서버군 관측 (D10 · P03/P05/P09/P11)

**추천:** 공유 제한 scheduler가 등록 endpoint의 OFF/TCP/HTTP Health 검사기와 기존 권위 제어 job을 구동한다. 동일 endpoint/revision 중복 실행 방지, 실패/STALE/미관측 분리. 노드 hot path는 정확 gauge와 집계 counter만 업데이트, 관측 worker는 5초 window 및 최근 5분 ring을 발행하고 기존 노드 관측 계약으로 집계한다. 동일 스냅샷을 UI/알림/파일 집계가 소비; UI refresh마다 노드 fan-out/거래 DB scan 금지. 군 합계와 node별 값, 권위 UNKNOWN, 결측/시각을 함께 전달. 운영 명령은 traffic/configuration의 권위 상태에 연결하고 관측값 자체로 강제 종료/허가하지 않는다. 별도 모니터링 서버를 기본 요구하지 않는다.

**확장/검증:** 신규 승인 지표는 저카디널리티 descriptor 및 ring schema, Health 종류는 검사기 port, 제어는 기존 권위 명령 추가. 역순·중복·boot 전환·node 누락·slow health·관측 OFF·부하 분리. 대시보드/인스턴스/Adapter/서비스 통제에 같은 시각·단위·coverage를 표시한다.

#### A19 `notification` — 사건 전이·억제·발송 (D10 · P06/P09/P11)

**추천:** 승인 관측 snapshot/운영 사건의 조건 평가와 실제 발송을 분리한다. 전이·채널·기존 사건 ID 기반 중복 억제를 권위 계약에 연결; 승인 scheduler/작업 모델 및 별도 제한 전송 자원을 사용한다. channel strategy는 Slack/Mattermost 승인 범위, 보호 주소 참조 및 safe template만 받는다. 조건 시험은 무송신, 실제 시험은 승인된 선택 채널만; 알림 지연·실패는 업무 처리 결과에 영향 주지 않는다. UI poll에서 발송하거나 노드마다 독립 중복 발송하는 방식 금지.

**확장/검증:** 향후 승인 채널은 sender/schema/UI 조건만 추가. 발송 주기 미결을 임의 설정하지 않으며 다중 노드 중복·회복·억제·채널 장애·보호 URL 시험. 기존 알림 화면의 실제 조건과 발송 결과/시험 의미 유지.

**U69 추가:** Email·Webhook 채널, 실행 건 단위 레코드 오류 집계, 배치 사건 유형([§8.18](#818-통합-알림)).

### 7.3 실제 개발에 사용하는 흐름별 구현 지도

| 흐름 | 우선 구현 연결 | 실행 위치·실패 핵심 |
|---|---|---|
| 동기 HTTP | A05 → A06 → A03/A07/A10/A12/A13/A15 → A05 → A06 | 설정 조회 0 SQL, 필요한 권위 작업은 bounded worker; 네트워크 IO 중 DB lock 금지, timeout/partial send와 원격 UNKNOWN 분리 |
| 후보 편집·적용 | A04 → 소유 업무/A02/A09 → A08(해당 시) → A03 → A17(권위 transaction 참가) | 저장·승인·활성·ACK의 별도 상태; 실패 시 기존 활성/입력 보존, no-op/경합 재조회 |
| 비동기 실행·전달 | A14 → A06(동일 실행) → A13/A15 → A14 → A05(전달) | 내구 commit 전 접수 성공 금지, 전달 retry와 업무 재실행 분리 |
| 실시간 부하·장애 | A05/A06/A13 → A18 → UI/A19/파일 집계 | 5초 메모리 집계, 관측과 권위 분리, 미수집 표시, 업무 실패와 알림 실패 분리 |
| 보안 회수·키 교체 | A04/A10/A11 → 기존 권위 fence/A03/A05 → A17 | cache TTL을 회수 근거로 사용 금지, 이전 키/연결의 승인된 보존·폐기 |
| 기록·조회·다운로드 | A06/A14 → A15/A16/A17 → A04의 권한 범위 → A02 출력 | 필수 commit/선택 로그 분리, OFF/암호화 기록 당시 mode 유지, 일관된 보호 조회 |

위 화살표는 업무 연결 지점이며 정확한 선후 순서, 권위 transaction 또는 Java import 방향을 재정의하지 않는다. 기존 §1~3 및 01/03의 각 업무 흐름이 우선한다.

### 7.4 선택 비교와 개발 중 판단 규칙

| 결정 | 기본 추천 | 대안의 채택 조건 / 기각 이유 | 독립 비교 증거 |
|---|---|---|---|
| 프로세스 구조 | 단일 WAR, 업무별 모듈과 자원 격리 | microservice/별도 server는 배포·장애·운영 비용 증가, 승인 전 제외 | 재배포/기동/장애 격리, 변경 파일 범위 |
| 업무 I/O | **SCG Server Web MVC + 가상 스레드 + HC5 classic (04 U59)** | Non-blocking은 필수 아님. 자체 송신 handler는 [런타임 아키텍처](runtime-architecture.md) §3.4 반증 조건에서만; Servlet Async+HC5 Async는 가상 스레드 미달 시 재검토 | 동시 요청, slow stream, heap/FD, 취소, p95/p99 |
| 설정 읽기 | 전체 불변 root + 제한 보조 cache | 도메인별 TTL cache는 혼합 generation 및 DB 부하 위험 | 정상 설정 SQL 0, 세대/메모리/회수 race |
| 전역 제어 | 짧은 DB 권위 transaction, local fast rejection | 노드 예약 배분은 strict rolling/epoch/UNKNOWN/회수 증명 전 비활성 | 1/2/3/N 경합, DB 비용·초과 0, 장애 복구 |
| 작업 실행 | 기존 PostgreSQL durable queue + 제한 worker | 별도 MQ/scheduler는 운영 추가, 자동 retry 의미 중복 | claim race·commit/202·kill·중복 원업무 0 |
| 기록 | **Tier A만 DB commit, 필수·선택 기록은 로컬 내구 저널(fsync 그룹 커밋) + 일괄 적재 (04 U59)** | 거래당 DB commit은 부하 전파, 메모리 비동기는 유실 — 저널은 유실 0·지연 허용 ([런타임 아키텍처](runtime-architecture.md) §5) | crash/failover/spool full, 보호·필수 보존 |
| 정책/관리 | typed schema+소유 compiler/command, 공통 표시 UI | 무타입 workflow/만능 CRUD는 검증 누락·유지보수 폭증 | 새 타입 추가 diff, 기존 타입 회귀, Excel/복사/인가 |
| 조회/관측 | bounded query와 snapshot 공유 | 모든 원문·실시간 count DB scan 및 브라우저 전수 fetch 배제 | 쿼리 계획, 메모리/cardinality, UI 응답, 누락 구분 |

D01에서 자원 예산표는 기존 승인 수치/PoC 조건에 따라 `노드/자원 그룹/상한 단위/획득 위치/반환 위치/포화 처리/측정/소유자`를 채운다. 서로 다른 pool 상한의 합계가 노드/DB 예산을 초과하지 않도록 한다. D별 비교는 기존 P/S 시험을 재사용하고 동일 부하·설정·데이터로 결과를 비교한다. 성능만 개선되고 안전·원본 보존·운영 편의가 후퇴하면 채택하지 않는다. 계약 내 일반 구현 세부 선택은 해당 D 인계에 한 줄 근거를 남긴다. 권장 구조 자체에 실질적 이견이 있으면 REQUIREMENTS §4 C245에 따라 비교 근거와 영향을 제시하고 사용자 확인 후 적용한다. 독립 업무를 불필요하게 승인 대기로 중단하지 않는다. 제품 계약 변경은 기존 승인 절차 유지.

**C234 전체 실행 평면:** [통합 표준 §3.3](development-standards.md#33-전체-실행-평면-db-최소화-및-기능별-동기화-계약-c234)을 단일 원천으로 사용한다. Q0~Q5의 DB 접근 사유와 19개 모듈 cache/권위/UI, 노드군 접속·수집 예산을 기존 소유권 및 48개 원천과 함께 적용한다. 새 DB 권위 또는 별도 캐시 모듈을 생성하지 않는다.


**C235~C237 인스턴스 용량 projection:** [용량 보호 §5.6](adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237) NC01~17. operations의 공유 순수 계산기/관측 공급자, configuration 세대 및 traffic 권위 조회를 분리한다. UI 계산을 신규 허가에 사용하지 않으며 membership 증감은 공통 snapshot 입력 변경이다.

### 7.5 운영 보호·사전 설정·파일 로그 상세 연결 (C239~C242)

[용량 §5.7~5.8](adapter-capacity-contract.md)의 OP01~16을 기존 A01~A19 모듈에 배정한다. 특히 A01~A03 bootstrap/adapter/configuration은 0대와 결측 분리, DNS 수명·readiness를, traffic은 물리/업무/공유/군의 같은 단위 permit 및 장애 복구를, operations는 메모리 snapshot 기반 편중/시각/원인 후보를, logconfig/transaction/audit는 [FL01~06](operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241)를 적용한다. DB 권위 최적화 OP16은 안전 검증 및 승인 전 초기 구현 대체 금지. 추천 구현 변경 시 불변 계약·비용·시험 근거를 D별로 기록한다.

파일 로그의 실제 경로·회전은 [FL06](operational-ui-contract.md#fl06-파일명식별자시각-계약-c242) 단일 계약을 따른다.

**C246~C249 모듈 연결:** approval/configuration/admin/apicatalog의 공통 승인 정책과 operations/adapter/bootstrap의 노드별 listener/pool lifecycle은 [AP01~LC02](operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248) 적용. 새 거래 경로 DB 조회 금지.

**C250 공통 lifecycle:** [통합 표준 §3.1.1](development-standards.md#311-공통-설정-동기화-및-안전-폐기-c250) SD09를 configuration/admin 및 업무 owner에 적용. D02 공통 판정, D10 기존 동기화와 실제 ACK, D11 공통 UI.

**공통 실행 보호 비용:** [C261 단일 컨테이너 보호 계약](adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)의 승인 scope handle·단계별 local credit/owner·권위 검증·비동기 관측과 정상 성능 목표를 공통 실행기에 적용한다. 기존 실행 경계/UNKNOWN/필수 권위는 유지하며 신규 거래별 SQL/외부 조회·전체 순회 금지.

## 8. 거래 실행 계약 — 처리 단계·파일·DB·스케줄·재처리 (04 U69·U89)

요청·메시지를 받는 거래(§2.1~§2.9)와 같은 WAR·같은 공통 엔진·같은 거래 정의 위에 **처리 단계가 있는 거래**(파일·DB를 읽어 오거나 TCP Polling으로 받아 단계별로 처리)와 **실행 계기**(스케줄·수동·On-Demand·선행 거래 연계·재처리)를 얹는다. 실시간 거래와 배치 거래를 나눠 정의하지 않는다(04 U89). 새 업무 엔진·새 메뉴 체계를 따로 만들지 않고, 인증·추출·검증·값 설정·라우팅·미터링·추적·로그 보호·알림·설정 수명주기는 기존 모듈을 그대로 쓴다. 이 절이 처리 단계 거래·실행 계기의 **단일 원천**이며 화면은 [관리 UI §U69·U89](admin-ui-architecture.md#거래-실행-화면-u69u89), 저장은 [DB-UI 대응](db-ui-mapping.md), 기술은 [런타임 §3.7](runtime-architecture.md#37-파일db스케줄-연계--검증된-라이브러리-조합-04-u69)이 맡는다.

### 8.0 선택적 구성 원칙 — 지원한다 ≠ 반드시 쓴다

| 구분 | 규칙 |
|---|---|
| 편의·업무 옵션 | 선행·후행 SQL, 파일 검증, CHK, 스케줄, 캘린더, 선행 거래, 알림, 재시도, 전문 검증, 값 설정, 자동 차단, 파일 이동·이름 변경·보관은 **끄는 것이 기본**이다. 끈 기능은 입력 칸을 보이지 않고, 저장하지 않고, 실행·스레드·풀·스케줄 등록을 만들지 않는다(미사용 자원 0) |
| 조건부 필수 | 고른 처리 방식에 꼭 필요한 값만 요구한다. 예: DB 조회 업무 → SRC 조회 SQL, DB 반영 업무 → TGT 반영 SQL, 결과 반영 사용 → 레코드 식별 열, SFTP → 호스트 키 |
| 끌 수 없는 안전장치 | 권한·감사, SQL 바인딩, 실행 소유권(중복 실행 방지), 원자적 작업 선점, 레코드 식별 연결, 파일 수집 완료 확인, 원본 삭제 전 전송 확인, 자원 상한(풀·큐·디스크·건수·시간), 비밀 보호. 이 값들은 안전한 기본값으로 항상 동작하고 화면에서 끄는 칸이 없다 |
| 상속과 재정의 | 공통 기본값(환경) → 업무 유형 기본값 → 업무별 재정의 순서로 실효값을 정한다. 상세 화면은 **실효값과 출처**를 함께 보인다 |
| 사전 검증 | 저장·승인 신청·적용 전에 옵션 의존성(예: 실패 후행 SQL은 결과 반영 사용 시에만)과 충돌(예: 병렬 실행 + 작업 선점 없음)을 서버가 다시 검사하고 거절 사유를 칸 옆에 보인다 |

### 8.1 세 축과 지원 조합

연계 방식(전송)·실행 계기(언제)·전문 형식(무엇)은 서로 독립 설정이다. 거래 정의는 실행 계기를 갖지 않고, 같은 정의를 여러 계기가 재사용한다(04 U89). 프로토콜 특성을 억지로 공통화하지 않는다.

| 축 | 값 | 소유 |
|---|---|---|
| 연계 방식 | HTTP/HTTPS · TCP(TLS·mTLS) · Kafka · RabbitMQ · **SFTP · 로컬 디렉터리 · JDBC** | A05 `adapter`(`jdbc`·`file` 하위 패키지 추가) |
| 실행 계기(공통 코드 `TRIGGER_TYPE`) | 요청 수신 · 메시지 수신 · 스케줄 · 수동 · On-Demand · Polling · 선행 거래 연계 · 재처리 | 요청·메시지 수신 = A06 `gateway`(SCG Server Web MVC)·Camel 수신 경로, 그 외 = A14 `asyncjob`(실행 엔진). 실행 계기만으로 실시간/배치를 단정하지 않고 거래의 처리 특성(동기·비동기, 단건·다건, 파일·청크)과 실행 정책으로 실행 자원(업무 Connector·실행 풀·전송 풀)을 고른다 |
| 전문 형식 | JSON · XML · TEXT · 고정길이 · 구분자 · Binary · **EDI(EDIFACT·X12)** · DB 레코드 · 파일 | A12 `policy` |

**거래 정의 하나와 처리 방식(U76·U89):** 모든 거래는 [거래 등록 관리] 한 목록·한 등록 흐름에서 등록하고 거래 코드는 `TRX-시스템-4자리` 하나다(JOB- 채번 없음, 번호 공동). 거래 정의 = SRC → (처리 단계) → TGT이며, 처리 방식(공통 코드 `TRADE_KIND`)은 SRC·TGT로 정해진다: 요청·메시지를 받는 SRC(HTTP·TCP Server·Kafka·RabbitMQ, 16개 조합 §2.2.1)는 **동기 요청·응답 / 비동기 / 메시지 수신**, 파일·DB를 읽어 오는 SRC와 TCP Polling은 **처리 단계**(유형 `JOB_TYPE` = DB → DB · DB → 송신 · DB → 파일 · 파일 → DB · 파일 → 파일 · TCP Polling, 서버가 SRC·TGT로 계산하며 입력값을 믿지 않는다). 파일·JDBC 통신 설정은 처리 단계 거래의 SRC/TGT로만 쓰고 요청·메시지 거래의 SRC/TGT로는 거절한다(단건·엑셀·이관·적용 모두). **저장:** 거래 기본 정의 하나(거래 코드·이름·SRC·TGT·처리 방식·사용·개정)에 처리 방식별 상세(수신 경로·정책 / 처리 단계·SQL·파일·실행 제어)를 상세 테이블로 분리한다. 하나의 거대 테이블·만능 실행 엔진으로 합치지 않는다([03 §6](db-ui-mapping.md)). **거래 우선:** 실행 요청(요청 수신을 뺀 모든 계기: 스케줄 회차·수동·On-Demand·Polling·선행 연계·재처리)의 대상은 등록·적용된 거래만이며, 미등록·미사용·미적용 대상은 실행 전에 거절하고 사유를 요청자(화면·Client·스케줄 실행 이력)에 돌려준다(스케줄 저장 시에도 같은 검사). **거래 로그:** 모든 실행은 거래 ID(U70)를 받아 [거래 로그 조회]에 같은 목록으로 한 건 남고 실행 계기·실행 주체를 함께 기록한다(처리 단계 거래 상세는 실행 건 `job_run`으로 연결). 필수 실행 상태는 거래 로그와 별개로 `job_run`에 권위 기록한다. 실행되지 않은 건너뜀 회차는 거래가 아니므로 거래 로그를 만들지 않는다. 거래 코드·거래 ID·실행 ID(RUN-)는 서로 독립이며 스케줄 ID·실행 ID·거래 ID·원 실행 ID가 서로 연결된다.

| 업무 유형 | SRC | TGT | 처리 단위 | 완료 기준(성공 확정) |
|---|---|---|---|---|
| DB → DB | JDBC | JDBC | 레코드(청크 커밋) | TGT 커밋 확인 + (결과 반영 사용 시) SRC 결과 갱신 확인 |
| DB → 송신 | JDBC | HTTP · TCP · Kafka · RabbitMQ | 레코드 1건 = 거래 1건 | HTTP 계약 상태 · TCP 성공 응답 코드 · Kafka acks=all · RabbitMQ publisher confirm |
| DB → 파일 | JDBC | SFTP · 로컬 | 파일 | 임시 이름 전송 → 크기·Checksum 확인 → 최종 이름 전환 (+완료 CHK) |
| 파일 → DB | SFTP · 로컬 | JDBC | 파일 안 레코드(청크 커밋) | 파일의 전체 레코드 처리 결과 확정 + 원본 처리 |
| 파일 → 파일 | SFTP · 로컬 | SFTP · 로컬 | 파일 | 최종 이름 전환 확인 (+완료 CHK) → 원본 처리 |
| TCP Polling | TCP(능동 요청) | JDBC · HTTP · Kafka · RabbitMQ · 파일 | 응답 전문 1건 | TGT 완료 기준과 같음 |

파일 → HTTP/TCP/메시징 송신, DB 복제·CDC, 범용 ETL 변환, MFT 서버(외부가 JAG에 접속하는 SFTP 서버), FTP·FTPS(평문·레거시 프로토콜, 04 U72), 임의 스크립트 실행은 범위 밖이다.

### 8.2 공통 실행 엔진 (A14 `asyncjob` 확장)

**거래 실행 통합 경계(04 U81·U89):** 모든 실행(요청 수신·메시지 수신·스케줄·수동·On-Demand·Polling·선행 거래 연계·재처리)은 [거래 등록 관리]에 등록되고 적용된 거래 버전을 활성 스냅샷에서 찾은 뒤에만 시작한다(없으면 시작 거절·실행 이력에 사유). 공통 엔진이 제공하는 것 = 거래 ID 생성기(§8.3.1)·인증/인가·정책·설정 스냅샷·추적 문맥(`TransactionContext`)·오류/결과 코드·감사/운영 통제(사용 중지·서비스 통제)·최소 거래 이력·통계 차원. 실행 모듈이 소유하는 것 = 실시간은 수신 리스너·소비자와 동기 응답, 배치는 실행 선점(`job_run`)·청크/파일/레코드 단위 결과·재처리·대사. 범용 상태 머신을 만들지 않으며 상태는 실행 모듈마다 자기 의미로 둔다(실시간 = 거래 결과, 배치 = 아래 실행 건 상태). 공통 엔진은 실행 모듈에 문맥·정책·기록 경계만 주고 실행 순서를 대신 정하지 않는다.

- **실행 건(run):** 스케줄·수동·On-Demand·Polling·선행 거래·재처리는 모두 같은 실행 건 모델과 같은 소유권·중복 방지 엔진을 쓴다. 실행 ID `RUN-yyyyMMdd-노드코드-순번`.
- **상태:** 예정 → 대기 → 실행 중 → (부분 성공 | 성공 | 실패 | 결과 불명) / 재처리 대기 / 중지 요청 → 중지 / 취소. 확인되지 않은 외부 업무를 성공·취소 완료로 표시하지 않는다. **중지**는 다음 청크·파일부터 멈추는 것이고 이미 외부로 보낸 거래를 되돌리지 않는다.
- **소유권:** 실행 건 행(`job_run`)을 실행 키 고유 제약으로 한 번만 만든다. 실행 노드는 임대(lease, 30초, 10초마다 Heartbeat)와 **세대 번호(fencing token)**를 받는다. 임대를 잃은 실행자는 다음 단계 전에 멈추고, 늦게 도착한 결과는 세대 번호가 다르면 반영하지 않는다(§8.2.1·§8.6).
- **장애 인계:** 임대가 만료된 실행 건은 다른 노드가 세대 번호를 올려 넘겨받고 **마지막 확정 단계 다음부터** 재개한다. 결과가 확정되지 않은 레코드·파일은 재실행하지 않고 결과 불명 확인(대사)으로 보낸다.
- **중복 실행 금지가 기본:** 같은 업무의 실행 중 건이 있으면 새 실행은 건너뜀(기본)·대기 1건·병렬 중 하나를 업무별로 고른다(실행 계기와 무관, §8.2.1). 병렬은 명시 허용 + 최대 동시 실행 수(1~8) + 작업 범위 분리 키(예: 지점 코드)가 있어야 저장된다.
- **요청 처리 보호:** 처리 단계 거래는 전용 실행 풀(노드당 상한, 기본 4)과 업무별 동시 실행 한도 안에서만 돈다. 요청·메시지 거래의 노드 입장 혼잡이 기준을 넘으면 새 청크·새 파일 착수를 늦춘다(배치가 양보). JDBC 연결 풀·파일 임시 디스크는 Adapter별로 분리한다.
- **DB 사용 경계:** 업무 정의·스케줄·캘린더는 설정 스냅샷(메모리)에서 읽는다. 거래마다 설정 SQL을 하지 않는다. JAG DB 쓰기는 실행 건 생성·임대 갱신·단계 확정·레코드/파일 결과(청크 단위 일괄)만 한다.

### 8.2.1 다중 인스턴스 실행 권위 — 같은 업무는 한 곳에서만 (04 U74)

2대 이상 Active-Active에서 모든 인스턴스의 스케줄러가 돈다. 스케줄 전용 서버는 없고, 서버를 더하거나 빼도 설정을 바꾸지 않는다. **같은 회차는 한 인스턴스만, 같은 업무는 정책이 허용한 수만큼만** 실행한다. 권위는 기존 공용 PostgreSQL 하나이고 Redis·etcd·ZooKeeper 같은 추가 인프라는 쓰지 않는다(필요성 없음, [런타임 §2.3](runtime-architecture.md#23-재평가--spring-batchspring-integrationquartzshedlock-04-u71)).

**책임 분리.** 세 책임은 서로 다른 소유자가 진다.

| 책임 | 소유자 | 하는 일 | 하지 않는 일 |
|---|---|---|---|
| 회차 발생 | 각 노드의 스케줄러(`CronExpression` + `ThreadPoolTaskScheduler`, 메모리 스냅샷) | 실행 키를 만들어 실행 엔진에 요청 | 실행 상태 보관, 잠금 |
| 실행 소유권 | 실행 엔진(A14 `asyncjob`)의 `job_run` 행 하나 | 원자적 생성·임대·Heartbeat·세대 번호·인계 | 업무 데이터 처리 |
| 업무 처리 결과 | 실행 단계(§8.5~§8.8) | 청크·파일·레코드 결과를 세대 번호 조건으로 확정 | 소유권 판단 |

**실행 키와 원자적 생성.** 모든 실행 계기가 같은 진입점(`JobRunService.request`)과 같은 문장을 쓴다. 단순 SELECT 후 INSERT·UPDATE는 쓰지 않는다.

| 실행 계기 | 실행 키(`run_key`) |
|---|---|
| 정기·영업일 스케줄 | `SCH:{스케줄 ID}:{보정 후 회차 시각}` — 캘린더 보정으로 두 회차가 같은 시각이 되면 키도 같아 한 번만 실행 |
| 관리자 수동 실행 | `MAN:{요청 멱등 키}` |
| HTTPS On-Demand | `OND:{Client ID}:{멱등 키}` |
| 선행·후행 거래 | `CHN:{선행 실행 ID}` |
| TCP·SFTP·로컬 파일·DB Polling | `POL:{업무 ID}:{주기 시작 시각}` |
| 장애 복구·재처리 | `RPR:{원실행 ID}:{재처리 요청 ID}` |

1. 한 트랜잭션에서 슬롯 번호마다 `SAVEPOINT` → `INSERT INTO job_run(…, run_key, request_digest, job_revision, slot_no, state='RUNNING', owner_node, owner_boot, fence=1, lease_until=now()+30s) ON CONFLICT (job_id, run_key) DO NOTHING RETURNING run_id`를 시도한다. 두 충돌은 따로 구분된다: **반환 없음** = 같은 실행 키(이미 다른 노드·같은 요청이 만듦) → 기존 실행 ID를 돌려준다(같은 키·다른 `request_digest`면 `409 RUN_KEY_REUSED`). **고유 위반(23505, 부분 고유 색인 `UQ(job_id, slot_no) WHERE state IN ('RUNNING','STOP_REQUESTED')`)** = 그 슬롯이 사용 중 → `ROLLBACK TO SAVEPOINT` 후 다음 슬롯. DB 제약: 실행 상태(`RUNNING`·`STOP_REQUESTED`)는 `slot_no`·`owner_node`·`owner_boot`·`lease_until`이 모두 NOT NULL이어야 하고(`CHECK`), `SKIPPED`·`WAITING`은 `slot_no` NULL, `slot_no BETWEEN 1 AND 8`. 허용 슬롯 수는 실행 건에 기록한 활성 업무 정의 revision(`job_revision`)의 값이며 엔진이 1..N만 시도한다(정의에서 N을 줄이면 진행 중인 높은 슬롯은 끝까지 가고 새 실행만 줄어든다). 상태 전이(대기 → 실행, 실행 → 종료)는 표에 있는 전이만 조건부 UPDATE로 한다. 동시 실행 금지(기본)는 슬롯이 1개, 병렬은 업무에 허용한 최대 동시 실행 수(2~8)만큼 슬롯을 차례로 시도한다. 병렬 슬롯 번호는 작업 범위 분리 키의 해시 구간과 1:1이어서 두 실행이 같은 레코드를 보지 않는다.
2. 반환이 없으면 같은 회차는 조용히 끝낸다(이미 다른 노드가 맡음). 다른 실행 계기나 다음 회차가 실행 중인 업무와 부딪힌 경우는 업무의 '이전 실행 미완료 시' 정책을 적용한다. **건너뜀(기본)** = 슬롯 없는 `job_run`(상태 '건너뜀', 막은 실행 ID 기록)을 남긴다 — 이것이 화면의 중복 실행 방지 내역이다. **대기 1건** = 부분 고유 색인 `UQ(job_id) WHERE state='WAITING'`으로 대기 행 하나만 두고, 앞 실행을 끝내는 같은 트랜잭션에서 대기 행을 실행 중으로 올린다. 두 번째 대기 요청은 건너뜀으로 남는다.
3. 수동 실행·On-Demand·재처리도 이 규칙을 그대로 따른다. 관리 화면·거래·CLI에 이 검사를 건너뛰는 옵션은 없다. 수동 실행이 막히면 `409 JOB_ALREADY_RUNNING`과 실행 중인 실행 ID·인스턴스를 돌려준다.
4. 스케줄 회차는 `schedule_fire`(스케줄 ID + 회차 시각 고유)를 같은 트랜잭션에서 함께 만든다. 요청을 받는 거래를 대상으로 한 스케줄도 회차 확보는 같고, 거래는 수신 후 공통 처리 사슬의 내부 진입점이 처리한다(자기 HTTP·TCP 호출 없음, §8.11).

**임대·Heartbeat·세대 번호.** 시각 비교는 모두 DB 시각으로 하고 노드 시계는 쓰지 않는다. 임대 판정에는 트랜잭션 시작 시각인 `now()`가 아니라 **실제 DB 시각 `clock_timestamp()`**를 쓴다(04 U87 BE-06): 행 잠금을 기다리는 동안 임대가 만료되면 PostgreSQL이 잠금 확보 뒤 조건을 다시 평가할 때 실제 시각으로 다시 판정되어야 하기 때문이다. Heartbeat·인계 문장은 자동 커밋 단일 문장, `lock_timeout` 2초·`statement_timeout` 3초로 실행한다.

| 항목 | 값 | 이유 |
|---|---|---|
| 임대(lease) | 30초 | 소유권 유효기간 |
| Heartbeat | 10초마다 노드의 실행 건을 한 문장으로(아래 `now()`는 모두 `clock_timestamp()`로 실행한다): `UPDATE job_run j SET lease_until=now()+30s, heartbeat_at=now() FROM (VALUES (:run1,:fence1),(:run2,:fence2),…) v(run_id,fence) WHERE j.run_id=v.run_id AND j.fence=v.fence AND j.owner_node=:me AND j.owner_boot=:boot AND j.state IN ('RUNNING','STOP_REQUESTED') AND j.lease_until > now() RETURNING j.run_id, j.state` — 실행마다 자기 세대 번호로 비교한다 | 보낸 실행 중 **반환에 없는 실행은 즉시 자기 정지**(소유권 상실). `lease_until > now()` 조건 때문에 이미 만료된 소유자는 연장으로 되살아나지 못하고, 다시 하려면 인계 문장(세대 +1)을 거쳐야 한다. 돌려받은 상태가 '중지 요청'이면 다음 단계 전에 멈춘다 |
| 자기 정지 | 마지막 갱신 성공 후 20초(단조 시계)가 지나면 새 청크·새 파일·새 송신을 시작하지 않는다. 기준 시각은 성공한 Heartbeat를 **보낸** 시각이다 — 늦게 도착한 응답으로 임대를 연장한 것으로 보지 않는다(요청 후 10초 넘어 온 성공 응답은 연장으로 치지 않음) | 관리 DB에 닿지 않으면 소유권을 확인할 수 없으므로 멈춘다 |
| 인계 가능 | `lease_until + 5초` 이후 | 이전 소유자가 자기 정지할 여유 15초를 보장 |
| 세대 번호(fencing token) | `fence BIGINT`, 생성 시 1, 인계마다 +1 | JAG 쓰기(단계 확정·레코드·파일 결과·체크포인트)는 전부 `AND fence=:fence` 조건. SRC 결과 갱신 SQL은 `:runId`·`:fenceToken` 조건을 권장 |

Heartbeat는 위처럼 노드마다 한 문장으로 묶어 DB 호출을 실행 수와 무관하게 10초에 1회로 묶는다. 임대 비교·인계 판단은 DB 시각(`now()`), 자기 정지는 JVM 단조 시계(`System.nanoTime`)로 따로 판단한다 — DB 시각 변경·failover와 노드 GC 정지가 서로를 가리지 않게 하기 위해서다. 업무 정의·스케줄은 메모리 스냅샷에서 읽는다. 외부 거래·파일 전송·TGT 처리 동안 JAG DB 트랜잭션이나 행 잠금을 잡지 않는다(짧은 확정 트랜잭션만).

**장애 감지와 인계.** 노드마다 Heartbeat 주기에 맞춰 `lease_until < now() - 5초`인 실행 건을 찾고 `UPDATE job_run SET owner_node=:me, owner_boot=:boot, fence=fence+1, lease_until=now()+30s, takeover_count=takeover_count+1 WHERE run_id=:run AND fence=:old AND owner_boot=:oldBoot AND state IN ('RUNNING','STOP_REQUESTED') AND lease_until < now() - interval '5 seconds' RETURNING fence`(인계 사건 `job_run_event`를 같은 트랜잭션에 기록)로 넘겨받는다(한 노드만 성공). 한 번에 넘겨받는 수는 노드당 2건이고, 실행 풀에 여유가 있는 노드만 시도한다. 인계는 처음부터 다시 하지 않는다.

| 대상 | 인계 후 처리 |
|---|---|
| 확정된 청크·파일·레코드 | 다시 처리하지 않는다. 체크포인트(`job_run.checkpoint`, 세대 번호 조건으로 청크 확정과 같은 트랜잭션에 기록) 다음부터 이어 간다 |
| DB TGT 커밋 응답 전 끊김 | 처리 증거(TGT 고유 키·UPSERT·처리 증거 표)로 확인한다. 확인되면 성공, 확인할 수 없으면 결과 불명(§8.7). 자동 재반영 없음 |
| 파일 TGT | 임시 이름에 실행 ID·세대 번호를 넣는다. 최종 이름 전환 직전에 **전환 의도**(최종 이름·크기·Checksum)를 세대 번호 조건으로 기록한다(04 U87 BE-07). 인계 후: 최종 이름 파일이 크기·Checksum과 맞으면 성공 확정. 전환 의도가 없고 임시 파일만 있으면 미전환이 확실하므로 임시 파일을 지우고 다시 보낸다. **전환 의도가 있는데 최종 파일이 없으면** 상대가 이미 가져가 지웠을 수 있으므로 결과 불명으로 두고 자동 재송신하지 않는다 — 상대 수신 확인(완료 표시 파일·수신 확인 디렉터리) 또는 합의한 중복 방지 키(파일 이름 규칙)가 업무에 명시된 경우에만 그 증거로 성공·재송신을 정한다 |
| HTTP·TCP·Kafka·RabbitMQ 송신 | 송신 의도만 있고 결과 증거가 없는 레코드는 결과 불명. 상대가 멱등 키를 지원한다고 업무에 명시한 경우에만 같은 멱등 키로 재송신한다. 확인할 수 없으면 자동 재송신하지 않는다 |
| 이전 소유자가 복구된 경우 | Heartbeat·확정 쓰기가 세대 번호 불일치로 0건 → '소유권 상실'을 기록하고 즉시 멈춘다. 늦게 도착한 결과는 반영하지 않는다 |

**세대 번호가 막는 것과 못 막는 것(정직한 한계).** 세대 번호는 JAG DB 쓰기와, 조건을 받아 주는 SRC 결과 갱신만 막는다. 외부 HTTP·TCP 송신, 메시지 발행, 원격 파일 이름 바꾸기, 외부 DB 커밋 같은 **외부 부작용을 되돌리거나 막지 못한다.** 그래서 ① 외부 부작용마다 직전에 송신 의도(대상·레코드·멱등 키)를 기록하고 직후 결과 증거를 확정한다. ② 송신 직전 '송신 관문'에서 단조 시계로 마지막 갱신 후 20초가 넘었으면 보내지 않는다. ③ 그래도 관문 통과 직후의 긴 GC·네트워크 정지로 이전 노드가 늦게 보낼 가능성은 0으로 만들 수 없다. 상대가 멱등 키·조건부 갱신·결과 조회를 제공하지 않으면 그 업무는 "중복 0"을 주장하지 않고, 인계 시 해당 레코드·파일을 결과 불명으로 두고 자동 재송신하지 않는다(화면·문서에도 같은 표현). 외부 DB TGT가 `:fenceToken`을 원자 조건으로 쓸 수 없는 경우도 같다 — 서로 다른 DB의 커밋을 한 로컬 트랜잭션으로 표현하지 않는다.

**파일 수집과 Camel 기능의 경계(04 U73·U74).** Camel `readLock`은 '상대가 쓰기를 끝냈는가' 판단에만 쓰고 분산 소유권을 대신하지 않는다(소유권은 `job_run`). 멱등 키는 원격 경로만이 아니라 `Adapter ID + 정규화 경로 + 크기 + 수정 시각 + (설정 시) SHA-256 + 완료 확인 증거`다. JAG `IdempotentRepository`는 `job_run_file`을 저장소로 쓰며 `add`는 '수집 예약', `confirm`은 JAG가 파일 결과를 확정한 뒤에만 하고, Camel이 실패로 `remove`를 불러도 이미 확정됐거나 결과 불명인 파일은 지우지 않는다(다시 보내지 않음). 원본 이동·삭제(`move`·`delete`)는 Camel 자동 옵션이 아니라 JAG 단계로, 세대 번호 확인 후에만 한다. 임시 이름의 실행 ID·세대는 원격 rename 자체를 막지 못하므로 최종 이름·크기·해시 대조가 성공 증거다. CHK 실패는 CHK만 다시 만든다.

**거래 대상 스케줄·On-Demand의 crash 구간(A11).** 회차 확보(`schedule_fire`)와 실행 예약(`job_run` 또는 거래 대상의 송신 의도)은 같은 트랜잭션에서 만든다. 거래 대상은 `outcome`을 `INTENT`(의도 기록) → `DISPATCHED`(내부 진입점이 공통 처리 사슬로 TGT에 실제로 보냄)로 나눈다. **거래 ID는 의도를 기록할 때 미리 채번해 회차와 같은 트랜잭션에 저장**하고 공통 경로는 그 ID로 처리한다(04 U87 BE-07: 보낸 뒤 거래 ID 기록 전에 죽으면 같은 회차를 다시 보내는 구간을 없앤다). 재기동 후 `INTENT` 회차는 그 거래 ID의 저널·거래 기록을 확인한다 — 기록이 없으면 미송신 확정이므로 소유권·재시도 상한을 확인하고 한 번 보낸다. 송신 시작 기록은 있고 결과가 없으면 결과 불명(거래 로그 UNKNOWN)으로 두고 자동 재송신하지 않는다(상대가 같은 키로 중복을 막는다고 업무에 명시한 경우만 재송신). 성공이 확인되면 다시 보내지 않고 빠진 후속 기록만 채운다. On-Demand는 같은 Client·멱등 키 재요청이면 이전 실행 ID를, 같은 키·다른 요청 내용이면 409를 돌려준다. 회차 계산 기준은 스케줄·캘린더의 **활성 revision**이고 회차 키에 넣지 않는다 — 개정 후에도 같은 시각 회차는 같은 키라 두 번 실행되지 않는다. 시계 역행은 DB 시각 기준 회차 확보라 영향이 없다.

**두 실행 권위의 분담.** 예약·Polling·파일·DB 업무는 `JobRunService`(`job_run`), 비동기 거래 접수·Callback은 기존 `async_job`이 권위다. 같은 부작용을 두 엔진이 예약하지 않는다: 거래 대상 스케줄은 회차만 `schedule_fire`에 두고 거래 자체는 게이트웨이 공통 경로(비동기 거래면 `async_job`)가 맡으며 거래 ID·원거래로 연결한다. `autoStartup=false`는 JOB이 소유한 Polling Consumer에만 해당한다 — 실시간 Kafka·RabbitMQ·TCP 수신 Listener는 계속 상시 동작한다.

**관리 DB 장애.** 실행 중 업무는 자기 정지 규칙으로 멈추고, 스케줄러는 회차를 만들지 못해 새 실행이 생기지 않는다. 복구되면 누락 회차 정책(§8.11)과 인계 규칙이 적용된다. 실시간 게이트웨이 거래는 DB 장애와 무관하게 계속된다(배치 거래는 전용 실행 풀과 JDBC 풀을 쓴다).

**분산과 폭주 방지.** 서로 다른 업무는 여유 있는 노드가 가져간다. 회차가 오면 실행 풀에 여유가 있는 노드만 생성을 시도하고, 0~300ms 무작위 지연에 사용 중 비율만큼 지연을 더해 한가한 노드가 먼저 가져가게 한다. 한 틱에 시도하는 회차 수와 재시도는 상한·지수 지연(지터 포함)을 둔다. 실시간 HTTP 요청과 Kafka 파티션 병렬 처리는 이 실행 권위의 대상이 아니다(전역 잠금 없음).

**오픈소스 경계.** Camel Consumer는 독립 Polling을 하지 않는다(`autoStartup=false`). Polling은 JAG 스케줄러의 회차가 소유권을 얻은 뒤 그 실행 안에서 `ConsumerTemplate`로 한 번 수행한다(§1.3, [런타임 §2.5](runtime-architecture.md#25-통합-연계-엔진--apache-camel-선택적-결합-04-u73)). Camel 클러스터 Route 정책·Quartz 클러스터·ShedLock은 쓰지 않는다(이중 권위·세대 번호 없음, [런타임 §2.3](runtime-architecture.md#23-재평가--spring-batchspring-integrationquartzshedlock-04-u71)).

**기록과 화면.** 소유권 사건은 `job_run_event`(생성·건너뜀·대기·Heartbeat 실패·자기 정지·임대 만료·인계·세대 불일치 거절·중지 요청·재개)에 남기고, [실행 현황 조회] 상세의 '실행 소유권·인계 이력'과 목록의 실행 인스턴스·상태로 보인다(02, [관리 UI 아키텍처](admin-ui-architecture.md#거래-실행-화면-u69u89)).

**필수 검증(MI-01~MI-17).** 단일 서버 정상 실행 · 2대·3대 동일 회차 동시 발생 · 같은 업무 단일 실행 · 다른 업무 분산 · 실행 중 강제 종료 · 실행 노드 네트워크 단절 · 관리 DB 장애·복구 · 임대 만료·인계 · 이전 노드 복구 후 중복 처리 시도 · 스케줄과 수동 실행 동시 요청 · 이전 회차 실행 중 다음 회차 · 스케줄과 On-Demand 중복 · TGT DB 커밋 직후 장애 · 파일 최종 이름 전환 직후 장애 · 결과 불명 복구 · 다중 인스턴스 설정 변경·재기동 · 스케줄 집중 중 게이트웨이 성능. 실행 소유권 단일성, 업무 유실 없음, 중복 처리 없음, 장애 복구, 데이터 정합성을 각각 따로 판정한다. 실행 시점은 J3(단계 3) 묶음이고 실제 PostgreSQL·실제 다중 노드로 한다(REQUIREMENTS §0.1.1).

### 8.3 식별자와 거래 추적

| 식별자 | 규칙 |
|---|---|
| 거래 ID | **모든 거래가 처리 시작 전에 확보**한다(HTTP·TCP·Kafka·RabbitMQ 수신·송신, TCP Polling, 파일, DB 레코드, 스케줄·수동·On-Demand·선행/후행·재처리). 형식 `YYYYMMDDHH24MISSsss-{인스턴스 ID}-{SEQ5}`, 공통 생성기(§8.3.1)가 노드 메모리에서 만든다 |
| 실행 ID | 실행 건 단위. DB 배치는 실행 ID ↔ 레코드별 거래 ID(또는 하위 순번), 파일 배치는 실행 ID ↔ 파일별 결과를 연결 |
| 상위 거래 ID | 선행 거래 → 후행 거래, 실행 → 레코드 거래 연결 |
| 원거래 ID | 재처리는 기존 기록을 덮어쓰지 않고 새 거래 ID를 만들어 원거래 ID로 잇는다 |
| 레코드 식별자 | 업무에 지정한 고유 열(복합 가능)의 값. 결과 반영·재처리·대사의 연결 키 |
| 파일 식별자 | 경로 해시 + 크기 + 수정 시각 + (선택) SHA-256 |
| 외부 거래 ID | SRC Header·전문에서 추출한 기존 값(§2.6, [값 추출 관리]의 거래 ID 항목). 유효해도 거래 ID를 대신하지 않고 별도로 보존·검색한다. 그래서 SRC가 같은 값을 다시 보내도 내부 거래 식별은 겹치지 않는다 |
| 인스턴스 ID | 거래를 처리한 노드. 기동 설정 값(§8.3.1) |

#### 8.3.1 공통 거래 ID 생성기와 로그 추적 (04 U70)

| 항목 | 계약 |
|---|---|
| 형식 | `YYYYMMDDHH24MISSsss-{인스턴스 ID}-{SEQ5}`. 예: `20261213002955123-JAG-01-00042`. 앞 17자리 시각 + 끝 5자리가 고정 길이라 가운데 인스턴스 ID에 `-`가 있어도 그대로 나눌 수 있다. SEQ5 = **부팅 세대 1자리(0~9) + 밀리초 내 순번 4자리(0000~9999)**(04 U81, 길이·형식 불변) |
| 시각 기준 | 고정 오프셋 시간대 `jag.transaction-id.zone`(기본 `+09:00`). 서머타임이 있는 지역 시간대는 같은 시각 문자열이 두 번 생겨 중복 위험이 있어 기동 시 거절한다. 로그 본문 시각은 계속 UTC ISO-8601이다 |
| 인스턴스 ID | 기동 설정 `jag.instance.id`(환경 변수 `JAG_INSTANCE_ID`). 기존 `nodeCode`(파일 로그 경로·인스턴스 관리 표시)와 같은 값이다. 허용 문자 영문 대소문자·숫자·`_`·`-`, 1~32자, 첫 글자는 영문·숫자, `-` 연속·끝 `-` 금지. 대소문자만 다른 값은 같은 값으로 보고 중복 검사한다 |
| 미설정 | 다른 활성 인스턴스가 없을 때만 `DEFAULT`로 기동한다. 다중 인스턴스(다른 노드가 하트비트 중)에서는 미설정·`DEFAULT`·중복 ID 모두 **기동 거절**(인스턴스 등록 행의 하트비트·boot ID로 판정) |
| 채번 | 노드 메모리의 원자 변수 하나(`AtomicLong`, 상위 = 밀리초, 하위 = 순번)를 CAS로 올린다. 거래별 DB 조회·잠금 없음. 한 밀리초에 순번 9,999를 넘으면 다음 밀리초까지 기다린다(인스턴스당 초당 최대 1,000만 건) |
| 시간 역행 | 시계가 뒤로 가도 마지막 사용 밀리초 이후로만 진행한다(논리 시계). 1초 넘게 역행하면 WARN, 5분 넘게 앞서 있으면 `TXID_CLOCK_SKEW` 경보를 남기고 계속 채번한다(ID 시각 부분은 논리 시각) |
| 부팅 세대 | 기동할 때마다 세대를 1 올린다(`node_instance.boot_generation`, DB CAS. DB에 못 붙으면 로컬 기록의 세대 + 1, DB 복귀 시 큰 값으로 맞춤). 끝 5자리 첫 자리 = 세대 mod 10이므로 **직전 9회 부팅의 ID와는 시각이 겹쳐도 같은 값이 나오지 않는다** — 재기동 때 미래 예약 구간이 지나기를 기다리지 않는다(04 U81) |
| 세대별 예약 | 세대 자리 10개마다 발급한 최대 밀리초(high-watermark)를 **로컬 파일(저널 볼륨, fsync)과 DB `node_instance.txid_hwm`(10칸 배열)**에 60초 앞까지 예약한다. 남은 구간이 30초 아래면 배경 작업이 다음 60초를 예약한다(로컬 fsync 1회 + DB 갱신 시도, 거래마다 I/O 없음). 기동 시작점 = `max(현재 시각, 새 세대 자리의 예약값 + 1ms, 로컬 저널 마지막 ID + 1ms)` — 새 세대 자리의 예약값은 10회 전 부팅의 값이라 보통 과거이므로 기다리지 않는다 |
| DB 장애 중 | 로컬 예약만으로 **기간 제한 없이** 계속 채번한다(게이트웨이 무중단, 04 U58). DB 예약 갱신 실패는 경보만 남긴다. 로컬 예약 기록 실패는 저널 기록 실패와 같은 등급 — 준비 상태 DOWN·신규 거래 503(중복 위험 대신 거절) |
| 기동 시 DB 불가 | 같은 호스트에 로컬 예약 파일(인스턴스 ID·호스트 키 일치)이 있으면 그 값으로 기동한다. DB도 로컬 파일도 없으면 기동 거절 `TXID_HWM_UNAVAILABLE`(다른 인스턴스가 처리 계속). 같은 호스트의 중복 실행은 로컬 파일 잠금으로 막는다 |
| 급사 | 발급한 ID는 예약 구간 안(로컬·DB)이거나 저널에 있다. 재기동은 세대가 바뀌므로 겹치지 않는다 |
| 같은 ID 다른 호스트 | **lease 만료만으로는 자동 인수하지 않는다**(04 U87 BE-01). 이전 호스트가 DB 단절 중 로컬 기록으로 재기동했을 수 있고, 그때 세대(로컬 +1)가 새 호스트의 세대(DB +1)와 같아질 수 있기 때문이다. 다른 호스트는 기본적으로 **다른 인스턴스 ID**로 기동한다(호스트 키가 다르면 `NODE_ID_IN_USE`로 거절). 이전 호스트를 폐기하고 같은 ID를 꼭 이어 써야 하면 운영자가 이전 호스트의 중지를 확인한 뒤 `jag setup` 인수 명령(사유·확인자 감사)을 실행한다 — DB가 인수 시각을 기록하고 새 호스트의 채번 시작점을 `max(인수 시각, txid_hwm) + 1ms`로 올려 이전 호스트의 마지막 발급분과 시각이 겹치지 않게 한다. 인수된 이전 호스트가 다시 DB에 붙으면 호스트 키 불일치로 신규 거래를 멈추고(준비 상태 DOWN) 저널만 적재한다 |
| 시계 역행 기동 | 현재 시각이 시작점보다 1초 넘게 뒤처지면 최대 60초 기다리고, 그래도 뒤처지면 `TXID_CLOCK_BEHIND`로 기동을 거절한다(세대 자리 덕분에 일반 재기동에는 해당하지 않음) |
| DB 복구 | 이전 시점 백업으로 DB를 복구하면 `jag setup verify`가 모든 인스턴스의 `boot_generation`을 +1, `txid_hwm`을 `max(기록값, 로컬 파일 값, 복구 실행 시각)`으로 올린 뒤 기동을 허용한다. 로컬 파일이 없는 인스턴스는 복구 시각 이후로만 채번한다 |
| 다중 인스턴스 재기동 | 인스턴스 ID가 서로 달라 범위가 겹치지 않는다. 동시 재기동에도 인스턴스별 세대·예약만 쓰며 공용 채번 행이 없다 |
| 적용 시점 | 수신 첫 단계에서 확보한다. 거래 ID 항목 추출 전에 요청 형식 오류·크기 초과·인증 실패가 나도 이미 거래 ID가 있어 오류를 추적할 수 있다. TCP·메시징은 프레임·메시지를 받은 시점, 자체 실행은 실행 건·레코드·파일 처리를 시작할 때 |
| 거래가 없는 사건 | 서버 기동·종료·JVM 상태·디스크·시스템 자체 오류에는 거래 ID를 만들지 않는다. `INST=인스턴스 ID EVT=이벤트 ID`(이벤트 ID = 같은 생성기의 `EVT-` 접두 값)로 남긴다 |

**모든 거래 로그에 거래 ID:** 파일 로그(DEBUG·INFO·WARN·ERROR), DB 거래 로그, 송수신, 추출·검증, 인증·접근 통제, 라우팅·미터링, SQL·레코드, 파일 처리, 스케줄·실행 이력, 오류·Exception, 재시도·복구, 거래 관련 알림·감사에 `TX=거래 ID`를 넣는다. 외부 거래 ID가 있으면 `EXT=`, 실행 건이면 `EXEC=`, 상위·원거래가 있으면 `PARENT=`·`ORIGIN=`를 함께 넣는다. 로그 수준을 INFO·ERROR로 바꿔도 거래 ID 필드는 빠지지 않는다(수준은 줄 수만 바꾼다).

**한 거래 = 한 문맥:** 거래 추적 문맥(`TransactionContext`: 거래 ID·외부 거래 ID·실행 ID·상위/원거래 ID·인스턴스 ID·레코드/파일 식별자)은 공통 객체 하나이고 프로토콜별로 다시 만들지 않는다. 로그 MDC·저널 기록·알림·감사가 이 객체에서 값을 읽는다. 비동기·스레드 전환(가상 스레드·Netty 이벤트 루프·메시징 컨테이너·배치 실행 풀·알림 실행기)은 공통 `TaskDecorator`·Micrometer context-propagation으로 문맥을 옮기고, 작업이 끝나면 MDC를 지운다(다른 거래의 ID가 섞이지 않게). 거래 ID 기록을 위해 DB 조회·재채번·전문 파싱·추가 객체 생성을 하지 않는다.

**관리 화면 연속 조회:** 거래 ID(또는 외부 거래 ID)로 [거래 로그 조회]에서 찾으면 상세에서 실행 건·상위 거래·원거래·재처리 거래·처리 단계·오류로 바로 이동한다([관리 UI §U69](admin-ui-architecture.md#거래-실행-화면-u69u89)).

거래 로그는 실행 계기(`TRIGGER_TYPE`)·실행 주체(관리자·Client·`SCHEDULER · 스케줄 ID`)·처리 인스턴스·SRC/TGT Adapter·거래 코드·실행 단계·원거래/후속 거래·파일별/레코드별 결과·오류 단계·처리 시간을 남긴다. 필수 실행 상태·중복 방지 증거·감사는 선택형 전문 로그와 분리해 항상 남긴다(전문 저장 끔과 무관).

### 8.4 JDBC Adapter (A05 `adapter.jdbc`)

- **연결:** DB 종류(PostgreSQL·Oracle·MySQL·MariaDB·SQL Server), JDBC URL(호스트·포트·DB, 허용 목적지 검사), 계정은 [키·인증서 관리]의 보호 비밀 참조(원문 재조회 불가), 연결 풀(HikariCP, Adapter별, 최대 1~50·획득 대기·유휴), 연결·조회·트랜잭션 제한 시간, 읽기 전용 여부(SRC 조회 전용 계정 권장), 연결 시험.
- **Driver 관리:** 브라우저 업로드는 하지 않는다(임의 코드 실행 경로가 되기 때문). PostgreSQL Driver는 WAR에 포함하고, 그 밖의 Driver는 설치자가 `jag.jdbc.drivers-dir`(기본 `${catalina.base}/jag-drivers`)에 둔 파일을 `jag setup drivers add`로 **파일명·SHA-256·Driver 클래스** 허용 목록에 등록(감사 기록)한 것만 격리 ClassLoader로 읽는다. JDBC Adapter 화면은 허용 목록을 고르기만 한다(새 메뉴 없음). 해시가 다르면 기동·적용을 거절한다.
- **DB별 차이:** 작업 선점 문법(`FOR UPDATE SKIP LOCKED` / SQL Server `UPDLOCK, READPAST`), UPSERT(`ON CONFLICT` / `MERGE` / `ON DUPLICATE KEY`), 배치 결과 표현(§8.7)을 DB 종류별 방언으로 둔다. 지원하지 않는 조합은 저장 시 거절한다.
- **데이터 처리:** 열 매핑(SRC 열·상수·시스템 변수·추출값 → TGT 파라미터), 타입·NULL·날짜/시간(시간대 명시)·문자셋 변환은 매핑에 적은 것만 한다. 분할 조회(fetch size·키 기반 페이지), 청크 크기(1~5,000)·커밋 단위·실행당 최대 건수(기본 100,000)·최대 실행 시간이 항상 적용된다.

### 8.5 SQL 실행 단계 — 고른 단계만 설정한다

| 단계 | 용도 | 적용 |
|---|---|---|
| 선행 SQL | 실행 전 조건 확인·사전 처리 | 선택 |
| 작업 선점 SQL | 처리 대상 원자적 확보 | 선점 방식이 '조건부 UPDATE'·'상태값'일 때 필수, 'Row Lock'은 엔진이 조회 SQL에 잠금 절을 붙인다 |
| SRC 조회 SQL | 처리 대상 조회 | DB 조회 업무 필수 |
| TGT 반영 SQL | INSERT·UPDATE·DELETE·UPSERT | DB 반영 업무 필수 |
| 정상 후행 SQL | 성공 레코드의 SRC 결과 갱신 | 선택(결과 반영 사용 시) |
| 실패 후행 SQL | 실패 레코드의 SRC 결과 갱신 | 선택(결과 반영 사용 시) |
| 결과 불명 처리 SQL | 확인 필요 상태 기록 | 선택 |
| 종료 처리 SQL | 실행 종료 후 정리·집계 | 선택 |

- 단순 DB 연계는 **SRC 조회 + TGT 반영 두 단계**로 끝난다. 쓰지 않는 단계는 빈 SQL을 요구하지 않는다.
- 같은 단계에 SQL을 여러 개 둘 수 있다(최대 5개, 순서·실행 조건·실패 시 중단/계속/재시도).
- SQL마다: 실행 DB(SRC·TGT Adapter), 실행 단위(업무 전체·청크·레코드), 입력 파라미터, 이전 단계 결과 참조(`:prev.단계.열`), 성공 판정(반영 건수 = 1 · ≥ 1 · 0 허용 · 조회 결과 있음), 예상 반영 건수, 트랜잭션·커밋 범위, 제한 시간, 결과값 추출(후속 단계에서 쓸 이름).
- **SQL 안전:** 단일 문장, 단계별 허용 문장 종류(조회 단계 = SELECT, 반영 단계 = DML, DDL·DCL·프로시저 임의 호출 금지), 값은 이름 바인딩(`:이름`)으로만 넣고 문자열 치환은 없다. 서버가 구문 분석(JSqlParser)으로 다시 검사하고, 최종 경계는 DB 계정 최소 권한이다. 관리 화면은 임의 SQL 실행 콘솔이 아니다(실행은 등록·승인된 업무만).

### 8.6 원자적 작업 선점과 소유권

| 선점 방식 | 동작 | 쓰는 경우 |
|---|---|---|
| Row Lock | 짧은 SRC 트랜잭션에서 `SELECT … FOR UPDATE SKIP LOCKED`(청크 크기만큼) + 같은 트랜잭션에서 상태·소유자·세대 번호 갱신 후 커밋 | 상태 열이 있는 표, 다중 노드 병렬 |
| 조건부 UPDATE | `UPDATE … SET 상태=선점, 소유자=:runId, 세대=:fenceToken WHERE 상태=대기 …` 반영 건수만큼 확보 후 소유자 기준 조회 | 잠금 절을 못 쓰는 DB·표 |
| 상태값 | 사용자 상태 열 전이(대기→처리 중)를 선점으로 쓰되 조건부 UPDATE로만 바꾼다 | 기존 업무 상태 열 재사용 |
| 업무 키 중복 방지 | SRC를 바꿀 수 없을 때 JAG `job_record_key`(업무 ID + 레코드 식별자 고유)로 이미 처리한 키를 건너뜀 | 읽기 전용 SRC |
| 실행 소유권 | 실행 건 임대·세대 번호(§8.2.1) — 모든 방식에 항상 함께 적용 | 공통 |
| 멱등 키 | TGT 고유 키·UPSERT·처리 증거 표로 같은 레코드 재반영을 무해하게 만든다 | 결과 불명 재처리 |

- 보호 없는 SELECT 뒤 별도 UPDATE로 선점하는 방식은 저장 단계에서 거절한다.
- TGT 응답을 기다리는 동안 SRC 잠금을 잡지 않는다: 선점 커밋(짧은 트랜잭션) → TGT 처리 → 결과 갱신(짧은 트랜잭션).
- 결과 갱신 SQL에는 소유자·세대 번호 조건(`:runId`·`:fenceToken`)을 붙일 수 있게 하고(권장), 엔진도 갱신 직전 임대를 확인한다. 반영 건수 0이면 '소유권 상실'로 기록하고 성공으로 보지 않는다.
- 선점 후 오래 남은 레코드(소유 실행 건이 끝났거나 임대 만료)는 회수 정책(대기로 되돌림·결과 불명으로 표시)을 업무별로 고른다. 기본은 결과 불명 표시(중복 반영 방지 우선).

### 8.7 레코드별 TGT 결과의 SRC 반영 (최우선 필수)

전체 배치의 성공·실패만 관리하지 않는다. 레코드마다 TGT 실제 반영 결과를 확정하고 **그 레코드의** SRC 행에 결과를 쓴다. 기능은 제품 필수 범위이고 업무별 사용 여부는 선택이다.

**흐름:** ① 선점·조회 → ② 레코드 식별자 확보 → ③ 추출·검증 → ④ TGT 반영 SQL → ⑤ 레코드별 결과 확보 → ⑥ 커밋 확인 → ⑦ 성공·실패·결과 불명 구분 → ⑧ SRC 결과 갱신 → ⑨ 갱신 결과 확인 → ⑩ 거래 로그·실행 결과 기록. SRC와 TGT 결과는 **레코드 식별자로만** 잇는다(조회 순서·배열 위치로 잇지 않는다).

**레코드 상태:** 조회 완료 · 작업 선점 완료 · 데이터 검증 실패 · TGT 반영 성공 · TGT 반영 실패 · TGT 커밋 결과 불명 · SRC 결과 갱신 성공 · SRC 결과 갱신 실패 · 후행 처리 재시도 대기 · 처리 완료. 전이는 [모델 `review/execution-model.ts`](../../admin-ui/review/execution-model.ts)의 `recordTransition`이 정의하며 서버는 같은 전이표를 쓴다.

**결과 확정 규칙:**
- 개별 SQL 성공과 커밋 성공을 구분한다. 청크가 롤백되면 그 청크의 레코드는 SQL 결과와 관계없이 TGT 반영 실패다.
- JDBC 배치 결과가 레코드별 성공을 알려 주지 않으면(`SUCCESS_NO_INFO`, 드라이버별 `BatchUpdateException` 부분 결과) 그 청크를 롤백하고 레코드 단위로 다시 실행해 실패 레코드를 가려낸다(분리 재실행, 청크당 1회). 그래도 확정할 수 없으면 대사 SQL(레코드 식별자로 TGT 조회) → 없으면 결과 불명.
- 커밋 요청 중 연결이 끊기면 커밋 결과 불명이다. 대사 SQL 또는 TGT 처리 증거 표로 확인하기 전에는 성공·실패로 단정하지 않는다.
- TGT 처리 증거를 TGT 반영과 **같은 TGT 트랜잭션**에 남길 수 있으면(사용자가 만든 증거 표 또는 TGT 행의 실행 ID 열) 그것을 우선한다. JAG가 커밋 직후 죽어 기록이 없어도 증거로 복구한다.

**SRC 결과 열 매핑(테이블·열 이름 강제 없음):** 처리 상태(사용자 정의 성공·실패·미확인 값) · 결과 코드(JAG 오류 코드 또는 TGT 반환값) · 결과 메시지(길이 제한·민감정보 제외) · 처리 일시(실행 또는 커밋 확인 시각) · 반영 건수 · 거래 ID · 실행 ID · 재처리 횟수 · TGT 생성값(`RETURNING`·생성 키) · 사용자 정의 열(추출값).

**예: 1,000건 조회 → 980 성공 · 20 실패:** 980건 SRC에 성공, 20건에 실패 원인, 확정 안 된 건은 결과 불명. 재처리는 실패 20건만 고를 수 있고 성공 980건은 다시 보내지 않는다.

**TGT 성공 후 SRC 갱신 실패(독립 상태):** TGT 성공 증거를 보존하고 `SRC 결과 갱신 실패 → 후행 처리 재시도 대기`로 둔다. 자동 재시도(간격 증가, 최대 횟수)는 **SRC 갱신만** 다시 하고 TGT 반영은 다시 하지 않는다. 관리자는 [실행 현황 조회]에서 해당 레코드만 골라 '후행 SQL만 재실행'한다. 전체 업무를 무조건 다시 돌리지 않는다.

**증분 조회 기준값:** 기준값(최종 키·시각)은 해당 구간의 모든 레코드가 처리 완료·실패 확정·결과 불명 기록 중 하나가 된 뒤에만 앞으로 옮긴다(저수위 기준). 실패·미확정 레코드는 상태 열 또는 `job_record_key`로 다음 실행에서 다시 고를 수 있어 영구 누락되지 않는다.

**보장 범위 표기:** 독립된 SRC/TGT DB 사이의 분산 원자성·Exactly-once를 보장한다고 쓰지 않는다. 보장하는 것은 업무 키 멱등 처리, 반영 결과 대사, 단계별 확정 기록, 소유권 fence, 결과 불명의 명시적 관리다.

### 8.8 파일 연계 — SFTP · 로컬 디렉터리 (A05 `adapter.file`)

| 기능 | 규칙 |
|---|---|
| 접속 | 원격은 **SFTP만**(FTP·FTPS는 지원하지 않는다, 04 U72 — 평문 인증정보·별도 데이터 연결·방화벽 예외가 필요하고 SFTP가 같은 일을 안전하게 한다). SFTP: 호스트 키 고정 검증 **필수**, 키 인증 권장, 비밀은 보호 비밀 참조. 로컬: 환경에 허용한 기준 디렉터리 아래만, 경로 정규화·심볼릭 링크 탈출 거절 |
| 대상 선택 | 디렉터리, 파일명 패턴(glob), 변수 `${yyyyMMdd}`·`${bizDate}`·`${jobCode}`·`${seq}`, 최대 파일 수·크기 |
| 수집 완료 확인(안전장치) | CHK 파일 존재 · 크기 안정(기본 2회 연속 같은 크기, 간격 지정) · 원천의 이름 바꾸기 완료 표시 중 하나는 항상 적용 |
| CHK 내용 검증(선택) | CHK 안의 건수·크기·Checksum과 실제 값 비교 |
| 파일 검증(선택) | 크기 범위·레코드 건수·SHA-256 |
| 전송 | 임시 이름(`.part`)으로 전송 → 크기(·Checksum) 확인 → 최종 이름 전환. 파일명 유지·변경 규칙, 완료 CHK 생성(선택) |
| 원본 처리(선택) | 유지·이동·삭제. **전송 완료 확인 전 삭제 금지.** 성공·실패·백업 경로, 보관 기간·정리 |
| 중복 방지 | `job_run_file` 파일 식별자로 이미 성공한 파일은 다시 처리하지 않는다(재처리는 명시 선택) |
| 실패·불명 | 부분 전송은 임시 파일 삭제 후 처음부터 다시 보낸다. 최종 이름 전환 요청 중 단절은 결과 불명 → 대상 경로 확인(stat)으로 확정. **CHK 생성만 실패**하면 `데이터 전송 완료·CHK 미생성`으로 두고 CHK만 다시 만든다(원본 재전송 금지) |
| 자원 | 스트리밍 전송(파일 전체를 메모리에 올리지 않음), 임시 디스크 상한, 동시 전송 수 상한, 전송 제한 시간 |

### 8.9 EDI 전문 형식 (A12 `policy`)

EDI는 통신 프로토콜이 아니라 **전문 형식**이다. 어떤 연계 방식(HTTP·TCP·메시징·파일)으로 와도 같은 처리를 한다.
- 원본 중계가 기본이다(변환 없음). 형식은 EDIFACT·ANSI X12 기본 구조(구분자 자동 인식: UNA/ISA, Escape·반복 구분자).
- 값 추출 위치: `세그먼트[순번]/요소[.구성요소]`(예: `UNB/0020`, `BGM/1004`, `ISA/13`). 제어번호·송수신 기관 식별 항목은 기본 제공 추출 항목이다.
- 검증(선택): 필수값·길이(문자/byte)·구조(필수 세그먼트·순서)·건수(UNT·SE·GE·IEA 세그먼트 수) — 기존 값 검증(§2.6.1)과 같은 규칙 체계. 오류 위치(세그먼트 순번·요소 위치)를 결과에 남긴다.
- 검증·추출을 쓰지 않는 업무는 파싱하지 않는다. 파싱은 스트리밍(StAEDI)으로 한 번만 하고 결과를 거래 안에서 공유한다.
- 범용 EDI 변환·매핑 개발 도구는 범위 밖이다.

### 8.10 TCP Polling과 Health 구분

- **업무 Polling(처리 단계 거래):** JAG가 상대 시스템에 먼저 연결하므로 **TCP 송신(TGT) Adapter**의 연결·전문 경계·TLS를 그대로 쓴다. 업무에 등록한 Polling 요청 전문(전문 코드·고정 본문·허용 변수)을 주기·스케줄로 보내고 응답 전문을 업무 데이터로 TGT에 넘긴다. 실패는 [알림 설정 관리]의 'TCP Polling 실패'로 알린다. 수동 실행 가능.
- **연결 상태 확인(Health):** 기존 공통 Health 스케줄러가 TCP 연결 확인·합의된 Heartbeat 전문만 쓴다(§2.2.2). **등록되지 않은 업무 전문을 상태 확인에 쓰지 않는다.**
- TCP 송신 성공(쓰기 완료)과 대상 업무 완료(성공 응답 코드)를 구분해 기록한다.

### 8.11 공통 스케줄러

파일·DB 전용 스케줄러를 만들지 않는다. [스케줄 관리]의 스케줄(ID `SCH-시스템-4자리`)은 **등록된 모든 거래**를 대상으로 고르고 한 거래에 스케줄을 여러 개 둘 수 있다(대상 구분 코드 없음, 04 U89).

**요청을 받는 거래의 내부 실행(04 U89):**

| 항목 | 규칙 |
|---|---|
| 요청 값 | 스케줄에 요청 Header(HTTP·Kafka·RabbitMQ)·파라미터(HTTP 경로·조회 변수)·Body(TCP·Kafka·RabbitMQ 필수)를 저장한다. 변수 `{bizDate}`·`{runAt}`(UTC)·`{runId}`·`{scheduleId}`만 허용하고 실행 직전 채운다. 비밀은 `{secret:SEC-…}` 참조만 허용하며 인증·비밀번호·토큰·쿠키 이름 줄의 원문은 저장 거절(값은 실행 때 비밀 저장소에서 읽어 메모리에서만 쓴다) |
| 같은 처리 로직 | 게이트웨이 자신에게 HTTP·TCP로 다시 보내지 않는다(자기 호출 금지). 수신 후의 공통 처리 사슬(추출·검증·값 설정·라우팅·TGT 송신·응답 변환·미터링·기록)을 내부 진입점으로 그대로 재사용한다 |
| 인증·인가 분리 | 외부 호출자 인증(Client 토큰·mTLS·서명)은 건너뛰고 대신 내부 실행 주체 `SCHEDULER · 스케줄 ID`(수동 시험 실행은 관리자)의 거래 실행 권한을 확인한다. 임의 사용자·Client로 가장하지 않는다 |
| 실행 직전 재검증 | 거래 사용 여부·적용 버전·실행 권한·서비스 통제·정책을 회차마다 다시 확인한다. 실패하면 실행하지 않고 사유를 스케줄 실행 이력·알림에 남긴다 |
| 내부 실행 불가 | 외부 기관 전용 수신(상대 Client 신원이 권한·한도·라우팅 조건) 거래는 내부 실행할 수 없다. 스케줄 저장·요청 미리보기·실행 모두 같은 사유로 거절한다 |
| 메시지 | Kafka·RabbitMQ 거래의 내부 실행은 실제 Topic·Queue 소비가 아니므로 원본 Offset·ACK를 처리하지 않는다(실제 소비 경로와 분리) |
| TCP 세션 문맥 | 연결 세션 문맥(로그온 상태·연결별 순번·세션 키)을 쓰는 전문은 내부 실행하지 않는다. 요청·응답 1회 왕복 전문만 허용하며 거래 정의의 세션 의존 여부로 별도 검증한다 |
| 미리보기·시험 실행 | [요청 미리보기]는 변수를 채운 요청 값·필수값 검증·내부 실행 가능 여부를 보이고 실행하지 않는다. [시험 실행]은 재인증 후 한 번 실행하고 실행 계기 '수동'·실행 주체(관리자)로 기록한다 |
| 중복·동시 실행 | 처리 단계 거래와 같은 실행 키·슬롯 규칙(§8.2.1)을 쓴다. 같은 회차는 한 인스턴스만 실행한다 |

| 항목 | 값 |
|---|---|
| 실행 조건 | 특정 일시 · 매시간·매일·매주·매월 · 일정 간격(최소 10초) · 하루 여러 시각 · Cron(Spring `CronExpression`, 6필드) · 시작일·종료일 · 실행 가능 시간대 · 매월 말일 · 첫/마지막 영업일 · N번째 영업일 · 영업일만 · 비영업일만 · 제외 날짜 |
| 캘린더 정책(선택) | 영업일만 · 휴일만 · 직전 영업일로 · 다음 영업일로 · 휴일 관계없이 · 그 회차 건너뜀. 캘린더를 고르지 않으면 날짜 보정 없음 |
| 시간대 | 스케줄마다 시간대(기본 Asia/Seoul). 업무일자는 이 시간대의 날짜. 보정한 실행이 다른 회차와 같은 시각이 되면 한 번만 실행 |
| 운영 | 사용 여부 · 다음 실행 10회 미리보기 · 즉시 실행 · 일시 중지·재개 · 안전한 중지 · 실행 마감 시각 · 최대 실행 시간 · 이전 실행 미완료 시는 대상 업무의 정책을 따름(스케줄에 따로 두지 않음, §8.2.1) · 누락 회차(1회만 실행 기본/모두 실행(최대 N)/건너뜀) · 실패·지연 알림 · 실행 이력·재처리 |
| 다중 노드 | 모든 노드의 스케줄러가 돈다. 회차마다 `schedule_fire`(스케줄 ID + 회차 시각 고유)와 `job_run`(실행 키 고유)을 한 트랜잭션의 `INSERT … ON CONFLICT DO NOTHING`으로 먼저 만든 노드 하나만 실행한다. 스케줄 판정은 메모리 스냅샷, DB는 회차 확보 1회(§8.2.1) |

### 8.12 영업일 캘린더

- [영업일 캘린더 관리]의 캘린더(ID `CAL-용도-4자리`)는 스케줄과 독립 설정이다. 여러 개(회사·금융기관·기관별)를 둘 수 있다.
- **연도별 자동 생성:** 주말 + 법정 공휴일(양력 고정일·음력 설날·추석·부처님오신날·대체공휴일 규칙). 음력 날짜와 임시공휴일은 계산하지 않고 **신뢰 자료**를 쓴다: 제품 배포에 포함한 연도별 공휴일 자료(한국천문연구원 특일 정보 대조) + 선택 사항으로 한국천문연구원 특일 정보 OpenAPI 가져오기(등록 목적지·보호 비밀 서비스 키). 임시공휴일·회사 휴일은 관리자가 추가한다.
- 생성 결과는 **초안**이고 관리자가 검토·확정한다. 확정된 캘린더는 자동 갱신으로 바꾸지 않는다(새 자료와 다르면 '변경 제안'으로만 보인다).
- 날짜별 수정·일괄 변경, 엑셀 업로드·다운로드, 월간·연간 달력 조회, 이 캘린더를 쓰는 스케줄 목록.
- 저장은 설정 수명주기(승인·동기화)를 따르는 논리 문서 `business_calendar`(연도 단위)다.

### 8.13 선행·후행 거래

DB 업무 안의 선행·후행 SQL(§8.5)과 **업무 사이**의 선행·후행은 다르다. 업무 사이 관계는 처리 단계 거래에 선택 설정한다(실행 계기 '선행 거래 연계').
- 선행: 업무 여러 개, 조건(모두 성공 · 지정 조건 충족), 같은 업무일자 결과만 인정, 대기 시간(넘으면 실패·알림).
- 후행: 정상 완료 시 · 실패 시 · 종료 시. 순차·병렬.
- 저장 시 순환 참조를 거절하고 연결 깊이는 최대 8단계다. 후행 실행 키 = (후행 거래, 업무일자, 선행 실행 ID) 고유 → 중복 실행이 생기지 않는다. 이전 업무일자 결과를 잘못 참조하지 않는다.
- 중단 지점부터 재개, 실패 업무만 재처리. 분기·반복·사람 승인 단계 같은 범용 BPM 기능은 만들지 않는다.

### 8.14 관리자 수동 실행·재처리

| 조치 | 규칙 |
|---|---|
| 수동 실행 | 실행 파라미터(업무에 선언한 이름·타입·길이만), 실행 전 설정 검증, 실행 대상 범위 확인(SRC 조회 SQL을 읽기 전용·제한 시간으로 건수만 셈), 사유 입력 |
| 중지·취소 | 중지 = 다음 청크·파일부터 멈춤, 취소 = 시작 전 건만. 이미 보낸 외부 거래는 되돌리지 않는다 |
| 재처리 범위 | 실패 레코드 · 결과 불명 확인(대사) · SRC 갱신만(후행 SQL만 재실행) · 실패 파일 · CHK만 · 중단 단계부터 재개 |
| 안전 | 업무 비활성·권한·필수 안전 정책을 우회하지 않는다. 재처리는 새 실행 건(원 실행 ID 연결)이며 같은 소유권·중복 방지 엔진을 쓴다. 운영 환경 실행은 재인증 + 사유, 승인 정책을 고른 업무는 승인 후 실행 |

### 8.15 외부 HTTPS On-Demand

- 업무 Connector의 `POST /jag/run/v1/jobs/{jobId}/runs`(OAuth Client 인증, Scope `run:{jobId}`, `Idempotency-Key` 필수) → `202 {runId, transactionId, status}`. `GET /jag/run/v1/runs/{runId}`(상태·건수·결과), `POST /jag/run/v1/runs/{runId}/cancel`(업무가 취소를 허용한 경우).
- 업무에 'On-Demand 허용'과 허용 Client를 켜야 열린다. 파라미터는 업무에 선언한 것만 받는다. SQL·서버 주소·파일 경로·명령은 받지 않는다.
- 같은 Client + 같은 멱등 키는 실행 키 `OND:{Client ID}:{멱등 키}`의 `UQ(job_id, run_key)`로 첫 실행 건을 돌려준다. 본문 digest(`request_digest`)가 다르면 409 `RUN_KEY_REUSED`다([§8.2.1](#821-다중-인스턴스-실행-권위--같은-업무는-한-곳에서만-04-u74)). 별도 멱등 표를 두지 않는다(04 U75). 요청량은 [호출량·부하 관리] 정책, 결과 통지는 [통신·비동기 관리]의 Callback 정책을 선택 사용.
- 장시간 업무는 접수(202)와 완료를 구분한다.

### 8.16 실행 상세와 복구 관리

[실행 현황 조회] 상세는 실행 ID·거래 ID·실행 계기·실행 주체·스케줄 ID·원 실행 ID·설정 버전·파라미터·처리 대상과 진행 단계·정상/실패/미확인 건수·파일별/레코드별 결과·실패 원인·원 실행과 재처리 이력·관련 Adapter/API·거래 로그·실행 인스턴스·복구 가능 범위를 한 화면에 잇는다.

### 8.17 Adapter별 파일 로그와 장애 분석

| 수준 | 기록 |
|---|---|
| ERROR | 오류·필수 실패 정보 |
| WARN | 경고·장애 징후 + ERROR |
| INFO(운영 기본) | 주요 운영 이벤트·거래 요약 1줄 + WARN·ERROR |
| DEBUG | 거래별 처리 단계·송수신·상세 검증·장애 분석 정보 |

- **적용 범위:** 환경 공통 수준 → Adapter별 재정의 → 처리 단계 거래 진단 설정. 공통 단계(인증·추출·검증·라우팅)는 **SRC Adapter 수준**, 송신·응답은 **TGT Adapter 수준**, 실행 엔진 단계(선점·청크·결과 반영·파일)는 **업무 진단 수준(없으면 SRC Adapter)**으로 판정한다. 한 Adapter를 DEBUG로 바꿔도 다른 Adapter·전체 서버 수준은 바뀌지 않는다.
- **운영 중 변경:** INFO↔DEBUG 전환, DEBUG 종료 시각(선택, 최대 24시간) 지정 시 각 노드가 시각이 되면 이전 수준으로 스스로 돌아간다(DB 조회 없음). 인스턴스별 적용 상태·변경자·변경 일시·로그 파일 위치·사용량을 보인다. 재기동 없음(보안 즉시 반영 경로, §3 개발 표준).
- **표준 줄 형식:** `시각(UTC ISO-8601) 수준 TX=거래ID EXEC=실행ID ADP=Adapter STAGE=단계 RESULT=결과 CODE=오류코드 DUR=ms REC=레코드식별자 FILE=파일식별자 메시지`. 단계 코드는 고정 목록: `SRC_RECEIVE`·`AUTH`·`EXTRACT`·`VALIDATE`·`ASSIGN`·`ROUTE`·`ADMIT`·`TGT_SEND`·`TGT_RECEIVE`·`RESPONSE`·`RUN_START`·`CALENDAR`·`PREDECESSOR`·`RUN_CLAIM`·`PRE_SQL`·`WORK_CLAIM`·`SRC_QUERY`·`TGT_APPLY`·`TGT_COMMIT`·`SRC_RESULT_UPDATE`·`POST_SQL`·`FILE_SCAN`·`FILE_CHECK`·`FILE_TRANSFER`·`FILE_FINALIZE`·`CHK_CREATE`·`SOURCE_ARCHIVE`·`RECOVERY`·`RUN_END`.
- **스레드 전환 추적:** 거래 ID·실행 ID는 MDC로 두고 비동기 실행·스레드 전환 때 공통 TaskDecorator·Micrometer context-propagation으로 넘긴다.
- **DEBUG 내용:** 위 단계별로 설정 버전, 수신 주소·연결 ID, Header·Body(허용 시), 인증·인가 판정, 추출·검증 결과와 실패 규칙, 라우팅·Endpoint·부하분산, 송신 주소·처리 시간·재시도 근거, 원본 응답, SQL 단계·보호된 파라미터·선점 건수·배치·커밋/롤백·레코드별 결과, 파일 경로·크기·CHK·전송·이동, 예약/실제 시각·캘린더·선행 거래·소유권, 오류 단계·원인·필요한 Stack Trace·Timeout 구간·자원 반환.
- **보안:** 비밀번호·개인키·토큰·Client Secret·JDBC/SSH 인증정보·Webhook 비밀은 어떤 수준에서도 쓰지 않는다. 개인정보·민감 업무 데이터는 기존 마스킹·암호화 정책을 따른다. DEBUG 전문 기록은 사용 여부·최대 크기(기본 4KB, 최대 64KB)·보호 방식을 고른다. 대용량 파일·대량 조회 결과는 크기·건수·Checksum·오류 위치만 남긴다.
- **성능:** 비활성 수준의 메시지는 조립하지 않는다(`isDebugEnabled` 확인 후 지연 생성). 수준 판정은 메모리 캐시(설정 스냅샷)이고 거래별 DB 조회가 없다. 파일 쓰기는 유한 비동기 대기열(Logback `AsyncAppender`, 가득 차면 DEBUG·INFO 버림, `neverBlock`)이며 날짜·크기 회전·보존 기간·전체 용량 상한을 둔다. 같은 오류가 반복되면 1분 단위로 묶어 건수를 남긴다.
- **필수 기록과 분리:** 필수 거래 상태·실행 상태·감사는 파일 로그가 아니라 저널·DB 경로로 남기므로 로그를 버려도 사라지지 않는다. 디스크 가득 참·쓰기 실패는 로그만 멈추고 거래는 계속하며 'JVM·디스크 자원 부족' 알림을 낸다.

### 8.18 통합 알림

- 채널: 관리자 화면(알림 종) · Email(SMTP, Jakarta Mail) · Slack · Mattermost · 범용 HTTPS Webhook(선택 HMAC 서명). 목적지는 등록된 주소만, 비밀은 보호 비밀.
- 이벤트 추가: TCP Polling 실패 · 파일·CHK 미도착 · 파일 전송 실패 · DB 조회·반영 실패 · 레코드 오류 집계 · TGT 성공 후 SRC 갱신 실패 · 스케줄 실행 누락 · 실행 시간 초과 · 선행 거래 지연 · 결과 불명 · 설정 적용 실패 · JVM·디스크 자원 부족 · 정상 복구(기존 Health·인증·지연·오류율·동기화·인증서 만료 유지).
- 규칙마다 대상(업무·Adapter·전체)·임계값·심각도·채널·반복 간격·복구 알림. 레코드 오류는 실행 건마다 **1건으로 집계**해 보낸다(수천 건 개별 발송 금지). 알림 발송은 별도 유한 실행기에서 하고 실패해도 업무 결과를 바꾸지 않는다.

### 8.19 안정성·성능 상한 (끌 수 없는 보호)

실시간·배치 실행 풀 분리 · 프로토콜별 자원 상한 · 업무별 동시 실행 한도 · JDBC 풀 Adapter별 격리 · 유한 큐·버퍼 · 파일 스트리밍 · DB 분할 조회 · 청크·커밋 상한 · 임시 디스크 상한 · Polling·스케줄 폭주 방지(최소 간격·지터·노드당 동시 회차 상한) · Health·재연결 부하 제한 · 재처리·재시도 예산 · 실시간 우선 양보. 기존 Circuit Breaker·미터링·실행 자원 보호를 그대로 쓴다. Adapter별 자동 장애 통제(선택)와 시스템 생존 보호(끌 수 없음)를 구분한다.

### 8.20 권한·보안

업무별 조회·등록·수정·**실행**(수동 실행·즉시 실행·중지·취소·재처리) 권한을 나눈다(권한 키 `메뉴 ID:execute`). 로그 조회·DEBUG 변경은 [로그 설정 관리] 권한, 민감 원문 보기는 기존 민감 정보 권한. 운영 환경 실행 통제(재인증·사유·선택 승인), DB 계정 최소 권한, SQL 바인딩, JDBC·SSH 인증정보 보호, 파일 경로 제한, 외부 목적지 검증, 실행 파라미터 검증. 수동·스케줄 실행이라는 이유로 보안 정책을 우회하지 않는다.

### 8.21 개발 수용 조건 (설계 단계 모델 시험 / 개발 후 실물 시험)

- **설계 단계(모델, 실행함):** `review/execution-model.ts` + `.jag-local/qa-runtime/execution-model.cjs` — 최소 설정 등록, SQL 단계 조합·조건부 필수, 선점 경쟁(같은 레코드 이중 확보 0), 스케줄·수동·외부 동시 실행 한 건만, 레코드별 성공·실패 반영, 청크 롤백, 커밋 결과 불명, TGT 성공 후 SRC 갱신 실패 → 갱신만 재시도, 늦은 실행자 fence, 임대 만료 인계, CHK 생성 실패 → CHK만 재생성, 실패 파일만 재처리, 영업일·휴일 계산, 선행·후행 순환 거절·중복 방지, 거래 ID 충돌 없음, 저수위 기준, DEBUG 시간 후 복귀·비활성 시 조립 0.
- **개발 후(실물, 필수):** 실제 PostgreSQL·Oracle·MySQL·SQL Server 선점 경쟁, 커밋 중 단절, 노드 강제 종료 인계, SFTP 서버 단절·부분 전송, 디스크 가득 참, 로그 대기열 포화, TCP Polling 실패 알림, 배치 과부하 중 실시간 p99 회귀 5% 이내.

## 수신·송신 TLS 및 Client 신원 통합 계약 (C260)

1차 필수 지원, 업무별 선택. 기존 HTTP/HTTPS, 송신 mTLS, OAuth 및 기타 인증 정책을 보존한다. Java 25 JSSE/JCA/PKIX와 외부 Tomcat 11, 송신 HttpClient 5(classic, 가상 스레드), keymaterial 및 Client/권한 엔진을 재사용한다. TLS/CA/PKI 자체 구현 금지. 아래 TLS-01~10은 추가 요구 추적 단위이며 기존 기능 ID를 대체하지 않는다.

### TLS-01 전송과 업무 인증의 독립성

SRC와 TGT 각각의 transport_security = HTTP | HTTPS | MTLS, 별도 application_auth 기존 정책 참조(없음/OAuth/기타 승인 방식). HTTP는 기존 허용 범위 유지; TLS를 명시한 정책의 downgrade 금지. 거래의 require_client_certificate 및 require_oauth 기본 false(기존 정책 상속), 상위 필수 조건과 OR 결합; 거래는 상위 조건을 해제할 수 없다. TGT의 hostname/chain 검증은 HTTPS와 MTLS 모두 필수, 송신 client key는 MTLS만 사용; endpoint/신뢰/자격 revision별 pool. 기존 OAuth 토큰 취득/캐시 권위는 별도이며 TLS 인증을 대신하지 않는다. Kafka/RabbitMQ의 broker TLS 계약을 HTTP Client 인증서 권위로 혼용하지 않는다.

### TLS-02 리스너와 거래 경로

수신 TLS listener policy = NONE | OPTIONAL | REQUIRED. HTTPS 전용 NONE, 공유 HTTPS/MTLS OPTIONAL(인증서가 제공되면 검증; 미제공 연결 허용), 전용 MTLS REQUIRED(유효 인증서 없으면 handshake 거절). Tomcat SSLHostConfig certificateVerification의 none/optional/required에 대응. optionalNoCA 및 trust-all 금지. HTTP 요청 경로는 handshake 이후 결정되므로 거래별 mTLS는 실제 연결 증거와 경로 매칭 이후 권위 검증으로 강제한다. SNI/Host는 별개이며 실제 listener identity, 승인 host/port와 거래 source_ref를 대조; Host/Header만으로 리스너 선택 금지. 일반 HTTPS와 필수 mTLS를 한 리스너에서 제공하려면 OPTIONAL 또는 별도 REQUIRED 리스너로 분리한다. NONE/HTTP에 mTLS 거래를 배치하면 후보 및 적용 거절. REQUIRED의 인증서 없는 기존 HTTPS 이용자는 별도 NONE/OPTIONAL 주소로 연결; 업무 이관 전 영향 확인. 상위 MTLS는 일반 HTTPS 거래 표시에도 인증서 요구 유지. 기존 인증서 없는 HTTP/HTTPS 업무에 인증서 자산 추가 강제 금지. TLS 1.2/1.3 및 기존 보안 기준의 더 엄격한 cipher/algorithm 제약; 버전/암호군 실물 호환은 P02.

### TLS-03 체인·폐기·Client 신원

JSSE trust manager/PKIX로 chain, trust anchor, validity, critical extensions, algorithm, keyUsage 및 EKU clientAuth(정책상 허용 없음 여부 명시; 기본 clientAuth 필수) 검사. 신뢰 CA 검증과 Client 식별/권한을 구분. 기본 정확 DER SHA-256 fingerprint + 환경 + certificate_profile revision의 단일 활성 Client 매핑. issuer+serial/Subject/SAN은 표시·보조 검증이며 CN 단독 금지. 승인된 규칙이 있는 경우에도 CA 범위+정규화 SAN 유형/값+유일성·충돌 검증; 정확 매핑과 규칙이 다른 Client를 가리키면 거절. 초기 필수 구현은 명시 인증서 매핑; 일반 규칙 추가는 별도 기존 승인 근거 필요. 동일 인증서의 다른 Client 중복 금지, 동일 Client의 복수 인증서는 각각 유효기간/활성/승인 revision 관리. 인증서 없는 기존 Client 허용 유지. 폐기 확인은 CRL/OCSP 등 승인된 PKIX 정책, 기본 HARD_FAIL: GOOD 및 신뢰된 서명·시각·freshness 유효 시만 허용; REVOKED/UNKNOWN/STALE/확인 실패 차단, SOFT_FAIL 금지. 신뢰된 CRL/OCSP 결과만 TTL=min(nextUpdate, 정책 상한, cert expiry)으로 제한 캐싱. 갱신은 bounded 백그라운드; 요청별 외부 통신 금지. 외부 조회 URL은 승인된 CA 정책/egress allowlist, 크기·시간 제한; 임의 인증서 URL을 무제한 추적하지 않는다.

### TLS-04 OAuth 및 실행 순서

handshake → 승인된 listener/peer 증거 → 거래 선택 → 현재 세대/인증서 유효·폐기·차단 fence → Client 식별 → 기존 OAuth/token 및 기타 필수 인증 → 동일 Client 신원(기존 명시 위임 계약만 예외) → 거래 접근 grant → 기존 요청 검증/미터링 → 실제 또는 C259 가상 응답 분기. TLS 필수 실패 시 실제/가상 호출 모두 0. OAuth 성공만으로 mTLS 대체 금지, mTLS 성공만으로 OAuth 대체 금지. RFC 8705의 OAuth token endpoint mTLS client auth 및 cnf.x5t#S256 certificate-bound token 발급/검증은 일반 mTLS+OAuth와 별개; 별도 승인 전 미지원, 지원 표기 금지. C259도 인증 우회 불가. 인증 실패를 로그 정책 OFF 때문에 감사에서 누락하지 않는다.

### TLS-05 자산과 권한

certificate_profile 용도: INBOUND_SERVER_KEY(서버 cert+개인키), INBOUND_CLIENT_CA(공개 CA), INBOUND_CLIENT_CERT(공개 leaf/chain), OUTBOUND_SERVER_CA(공개 CA), OUTBOUND_CLIENT_KEY(송신 client cert+개인키). 보호 key ref는 keymaterial만 사용, SRC 개인키 수집/저장 금지. 기존 승인 KeyStore/TrustStore 형식 재사용, 용도/환경/권한 및 key-cert 일치 검증, CA basicConstraints 검사. 민감정보 암호화·비밀번호/개인키 readback 금지, 복사등록·Excel·다운로드 제외(참조 ID와 공개 metadata만); 변경 이력에 원문 저장 금지. 만료 시각 UTC와 UI 지역시각 구분; 참조 중 Adapter/Client/후보/활성/노드/보존 의무 확인 후 교체·폐기; 보호 참조가 남으면 물리 삭제 금지.

### TLS-06 교체·기존 연결·다중 노드

신규 cert와 chain/key/purpose/env/기간을 먼저 검증, 동일 Client 권한 유지. 새/이전 공개 Client cert 동시 허용은 승인된 유한 overlap_until(양쪽 유효기간 내), 기본 유예 없음; 폐기/차단은 유예보다 우선. 세대 manifest에 cert/policy/Client mapping revision 및 trust digest 포함. publish 전 노드별 준비/boot/epoch/digest 검증, 불일치 노드 신규 수신 fence 및 LB 제외 증명, 기존 정상 노드 보존. 정상 노드도 요청별 메모리 보안 epoch·현재 mapping·expiry/revocation fresh 확인; 구 TLS session/resumption/keepalive가 철회 우회하지 못하도록 영향 세션 캐시 무효화, 신규 stream 차단, 영향 연결 종료 및 진행 요청 송신 전 fence. 이미 송신된 업무는 기존 UNKNOWN/결과 규율 유지. Tomcat reloadSslHostConfig(s) 거래 존재만으로 무중단 보장 금지; P02/P11에서 사용 Connector/JSSE/권한/신규 연결·기존 세션 확인. 실패/미지원 시 기존 N-1 용량 및 rolling drain → 노드 재시작 → TLS probe/최신 ACK/Ready → 다음 노드. 기존 만료/폐기 인증서로 rollback 금지. 송신 pool도 trust/key revision별 교체·drain, 이전 신뢰의 신규 요청 차단.

### TLS-07 외부 TLS 종료 신뢰 경계

L4 passthrough/direct TLS는 JAG 실제 container peer certificate chain 사용(서블릿 속성 jakarta.servlet.request.X509Certificate; 신뢰된 connector provenance 필수). 일반 HTTP Header/Host/remote IP 단독 또는 임의 SSLValve 변환 결과는 인증 증거 아님. TLS 종료 프록시는 승인된 전용 ingress, 프록시↔JAG mTLS 전용 identity와 네트워크 격리, 외부 certificate 관련 Header 전부 제거 후 프록시가 확인한 chain/검증 결과/원천 listener identity 전달, 중복·형식·크기 제한, 요청 경로/대상과 신뢰 채널 결박, 유효기간 및 현재 Client/fence 재검사 필수. 프록시가 원 Client의 proof-of-possession 및 폐기 검증을 수행했음을 승인 계약과 실제 시험으로 확인. JAG는 프록시 자신의 인증서를 SRC Client로 오인 금지. 기본 직접 TLS/L4; 외부 종료는 구성별 보안 검증 및 승인 전 비활성. 프록시 경로가 미확인/일반 포트로 우회 시 mTLS 필수 업무 차단; 프록시에서 얻은 헤더를 outbound로 전달 금지. 신뢰 불명은 약한 인증으로 전환 금지.

### TLS-08 성능·실패·관측

SSLContext/PKIX 설정과 immutable fingerprint→Client index 재사용, 환경+listener+trust revision+cert fingerprint+revocation epoch namespace. Q0 거래당 설정 SQL 0, 인증서 파일 반복 읽기 0; 기존 Q1 권위 fence 유지. handshake connection/accept backlog/rate/timeouts와 노드별 CPU/native memory·session cache 상한, 인증 실패 rate-limit, 기존 GW permit와 별도 handshake 자원 예산; 제한값 P02/P11 실측 전 성능 주장 금지. mTLS 미사용 HTTP/HTTPS의 인증서 조회 추가 금지. Handshake 실패는 TLS alert/연결 종료, 일반 HTTP status/transaction ID 없을 수 있음; 독립 보안 event(time, listener, node, peer 신뢰 범위, reason enum, connection correlation), 요청 성립 후 미인증 401/권한 거절 403/권위 불명 503 기존 오류 체계, 민감 세부 미노출. 인증서 검증 실패/만료/폐기/미등록/신원 불일치/프록시 위조/노드 불일치/자원 초과를 구분. 기존 감사·운영 이벤트·거래 조회 사용, 신규 통계 테이블 금지. 인증 실패 연결은 업무 거래 TPS와 구분하고 실제/가상 원천도 유지.

### TLS-09 관리 및 권위

기존 SRC/TGT Adapter, 거래, Client, 키·인증서, 운영/거래 메뉴 확장(별도 메뉴 금지). 등록/수정/복사/Excel/이관/승인/적용 모두 동일 typed validator. 표시: 요청/실효 transport·OAuth 정책, listener/host/port/CA/폐기 모드, fingerprint/issuer/serial/SAN/expiry/활성/Client API grant/참조·이력, 노드별 cert/digest/시각, handshake event와 거래 검색. 복사는 비밀 및 인증서/Client 매핑 초기화 후 재선택, 상위 강제 조건 자동 상속. 기존 권한 ID/expected revision/idempotency/감사/승인 digest 재사용; 보안 정책을 관리 API 직접 변경이나 Excel로 우회 금지. 조회 DTO는 공개 metadata·safe reason만, private key/password write-only 기존 보호 등록 포트. 기존 exact route/action ID와 DB 타입/제약은 db-ui-mapping 및 P10 분리 규칙에 따라 A에서 추가 확정할 잔여이며 이 절로 새 endpoint를 승인하지 않는다.

### TLS-10 수용 조건 및 기술 근거

A: 일반 HTTPS 미제공 허용, REQUIRED 미제공 handshake 차단, OPTIONAL+필수 거래 미제공 차단, HTTP/NONE 구성 거절, 상위 OR, 독립 송신 TLS, mTLS+OAuth 동일/불일치, 모든 chain/usage/revocation/매핑/grant/epoch/프록시 부정 조건, 자산 용도/비밀·회전/유예/기존 연결·노드·로그/자원 계약 및 React 전체 업무/육안, DB/API·Word 정합성. D/P: 실물 Tomcat/JSSE/HttpClient handshake matrix·실제 인증서·CRL/OCSP·TLS resumption/HTTP2/KeepAlive·proxy/header injection·rolling/실패·부하/DB counter·기존 HTTP/HTTPS/OAuth/broker 회귀 및 C259 no bypass. 실제 handshake/실행/보안 우회 성과로 모델을 승격 금지.

공식 참조: https://tomcat.apache.org/tomcat-11.0-doc/config/http.html (SSLHostConfig certificateVerification), https://tomcat.apache.org/tomcat-11.0-doc/ssl-howto.html (SNI/host), https://tomcat.apache.org/tomcat-11.0-doc/api/org/apache/tomcat/util/net/AbstractEndpoint.html (reload), https://tomcat.apache.org/tomcat-11.0-doc/config/valve.html (SSLValve), https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/security/cert/PKIXRevocationChecker.html 및 https://docs.oracle.com/en/java/javase/25/security/java-secure-socket-extension-jsse-reference-guide.html (JSSE/PKIX), https://www.rfc-editor.org/rfc/rfc8705.html (토큰 결박 별도). 문서 확인은 지원 거래 존재 근거이며 실제 배포 검증 아님.

## 거래 통계 수집·집계 (04 U55·U57)

### 목적과 경계 — 같은 값을 두 번 만들지 않는다

| 기능 | 답하는 질문 | 원천·저장 | 범위·갱신 |
|---|---|---|---|
| 대시보드 | 지금 무슨 일이 있나 | 노드 메모리 관측(고정 60구간 카운터), **저장 안 함** | 최근 5분~24시간, 5초 |
| 거래 통계 | 언제부터·얼마나·어디서·어디로 | 시간·일·월 **집계 테이블** | 일 93일·월 36개월·연 10년, 적재 주기(기본 5초) 지연 |
| 거래 로그 조회 | 이 거래가 왜 이렇게 됐나 | 거래별 기록·원문(로그 설정·보존 정책) | 최대 24시간 |
| 외부 모니터링 | 서버 자원이 언제 부족했나 | 표준 JVM·OS 지표(기관 모니터링) | 제품 범위 밖(연동은 별도 승인) |

**채택 항목(운영 활용 기준):** 전체·거래·SRC 통신 설정(IN)·Client(호출 시스템)·TGT 통신 설정(OUT)·Adapter(역할 무관)·인스턴스별 거래량, 성공·실패율, 응답시간(평균·P95·최대), 처리 유형(오류 유형)·응답 코드 분포, **차단·제한 건수**(게이트웨이가 TGT 호출 전에 막은 거래). **제외:** 거래별 통계 행(= 거래 로그 중복), 사용자 정의 보고서 빌더, CPU·Heap 이력(외부 모니터링), 통계 화면의 실시간 갱신(대시보드 중복), Client 기준 거래 로그 이동(거래 로그에 Client 검색 조건이 생기면 추가).

### 처리 유형(고정 8종, typed enum)

`OK` 정상 · `TARGET_ERROR` 대상 시스템 오류 · `TIMEOUT` 대상 응답 시간 초과 · `UNKNOWN` 결과 불명 · `AUTH_REJECT` 인증·인가 거절 · `LIMITED` 호출량 제한 · `BLOCKED` 차단(Circuit·서비스 통제·Client 차단) · `INVALID` 요청 검증 실패. 뒤의 4종이 '차단·제한'이다. 유형은 거래 완료 경계(gateway `CompletionGuard`)가 이미 아는 종료 원인을 그대로 쓴다(새 판정 로직 없음).

### 수집 — 저널 적재기가 집계한다 (04 U59로 갱신)

> U59 이전의 메모리 기록기·1분 이중 버퍼·DB 장애 시 10분 후 버림 방식은 **폐기**했다. 통계는 거래 최종 기록(저널 B 등급)에서 파생하므로 별도 기록기가 없고, 유실 없이 정확하며 재적재해도 중복되지 않는다.

1. **원천:** 거래 단회 종료 시 저널에 남기는 최종 trace 레코드(거래·SRC·Client·TGT·인스턴스·처리 유형·응답 코드·지연·바이트). 거래 처리 경로에 통계 전용 코드·I/O가 없다.
2. **집계:** 적재기(`JournalLoader`, 내장 Artemis 저널 소비)가 묶음을 적재하는 **같은 DB transaction**에서, 이번에 **결과 열이 처음 채워진 trace**만 시간·차원별로 묶어 `api_usage_hourly`에 upsert한다(`ON CONFLICT … DO UPDATE SET cnt = cnt + EXCLUDED.cnt`). 상세 행은 `ON CONFLICT (received_at, node_id, boot_id, record_seq) DO NOTHING`(파티션 키 포함, 04 U87 BE-02), trace 결과는 비어 있을 때만 채우므로 재전달·복구 재적재에서도 두 번 세지 않는다([런타임 §5.5](runtime-architecture.md#55-적재기loader)).
3. **상한(S2):** 묶음당 키 수 상한(기본 20,000). 넘으면 Client·코드를 '기타'로 접고 overflow 카운터 + 시간당 1회 알림. 응답 코드는 거래별 상위 8개 외 '기타'.
4. **DB 장애:** 저널에 누적되고 복구 후 적재와 함께 집계된다(지연만 발생). 저널 손상으로 회수하지 못한 구간만 `api_usage_gap`(=`journal_gap` 투영)에 남겨 화면에 "일부 구간 누락"으로 표시한다.
5. **반영 지연:** 적재 주기(기본 5초, 로그 설정 관리) 수준. 화면은 집계 기준 시각을 표시한다.
6. **끄기:** `jag.stats.enabled=false`면 적재기가 통계 upsert를 생략하고 굴림 작업을 예약하지 않는다. 조회 거래는 '수집 꺼짐'으로 거절, 메뉴는 숨긴다.

<details><summary>U59 이전 기준(참고·폐기)</summary>


1. **기록기 `UsageRecorder`(operations 소유, gateway가 포트로 호출):** 거래 단회 종료 지점에서 `record(key, latencyMs, reqBytes, resBytes)` 한 번. key는 스냅샷 사전의 정수 ID 묶음(거래·SRC·Client·TGT·유형·코드 슬롯)이라 문자열 생성이 없다. 값은 현재 분(minute) 맵의 `LongAdder`·고정 12구간 분포 배열에 더한다. 잠금·DB·로그 호출 없음.
2. **이중 버퍼:** 1분마다 현재 맵을 원자 교체하고, 전용 스레드 1개(낮은 우선순위)가 이전 맵을 **노드당 1회 일괄 upsert**한다(`INSERT … SELECT FROM unnest(…) ON CONFLICT … DO UPDATE SET cnt = cnt + EXCLUDED.cnt`). 키에 `node_id`가 있어 노드 간 행 경합이 없다. 연결은 관리·관측 전용 소형 풀(업무 풀과 분리)을 쓴다.
3. **상한(S2):** 분당 키 수 상한(기본 20,000). 넘으면 Client·코드를 '기타'로, 그래도 넘으면 거래를 '기타'로 접고 overflow 카운터 + 시간당 1회 알림. 응답 코드는 거래별 상위 8개 외 '기타'.
4. **저장 실패(S3·S8):** DB 장애 시 최대 10분 버퍼만 유지하고 가장 오래된 것부터 버린다. 버린 구간은 복구 후 `api_usage_gap`에 기록해 화면에 "일부 구간 누락"으로 표시한다. 거래 경로에서 재시도·대기하지 않는다.
5. **종료:** Drain 시 마지막 버퍼를 최대 5초 안에 저장 시도 후 종료한다.
6. **끄기:** `jag.stats.enabled=false`면 기동 시 no-op 기록기를 조립한다(분기 비용 0). 저장·집계 작업을 예약하지 않고 조회 거래는 '수집 꺼짐'으로 거절, 메뉴는 숨긴다.

</details>

### 저장 구조와 보존(03 §6.3 api_usage_*)

| 테이블 | 키 | 파티션·보존 | 용도 |
|---|---|---|---|
| `api_usage_hourly` | bucket_hour, node_id, api_id, src_adapter_id, client_id, tgt_adapter_id, outcome, status_code | 월 파티션, 35일(파티션 DROP, DELETE 없음) | 적재 transaction upsert 대상, 오늘 값·시간별 조회·시간대별 분포 |
| `api_usage_daily` | bucket_date + 같은 차원 | 연 파티션, 400일 | 일별 조회(93일 창), 작년 같은 날 비교 |
| `api_usage_monthly` | bucket_month + 같은 차원 | 10년 | 월별·연별(월 합계) |
| `api_usage_gap` | node_id, from, to, reason | 400일 | 저널 손상·저장소 유실로 회수 못 한 구간 표시(U59) |

측정 열: `cnt`, `fail_cnt`, `blocked_cnt`, `lat_sum_ms`, `lat_max_ms`, `lat_hist int[12]`(≤10·25·50·100·250·500ms·1·2.5·5·10·30초·초과), `req_bytes`, `res_bytes`. ID 열은 업무 ID(text)를 저장하고 표시 이름은 조회 시 현재 카탈로그에서 붙인다(삭제된 항목은 'ID (삭제됨)'). 미인증 호출의 Client는 '미인증'.

**집계 굴림:** operations 예약 작업이 advisory lock으로 한 노드에서만 00:10(KST)에 전날 hourly → daily, 매월 1일 → monthly. 대상 날짜를 한 트랜잭션에서 지우고 다시 넣어 재실행해도 같은 결과(멱등). 오늘 값은 조회 시 hourly 합계로 보탠다. 파티션 생성·DROP도 같은 작업이 미리 수행한다. **늦게 적재된 기록(04 U87 P1):** DB 복구 등으로 이미 굴린 날짜의 거래가 나중에 적재되면 hourly만 바뀌고 daily·monthly는 옛 값이 된다. hourly 행에 `updated_at`, daily·monthly 행에 `rolled_at`을 두고, 같은 예약 작업이 매시 10분에 `hourly.updated_at > daily.rolled_at`인 날짜(보존 범위 안)를 찾아 그 날짜와 그 달을 다시 굴린다(지우고 다시 넣기, 멱등). 중복 가산은 'trace 결과를 처음 채울 때만 가산' 규칙이 이미 막는다. 화면은 다시 굴린 날짜의 집계 기준 시각을 새 값으로 보인다. 시험: 자정 이후 전날 거래 적재 → 일·월 합계 = 시간 합계, 같은 기록 재전달 시 합계 불변.

**규모 예:** 거래 300 × Client 평균 2 × 유형·코드 조합 1.3 × 노드 3 ≈ 시간당 2,300행(실제 거래가 있는 조합만), 행 약 200B → hourly 35일 ≈ 0.4GB, 노드당 분당 upsert 1회(평균 40행). 거래 로그 대비 무시 가능한 쓰기량이다. 실제 수치는 D12 부하 시험으로 확인한다.

### 조회

관리 조회 풀·`statement_timeout`·사용자별 동시 조회 상한(개발 표준 §3.4)을 쓰고 집계 테이블만 읽는다. 결과는 구분별 상위 100행.

| 단위 | 원천 | 서버 상한(UI와 같은 규칙으로 재검증) |
|---|---|---|
| 시간별 | `api_usage_hourly` | 최근 35일(보존) 안, 최대 7일(=168칸) |
| 일별 | `api_usage_daily` + 오늘은 hourly 합계 | 93일 |
| 월별·연별 | `api_usage_monthly` + 이번 달은 daily·hourly 합계 | 36개월·10년 |

**시간대별 분포(폭주 시간대, 04 U60):** 시간별·일별 조회 기간이 hourly 보존(35일) 안에 있으면 같은 조건으로 `GROUP BY extract(hour from bucket_hour AT TIME ZONE 'Asia/Seoul')` 24행(cnt·fail_cnt 합, 집계된 날 수)을 함께 돌려준다(`UsageResult.hours`). 화면은 하루 평균과 평균 TPS(÷3,600)를 그리며, 순간 최대 TPS는 대시보드 실시간 지표가 맡는다(중복 저장 없음). 35일을 벗어나면 `hours`를 주지 않고 화면이 보존 기간을 안내한다. 별도 테이블·예약 작업을 더하지 않는다. 엑셀 다운로드도 같은 조건으로 서버가 다시 집계해 만든다(브라우저 표 값을 받지 않음).

## 관리 통신·설정 동기화 구조 (04 U57)

### 판정

| 검토 항목 | 판정 | 근거·설계 |
|---|---|---|
| 관리 통신을 업무 포트와 분리 | **채택(기존 유지)** | 관리 Connector(기본 9443)와 업무 Connector(기본 8443)를 분리한다. 관리 경로는 업무 Connector에서 404, 게이트웨이 전용 노드는 관리 Connector를 조립하지 않는다(§1.1). |
| 게이트웨이 노드에 관리 수신 포트를 열고 ADM이 직접 호출(직접 Push) | **제외** | 노드마다 인바운드 관리 공격면·인증서·방화벽 규칙이 늘고, ADM이 N대 팬아웃의 부분 실패·재시도·순서를 직접 관리해야 한다. 꺼져 있던 노드는 어차피 Pull로 따라잡아야 해 경로가 둘이 되며, 관리 노드 장애가 반영 장애가 된다(S5 위반). |
| 동기화·상태 조회·운영 명령의 공통 관리 채널 | **채택 — DB 중개 단일 채널** | 지시 = DB 행(`active_release`·운영 명령), 신호 = PostgreSQL LISTEN/NOTIFY(식별자만, 데이터 없음), 수행 = 각 노드가 Pull, 결과 = `node_deployment_status`·`node_cache_state`·상태 보고 행. 세 반영 경로(개발 표준 §3.0)가 같은 채널을 쓴다. |
| Push / Pull / 혼합 | **혼합 채택: 신호 Push + 권위 Pull + 주기 대조** | 신호로 즉시성(통상 1초 이내), 주기 대조(설정 10초·운영 명령 2초)로 신호 유실·재접속·순서 역전을 보정한다. DB가 유일한 기준이므로 중복 신호는 무해하다. |
| 저장과 적용 분리 | 채택(기존) | 변경 후보 저장 → 승인(즉시 승인 U54 포함) → 동기화. 저장만으로는 실행 설정이 바뀌지 않는다. |
| 인스턴스별 적용 버전·결과 확인 | 채택(기존)+보완 | desired/applied generation·digest·시각·오류 코드. 인스턴스 상세에 '관리 통신·동기화'(통신 방식·마지막 상태 보고·변경 신호·마지막 대조·최근 적용 결과·운영 명령) 섹션 추가. |
| 부분 실패·재동기화 | 채택(기존)+보완 | '일부 적용'은 성공이 아니다. 노드는 준비 실패 시 지수 backoff로 최대 3회 자동 재시도 후 '실패'로 고정하고 기존 설정으로 계속 처리한다. 운영자는 원인 해소 후 [재적재](노드)·[동기화](대상). |
| 롤백 | 채택(기존) | 설정 적용 이력 [롤백] = 이전 release를 새 generation으로 재활성(같은 경로·승인 정책). |
| 장애 노드 복구 시 최신 반영 | 채택(기존) | readiness 게이트: DB 활성 generation을 적재·검증하기 전에는 신규 거래를 받지 않는다. DB 없이 오래된 로컬 사본으로 서비스 시작은 제외(만료된 보안 설정 위험). |
| 재기동 없는 반영 | 채택(기존) | 거래 스레드 밖에서 전부 준비 → 원자 교체 → 처리 중 거래는 시작 세대로 종료. |
| 관리 통신 보안 | 채택 | 게이트웨이 노드의 관리 수신 공격면 0. DB 연결 TLS, 런타임 최소 권한 계정(설정 읽기, ACK·상태·로그·통계 쓰기만), NOTIFY는 식별자만, 스냅샷 digest 검증, 운영 명령 행에 요청자·승인자·사유 기록. |
| 거래 자원 격리 | 채택 | 동기화 전용 스레드 1 + 전용 DB 연결 2(LISTEN 1, 조회·ACK 1)로 업무 DB 풀과 분리. 스냅샷 준비는 동시 1건, 이전+새 스냅샷 2벌의 메모리 예산을 준비 전에 검사. |
| LB 상태 확인 위치 | 보완 | 업무 Connector의 전용 경로(메모리 상태만, DB 미조회, UP/DOWN만 응답)로 둔다. 별도 포트로 두면 업무 포트 포화를 감지하지 못한다. |

### 운영 절차·예외

- **신호 유실·DB 재접속:** 다음 주기 대조에서 따라잡는다. 화면의 '마지막 대조'가 30초 이상 오래되면 '대조 지연' 경고.
- **상태 보고 끊김:** 5초 주기, 15초 무응답이면 '응답 없음'(거래 처리 여부와 별개로 표시), 동기화 완료 판정은 '미확인'으로 둔다.
- **운영 명령(긴급 차단·Drain·로그 레벨):** 목표 2초 안에 전 노드 수행. 미수행 노드는 명령 상태에 노드별로 남기고 새 명령으로 재실행하지 않는다(같은 명령 ID 재조회).
- **관리 노드 장애:** 게이트웨이 노드는 영향 없음(S5). 다른 관리 노드 또는 겸용 노드로 접속한다. 설치 점검이 관리 역할 노드 1대 이상을 경고한다.

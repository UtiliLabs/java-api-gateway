# 아키텍처 — 전체 그림과 소스 구조

JAG가 어떻게 이루어져 있고 코드를 어디에 두는지 한 번에 보는 문서입니다. 세부 규칙은 아래 문서가 소유하며, 서로 다르면 [런타임 아키텍처](runtime-architecture.md)(04 U59)가 우선합니다.

| 알고 싶은 것 | 문서 |
|---|---|
| 기술 선정, 실행·스레드·자원, 거래 기록 저널 | [런타임 아키텍처](runtime-architecture.md) |
| 모듈별 책임, 상태, 오류, 안정성 원칙 | [핵심 엔진 설계](core-engine-design.md) |
| 설정 동기화, 서버 재검증, 공통 코드 | [개발 표준](development-standards.md) |
| 한도와 용량 | [용량 보호 계약](adapter-capacity-contract.md) |
| 화면 공통 규칙 | [관리 UI 아키텍처](admin-ui-architecture.md) |
| 테이블과 화면의 연결 | [DB–UI 연결](db-ui-mapping.md) |

개발을 이어갈 때는 [전체 구현 순서](../guide/00-development-start.md#전체-구현-순서)와 [기능별 구현 절차](development-standards.md#기능을-추가하는-순서)를 함께 사용합니다.

## 1. 전체 구성

![전체 구성](../images/overview.svg)

- **배포물은 WAR 하나**이고 필수 외부 서버는 PostgreSQL뿐입니다.
- **거래 실행 평면**은 메모리의 불변 설정만 보고 거래를 처리합니다. **관리 평면**은 포트·스레드·DB 연결을 따로 씁니다.
- 인스턴스끼리 직접 통신하지 않습니다. 설정·지시·결과는 DB로 주고받고, PostgreSQL LISTEN/NOTIFY는 "바뀌었다"는 신호로만 씁니다.

## 2. 거래 한 건의 흐름

![거래 흐름](../images/request-flow.svg)

HTTP/HTTPS·Kafka·RabbitMQ가 같은 단계를 거칩니다. 프로토콜마다 다른 것은 받는 방법과 보내는 방법뿐입니다. 단계별 구현은 [런타임 아키텍처 §3](runtime-architecture.md#3-http-중계--scg-server-web-mvc--가상-스레드), 메시징은 [실행 계약](core-engine-design.md#221-메시징-adapter-실행-계약-c255256)을 따릅니다.

## 3. 장애 격리

![장애 격리](../images/isolation.svg)

대상마다 연결 풀, 동시 처리 한도, 자동 차단 상태를 따로 가집니다. 모든 큐와 버퍼에는 상한이 있고 넘으면 기다리지 않고 거절합니다. 한 대상의 장애를 이유로 JVM을 재기동하거나 서버를 늘리지 않습니다. 근거는 [핵심 엔진 §0](core-engine-design.md#0-설계-최우선-원칙--안정성성능-04-u58)과 [단일 컨테이너 보호](adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)입니다.

## 4. 설정 반영

![설정 반영](../images/config-sync.svg)

DB 저장이 끝난 뒤에만 메모리에 반영합니다. 각 인스턴스는 새 설정을 거래와 다른 스레드에서 모두 준비한 다음 한 번에 바꾸고, 준비에 실패하면 쓰던 설정을 유지합니다. 규칙은 [개발 표준 §3.0](development-standards.md#30-설정-반영-기본-원칙--db-먼저-재시작-없이-04-u47u48)이 정합니다.

## 5. 거래 기록

![거래 기록 저널](../images/journal.svg)

거래마다 DB에 쓰지 않습니다. 로컬 저널에 디스크 기록을 확인한 뒤 진행하고, 적재기가 묶어서 DB에 옮기며 통계도 같은 트랜잭션에서 더합니다. 상세는 [런타임 아키텍처 §5](runtime-architecture.md#5-거래-기록-수집저널db-적재-무손실-지연-허용)입니다.

## 6. 서버 배치

![서버 배치](../images/node-roles.svg)

같은 WAR를 `jag.node.roles`로 겸용·게이트웨이 전용·관리 전용으로 기동합니다. 조립 범위는 [핵심 엔진 §1.1](core-engine-design.md#11-실행-역할-분리--같은-war-기동-시-조립-범위-선택-04-u29)을 따릅니다.

## 7. 모듈

![모듈 지도](../images/modules.svg)

모든 패키지는 `io.utililabs.jag` 아래에 있습니다. 새 최상위 패키지, 여러 업무를 한데 모은 Service, 공통 모듈이 업무 모듈을 부르는 코드는 만들지 않습니다. 모듈별 내부 설계는 [핵심 엔진 §7](core-engine-design.md#7-모듈별-권장-구현-청사진-c233)의 A01~A19가 소유합니다.

| 하위 패키지 | 책임 및 하위 분리 기준 | 개발 묶음(D) |
|---|---|---|
| `bootstrap` | Spring 구성, lifecycle·조립; 제품 진입점은 루트에 단일 배치, 업무 로직 없음 | D01/D02 |
| `shared` | 업무에 독립적인 오류·검증·공통 DTO·시간·상관 식별자·Excel 기반; 도메인 역참조 금지 | D01/D02 |
| `configuration` | 권위 설정 객체·version/참조, 검증/스냅샷, 활성 release와 노드 적용 계약 | D02/D06/D10 |
| `admin` | 관리자 계정·세션/MFA·권한 그룹/데이터 범위·메뉴/내 계정; `identity`, `rbac`, `menu` | D02/D11 |
| `adapter` | SRC/TGT/Endpoint·Connector·HTTP 클라이언트·Kafka/RabbitMQ consumer/producer·TLS·연결 시험; `source`, `target`, `transport` | D03 |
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

**전송 보안의 책임 나눔(C260):** 받는 쪽 TLS는 `adapter/source`의 Tomcat 설정, 보내는 쪽 TLS는 `adapter/target`의 연결 풀이 맡습니다. 키와 인증서는 `keymaterial`, 인증서와 Client의 연결은 `oauth`, 정책과 참조는 `configuration`, 연결 성공·실패 관측은 `operations`가 소유합니다. [TLS 계약](core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260)

**설치 도구(C218):** 같은 WAR의 `JagApplication`이 설치 명령으로 갈라져 실행됩니다. 별도 설치 서버나 앱은 없고, 실행 중인 서버는 스키마를 읽어 확인만 합니다. [설치 계약](../config/configuration.md#자동-초기-설정-및-설치-계약-c218-jag-ops-005)

## 8. 저장소 구조

```text
ROOT/
├── README.md · AGENTS.md                공개 문서
├── REQUIREMENTS.md · JAG-01~04          개발 순서와 정본 (로컬)
├── src/main/java/io/utililabs/jag/      Java, 업무 모듈별 패키지
├── src/main/resources/db/migration/     Flyway SQL
├── src/test/java/io/utililabs/jag/      같은 패키지 구조의 시험
├── admin-ui/
│   ├── src/app · features · shared      운영 콘솔
│   ├── product.html                     운영 진입점
│   ├── review/ · index.html             서버 없이 보는 검토용 (운영 빌드 제외)
│   └── src/styles/theme.css             디자인 토큰
├── docs/                                가이드·참조·설정·예제·도구 (로컬)
└── .jag-local/                          로컬 시험·인계 자료 (Git 제외)
```

## 9. 고칠 곳 찾기

| 바꾸려는 것 | 찾아갈 곳 |
|---|---|
| 화면 표시·입력 | `admin-ui/src/features/<업무>`와 `app/router`의 명세 |
| 관리 API의 검증·저장 | 해당 업무 패키지. 공통 검사는 `shared`와 `admin` |
| 설정이 거래에 반영되는 방식 | `configuration`의 스냅샷 컴파일러 |
| 거래 처리 단계 | `gateway`의 조립 순서와 해당 정책 패키지 |
| 로그·통계에 남는 값 | `transaction`의 기록 형식과 적재기 |
| 그림 | `docs/tools/build-diagrams.py`를 고치고 다시 실행 |

책임이나 경로가 바뀌면 이 문서와 그림을 같은 변경에서 고칩니다.

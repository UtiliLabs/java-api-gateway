# 아키텍처 및 소스 구조 가이드

설계 기준 r110. 실제 Java 구현은 아직 없다. 기존 UtiliLabs Java Privacy Kit의 `doc/guide`, `doc/reference`, `doc/config`, `doc/examples`, `doc/user-guide.md` 분류를 참고하되 JAG의 승인 ROOT `docs/`를 유지한다. 코드/빌드/운영 계약은 JAG REQUIREMENTS §7이 권위다.

핵심 엔진의 책임·호출·실패·자원·확장 경계와 실제 D/P 인수 기준은 [핵심 엔진 설계](core-engine-design.md)를 따른다.

## ROOT

```text
ROOT/
├── README.md / AGENTS.md / REQUIREMENTS.md
├── JAG-01~04         # 로컬 정본 (01 기능·기술 · 02 관리 UI·운영 매뉴얼 · 03 DB · 04 결정대장)
├── src/main/java/io/utililabs/jag/  # Java 도메인별 패키지
├── src/main/resources/            # 설정·Flyway (실물 구현 후)
├── src/test/java/io/utililabs/jag/  # 운영 패키지 대응 시험
├── gradle/                         # 승인 빌드 구성 예정
├── admin-ui/                       # React·TypeScript 실제 UI 선행 소스
│   ├── index.html                  # 실제 엔트리 (npm/Vite)
│   ├── review.html                 # 개발 검토 엔트리
│   ├── preview.html                # 로컬 오프라인 검토본
│   ├── src/app/                    # 조립·라우팅·Shell
│   ├── src/features/               # 업무별 page/component/api/model
│   ├── src/shared/                 # 공통 UI·전송 경계
│   └── src/styles/                 # 중앙 디자인 토큰
├── docs/                           # 가이드·참조·설정·예제·검수 산출물
└── .jag-local/                     # 내부 검토·보호 자료 (Git 제외)
```

## Java 패키지 역할

모든 상대 패키지는 `io.utililabs.jag` 아래에 있다. 신규 모듈 임의 추가, 거대 통합 Service, 공유 모듈의 도메인 역참조는 금지한다.

| 하위 패키지 | 책임 및 하위 분리 기준 | 구현 단계 |
|---|---|---|
| `bootstrap` | Spring 구성, lifecycle·조립; 제품 진입점은 루트에 단일 배치, 업무 로직 없음 | D01/D02 |
| `shared` | 업무에 독립적인 오류·검증·공통 DTO·시간·상관 식별자·Excel 기반; 도메인 역참조 금지 | D01/D02 |
| `configuration` | 권위 설정 객체·version/참조, 검증/스냅샷, 활성 release와 노드 적용 계약 | D02/D06/D10 |
| `admin` | 관리자 계정·세션/MFA·권한 그룹/데이터 범위·메뉴/내 계정; `identity`, `rbac`, `menu` | D02/D11 |
| `adapter` | SRC/TGT/Endpoint·Connector·HTTP 클라이언트·Kafka/RabbitMQ consumer/producer·TLS·연결 시험; `source`, `target`, `transport` | D03 |
| `gateway` | 업무 요청 수명주기, context/deadline·중계 조립·원본/streaming·단회 종료; 도메인 권위 상태 재구현 금지 | D03/D04/D06/D07/D08/D09 |
| `apicatalog` | API 정의/라우팅·허용 조건·별도 Client 사용권한/해지, 실제 인가 경계; `routing`, `authorization` | D06 |
| `approval` | 신청/승인/취소/반려/재신청, snapshot/digest, 간접 변경 영향 계약; 각 도메인의 실행 계약을 호출 | D06/D10 |
| `transfer` | 설정 이관 package·schema·참조 매핑·전건 후보 저장; 비밀 제외 및 대상별 재인가 | D06 |
| `oauth` | 자체 인증 서버·Client·Scope·토큰·폐기, 외부 송신 인증/캐시와 인증 사건 생성; `internal`, `external`, `token` | D05 |
| `keymaterial` | 키·인증서·JCK 연동·회전·암호화/검증 경계; 비밀 핸들·권한만 전달 | D05/D09 |
| `policy` | 등록 VALUE_ITEM 추출·CEL 검증·명시 값 설정·응답 코드/메시지·통신 정책; `extraction`, `validation`, `assignment`, `response`, `communication` | D04/D03/D08 |
| `traffic` | 호출량·전역 동시성·대기/permit·UNKNOWN 격리; 실제 권위 카운터·점유 책임 | D07 |
| `asyncjob` | 내구성 접수/작업·Polling/Callback·재전송·보존; 원업무 재실행 금지 | D08 |
| `transaction` | 거래 기록·조회·추적·보호 저장·spool·직접 반환; 인증 사건과의 실제 UID 연결 | D09 |
| `logconfig` | DB/파일 로그 정책·상속·보존·실효 레벨; `db`, `file` | D09/D10 |
| `audit` | 관리자 작업/인증·운영 사건의 불변 저장, 안전 조회·권한·보존; `admin`, `event` (인증 원천 발행자는 oauth) | D02/D05/D09 |
| `operations` | Dashboard/인스턴스·관측·서비스 통제; `monitoring`, `control`; 실제 ACK는 configuration 권위 사용 | D10 |
| `notification` | 채널·그룹·규칙/발송·억제·시험 | D10 |


Gateway 실행 평면은 공통 거래 수명주기·권위 설정과 분리하고, HTTP/HTTPS·Kafka·RabbitMQ transport와 Health 검사기를 분리한다. 공통 실행 계획과 결과는 [MSG 실행 계약](core-engine-design.md#221-메시징-adapter-실행-계약-c255256)을 따른다. 외부 broker는 선택 업무 대상이다. TCP 업무 중계는 2차 승인 범위이며 1차의 TCP Health와 혼동하지 않는다. 관리 UI의 저장과 설정 활성화도 분리한다. 운영 배포는 단일 WAR이며 Node는 빌드 전용이다.

19개 소유 모듈의 내부 구현 선택·비교·검수 기준은 [핵심 엔진 §7](core-engine-design.md#7-모듈별-권장-구현-청사진-c233)의 A01~A19를 단일 원천으로 참조한다. 화면 추가 시 [관리 UI §5](admin-ui-architecture.md#5-기능-추가와-운영-비용을-줄이는-권장-구현-c233)를 결합한다.

## 변경 시 찾아갈 경로

UI 표시/입력은 소유 feature 및 shared, 실제 관리 API 호출은 feature/api, 공통 세션/오류는 shared/api, 업무 검증과 권위 저장은 해당 Java 도메인, 구성 적용은 configuration을 확인한다. 상세 장애 흐름은 [운영 가이드](../guide/03-operations.md) 참조. 소스에 한국어 책임·계약·예외·처리 이유를 기록하고 구현이 바뀔 때 이 문서의 책임/경로와 함께 갱신한다.

### 본인 계정 UI의 소유 경계 (r95)

`features/my-account/pages/AccountPage.tsx`는 조회/입력/재인증/세션 조작, `features/my-account/model/account.ts`는 표면 검증과 안전 오류 안내, `shared/api/account-contract.ts`는 UI 내부 계정 모델과 오류 경계, `shared/api/ui-port.ts`는 주입 조립을 소유한다. `app/App.tsx`는 세션 폐기·보호 화면 제거·이탈 확인, `app/shell/Shell.tsx`는 계정 진입점을 관리한다. DB/hash/MFA/실제 인증·인가/감사는 Java admin.identity와 기존 서버 공통 계층 책임이며 Mock 대역을 이식하지 않는다.


### 관리자 UI 공통화 (r101)

[관리자 UI 공통 설계 및 유지보수 계약](admin-ui-architecture.md)에서 공통 UI 8개 소유 파일, app/router 조립, feature별 업무 책임 및 디자인 토큰·검수 절차를 관리한다. UI 조립과 표시를 분리하고 기존 공통 기능을 확장한다.

## 설치 도구 조립 경계 (C218)

동일 WAR의 `JagApplication` 명령 분기→bootstrap의 설치 조립→configuration/DB infrastructure의 Flyway·설정 검사, admin 계정 계약, keymaterial 보호 검증, operations 진단을 재사용한다. 별도 운영 앱이나 설치 서버·신규 최상위 도메인 모듈을 신설하지 않는다. runtime은 읽기 전용 스키마·키 검사만 호출한다. [자동 설치 개발 계약](../config/configuration.md#자동-초기-설정-및-설치-계약-c218-jag-ops-005).

## 통합 개발 표준

[통합 설계·개발 표준](development-standards.md)과 [물리 테이블–화면–소유권 연결](db-ui-mapping.md)을 기존 19개 패키지 및 관리자 Feature 책임에 결합한다. 신규 보안·카탈로그·설정 세대 기능은 기존 소유 모듈로 확장하고, 정본에 없는 신규 의존성/물리 테이블/권한/폴더를 자동 생성하지 않는다.


**r108 용량 보호 및 다중 노드 보완:** [현행 설계 계약](adapter-capacity-contract.md)의 연결/처리 한도, 실효값, 군·노드 상태/동기화, 안전 차단·종료·복구와 운영 비용 기준을 관련 업무에 적용한다. 실제 실행 절차 및 수치 확정은 승인된 개발 단계에서 인수한다.

**C234 전체 실행 평면:** [통합 표준 §3.3](development-standards.md#33-전체-실행-평면-db-최소화-및-기능별-동기화-계약-c234)을 단일 원천으로 사용한다. Q0~Q5의 DB 접근 사유와 19개 모듈 cache/권위/UI, 노드군 접속·수집 예산을 기존 소유권 및 48개 원천과 함께 적용한다. 새 DB 권위 또는 별도 캐시 모듈을 생성하지 않는다.


**인스턴스 수용량/장애 설계:** [용량 보호 §5.6](adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237) 참조. 환경 membership과 실제 신규 허가 적격 집합을 분리하고, 노드별 상한·군 권위 및 공유 운영 projection으로 1/2/3/N대에 동일 구조를 적용한다.

## C260 전송 보안 및 권위 책임

adapter/source의 표준 Tomcat TLS listener와 adapter/target의 HttpClient TLS pool은 독립. keymaterial은 용도별 trust/key/cert handle 및 갱신, security는 현재 Client 매핑·OAuth·grant·fence, config는 immutable TLS 정책 및 typed reference/digest, traffic은 handshake/업무 자원 분리, observability는 handshake event 및 요청 이후 거래 추적. C259 가상 응답은 해당 보안 검증 이후만 실행. [TLS-01~10](core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260).

## 단일 컨테이너 실행 자원 보호 (C261)

[C261 단일 컨테이너 보호 계약](adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)을 기존 traffic/operations/gateway/adapter 소유 계약으로 사용한다. 공용 실행기의 admission/dispatch/cleanup 및 scope별 control key와 로컬 자원 벡터를 공통화한다. bootstrap은 노드 전체 hard cap과 recovery/필수 기록/실시간 최소 예약, traffic은 Client/SRC/API/TGT/endpoint/group의 공정 허가, adapter는 실제 연결/stream/handshake/broker 반환, transaction은 결과 불명/remote lease/필수 기록, operations는 원인 귀속/관측/자동 상태와 수동 fence의 독립 합성을 소유한다. 보조 작업은 제한된 lane을 사용하고 장애 경로의 선택적 제한을 우선한다. 개별 scope 장애를 JVM 재기동 또는 노드 증설로 처리하지 않는다. 단일 JVM 공유 GC/OS/DB 등의 실제 한계를 성능 수용 시험에서 확인한다. C261의 컴파일된 scope/자원 handle, 정확 credit 보존·단계별 owner 및 단회 반환, 제한된 비동기 관측을 같은 소유 경계에서 구현한다. 기존 strict authority와 보안 fence를 유지하며 거래별 추가 DB/외부 통신/전체 순회/공용 lock은 금지. 성능 인수 목표는 위 C261 단일 원천을 사용한다.

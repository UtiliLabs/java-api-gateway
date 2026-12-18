# Java API Gateway (JAG)

UtiliLabs의 경량 HTTP/HTTPS·Kafka·RabbitMQ 연계 Gateway. 업무 API 중계, 인증·인가, 호출량 제어, 장애 대응, 거래 추적을 하나의 WAR와 관리자 화면으로 제공하는 것을 목표로 한다.

> 상태: 1차 설계 관리 통합본 v7.2-r144. 최신 결정·검수 기준은 04 r144를 적용한다. 정본 및 제품 계승 React UI 완성·검수 중 · 기존 UI 선행 소스 보존 · Java/BE/DB/운영 배포 미착수. 아래 제품 기능은 목표 계약이다. C259 승인 추가: DEV/TEST 전용 API 가상 응답, PROD 강제 차단 및 실제 TGT 경로 보존. [설계 계약](docs/reference/virtual-response-contract.md). C260 승인 추가: 수신 mTLS, 송신 TLS 독립 설정, Client·OAuth 신원 결박 및 인증서 운영 보호. [통합 TLS 계약](docs/reference/core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260). C261 보호 강화: 기존 보호 엔진을 재사용하며 정상 TPS 감소 1% 이내·P95/P99 증가 2% 이내를 개발 후 측정 목표로 유지한다. [자원 보호 계약](docs/reference/adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op).

## 핵심 가치

- 메모리 우선 설정 처리와 불변 설정 스냅샷, N노드 Active-Active 운영.
- 공통 거래 엔진·Health 스케줄러와 프로토콜별 전송·검사기를 분리하여 향후 승인 기능을 확장할 수 있도록 설계한다. 1차는 HTTP/HTTPS·Kafka·RabbitMQ 사이 9개 연계 조합을 지원 목표로 한다. TCP 업무 중계는 후속, TCP Health는 유지한다.
- SRC/TGT Adapter와 API 기반 라우팅, OAuth 자체 인증 및 외부 인증 연동.
- 원본 요청·응답 중계, 설정 기반 값 추출·검증·설정, 동기 기본 및 선택적 내구성 비동기 처리.
- 거래 로그 저장 방식 선택(평문 기본, 암호화, 미저장), 운영 통제와 안전한 설정 적용.
- 외부 Kafka/RabbitMQ는 등록된 업무 연계 대상이며 자체 운영에 필요한 인프라가 아니다. 미사용 시 broker 없이 운영하고 불필요한 연결·스레드를 점유하지 않는다. Redis 등 필수 추가 인프라 없음. 관리자 화면에서 설정·승인·운영을 일관되게 관리. API 등록·모든 변경·사용 권한·해지는 환경·메뉴별 승인 정책에 따라 수동 또는 시스템 승인 결정을 기록한 후 동기화한다. 계획 점검은 신청·승인 후 예약 실행, 긴급 차단은 별도 권한으로 즉시 처리한다.

- 등록 가능한 설정의 안전한 복사등록(새 ID, 비밀·권한·승인/운영 이력 제외). 공통 관리 양식·검증·저장 기반을 재사용하고 설정 추가가 거래 실행 경로를 불필요하게 변경하지 않도록 설계한다. 관리자 로그인·내 계정·본인 비밀번호 변경·로그아웃, 권한 기반 메뉴 관리. 등록 가능한 일반 설정은 내려받은 XLSX를 그대로 편집·재업로드하고, 같은 구조의 빈 신규 양식·일괄 검증/저장 제공. 거래 로그·이력 등은 조회/제한된 직접 내려받기 전용. 다건 설정 변경은 전건 성공 또는 전건 롤백.

- 실행 가능한 업무 버튼만 표시하고 변경 전 대상·영향 확인 및 서버 재인가를 수행한다. 단건·선택·메뉴 전체·시스템 전체 설정 동기화, 사용 중지 후 최신 적용 확인 및 사용처·진행 거래 해소를 전제로 한 안전 폐기, 거절/복구 안내와 미확인·분산 일부 적용 구분으로 실수를 방지한다.

보안은 개발 전 단계에 적용하는 필수 계약이다. 서버 기본 거부·입력 검증·보호 저장·외부 송신 검증 및 권한 회수 즉시 반영을 목표로 하며, 실제 보안 시험과 독립 QA 통과 전 출시하지 않는다.

## 개발 준비

**개발 인계 진입점:** 최종 정본 승인·인계 및 착수 가능 범위 명시 후 `REQUIREMENTS.md 참조해서 작업 진행해.` 한 줄로 그 범위의 착수·재개를 지시할 수 있다. 세부 작업 선택·참조·재사용·검증·재개는 로컬 REQUIREMENTS §0에서 정한다. 현재 설계 검수 중이므로 이 안내 자체는 착수 승인이 아니다.

현재 합격률은 설계 정본 및 현행 검토 UI의 수행 가능 검수만 대상으로 한다. 실제 제품 성능·DB·설치·다중 노드·운영 빌드 인수는 개발 이후의 별도 조건이며, 현행 판정과 이관 범위는 [검수 상태](docs/artifacts/qa-status.md)를 참조한다.

VS Code에서는 저장소 루트를 폴더로 연다. Claude·Codex 모두 [AGENTS.md](AGENTS.md), 로컬 REQUIREMENTS §1·§7 및 현재 D, 04의 정본 해시/차단 상태를 명시적으로 확인하고 승인받은 최신 ROOT ZIP을 적용한다. 자동 규칙 로딩을 가정하지 않는다. 개발 인계는 지정된 단일 로컬 상태를 사용하고 공개 빌드/시험은 비공개 정본 존재에 의존하지 않는다. 로컬 세트에는 `REQUIREMENTS.md`(개발 단계 및 Java·React 구조 표준)와 기능·기술, 관리자 UI, DB, 사용자 결정대장 4종이 포함된다. 이 다섯 내부 문서는 공개 저장소에 포함하지 않는다. 공개 저장소에 없는 내부 파일의 내용을 추정하거나 자동 생성해서 개발하지 않는다.

- Java는 `io.utililabs.jag` 아래 도메인별 패키지, React/TypeScript는 `admin-ui/` 아래 기능별 페이지·컴포넌트·API·모델을 분리한다. 공통 UI와 서버 기능을 재사용하고 제품 이름과 패키지는 저장소 호스팅 서비스와 독립적으로 유지한다. 기존 저장소에 전달본을 갱신할 때는 로컬 정본 및 Git/IDE 설정을 비교·병합하고 이전 정본은 로컬 보존한다.
- 운영 배포는 단일 WAR를 유지하고 Node.js는 UI 빌드에만 사용한다. 상세 개발·빌드 설정은 승인된 개발 표준과 기술 검증으로 확정한다.
- 사용자 가이드와 검증된 산출물은 프로젝트 루트의 `docs/` 아래에 관리한다. 내부 산출물은 공개 승인 전 Git 제외한다.

### Quick Start — 실제 관리자 UI 검토

압축 해제 후 **`admin-ui/index.html`**을 Chrome 또는 Edge에서 연다. 검토용 로그인 정보는 내부 [설치·실행 가이드](docs/guide/01-getting-started.md)를 확인한다. 운영 계정이 아니다. 실제 계정과 비밀을 입력하지 않는다. 30개 메뉴 및 2개 내부 구분의 목록·상세, 대표 후보 등록/수정/복사, 독립 상세 페이지, 미저장 이동 확인, 내 계정 정보 수정·비밀번호 변경·접속 세션 종료·로그아웃 확인을 BE 없이 확인한다. 검토 중 바꾼 계정 정보와 비밀번호는 현재 페이지 메모리에서만 유지하며 새로고침하면 초기화된다. 변경은 검토용 메모리에만 저장한다. 메뉴 관리의 신규·복사·수정·숨김·복원·삭제·검증 및 실제 사이드바 반영, 인증/거래/관리자 이력의 필수 기간 조회도 검토할 수 있다. 메뉴 설정은 현재 페이지 메모리에서만 유지된다. DB 로그는 공통·예외 후보 신규/수정/복사·검증을 검토할 수 있다. 실제 운영 활성화 및 삭제는 수행하지 않는다. 공통 코드·메시지 관리의 검토 후보 저장·적용 및 확인 문구 변경도 확인할 수 있다. 나머지 업무 전용 폼·실제 권한·승인·Excel·실제 연동은 미완료다.

지원 화면에서는 `최신 설계 시안`을 선택하여 Adapter·서버군·용량·승인·권한·동기화/폐기 및 파일 로그의 대표 연결 흐름을 검토한다. `기존 목록 보기`로 돌아가 기존 업무를 확인할 수 있다. 모의 상태는 실제 등록/권위 적용이 아니다.

W03(SRC/TGT/API)의 일반 오프라인 화면은 활성/변경 후보를 단일 목록에서 보여 주며, 검토 데이터에서 신규 등록·승인·동기화를 연결한다. 원천 미확보 기존 상세의 변경·복사는 차단된다. Excel은 파일 업무 진입을 제공하되 미연결 서비스에 성공 응답을 만들지 않는다. QA 가정 제어는 `?qa=1`에서 별도 확인한다. 운영 entry 연결 및 전체 기능 인수는 미완료다.

`index.html`은 동일 React TSX/CSS의 로컬 전용 렌더러다. 환경의 npm DNS 제약 때문에 React 16.0.0 UMD를 이 로컬 파일에만 포함했다. 제품용 React 19/Ant Design 6의 설치·lock·빌드·실행은 미검증이다. 검토 범위와 재현 가능한 시험은 [현행 검수 상태](docs/artifacts/qa-status.md)에만 관리한다. 실제 인증·MFA·강제 변경·전체 업무 및 운영 스택 인수는 별도다. 실제 제품 진입점은 `admin-ui/index.html`, npm 검토 진입점은 `admin-ui/review.html`이다. 원본 정본 303개 시안은 `.jag-local/ui-preview/index.html`에서 별도로 열람한다.

캐시·동기화 및 DB 권위 분리의 개발 기준은 [통합 설계 표준](docs/reference/development-standards.md#3-성능-중심-캐시동기화-계약), 검수 상태는 아래 연결 문서를 참고한다. 운영 성능은 실제 구현 후 검증한다.

메뉴·기간 조회, 운영 목록·DB 로그 공통/예외 후보 및 신규 공통 코드·메시지의 현행 검토 범위(32개 화면)는 [현행 검수 상태](docs/artifacts/qa-status.md), [메뉴·기간 조회 개발 계약](docs/reference/menu-history-contract.md), [운영 목록·DB 로그 개발 계약](docs/reference/operational-ui-contract.md)에서 확인한다.

### Quick Start — 제품 설치 목표 (개발 예정)

PostgreSQL 전용 DB와 JDK/Tomcat을 준비한 후 설치 명령 `jag setup init`에 접속 정보·환경·키 참조를 등록하면 사전 점검, Flyway 스키마, 필수 기본 데이터와 최초 관리자 등록을 한 번에 처리한다. 동일 WAR를 배포하고 `jag setup verify`로 기동을 확인한 뒤 첫 SRC/TGT·API 등록/승인/적용 및 실제 요청·거래 로그를 검증하는 방식이다. 기존 DB는 자동 삭제하지 않으며 상태 조회·업그레이드도 분리한다. 명령은 개발 요구사항으로 확정된 인터페이스이며 현 버전에서는 실행할 수 없다. [설치 Quick Start](docs/guide/01-getting-started.md#제품-quick-start--개발-완료-후-제공할-자동-설치-경로-c218) 및 [자동 설치 계약](docs/config/configuration.md#자동-초기-설정-및-설치-계약-c218-jag-ops-005)을 참조한다.

처음 제품을 평가할 때는 명시 시험 프로필 `jag setup init --profile quickstart`를 사용하도록 개발한다. 전용 시험 DB에 초기 관리자 `admin`(초기 암호는 내부 Quick Start 참조), 기본 코드·메뉴·권한 및 SRC 10/TGT 30/API 30/Client 30개를 등록하고, 승인·적용 후 실제 호출로 거래 로그 30건을 확인한다. 운영 기본 설치에는 시험 계정 암호와 업무 표본을 넣지 않는다. 현재는 개발 계약이며 실행 미구현이다.

### 상세 문서 및 인계 (로컬 ROOT ZIP)

- [사용자 가이드](docs/user-guide.md)
- [아키텍처·패키지·디렉터리 구조](docs/reference/architecture.md)
- [핵심 엔진 설계 및 개발 인수 계약](docs/reference/core-engine-design.md)
- [메뉴 관리·이력 조회 연동 계약](docs/reference/menu-history-contract.md)
- [02 공통 코드·메시지 화면 보완편](docs/reference/catalog-ui-design-r106.docx)
- [UI 재사용 및 Codex 연동 가이드](docs/guide/02-admin-ui.md)
- [관리자 UI 공통 설계 및 유지보수 계약](docs/reference/admin-ui-architecture.md)
- [설치·실행](docs/guide/01-getting-started.md) / [운영·장애 대응](docs/guide/03-operations.md) / [문제 해결](docs/guide/04-troubleshooting.md)
- [설정 참조](docs/config/configuration.md) / [실행 예제](docs/examples/README.md) / [검수 상태](docs/artifacts/qa-status.md)

정본–React–HTML 동기화 검사는 로컬 `python docs/tools/verify-ui-sync.py`로 실행한다. 정본 변경 시 실제 화면/검토 HTML도 함께 검증한다. 파일 로그 조회에는 정본 6열과 대상 ID·대상 구분·실효 레벨 검색을 적용했다. API 목록은 기본 3조건과 참조 통합 검색, API 상세의 등록 관계 5개 항목을 연결했다. 전체 14 원천표 396행을 검토 UI 데이터로 대조한다. r98은 원본 시안 기반 공통 정책 6개·승인·설정 이관 목록과 기본 검색을 정정했다. [표본 범위 및 잔여](docs/artifacts/ui-review/sample-coverage.md). 실제 업무별 시뮬레이션 기준은 [관리자 UI 가이드](docs/guide/02-admin-ui.md)를 참조한다.

이 링크는 로컬 배포용 초기 산출물이다. 공개 저장소에는 사용자 승인 전 docs 및 내부 정본을 게시하지 않는다.

## 개발 환경과 범위

| 항목 | 설계 기준 |
|---|---|
| Java | JDK 25 LTS (JAG 제품별 예외) |
| 서버 | 외부 Tomcat 11, Servlet 6.1, 단일 WAR |
| 프레임워크 | Spring Boot 4.1, Spring Security |
| 저장소 | PostgreSQL 17, pgJDBC, HikariCP, Flyway |
| HTTP | Apache HttpClient 5 Async, Servlet Async I/O |
| 관리자 UI | React, TypeScript, Ant Design |
| 빌드 | Gradle Wrapper, Node.js/npm 빌드 전용 |
| 문자셋 | 소스·설정·문서·관리 UI UTF-8. 업무 요청/응답은 원본 바이트 및 설정 인코딩 보존 |
| 라이선스 | Apache License 2.0 |

실제 의존 버전과 호환성, 라이선스는 01의 착수 PoC에서 검증하고 잠근다. TCP/FEP 업무 중계, 과거 통계·리포트, 범용 XML/Body 변환·별도 메시지 정의 저장소·업무 도메인 자체 검증·EAI·업무 파일 저장관리·FTP/SFTP·독립 Swagger 포털은 1차 제외 범위다. 승인된 프로토콜 capability의 제한된 값 추출·검증·명시 설정과 TCP Health Check는 1차 범위다. 기타 WAS 지원은 승인 전 확장하지 않는다.

## 개발 착수

현재는 단계 A 정본 검수 및 UI 디자인 시안 작업만 진행한다. 기존 단계 B UI 선행 소스는 보존하며 실제 제품 개발은 별도 승인 이후다. Java/BE/DB/운영 배포는 승인 전 미착수다. 로컬 REQUIREMENTS 및 AGENTS 개발 규율을 적용하고 UI 소스를 폐기하지 않고 확장한다. 제품 설치·기동 명령은 실제 빌드와 배포가 검증된 뒤 제공한다.

UI 개발은 실제 제품용 React/TypeScript 소스를 먼저 작성하고 공통 디자인 시스템과 대표 업무 화면을 검증한 뒤 전체 메뉴로 확장한다. Mock 모드는 개발·검증용이며 운영 보안이나 실제 업무 처리의 증거가 아니다. 후속 Java BE/DB 구현은 기존 UI와 API 경계를 재사용하여 실제 API·보안·단일 WAR 통합 검증을 완료한다. 운영에는 별도 Node.js 서버가 필요하지 않으며 Mock 응답·개발 서버·fixture는 운영 빌드에 포함하지 않는다. 현재 오프라인 검토 범위의 브라우저 검증과 정식 React/실제 연동 인수를 구별한다. 전체 UI 및 제품 인수 미완료다.

**설계 목표 보완:** SRC/TGT의 연결·동시 처리·TPS·유한 대기 및 서버군/노드별 용량 보호, 안전 종료·장애 격리·복구, 메모리 기반 운영 지표와 다중 노드 설정 동기화. 운영 상태 및 설정은 기존 관리자 업무에서 연결하며 별도 필수 인프라를 추가하지 않는다. 실제 제품 기능은 개발 예정이다.

### 공통 개발 표준 및 성능 설계

[프로젝트 구조·소유권](docs/reference/project-structure.md) · [통합 설계·개발 표준](docs/reference/development-standards.md) · [48개 물리 원천–업무 화면 연결](docs/reference/db-ui-mapping.md). 공통 코드·메시지는 Gateway·관리 API·CLI·UI가 같은 계약으로 소비하도록 개발한다. 운영 설정은 불변 메모리 snapshot으로 조회하고 실제 DB 권위 검사와 내구성 기록은 보존한다. 신규 공통 설정 관리 2개 화면은 검토 모드이며 실제 DB/서버 적용은 미구현이다.

개발 시 [19개 모듈별 권장 구현](docs/reference/core-engine-design.md#7-모듈별-권장-구현-청사진-c233)과 [관리자 UI 권장 구현](docs/reference/admin-ui-architecture.md#5-기능-추가와-운영-비용을-줄이는-권장-구현-c233)을 참조한다. 승인 계약을 지키면서 운영·유지보수 비용을 줄이는 내부 구현을 선택한다.


**인스턴스 운영 설계:** 노드 자동 등록·증감, 정상/장애 시 이론 수용량 및 노드별·군 보호, 기존 예산 검증과 Drain/복귀를 [용량 보호 §5.6](docs/reference/adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237)에서 통합 관리한다.

**운영 편의 상세 설계:** [사전 설정·자원 보호·운영 추천](docs/reference/adapter-capacity-contract.md)과 [노드/Adapter별 파일 로그](docs/reference/operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241). 파일명 `<name>_yyyyMMdd.log`, 노드 고정 식별자/Adapter 코드 기준의 [경로·회전 계약 FL06](docs/reference/operational-ui-contract.md#fl06-파일명식별자시각-계약-c242)을 적용한다. 실제 기능 구현 및 검증 전 설계 목표이다.

**1차 메시징 범위(C255~256):** Apache Kafka·RabbitMQ는 선택적인 외부 업무 연계 대상이다. 사용하지 않을 때 broker 설치/접속/실행 스레드가 필요하지 않다. HTTP/HTTPS·Kafka·RabbitMQ 9개 조합을 지원하는 설계이며 실제 제품 검증은 개발 인수로 진행한다. TCP 업무 중계는 후속이다.

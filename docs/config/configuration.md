# 설정 · 설치 참조

서버를 **띄우기 위해 정하는 값**만 다룹니다. 업무·운영 값은 모두 운영 콘솔에서 바꾸며 재시작하지 않습니다.

## 기동 설정 한눈에 보기

아무것도 바꾸지 않아도 안전한 기본값으로 동작합니다. 꼭 정해야 하는 것은 DB 접속과 키 저장소 위치입니다.

| 설정 | 환경 변수 | 기본값 | 언제 바꾸나 |
|---|---|---|---|
| `spring.datasource.url` · `username` · `password` | `SPRING_DATASOURCE_URL` · `…_USERNAME` · `…_PASSWORD` | 없음(필수) | 설치할 때. 비밀번호는 보호된 파일이나 비밀 저장소로 주입 |
| `jag.environment` | `JAG_ENVIRONMENT` | 없음(필수) | 설치할 때. `DEV`·`TEST`·`PROD` |
| `jag.node.roles` | `JAG_NODE_ROLES` | `GATEWAY,ADMIN` | 업무 서버와 관리 서버를 나눌 때 · [설명](#실행-역할-jagnoderoles-u29) |
| `jag.instance.id` | `JAG_INSTANCE_ID` | 단독 실행이면 `DEFAULT` | 인스턴스가 2대 이상일 때(필수). 거래 ID에 들어감 · [설명](#인스턴스-id와-거래-id-jaginstanceid-u70) |
| `jag.transaction-id.zone` | `JAG_TRANSACTION_ID_ZONE` | `+09:00` | 거래 ID 시각을 다른 표준시로 쓸 때 · [설명](#인스턴스-id와-거래-id-jaginstanceid-u70) |
| `jag.modules.enabled` | `JAG_MODULES_ENABLED` | `GATEWAY` | TCP·메시징·업무 실행·파일·DB·EDI를 쓸 때 · [설명](#기능-모듈-jagmodulesenabled-u71) |
| `jag.file.local-roots` | `JAG_FILE_LOCAL_ROOTS` | 없음(로컬 디렉터리 연계 불가) | 로컬 디렉터리 연계를 쓸 때 · [설명](#기능-모듈-jagmodulesenabled-u71) |
| `jag.jdbc.drivers-dir` | `JAG_JDBC_DRIVERS_DIR` | `${catalina.base}/jag-drivers` | PostgreSQL 밖의 업무 DB를 쓸 때 · [설명](#기능-모듈-jagmodulesenabled-u71) |
| `jag.journal.path` | `JAG_JOURNAL_PATH` | `${catalina.base}/jag-journal/<인스턴스 ID 소문자>` | 거래 기록용 디스크를 따로 둘 때 · [설명](#거래-기록-저널-u59) |
| `jag.stats.enabled` | `JAG_STATS_ENABLED` | `true` | 사용 통계를 쓰지 않을 때 · [설명](#거래-통계-수집-jagstatsenabled-u55) |
| `jag.instance.purpose` | `JAG_INSTANCE_PURPOSE` | `Gateway` | 화면의 제품 용도 표기를 바꿀 때 · [설명](#제품-용도-표시-jag-ui-purpose) |
| `spring.datasource.hikari.maximum-pool-size` | `SPRING_DATASOURCE_HIKARI_MAXIMUMPOOLSIZE` | 10 | 변경 알림 전용 1개와 대조용을 합쳐 최소 2개다. 운영 시 동시 관리 요청과 노드 수를 반영해 DB 연결 예산 안에서 정한다. |
| `jag.ui.theme.primary` · `nav` | `JAG_UI_THEME_PRIMARY` · `JAG_UI_THEME_NAV` | `#2f5fe3` · `#0c1a33` | 회사 색에 맞출 때 · [설명](#화면-브랜드-색-jaguitheme-u51) |
| `JAG_RUNTIME_MODE` | 같은 이름 | 운영 모드 | 개발·테스트 노드에서 가상 응답을 쓸 때 · [설명](../reference/virtual-response-contract.md#vr-01-실행-모드-권위-및-환경-분리) |

### 설치 설정과 키 공급

`src/main/resources/application.properties`의 주석 예시는 서버별 설정을 선택할 때 사용합니다. 제품 WAR 안의 기본값은 유지하고 외부 설정 파일이나 Spring 환경 변수로 주입합니다. 비밀번호는 소유자만 읽을 수 있는 보호된 설정 원천에 둡니다.

| 항목 | 설정 기준 |
|---|---|
| `jag.setup.schema` | 설치 소유자가 만든 전용 스키마. 실행 계정에는 USAGE만 부여하고 CREATE를 주지 않습니다. |
| `jag.setup.root-certificate` | 접속 호스트 검증에 사용하는 DB CA 인증서 파일의 절대 경로입니다. |
| `jag.setup.migration.username`·`password` | 설치 프로세스에서만 사용합니다. 운영 서버에는 노출하지 않습니다. |
| `jag.keys.store`·`password` | 관리 평면의 보호된 외부 PKCS12 파일과 그 암호입니다. 개인키·비밀번호를 소스나 명령 인자로 넣지 않습니다. |
| `jag.keys.mfa-version` | 양의 정수입니다. 해당 저장소의 `jag-admin-mfa-<버전>` 별칭이 관리자 MFA용 AES-256 전용 키를 가리킵니다. 이전 버전 데이터가 남아 있으면 해당 키를 보존합니다. |
| `jag.keys.transfer-version` | 이관 패키지 임시 저장에 쓰는 전용 AES-256 키 버전입니다. 기본값 1이며 이관을 사용하는 관리 노드의 외부 PKCS12에 `jag-transfer-1` 키가 필요합니다. 기존 저장소에 키가 없으면 기존 키를 보존하면서 전용 키를 추가합니다. 교체할 때는 모든 관리 노드에 새 별칭(예를 들어 `jag-transfer-2`)을 추가한 뒤 값을 2로 바꿉니다. 이전 산출물 만료 전에는 이전 키를 지우지 않습니다. |
| `jag.alert.origins` | 쉼표로 구분한 알림용 HTTPS 원점 목록입니다. 경로·쿼리·인증정보는 넣지 않습니다. 공란이면 HTTP 채널 신규 주소 등록과 송신을 허용하지 않습니다. 폐쇄망에서는 필요할 때만 내부 중계 서버를 지정합니다. |
| `jag.keys.alert-version` | 알림 전달 주소·인증정보에 전용 AES-256 키 `jag-alert-<버전>`을 사용합니다. 기본 버전은 1입니다. 모든 관리 노드에 새 키와 기존 읽기 키를 함께 배치한 뒤 번호를 변경합니다. 키가 없으면 신규 채널 등록과 주소 변경을 차단합니다. 외부 알림을 쓰지 않는 설치는 기존 키 파일로 콘솔을 운영할 수 있습니다. |
| `jag.keys.privacy-version` | 양의 정수입니다. `jag-admin-pii-<버전>`은 계정 개인정보를 암호화하는 AES-256 키, `jag-admin-index-<버전>`은 정확히 일치하는 검색에 쓰는 HMAC 키입니다. 번호를 올리면 새로 저장하는 값부터 새 키를 쓰고, 이전 키는 기존 값을 읽고 찾는 데 계속 필요합니다. |

포트와 TLS는 Tomcat의 `server.xml` Connector에서 정합니다. 업무 포트는 8443, 관리 콘솔은 9443이 기본입니다. 설치와 기동에서 같은 Connector 설정을 확인합니다. `--tomcat`은 해당 설치 명령에서만 CATALINA_BASE와 기본 저널 경로의 기준으로 쓰입니다. Tomcat 바이너리와 설정을 분리하면 CATALINA_HOME도 지정합니다. 관리 전용에서는 업무 포트를, 업무 전용에서는 관리 포트를 server.xml에서 제거합니다. 업무 수신 목록에는 실제 설정과 일치하는 주소·포트·HTTPS·인증서 요청 정책만 올라갑니다. 같은 포트의 SSLHostConfig마다 요청 정책이 다르면 하나의 값으로 보고할 수 없으므로 기동이 거절됩니다.

### Tomcat Connector 설치

1. [Connector 예제](tomcat-connectors.xml)에서 선택한 역할의 Executor와 Connector를 기존 `server.xml`의 같은 Service 안에 넣습니다. 예제는 Service 전체를 대체하지 않습니다. Executor가 Connector보다 앞에 와야 합니다. 이 WAR를 전용 Host에 배포하고 사용하지 않는 기본 HTTP 포트는 닫습니다.
2. `GATEWAY`는 업무용 가상 스레드와 8443, `ADMIN`은 관리용 플랫폼 스레드와 9443을 사용합니다. 겸용은 두 쌍을 둡니다. 예제의 연결 수와 대기열은 설치 예시입니다. 운영 용량은 [용량 계약](../reference/adapter-capacity-contract.md)에 따라 정합니다.
3. 기본 수신 IP는 각 포트 모두 `127.0.0.1`입니다. 직접 접속을 열 때는 Tomcat의 address·port와 WAR의 `jag.connector.admin.address`·`jag.connector.admin.port` 또는 `jag.connector.gateway.address`·`jag.connector.gateway.port`를 같은 로컬 IP와 포트로 지정합니다. 관리 IP는 관리망에서만 접근을 허용합니다. 전체 주소 바인딩과 동일 포트는 허용하지 않습니다.
4. Tomcat 계정만 읽을 수 있는 인증서와 비밀번호 파일을 예제의 각 경로에 준비합니다. 실제 접속 호스트와 인증서 이름이 일치해야 합니다. 프록시를 쓰면 프록시에서 이 포트까지도 TLS를 사용합니다.
5. `jag.war`의 기본 문맥은 `/jag`입니다. 관리 화면은 `/jag/admin/ui/`, 관리 API는 `/jag/admin/api/v1`, 업무 거래는 `/jag/gateway/` 아래에 있습니다. 로드밸런서의 상태 확인은 두 포트 모두 `/jag/health/ready`(새 요청을 받을 수 있으면 200, 아니면 503)와 `/jag/health/live`(프로세스 응답)를 씁니다. 다른 문맥에 설치하면 앞의 `/jag`만 바꿉니다. 다른 역할·포트·주소로 접속하면 404를 반환합니다.

> 비밀번호·개인키·토큰은 예제, 명령 인자, 로그에 적지 않습니다. 설정 값이 틀리면 서버가 이유를 알리고 기동을 멈춥니다.

## 자동 초기 설정 및 설치 계약 (C218, JAG-OPS-005)

설치는 WAR에 들어 있는 명령 하나(`jag setup`)로 합니다. 설치 전 점검부터 DB 구성, 최초 관리자 생성, 설치 후 확인까지 같은 명령이 처리합니다. 처음 설치한다면 [시작하기](../guide/01-getting-started.md)를 따라 하고, 아래는 세부 규칙이 필요할 때 봅니다.

### 1. 설치 구조와 책임

- PostgreSQL 17, JDK 25, 외부 Tomcat 11은 운영자가 준비한다. 설치 도구가 OS 패키지 설치, DB superuser 접속, 방화벽 개방, 서비스 시작·재시작, TLS 검증 해제, 다른 WAR 교체를 암묵적으로 수행하지 않는다. Node.js, npm, Gradle, Redis/MQ, 외부 OAuth 서버, 인터넷은 설치/운영 필수 조건이 아니다.
- 배포물은 기존 **단일 WAR**를 유지한다. Linux/Windows용 `jag`/`jag.bat` 실행 래퍼는 그 WAR와 동일한 빌드의 클래스/라이브러리를 사용해 `JagApplication`의 설치용 명령 분기로 진입한다. 실제 `main`/Servlet initializer는 하나, 명령은 웹 서버·업무 listener·스케줄러를 기동하지 않는다. 로컬 WAR의 classpath를 안전하게 준비하고 Servlet 제공 의존성을 분리하며 종료할 때 자원을 모두 반환한다. 별도 설치 서버, 중복 Java 앱/엔진, 추가 서비스 또는 별도 운영 JAR를 만들지 않는다.
- `bootstrap`은 CLI 파싱·외부 설정·비밀 주입·검사 조립 및 출력만 담당한다. `configuration`과 DB infrastructure가 기존 설정/권위 저장 및 migration 서비스를 제공하고, 관리자 생성은 `admin`의 계정 생성 계약(해시/보호/초기 변경/감사)을 재사용한다. 키/인증서 검증은 `keymaterial`/기존 JCK, 운영 진단은 `operations`의 공통 검사 계약을 이용한다. 스키마와 코드/메뉴/권한 seed 원천은 각각 한 곳에만 유지한다. 운영 startup은 같은 읽기 전용 스키마/설정 검사를 호출하고 DDL/seed/관리자 생성을 실행하지 않는다.
- 접속 정보는 외부 보호 설정으로 한 번 등록한다. 대화형 명령은 DB 주소·DB명·스키마·환경/노드 식별·runtime 및 migration 계정·TLS/키 참조·Tomcat/경로를 안내하고 기본값/변경 영향/재사용 값을 표시한다. 무인 설치도 동일 검증기를 사용하며 비밀은 승인된 외부 파일/secret provider 또는 숨김 입력으로 주입한다. 비밀번호·개인키를 명령행 인자, JDBC URL, shell history, 진단 로그, stdout/JSON, 공개 예제에 넣지 않는다. 출력 파일은 소유자 접근만 허용하고 기존 파일/심볼릭 링크/경로 탈출은 안전하게 거절한다. migration 자격은 runtime 설정에 저장하지 않는다. DB/키의 실제 형식·식별 방식은 01/03 승인 계약을 그대로 적용한다.

### 2. 명령과 실행 순서

| 명령 | 역할과 변경 경계 |
|---|---|
| `jag setup check [--tomcat 경로]` | **읽기 전용** 사전 점검. Java·Tomcat 버전, 필수 설정, 환경·역할·인스턴스 ID·기능 모듈, 저널 위치의 쓰기·fsync·여유 공간, 관리자 보호 키, `server.xml`의 Connector·Executor·주소, 인증서 유효 기간과 접속 이름(SAN), 포트 충돌, DB 연결·버전·UTF-8·TLS·주 서버·전용 스키마·계정 분리를 항목별로 알린다. Tomcat 위치는 `--tomcat`이나 `CATALINA_BASE`로 찾고, 모르면 그 항목만 건너뛴다. 실행 계정이 읽을 수 없는 인증서는 확인 항목으로 표시한다. 선택 연계(IdP·Webhook 등)는 점검하지 않는다. |
| `jag setup init [--tomcat 경로] [--profile quickstart] [--mfa required\|optional] [--setup-link email\|handover]` | 빈 전용 스키마에 migration → 기본 데이터 → 최초 관리자 → 실행 계정 권한 확인을 차례로 한다. 화면에서 실행하면 빠진 설정만 묻고, 키 파일이 없으면 새로 만들며, 입력한 값을 소유자만 읽는 설정 파일로 저장한다. 설치 계정은 저장하지 않는다. 사전 점검을 통과하고 대상을 확인받은 뒤에만 변경한다. 끝난 설치에 다시 실행하면 아무것도 바꾸지 않고, 중단한 설치는 남은 단계만 이어서 한다. |
| `jag setup status` | **읽기 전용** 설치 상태, 현재 스키마 버전, 아직 적용하지 않은 변경, 시험용 설치 여부와 다음 조치를 알린다. |
| `jag setup upgrade --backup-ref 백업 --drain-ref 중지근거` | 이전 버전 DB를 WAR의 버전으로 올린다. 적용할 변경을 먼저 보여 준다. 이전 버전과 함께 실행할 수 없는 변경이 있으면 모든 인스턴스를 중지할 때까지 거절한다. 백업과 중지 근거, 전후 버전을 감사에 남긴다. `init`은 기존 DB의 버전을 올리지 않는다. |
| `jag setup takeover --instance ID --reason 사유 --operator 확인자` | 폐기한 서버의 인스턴스 ID를 새 서버가 이어 쓰게 한다. 임대가 끝난 인스턴스만 받고, 지금까지의 시각을 모두 쓴 것으로 기록해 거래 ID가 겹치지 않게 한다. |
| `jag setup recover --backup-ref 백업 --reason 사유 --operator 확인자` | DB를 백업에서 복원한 뒤 한 번 실행한다. 모든 인스턴스가 중지돼 있어야 한다. 인스턴스마다 기동 이력을 비우고 세대와 거래 ID 예약을 올리며, 복구 세대를 올리고, 되살아난 로그인 세션과 재설정 링크를 끝낸다. |
| `jag setup drivers add <파일>` · `list` · `remove` | JDBC 모듈을 켠 설치에서 업무 DB Driver 파일을 허용 목록에 등록·조회·해제한다. 파일명·SHA-256·Driver 클래스를 기록하고 감사에 남긴다. 사용 중인 Driver는 해제하지 않는다. Driver 파일 업로드 경로는 관리 화면에 두지 않는다 |
| `jag setup verify [--host 이름] [--ca 파일]` | **읽기 전용** 배포 후 확인. DB 버전과 실행 계정 권한, 등록된 인스턴스의 상태와 설정 일치, 이 서버의 업무·관리 포트별 상태 확인(`/health/live`·`/health/ready`), 한 포트에서 다른 평면의 경로가 막히는지, 관리 화면이 열리는지를 본다. 인증서는 브라우저와 같은 규칙으로 검증하므로 `--host`에는 인증서에 있는 이름을, 사내 인증서면 `--ca`에 발급 기관 파일을 적는다. 업무 거래는 보내지 않는다. |

- `--json`을 붙이면 마지막에 한 줄로 `exit`·`state`·`next`·`items`(항목 코드·결과·설명)를 낸다. 종료 코드는 정상 0, 사용법 2, 환경·계약 오류 3, 대상 미확인 4, 적용 중 실패 5다. 5가 나오면 `status`로 결과를 다시 확인한다.
- 변경 명령(`init`·`upgrade`·`takeover`·`recover`)은 화면에서는 `명령 환경/DB/스키마`를 직접 입력해야 실행한다. 무인 실행은 `--target 환경/DB/스키마 --approve 명령`을 함께 준다. 확인을 생략하는 옵션은 없다.
- Quick Start 기본 경로는 `init` → WAR 배포/기동 → `verify` → 최초 로그인·비밀번호 변경/MFA → 첫 거래 설정·승인·중계·거래 로그 확인이다. 문제 발생 시 `check`/`status`로 원인을 확인한다. `upgrade`는 최초 설치와 분리한다. 외부 Tomcat 파일 수정이 필요한 경우 안전한 템플릿/차이와 적용 지점을 안내하고 기존 server.xml을 무단 덮어쓰지 않는다.

### 3. DB 스키마·기본 데이터·안전한 재실행

- HA-004의 단일 DB/VIP/multi-host는 외부 보호 bootstrap의 승인 주소 방식이다. 동일 환경/cluster·TLS·스키마 및 현재 쓰기 primary 검증을 공유한다. 연결 실패 시 구 pool의 신규 사용을 차단하고 새 접속 및 recovery epoch·readiness를 검증한다. 읽기 replica를 권위에 사용하거나 자동 DB 승격/복구를 수행하지 않는다. [HA-004 전환 계약](../reference/development-standards.md)을 따른다.
- DBA는 전용 DB와 schema 소유/migration role, runtime 최소 권한 role을 사전 준비한다. 필요하면 `check` 결과에서 해당 DB에 적용할 최소 권한 SQL/준비 방법을 출력하되 DBA 승인 없이 실행하지 않는다. runtime DDL·schema ownership·superuser 금지. TLS hostname/CA 검증 및 DB 식별, 스키마 경로·소유권·타 서비스 오염 검사를 먼저 수행한다.
- `src/main/resources/db/migration/`의 versioned SQL만 배포한다. Flyway history는 `flyway_schema_history` 단일 권위(03 §6.3~6.5, 01 T21)다. migration을 배포 전 한 번 실행하는 기존 계약을 유지한다. 전용 설치/upgrade 잠금으로 전체 migration·seed·관리자 초기화 경합을 직렬화하고 Flyway 자체 잠금도 보존한다. 다른 실행은 변경하지 않고 대기 상한 후 안전한 종료/상태 안내. runtime 노드는 읽기 전용 검증에서 불일치 시 readiness를 닫는다. 별도 migration history/설치 상태 테이블은 만들지 않고 기존 권위 이력/실제 카탈로그/계정의 조합으로 상태를 판정한다.
- 사전 확인 결과는 **빈 전용 스키마 / 정상 설치 / 중단 후 일관된 재개 가능 / 기존 지원 버전(업그레이드 전용) / 불명·오염·checksum 불일치·더 높은 버전(차단)**으로 구별한다. Flyway `clean`, 자동 `repair`, 자동 baseline-on-migrate, 무조건 drop/truncate, 적용 이력 덮어쓰기, 임의 스키마 복구는 제공하지 않는다. 빈 스키마에 대한 migrate와 적용된 이력 검증만 허용하고 미검증 DB에는 쓰지 않는다.
- 승인된 코드 카탈로그, 기본 권한/보호 메뉴 및 기본 설정의 seed만 적용한다. seed는 안정 ID·참조·고유 제약을 사용하고 미등록 필수 원천만 초기 설치 단계에서 생성한다. 사용자 수정값·비활성 상태·권한 변경을 재실행/업그레이드가 강제 초기화하지 않는다. 변경된 표준 seed는 버전 migration에서 명시적으로 처리한다. 운영 seed에는 검토 fixture, 임시 로그인, 예제 업무 거래·Client·권한, 실제 비밀을 포함하지 않는다. 격리 시험 설치의 실제 등록은 §3.1을 별도로 적용한다. 초기 보안값과 기본값은 승인된 원천만 쓴다.
- 일반 설치와 Quick Start 모두 최초 계정은 `admin`이며 초기 비밀번호도 `admin`이다. 알려진 초기값이므로 **설치자만 관리 경로에 접속할 수 있는 상태에서** 첫 설정을 마친다. 최초 생성 시 새 salt로 단방향 해시만 저장한다. 생성·관리자 그룹 부여·감사는 한 트랜잭션으로 처리한다. 기존 계정이 있으면 암호·상태·권한을 재설정하지 않는다. 최초 로그인에서 비밀번호를 변경한다. 초기값 재사용을 거절하고 변경 시 기존 세션을 폐기한다. 새 비밀번호와 설치 정책에 따른 인증을 마친 뒤 관리망에 공개한다.
- 설치 기본값은 `--mfa required --setup-link email`이다. 관리자 인증 앱은 인터넷 연결 없이 동작한다. 폐쇄망에서는 서버와 인증 기기의 시각을 맞추고 내부 메일 서버를 쓸 수 있으면 기본값을 유지한다.
- 메일이 없는 환경에서는 `jag setup init --setup-link handover`로 설치한다. 이메일 주소는 비워 둘 수 있다. 메일과 인증 기기가 모두 없는 독립망에서는 `jag setup init --setup-link handover --mfa optional`을 사용한다. 이 조합은 인터넷·외부 인증·SMTP 없이 동작한다. MFA를 등록하거나 초기화한 계정은 계속 인증 앱이 필요하다. [사용자 관리]에서 사용 계정 등록 또는 비밀번호 초기화 시 조치 권한자가 자기 비밀번호를 다시 입력한다. 한 번 표시되는 링크를 수신자 본인 확인 후 승인된 별도 경로로 전달하고 창을 닫는다. 링크는 30분 동안 한 번만 쓴다. 유실 시 비밀번호 초기화로 재발급한다. 메일 장애가 직접 전달로 자동 전환되지는 않는다.
- 이메일 전달 설치는 관리 노드마다 같은 `jag.admin.console-url`(실제 관리 화면의 HTTPS 주소, 예시 `https://console.example.invalid/jag/admin/ui/`), `jag.mail.host`(승인된 SMTP 중계 서버), `jag.mail.from`(발신 주소 하나)을 지정한다. 기본은 587번 포트에서 STARTTLS 필수다. 처음부터 TLS로 접속하면 `jag.mail.implicit-tls=true`와 `jag.mail.port=465`를 함께 지정한다. 서버 인증서를 JVM에서 신뢰할 수 있어야 한다. SMTP 인증이 필요한 환경에서만 `JAG_MAIL_USERNAME`과 `JAG_MAIL_PASSWORD`를 외부에서 함께 주입한다. 계정 전달용 주소와 중계 서버를 등록하지 않아도 최초 관리자 로그인은 가능하다. 발송을 접수하지 못하면 계정 저장 결과와 수신 여부를 확인한 뒤 비밀번호 초기화로 새 링크를 발급한다.
- 인증 기기를 반입할 수 없어 비밀번호 단독 로그인을 허용한 망에서만 `--mfa optional`을 추가한다. 미등록자에게만 적용된다. [내 계정]에서 등록한 사용자는 이후 항상 추가 인증하며, 관리자가 수단을 초기화하면 재등록해야 한다. 설치 옵션을 생략하면 필수다. 두 옵션은 최초 관리자 생성과 함께 DB에 고정되며 재실행이나 인스턴스별 설정으로 바뀌지 않는다.
- `setup status`가 `NEEDS_MIGRATION`이면 검증된 초기 migration의 다음 파일부터, `NEEDS_ADMIN`이면 최초 관리자 등록부터 `setup init`으로 이어갑니다. 두 경우 모두 기존 계정이 없어야 합니다. 기존 계정이 있고 이전 지원 스키마인 경우에는 `UPGRADE_REQUIRED`가 표시됩니다. 환경·이력·계정 상태가 맞지 않으면 `CONFLICT`를 해소하기 전까지 변경할 수 없습니다.
- 중간 실패는 migration 단위 트랜잭션, seed/계정 작업의 원자성과 상태 재확인을 통해 처리한다. 이미 commit된 단계 전체가 rollback된다고 표시하지 않는다. DB 응답 유실 시 결과를 재조회하고 중복 관리자/seed/실행을 생성하지 않는다. 불명·비트 손상·부분 적용 의심 시 다음 변경 중단 후 복구 안내. 외부 설정 파일 생성은 임시 파일+검증+원자적 교체로 하고 DB와 파일 사이에 전역 원자성이 있다고 주장하지 않는다. 백업 및 복구는 DB·외부 설정·키 각각 분리/암호화, 동일 세대/버전/키 참조로 검증한 후 승인 복구. 이전 WAR만 복원하는 행위는 DB 호환성과 실제 rollback 시험이 있을 때만 허용한다.

### 3.1 시험 Quick Start 초기 계정 및 실제 기본 데이터 (C219)

- 최초 관리자 규칙은 일반 설치와 동일하다. **시험 설치는 `jag setup init --profile quickstart`**를 명시적으로 선택한 경우에만 가능하다. 별도의 비운영 환경·전용 DB/스키마·계정·키·격리된 관리/업무 접근망을 설치 계획에서 확인하고, 대상이 운영 또는 불명·기존 타 환경이면 변경 전 거절한다. 이름이나 주소만으로 비운영을 추정하지 않는다. 기존 승인 환경 구분/설정 권위에 연결하고 별도 제품 DB 테이블을 임의 추가하지 않는다.
- 시험 설치도 실제 인증·권한·MFA를 사용한다. SQL에 평문·공용 해시를 넣거나 검토 계정으로 우회하지 않는다. 재실행·업그레이드에서는 변경한 암호, 계정, 권한을 보존한다.
- 필수 운영 seed(코드·메뉴·권한·설정)와 시험용 seed를 분리한다. 시험 seed는 02 B.1~2/D01 기준 SRC 10, TGT 30, 거래 30, Client 30 및 거래 30건을 사용한다. [원천 및 수용 목록](../examples/quickstart-seed-contract.json)의 표 번호·해시·기대 건수를 원천으로 삼고 화면 검토용 예시 데이터를 DB에 복사하지 않는다. 02의 기타 표본은 해당 실제 데이터 모델과 보안·업무 계약에 따라 시험 확장에 재사용한다. 실계정/비밀/개인정보는 포함하지 않는다. 원본의 예시 주소는 실제 회사망에 송신하지 않고 승인된 격리 시험 Target에 매핑하며, 해당 변경과 기대값은 설치 결과에서 확인한다.
- `init --profile quickstart`는 실제 DB에 설정/참조 객체를 등록하고 결과 건수·식별자·상태를 반환한다. 거래·Client·권한은 기존 검증/승인/적용 절차의 안전한 후보 상태로 등록한다. 최초 중계에 필요한 최소 구성은 별도 시험 승인자와 실제 승인/동기화/ACK/grant 절차를 통해 활성화한다. 초기화 도구가 자기 승인하거나 직접 DB 상태를 조작하지 않는다. 별도 승인자 계정은 운영자가 별도 비밀로 지정하며 공통 초기 암호를 사용하지 않는다. 신규 환경에 승인된 업무 설정을 자동으로 주입하지 않는다.
- 시험 Target이 준비되지 않은 경우 Quick Start는 격리된 로컬 시험용 응답 서비스(제품 WAR에 미포함)를 실행하는 예제 또는 사용자 승인 Target을 안내한다. 추가 필수 운영 서비스로 지정하지 않는다. 시험 중계/로그는 WAR 배포 후 승인·적용된 실제 거래로 생성한다. `jag setup verify`는 읽기 전용이며 호출을 수행하지 않는다. Quick Start의 별도 실행 예제로 30건 실제 호출·Target 수신·거래 UID·실제 거래/인증/감사 로그를 확인한다. 과거 성공 로그·토큰·승인 이력을 SQL로 위조하지 않는다. 30건은 완료된 시험 후의 기대 건수이며 init만으로 성공 거래 30건이 존재한다고 표시하지 않는다. 실패는 분리 기록하고 재시도는 실행 여부/상관 ID를 확인한 후 수행한다.
- 시험 seed는 안정 ID/참조를 사용하여 중복을 방지하고 다른 운영 데이터를 덮어쓰지 않는다. 이미 설치된 운영 DB에 시험 프로필을 추가하거나 시험 DB를 운영으로 승격하는 명령을 금지한다. 운영 전환은 독립 운영 설치·별도 비밀·정상 승인 절차를 이용한다. 시험 데이터 정리는 별도 격리 DB의 관리 승인 또는 일반 비활성/삭제 계약에 따른다(공용 DB 자동 DROP 금지).

### 4. JAG에 맞는 첫 거래 검증 및 운영 준비

- 관리/업무 HTTPS Connector는 01 §9.18의 설치 후보 9443/8443(변경 가능)을 따르며 실제 구성값을 보여 준다. 관리 API를 업무 Connector에서 사용할 수 없고, 업무 유입 경로와 관리 로그인은 역할과 네트워크가 분리된다. liveness와 readiness, DB 연결/키 준비/활성 세대 및 실제 유입 가능 여부를 구분한다. readiness 성공만으로 중계 성공 판정 금지.
- 관리자 최초 로그인 후 01 JAG-SEC-001 및 02 §4.32의 비밀번호 변경/MFA를 거쳐 관리자·별도 승인자 계정을 구성한다. 첫 테스트는 운영 환경이 아닌 승인된 테스트 환경의 접근 가능한 HTTPS/HTTP Target과 SRC를 사용한다. 고정된 공개 테스트 서비스에 의존하지 않으며, 실제 서비스에는 Mock/테스트 전용 endpoint 또는 임시 권한을 열지 않는다. 사용자가 관리하는 테스트 Target을 준비하거나 조직의 승인된 기존 Target을 사용한다. 대상 URL·CA·인증·정책·기대 응답을 시험 전에 기록한다.
- 정본 API-011·거래 이용권한 및 승인 흐름을 그대로 따른다. SRC/TGT 등록·검증·활성화 → 필요한 인증/키/토큰 정책·Scope/Client 구성 → 동기 거래 등록(기본 SYNC) → 신청 → 다른 승인자 승인 → 동기화/노드 ACK → Client/API 사용권한 신청·별도 승인·적용 → 실제 호출. 자체 OAuth 최초 Scope와 거래 관계가 필요한 경우 01의 빈 Scope→최초 거래→Scope 연결·재승인 동일 closure→Client·grant 순서를 적용한다. 화면 순서와 호출 예제는 [예제 모음](../examples/README.md)에 있다. 승인·인증·TLS·정책 우회 Quick Start 금지.
- 실제 호출은 승인된 테스트 요청 1건으로 시작하여 예상 status/header/body, 실제 TGT 요청 수신·응답, 내부 거래 UID·거래 로그(기본 평문 승인 계약, 민감 시험값 사용 금지), 활성 세대/Adapter 상태를 확인한다. 잘못된 권한/토큰/경로 및 Target 장애는 각각 송신 여부·안전 응답·거래 추적에서 검증한다. 실패는 성공으로 표시하지 않는다. 예제 종료 후 권한·설정을 기존 승인/비활성화/적용 흐름으로 정리하며 실제 데이터는 자동 삭제하지 않는다.

### 5. 설치 수용 시험

설치 기능이 만족해야 하는 조건이다. 실행 결과는 [QA 상태](../artifacts/qa-status.md)에만 기록한다.

| ID | 조건 | 기대 결과·증거 |
|---|---|---|
| QS-01 | Linux 깨끗한 JDK25/Tomcat11/PG17 | 설치 래퍼와 동일 WAR로 외부 도구 없이 설치 |
| QS-02 | Windows 지원 설치 경로 | 공백/한글 경로 및 배치 실행, 동일 종료 의미 |
| QS-03 | Node/Gradle/npm/인터넷/Redis/MQ 없음 | 설치·배포·로그인 성공, 외부 의존 호출 0 |
| QS-04 | 잘못된 JDK/Tomcat/PG 버전 | 변경 전 차단, 실제 기대/검출 버전 |
| QS-05 | DB 접속 실패·TLS/CA/hostname 불일치 | 변경 없음, 비밀 없는 진단 |
| QS-06 | 잘못된 DB/스키마·다른 제품 객체 | 변경 없음, 자동 baseline 없음 |
| QS-07 | migration/runtime role 분리 위반 | 변경 전 차단, runtime DDL 불가 증거 |
| QS-08 | 키 누락/불일치·TLS 만료/SAN | 기동/변경 차단, 원문 출력 없음 |
| QS-09 | 디렉터리/용량/쓰기 권한·Connector 충돌 | 사전 점검 실패, 이전 설정 유지 |
| QS-10 | 대화형/무인 동일 설정 | 동일 계획/검증, 명시적 대상 확인 |
| QS-11 | 빈 DB 최초 설치 | 실제 Flyway history·모든 물리 제약·seed·관리자 대조 |
| QS-12 | 성공 후 init 재실행 2회 이상 | 사용자 데이터/권한/계정 및 schema checksum 불변 |
| QS-13 | 2/3+ 동시 init 및 노드 시작 | 단일 설치 실행, 불완전 노드 readiness 차단 |
| QS-14 | migration 중 실패/프로세스 중단 | commit 단계 식별, 정상 재개 또는 변경 차단 |
| QS-15 | seed/최초 관리자 생성 중 실패·응답 유실 | 재조회, 중복 없음·원자성 확인 |
| QS-16 | 기존 관리자·변경된 권한/메뉴 | 기존 값 보존, 초기 비밀번호 재설정 금지 |
| QS-17 | 변경 checksum·상위/미지원 DB 버전 | 임의 repair/다운그레이드 없이 차단 |
| QS-18 | 이전 지원 버전 upgrade | 백업/호환성/단계별 실행 및 실제 데이터 보존 |
| QS-19 | 업그레이드 중 노드 혼용·장애 | 승인 호환성/운영 세대 유지, 불가 시 drain/중지 |
| QS-20 | 암호화 DB·외부 설정·키 백업/복원 | 동일 버전/키로 복구, 틀린 키 실패 |
| QS-21 | 비밀/심볼릭 링크/오류/JSON 출력 | 안전한 파일 권한·마스킹, 비밀 0건 |
| QS-22 | check/status/verify 반복 | DB·파일·설정 변경 0, 상태/오류 구분 |
| QS-23 | 실제 WAR 기동·재배포/정지 | 단일 Servlet 초기화, pool/thread/port 반환 |
| QS-24 | 최초 로그인·변경/MFA | 일반·시험 최초 계정으로 인증, 변경·설치 정책상 필요한 MFA 전 보호 기능 차단, 초기값 재사용 거절·기존 세션 폐기, 변경 후 초기값 인증 실패 |
| QS-25 | Connector 교차 접근·readiness | 관리/업무 분리, DB/키/세대 미준비 거절 |
| QS-26 | UI 로그인→SRC/TGT→거래→승인→동기화 | 실제 동일 UI/BE, 별도 승인자 및 ACK 확인 |
| QS-27 | 최초 Scope/Client/grant의 승인 순서 | 중간 무권한 송신 0, 교집합 충족 후 성공 |
| QS-28 | 첫 실제 동기 요청 및 로그 | 기대 응답·Target 수신·내부 UID·로그 일치 |
| QS-29 | 잘못된 인증/권한/경로·Target 실패 | 거절 시 TGT 미송신, 장애 분류·실패 추적 |
| QS-30 | 초보 사용자 문서만으로 설치/재실행/첫 호출 | README→Quick Start로 진행, 모호한 수동 SQL 없음 |
| QS-31 | 준비되지 않은 외부 옵션 서비스 | 선택 IdP/알림/HA 미설정으로 기본 기동 실패하지 않음 |
| QS-32 | 최종 WAR/배포 래퍼/문서/샘플 검수 | 버전·hash·SBOM·라이선스 일치, 운영 Mock/고정 비밀 0 |
| QS-33 | 명시 시험 프로필 + 빈 전용 비운영 DB | admin 실제 등록, §3의 최초 인증과 보호 정책 적용 |
| QS-34 | 시험 프로필의 운영·불명 대상·망/키/DB 혼용 | 변경 전 거절; 운영 기본 설치에 시험 객체 0 |
| QS-35 | 시험 seed 실제 등록 | SRC 10/TGT 30/API 30/Client 30; 참조 무결성 및 원천 매핑 검증 |
| QS-36 | 시험 설치 재실행·중단·충돌 | 중복 0, 변경 암호·사용자 데이터 보존, 권한 우회 0 |
| QS-37 | 첫 시험 거래 승인 및 적용 | 별도 승인자·grant·ACK; 미승인 송신 0 |
| QS-38 | 실제 시험 요청 30건 | TGT 수신·응답·거래 UID·실제 로그 30건 일치, 합성 성공 로그 0 |
| QS-39 | 시험 Target 미준비·외부 실망 송신 방지 | 안전한 안내·격리 Target 확인, 실제 업무망 오송신 0 |
| QS-40 | 배포물·운영 설치·시험 프로필 분리 | 운영 고정 암호/Mock/시험 endpoint/seed/공유 키 0, 시험 자료는 별도 검토 예제 |

QS-01~25는 D01/P01/P05/P10과 D12의 설치·보안·물리 인수에 연결, QS-26~29는 D03/D05/D06/D09/D11 및 P02/P08/P10, QS-30~32는 D12 독립 QA에서 모두 재검증한다. QS-33~40은 D01/D03/D05/D06/D09/D11 및 D12에서 전수 실물 인수한다. 표는 기존 96 기능 ID 및 P/D 인수를 확장하여 구체화한 하위 수용 조건이며 새 제품 기능 ID/관문을 만들지 않는다. 실제 파일·명령 출력·DB catalog/권한·서버 상태·브라우저/HTTP·로그·재실행 결과를 해시와 함께 남긴다. 문서 대조 또는 Mock으로 실제 PASS 금지.

### 6. 참고한 타 제품 설치 UX

- [Kong Gateway PostgreSQL datastore 설정](https://developer.konghq.com/how-to/configure-datastore/): 접속 설정 → 명시적 DB bootstrap → 기동. JAG는 기존 Flyway 및 분리된 migration role을 재사용한다.
- [Kong Gateway Docker Compose 설치](https://developer.konghq.com/gateway/install/docker/): DB 준비 완료/초기화 성공 후 서비스 시작. JAG의 외부 Tomcat 배포와 readiness 차단에 적용하며 Docker를 필수화하지 않는다.
- [Apache APISIX Getting Started](https://apisix.apache.org/docs/apisix/getting-started/README/): 설치 → 설치 상태 검증 → 첫 route 설정 및 호출. JAG는 기존 SRC/TGT·승인·적용·Client 권한·거래 로그까지 포함한다.
- [Flyway migrations](https://documentation.red-gate.com/flyway/flyway-concepts/migrations) 및 [baseline](https://documentation.red-gate.com/flyway/reference/commands/baseline): 버전/검증/이력의 의미를 재사용하며 기존 미등록 DB를 자동 baseline하지 않는다.

외부 사례는 설치 UX와 안전 순서 참고이며 기술 스택·라이선스·기능 범위를 변경하지 않는다.

## 제품 용도 표시 (JAG-UI-PURPOSE)

관리 UI는 제품명을 `JAG(용도)`로 표시한다(사이드바·로그인·브라우저 탭). 예: `JAG(Gateway)`, `JAG(MCI)`.

| 우선순위 | 원천 | 키 | 비고 |
|---|---|---|---|
| 1 | 서버 설정 | `application.yml` `jag.instance.purpose` 또는 환경 변수 `JAG_INSTANCE_PURPOSE` | 인증 전 공개 가능한 표시 정보로만 UI에 전달 |
| 2 | UI 빌드 | `VITE_JAG_PURPOSE` | 서버 연결 전 단독 실행용 |
| 3 | 기본값 | `Gateway` | 미설정·허용 외 값 |

- 허용: 영문·숫자·한글로 시작, 영문·숫자·한글·공백·`_.-` 20자 이하. 위반 값은 기본값으로 대체한다.
- 표시 전용이다. 권한·라우팅·프로토콜·노드 그룹 판단에 쓰지 않으며 환경(DEV/TEST/PROD) 표시와 별개다.
- UI 구현: `admin-ui/src/shared/config/product-identity.ts`, `ProductBrand.tsx`. 서버는 로그인 전 공개 정보로만 전달한다.

## 화면 브랜드 색 (jag.ui.theme, U51)

기업 CI 색에 맞추려면 색 두 개만 지정한다. 버튼·링크·선택 표시·옅은 배경·테두리·마우스 올림 색은 모두 이 두 값에서 자동 계산된다(`theme.css`의 `--brand`·`--brand-nav`와 `color-mix`).

| 키 | 환경 변수 | 바뀌는 곳 | 기본값 |
|---|---|---|---|
| `jag.ui.theme.primary` | `JAG_UI_THEME_PRIMARY` | 버튼·링크·선택 표시·탭·입력 강조, 로그인 버튼 | `#2f5fe3` |
| `jag.ui.theme.nav` | `JAG_UI_THEME_NAV` | 좌측 메뉴 배경, 로그인 화면 왼쪽 배경 | `#0c1a33` |

```yaml
jag:
  ui:
    theme:
      primary: "#e60012"   # 예: 기업 대표색
      nav: "#1a1a1a"       # 예: 좌측 메뉴·로그인 배경
```

- 우선순위: 서버 설정 → UI 빌드(`VITE_JAG_THEME_PRIMARY`·`VITE_JAG_THEME_NAV`) → 기본값. `#RRGGBB`만 받으며 형식이 틀리면 기본값을 쓴다.
- 가독성 자동 보정: 흰 글자 대비가 부족한 밝은 색은 자동으로 어둡게 보정한다(버튼 4.5:1, 좌측 메뉴 7:1 이상).
- 상태 색(정상·주의·실패)과 본문 글자색은 브랜드 색과 관계없이 고정한다(의미가 바뀌지 않게).
- 표시 전용이며 인증 전 공개 가능한 표시 정보로만 전달한다. 재시작 없이 바꾸는 운영 값이 아니라 화면 표기와 같은 기동 설정이다.
- 검토 HTML 미리 보기: `admin-ui/index.html?brand=%23e60012&nav=%231a1a1a`.
- UI 구현: `admin-ui/src/shared/config/ui-theme.ts`(검증·보정·적용, Ant Design 토큰도 같은 값 사용).

## 실행 역할 (jag.node.roles, U29)

같은 WAR을 어떤 역할로 실행할지 정하는 **기동 설정**이다. 운영자는 이 한 줄만 정하면 된다.

| 설정 | 값 | 기본 | 의미 |
|---|---|---|---|
| `jag.node.roles` (환경 변수 `JAG_NODE_ROLES`) | `GATEWAY,ADMIN` · `GATEWAY` · `ADMIN` | `GATEWAY,ADMIN` | 겸용 / 게이트웨이 전용 / 관리 전용 |

```yaml
# 예: 업무 처리 서버 3대 + 관리 서버 1대로 나누는 경우
# 업무 서버(application-gateway.yml)
jag:
  node:
    roles: GATEWAY
# 관리 서버(application-admin.yml)
jag:
  node:
    roles: ADMIN
```

- 서버를 나눌 수 없는 환경은 설정하지 않으면 된다(기본 겸용).
- 잘못된 값은 기동 실패로 알린다. 역할 변경은 [Drain] → 재기동 → [복귀] 순서로 한 대씩 한다.
- 세부 조립 범위와 시험은 [핵심 엔진 §1.1](../reference/core-engine-design.md#11-실행-역할-분리--같은-war-기동-시-조립-범위-선택-04-u29)을 따른다.

## 인스턴스 ID와 거래 ID (jag.instance.id, U70)

모든 거래는 받는 순간 `YYYYMMDDHH24MISSsss-{거래용 서버 코드 6자}-{순번 5자리}` 형식의 거래 ID를 받습니다(예: `20261230143015123-JAG-01-00001`). 거래 로그·파일 로그·알림·실행 이력이 모두 이 값으로 이어집니다. 인스턴스 관리 상세에서 거래용 서버 코드와 GID 발급 코드를 구분해 확인합니다. 발급 형식의 자리수 조정은 인스턴스 관리 도움말을 참고하세요. 사용자 목록의 기본 컬럼은 메뉴 관리 상세에서 지정합니다. 상대 시스템이 보낸 거래 ID는 '외부 거래 ID'로 따로 보존하고 검색할 수 있습니다.

업그레이드 전 `transaction_trace`의 기존 거래 ID·외부 거래 ID·글로벌 ID에 100자를 넘는 값이 있는지 확인합니다. 긴 원본은 자동으로 자르지 않으며 전환을 중지합니다. 기존 자료를 백업하고 기관과 보존·전환 기준을 확정한 뒤 적용합니다. 열 형식 변경에는 테이블 잠금과 재작성 시간이 필요할 수 있으므로 점검 시간에 진행합니다.

| 설정 | 값 | 기본 | 규칙 |
|---|---|---|---|
| `jag.instance.id` | 영문·숫자·`_`·`-` 1~32자 | 단독 실행이면 `DEFAULT` | 대소문자를 구분하지 않고 환경 안에서 유일해야 합니다. 2대 이상에서 비어 있거나 겹치면 기동하지 않습니다 |
| `jag.transaction-id.zone` | 고정 오프셋(`+09:00`, `Z` 등) | `+09:00` | 서머타임이 있는 지역 이름(`Europe/Paris` 등)은 받지 않습니다. 같은 시각 문자열이 두 번 생기는 것을 막기 위해서입니다 |

관리 역할의 설치 검사와 기동에서는 외부 키 저장소를 열고 기존 계정에 사용된 보호 항목과 키 버전마다 대표 암호문 한 건을 확인합니다. 개인정보는 같은 버전의 검색 색인도 대조합니다. 이 과정에서 이름·연락처·인증 비밀은 출력하지 않으며 인증 시각과 복구 코드를 변경하지 않습니다. 저장된 값이 없는 새 키는 형식과 길이, 필수 버전만 확인할 수 있습니다. 기존 값과 맞지 않으면 DB와 함께 보관한 해당 설치의 키를 복구한 뒤 다시 점검합니다.

WAR는 노드를 등록하기 전에 실행 계정으로 PostgreSQL 주 서버·TLS·환경·스키마 이력·권한·인증 정책을 읽어 확인합니다. 설치가 끝나지 않았거나 다른 환경의 DB이면 등록하지 않습니다. 실행 계정은 설정 버전의 상태·처리자·처리 시각과 구성의 상태만 수정할 수 있습니다. 기존 버전 본문·참조·변경 이력의 수정 또는 삭제 권한이 있으면 기동을 거절합니다. 기동 중에는 `/health/live`와 `/health/ready`에서 상태를 확인합니다. 다른 역할의 경로는 404, 현재 역할에서 아직 받을 수 없는 신규 요청은 503으로 응답합니다. 업무 유입을 중지해도 관리 화면을 계속 사용합니다. 관리 DB 단절을 감지하면 관리 요청은 막고 업무는 마지막으로 적용한 설정으로 처리합니다. 기동 소유권을 잃으면 두 역할의 신규 요청을 모두 막습니다.

거래 ID는 각 인스턴스가 메모리에서 만들며 DB를 거치지 않습니다. 시계가 뒤로 가거나 재기동해도 이미 쓴 값을 다시 만들지 않습니다. 동일 ID의 관리·업무 인스턴스가 중복 실행되지 않도록 디스크 잠금과 DB 임대를 함께 확인합니다. 정상 종료는 즉시 임대를 반환합니다. 비정상 종료 뒤에는 마지막 갱신부터 최대 20초 동안 재등록이 거절될 수 있습니다. 먼저 이전 프로세스의 종료를 확인하고 같은 기록 디렉터리에서 재기동합니다. 인수·복구 뒤에는 이전 프로세스의 상태 보고를 거부합니다. 거래 ID 시간대는 운영 중 동일하게 유지합니다.

## 기능 모듈 (jag.modules.enabled, U71)

같은 WAR 하나로 필요한 기능만 켭니다. 켜지 않은 기능은 스레드·연결 풀·Listener를 만들지 않고 관리 화면에도 메뉴와 선택지가 나오지 않습니다. 그래서 API Gateway만 쓰는 설치에는 Kafka·RabbitMQ·SFTP 서버·업무 DB가 필요 없습니다.

| 모듈 | 켜면 쓸 수 있는 것 | 함께 켜야 하는 모듈 |
|---|---|---|
| `GATEWAY` | HTTP/HTTPS API Gateway 전체(항상 켜짐) | — |
| `TCP` | TCP 전문 수신·송신, TCP Health, TCP Polling 업무 | Polling은 `JOB` |
| `KAFKA` · `RABBITMQ` | 메시징 수신·송신 | — |
| `JOB` | 처리 단계 거래(파일·DB·TCP Polling SRC 선택지와 처리 단계 입력)·스케줄·캘린더·실행 현황, 수동 실행·재처리·외부 On-Demand | — |
| `FILE` | SFTP·로컬 디렉터리 파일 연계, CHK | `JOB` |
| `JDBC` | DB 조회·반영, DB to DB | `JOB` |
| `EDI` | EDIFACT·X12 파일 형식 | `FILE` |

```yaml
jag:
  modules:
    enabled: GATEWAY,TCP,JOB,FILE,JDBC
  file:
    local-roots: /data/jag/inbound,/data/jag/outbound   # 로컬 디렉터리 연계는 이 경로 아래만
  jdbc:
    drivers-dir: /opt/jag/drivers                        # 설치자가 둔 Driver 파일(SHA-256 허용 목록으로 적재)
```

- 같은 환경의 모든 인스턴스는 같은 값을 씁니다. 다르면 늦게 기동한 인스턴스가 준비 상태를 닫고 [인스턴스 관리]에 '모듈 구성 불일치'를 표시합니다.
- 이미 적용된 설정이 있는 모듈은 `jag setup check`가 끄기를 거절하고 해당 ID를 보여 줍니다. 그 상태로 기동해도 그 모듈은 켠 채로 두고 경고를 남깁니다. 설정은 지워지지 않습니다.
- 원격 파일 연계는 SFTP만 지원합니다(FTP·FTPS 없음).
- PostgreSQL Driver는 WAR에 들어 있습니다. Oracle·SQL Server·MySQL·MariaDB Driver는 라이선스와 버전을 고객이 정하므로 `drivers-dir`에 두고 `jag setup drivers add <파일>`로 SHA-256 허용 목록에 등록한 뒤 JDBC Adapter에서 고릅니다. 관리 화면에서 Driver 파일을 올리지 않으며, 파일이 바뀌어 해시가 다르면 그 Driver를 쓰는 Adapter를 적용하지 않습니다.
- Quick Start 시험 프로필은 모든 모듈을 켭니다.

## 거래 통계 수집 (jag.stats.enabled, U55)

| 설정 | 값 | 기본 | 의미 |
|---|---|---|---|
| `jag.stats.enabled` (환경 변수 `JAG_STATS_ENABLED`) | `true` · `false` | `true` | 거래 통계 수집·집계 여부. `false`면 거래 기록을 그대로 적재하되 통계 합산·주기 집계를 끄고 [거래 통계] 메뉴를 숨긴다 |

- 기동 설정이다(조립 범위를 정한다). 바꿀 때는 다른 기동 설정처럼 [Drain] → 재기동 → [복귀]로 한 대씩 바꾼다. 역할이 `ADMIN`인 노드는 거래를 받지 않으므로 기록하지 않고 조회만 한다.
- 켜 두어도 거래 처리 경로에 통계용 코드·DB 쓰기가 없다. 저널 적재기가 거래 기록을 적재하는 같은 transaction에서 시간 집계를 갱신한다(U59, 유실 없음·중복 없음). 수집량은 묶음당 키 상한·'기타' 접기로 제한한다. 상세는 [핵심 엔진 §거래 통계](../reference/core-engine-design.md#거래-통계-수집집계-04-u55u57).
- 메뉴만 숨기고 수집은 계속하려면 [메뉴 관리]에서 '거래 통계'를 숨긴다.

## 거래 기록 저널 (U59)

| 설정 | 값 | 기본 | 의미 |
|---|---|---|---|
| `jag.journal.path` (환경 변수 `JAG_JOURNAL_PATH`) | 절대 경로 | `${catalina.base}/jag-journal/<인스턴스 ID 소문자>` | 노드 로컬 거래 기록 저널(내장 Apache ActiveMQ Artemis 데이터: journal·paging·bindings) 위치. 노드마다 별도 디렉터리, 다른 노드와 공유 금지 |

- 기동 설정은 이 하나뿐이다. 적재 주기·1회 최대 건수·지연 경보·저장소 경고/위험 임계는 [로그 설정 관리] > DB 공통 정책에서 바꾸며 재시작 없이 반영된다. 내장 Artemis는 in-VM 전용(네트워크 포트 없음)이며 fsync·그룹 커밋 값은 제품 고정값이라 바꿀 수 없다. `spring.artemis.*` 등 Artemis 속성을 직접 지정하지 않는다.
- 같은 위치의 `node.json`은 이 인스턴스의 기동 이력과 거래 ID 예약을, `node.lock`은 같은 서버의 중복 실행을 막는 잠금을 담는다. 지우거나 다른 서버로 복사하지 않는다. 디스크를 바꿀 때는 인스턴스를 멈추고 디렉터리째 옮긴다.
- **인프라 전제:** 이중화 저장소(RAID1 또는 복제 볼륨), fsync를 지키는 쓰기 캐시. `jag setup check`가 경로 쓰기·fsync·여유 공간을 확인하고, 이중화 여부는 운영자 확인 항목으로 표시한다.
- 크기 산정: 거래당 평균 기록 크기 × TPS × 허용 DB 장애 시간 × 2. 예) 2 KiB × 1,000 TPS × 30분 × 2 ≈ 7 GiB.
- 저장소가 위험 임계를 넘으면 기록을 버리지 않고 준비 상태를 DOWN으로 바꿔 신규 거래를 거절한다. 장애 노드 저널은 `jag journal recover --path <dir>`로 다른 노드에서 적재한다. 상세는 [런타임 아키텍처 §5](../reference/runtime-architecture.md#5-거래-기록-수집저널db-적재-무손실-지연-허용).

## 관리 통신 (U57)

- 관리 화면과 게이트웨이 인스턴스 사이에는 직접 통신이 없다. 지시·결과는 DB 행, 변경 신호는 PostgreSQL LISTEN/NOTIFY이며, 게이트웨이 전용 노드는 관리 수신 포트를 열지 않는다. 방화벽은 업무 포트(기본 8443)와 DB 연결만 열면 된다. 관리 노드는 관리 Connector(기본 9443)를 연다.
- 별도 통신 설정 항목은 없다. 주기(설정 대조 10초·운영 명령 2초·상태 보고 5초)는 제품 기본값이다. 근거는 [핵심 엔진 §관리 통신](../reference/core-engine-design.md#관리-통신설정-동기화-구조-04-u57).

## 카탈로그 및 캐시 관리

공통 코드/메시지와 업무 운영 설정은 기존 typed version형 DB 저장소와 불변 RuntimeSnapshot에서 제공한다. 초기 연결 정보·비밀은 외부 설정, 불변 권한/프로토콜/상태 의미는 코드/manifest, 운영 설정은 DB로 분리한다. [상세 개발 계약](../reference/development-standards.md) 및 [DB–UI 원장](../reference/db-ui-mapping.md)을 참조한다.

공통 코드와 문구는 로그인하거나 관리 콘솔 탭으로 돌아올 때 같은 활성 구성에서 함께 읽는다. 조회에 실패하면 이전 표시를 유지한다. 최초 조회에 실패하면 기본 문구를 표시하고 선택 값이 없는 입력은 비활성화한다. 공통 코드·메시지 메뉴의 조회·수정·사용 여부 변경은 대상별로 판정한다. 엑셀 업로드와 내려받기에는 각각 별도 권한이 필요하다.

연결·처리 한도, 노드 상태, 안전 종료와 복구 기준은 [용량 계약](../reference/adapter-capacity-contract.md)을 따른다.


**C235~C237:** 고유 node/boot 및 환경·승인 프로파일로 자동 등록한다. 등록 수를 별도 수동 설정하지 않는다. 예외 노드의 허용 override, 군 한도/최소 정상 수 및 예산 검증, 증설 후 ACK는 [용량 보호 §5.6](../reference/adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237) 참조.

### 운영 자원 및 로그 설정 연결

노드 0대에서 환경 기본 설정을 보존하고 실제 등록 후 실효값을 계산한다. 기존 node/군/pool/업무 예산과 DNS/복구·로그 appender/큐/보존의 상한은 [OP01~16](../reference/adapter-capacity-contract.md) 및 [FL01~05](../reference/operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241) 참조.

**1차 메시징 범위(C255~256):** Apache Kafka·RabbitMQ는 선택적인 외부 업무 연계 대상이다. 사용하지 않을 때 broker 설치/접속/실행 스레드가 필요하지 않다. HTTP/HTTPS·TCP·Kafka·RabbitMQ 16개 조합을 지원한다. 사용 중인 TCP 통신 설정이 하나도 없으면 TCP 이벤트 루프·소켓을 만들지 않는다. TCP 설정은 기동 설정이 아니라 운영 콘솔의 [Adapter 관리] 통신 설정(Server·Client)에서 한다.


### 메시징 공식 클라이언트·선택적 기동·배포 호환 인수 (MSG-11 / P01·P02·P11)

D01은 승인된 Java 25 / 외부 Tomcat 11 / PostgreSQL 17 / 단일 WAR을 유지한다. Kafka `org.apache.kafka:kafka-clients`와 RabbitMQ `com.rabbitmq:amqp-client`만 직접 의존으로 쓴다. 지원 목록에는 실제로 시험한 broker·client 버전 조합만 올린다. 다른 제품, 자체 broker, Redis, 별도 JMS 엔진은 범위 밖이다.

| 기존 인수 | 필수 검증 대상·조건 | 통과/실패 판단 |
|---|---|---|
| P01 / D01 | 지원 후보별 JDK 배포판·정확 버전, Tomcat·DB·client·broker 정확 버전, OS, TLS/인증 방식, SHA-256/lock·전이 의존·SPDX/NOTICE/SBOM·취약점 판정 기록. 승인된 Apache-2.0 제품 배포와 양립하는 라이선스 경로를 해당 배포물 원문으로 검증. | 다운로드만으로 PASS 금지. 정확 조합으로 깨끗한 빌드/기동/종료 및 배포물 감사 성공; 미확정 조합은 미지원 표기. 기존 승인 범위 충족 불가 시 해당 조합만 차단하고 사용자 결정 요청. |
| P01 / D01 | 외부 broker·DNS 접속 대상이 없는 HTTP 전용 설치/초기화/재실행 및 0대 사전 설정; Kafka/Rabbit 비활성, 등록하되 미사용, 준비 실패 각각 비교. | 해당 Adapter의 client/socket/thread/worker/queue·재접속 작업 0. 의존 JAR 존재는 사용 중 아님. HTTP/ADM/기존 설치·보안 경계 정상, 업무 없는 설치에서 broker 연결 시도 0. |
| P02 / D03 | 승인된 Kafka와 RabbitMQ 버전 조합 각각에서 TLS/인가, SRC·TGT 별도 및 HTTP/HTTPS·TCP·Kafka·RabbitMQ 16조합(04 U66), 동일 제품 다른 cluster/queue/topic. TCP 포함 조합은 P13 후 I6에서 전문 길이·분할·병합·연결 종료·재접속을 포함해 별도 검증한다. client ownership과 단계별 생성/close, 부분 준비 실패/반복 enable-disable/restart, 소비·발행·재연결·이전 epoch 차단 및 원천 완료. | 기존 MSG-01~11/M03~07의 결과 및 유실/중복/UNKNOWN 계약을 실제 대조. 연결/worker 등의 종료 후 살아 있는 소유 handle 0; 정상 HTTP와 다른 Adapter 영향을 CAP/S 조건으로 비교. |
| P11 / D01·D03·D10 | 동일 schema를 읽는 구·신 WAR의 교차 부팅/rolling 적용, 후보와 활성 세대·client 자원 합산, 재배포/종료 후 이전 classloader/thread/socket/connection/작업이 남지 않는지 반복 확인. DB schema version과 typed config 문서 version 및 release digest, 키 버전, 원천 identity/offset/delivery·intent/UNKNOWN·권위 호환을 사전 비교. | 호환성 검증된 구·신 조합에서만 혼합 가동. 구버전이 새 필드/권위 의미를 안전하게 해석 못 하면 사전 차단 및 승인된 순차 전환. 실패 시 새 유입 차단·기존 진행 거래 drain/UNKNOWN 보존, 실패 노드 격리; 정상 활성/안전 구버전 유지. |
| P11 / D01·D12 | migration 설치 계정만 실행, 운영 계정 migration 금지. migration 전 일관 백업과 호환/복구 시험, 새 schema에서 구 WAR 재기동 가능 여부 확인. 롤백은 승인된 호환 WAR+현재 권위와 새 설정 generation으로 수행. | 파괴적인 자동 downgrade/DB repair/offset reset 금지. 이전 권위 epoch/ACK와 외부 효과를 복원으로 되돌리지 않음. 호환 불가하면 외부 DBA 복구 절차와 서비스 차단 범위를 확인 후 사용자 결정; 실물 검증 없이 운영 지원 주장 금지. |

실행 결과는 기존 P01/P02/P11 인수 기록에 배포물 hash, 정확 환경, 단계·명령, 예상·관측, 이전 대비 자원 잔존, 실패 조치 및 지원 여부를 남긴다. 별도 PoC 번호나 기술 검토 제품을 추가하지 않는다. 시험한 것과 같은 의존성 잠금을 배포에도 쓴다.


C259의 보호된 실행 모드 `JAG_RUNTIME_MODE` 및 노드 identity/environment 결박은 [VR-01](../reference/virtual-response-contract.md#vr-01-실행-모드-권위-및-환경-분리)을 적용한다. 일반 설정 업로드로 모드 변경 불가.

## C260 설치·배포 TLS 계약

외부 Tomcat 11 표준 SSLHostConfig/Certificate 구성, JSSE Java 25, 승인된 보호 key/trust 자산을 사용. NONE/OPTIONAL/REQUIRED 리스너는 승인된 별도 bind/host/port 정책과 연결, optionalNoCA 금지. TLS 1.2/1.3 및 기존 엄격한 알고리즘 기준. 인증서 개인키/비밀번호를 환경별 외부 보호 자산으로 공급, source Client 개인키 등록 금지. L4 passthrough 기본; 승인 전용 proxy mTLS 경로 외 전달 Header 신뢰 금지. [TLS 실행 계약](../reference/core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260).

## C261 단일 컨테이너 운영 안전 예산

[C261 단일 컨테이너 보호 계약](../reference/adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)을 기존 설치·안전 프로파일의 자원 검증에 적용한다. 전체 CPU/heap/direct/FD/socket/worker/queue/DB/디스크 상한과 lane/범위별 예약·연결/handshake·HTTP stream 상한의 합성 관계를 설치/시작/설정 준비에서 검증한다. 상속 기준이 없거나 물리/공유 한도를 초과하는 설정은 적용 거절한다. 노드 추가나 프로세스 분리는 자원 격리 검증을 대체하지 않는다. 관리자가 매 업무에 반복 입력하지 않도록 기존 기본값/상속을 사용한다.

### 중지한 노드의 저널 복구

원래 노드를 중지하고 임대와 마지막 생존 확인이 만료된 뒤 작업한다. 원본 볼륨의 백업과 노드 ID를 확인한다. `--path`에는 `journal`, `bindings`, `paging`, `large-messages`가 함께 있는 인스턴스 전용 절대 경로를 지정한다. 운영 중인 노드나 다른 환경의 저장소를 지정하지 않는다.

```bash
# 디스크가 보존된 노드의 미적재 기록을 원래 거래 ID로 DB에 적재한다.
jag journal recover --path /srv/jag/GW-01 --instance GW-01 --operator 담당자 --reason "노드 교체 전 잔여 기록 적재"

# 보류 원인을 조치한 뒤에만 보류 큐에서 원래 큐로 되돌린다.
jag journal replay-held --path /srv/jag/GW-01 --instance GW-01 --operator 담당자 --reason "적재 제약 오류 조치"
```

손상된 저널은 원본을 보존하고 같은 버전의 Artemis 공식 도구로 별도 디렉터리에 복원한다. `jag.journal.path`는 대상 인스턴스의 운영 경로로 유지한다. 복원본은 운영 경로와 겹치지 않게 두고 복원본 경로만 `--path`로 넘긴다. 적재 중에는 대상 인스턴스를 중지 상태로 유지한다.

```shell
jag journal import --path /srv/restore/GW-01 --instance GW-01 --operator 담당자 --reason "격리 복원본 적재"
```

무인 실행은 `--target 환경/DB/스키마/인스턴스ID`와 해당 명령의 `--approve journal-recover`, `--approve journal-replay-held`, `--approve journal-import` 중 하나를 함께 지정한다. 확인자와 사유는 감사에 기록하므로 비밀을 입력하지 않는다. 복구 작업은 대상 서버에 송신하지 않는다.

저널과 복원본을 모두 대조하고 지연·보류 기록도 확인한 뒤에만 회수 불가 구간을 확정한다. 인스턴스를 중지하고 복구 도구도 종료한다. 회차와 순번은 저널 및 상대 원장의 확인된 근거를 사용한다. 손상은 `CORRUPTED`, 저장소 유실은 `STORAGE_LOST`를 지정한다. 처음과 끝 순번을 모두 포함한다.

```shell
jag journal confirm-gap --instance GW-01 --boot <기동UUID> --from-seq 30 --to-seq 35 --loss CORRUPTED --operator 담당자 --reason "격리 복원 및 상대 원장 대조"
```

무인 확인은 `--target 환경/DB/스키마/인스턴스ID/기동UUID/30-35/CORRUPTED --approve journal-confirm-gap`처럼 구간과 원인까지 일치해야 한다. 등록된 회차를 확인할 수 없거나 기존 구간·적재 기록과 겹치면 거절한다. 결과 상태와 통계는 변경하지 않는다.

보류 해제 후에는 `journal recover`를 실행하거나 원래 노드를 기동해 적재한다. 한 건씩 확정하므로 중간에 멈추면 이미 적재된 건은 유지된다. 처리·대기·보류 건수와 감사 이력을 확인한다. 선행 기록이 지연된 경우 원래 큐의 재전달을 기다린 뒤 남은 건을 대조한다. 원본 손상이나 저장소 불일치가 있으면 해당 경로를 격리하고 파일을 지우지 않는다.

## 운영 선택과 권한

권한 그룹 관리에서 운영 선택을 연다. 변경 권한을 가진 관리자가 영향 범위와 현재 버전을 확인하고 사유를 입력한다. 다른 관리자가 먼저 변경했다면 최신 값을 다시 읽고 저장한다. 기본값 복귀도 같은 절차로 감사한다.

- 재처리는 신청자와 승인자를 분리한다. 즉시 승인을 켜도 신청·승인 권한과 중복 방지 근거가 필요하며 결과가 불명확한 거래를 자동 송신하지 않는다.
- 거래 시험은 모의 호출이 기본이다. 실제 호출은 운영 선택과 별도 실행 권한이 모두 필요하다.
- 공유 업무 포트 재구동은 기본 허용한다. 같은 포트를 쓰는 전체 거래의 영향을 확인한다. 독립 재기동만 허용하려면 공유 포트 재구동을 끈다.
- 관리 DB에서 차단 여부를 확인하지 못하면 해당 경로의 신규 송신을 막는다. 전체 노드 차단을 켜면 해당 노드의 모든 신규 업무 유입을 중지한다. 관리 포트는 유지한다.

### 설정 전환에 필요한 정상 업무 서버

설치 설정 `system_setting`의 `gateway.minimumReady`는 양의 정수이며 초기값은 1대다. 이중화 환경에서는 승인된 최소 가용 대수로 설정한다. 적용 대기 확인창에서 이번 작업의 하한을 더 높일 수 있다. 매번 적용할 때 설치 기준으로 돌아간다. 예약 시 지정한 값은 실행 시점의 설치 기준보다 낮으면 거부한다.

관리 전용 서버, 유입 중지 서버, 기동 임대가 끝났거나 배정된 세대와 다른 서버는 정상 수에 넣지 않는다. 정상 수 부족은 설정 변경을 중단하는 조건이다. 정상적으로 처리 중인 거래에는 중지 명령을 보내지 않는다. 상태 확인과 예약 확인은 업무 처리와 분리하며 DB 조회 빈도를 제한하기 위해 5초 주기로 대조한다.

## HTTP 거래 경로 적용

직접 HTTPS 연결의 인증서를 사용한다. 전달 헤더를 인증서로 변환하는 SSLValve는 업무 컨테이너에 두지 않는다. 발급 기관의 서명된 전체 폐기 목록을 내부로 반입해 다음 갱신 시각 전에 교체한다. 인증서 만료, 폐기 목록 만료, 정책 종료 중 가장 이른 시각부터 사용이 중단된다.

호출 인증서는 같은 환경의 활성 Client 하나에만 연결한다. Client에 등록한 수신 Adapter와 통신 설정 키, 허용 접속망이 모두 일치해야 한다. 거래별 승인 조건에서도 같은 행의 채널과 접속망이 일치해야 한다. 빈 허용 목록과 해석할 수 없는 조건은 권한을 부여하지 않는다.

변경 알림은 대조를 앞당긴다. 노드는 5초마다 기동 소유권·활성 설정·권한 버전을 확인한다. 알림 연결 단절, 권위 확인 실패 또는 10초 동안 대조 결과를 받지 못한 경우 이전 허용 판정으로 새 거래를 송신하지 않는다. DB가 복구되면 다시 대조한다. 기존 거래를 자동으로 재전송하지 않는다.

권한 적재 상한은 한 환경에서 공개 인증 자산 4,096개, 활성 Client 4,096개, 인증서 방식 거래 권한 16,384개다. 한 Client와 거래 버전 조합의 권한이 64개를 넘으면 해당 조합을 거절한다. 권한별 채널 및 조건은 각각 최대 256개, 주소 목록은 각각 최대 256개이며 채널·주소·조건 JSON은 합계 16 KiB 이내로 유지한다. 공개 인증서와 권한 입력 합계는 최대 힙의 1/64와 32 MiB 중 작은 값으로 제한한다. 등록 전에 중복된 행과 더 이상 쓰지 않는 권한을 정리한다.


거래에는 업무 Connector에 연결된 수신 설정, HTTP 메서드, 호출 경로와 대상 설정을 지정한다. 배포 컨텍스트가 루트이고 호출 경로가 `/v1/orders/{id}`이면 실제 업무 요청은 `/gateway/v1/orders/100`이다. Query는 경로 선택에 사용하지 않는다.

같은 수신 주소와 포트 안에서 메서드가 일치하는 고정 경로가 우선한다. 변수 경로끼리는 고정 구간이 많은 거래가 우선한다. 같은 우선순위에서 한 요청에 둘 이상의 거래가 매칭되면 적용을 거절한다. 경로 변수 이름만 바꿔 동일한 거래를 추가할 수 없다. 허용 메서드가 다르면 405와 Allow 헤더를, 미등록 경로이면 404를 반환한다.

설정 준비 시 경로 색인과 대상 참조를 함께 만든다. 준비 실패 시 현재 설정을 유지한다. 요청을 처리할 때는 해당 요청에서 처음 얻은 구성의 거래·수신 설정·송신 버전을 사용한다. 그 버전의 자원이 이미 반환되었으면 다른 대상으로 보내지 않고 503으로 종료한다.

### 대상 서버 연결과 응답

HTTP Client 통신 설정별로 연결 풀을 분리한다. `connectionsPerServer`는 서버당 연결 상한이다. 사용 중인 서버 수와 곱한 값이 해당 풀의 전체 연결 상한이다. 설정을 바꾸면 이전 버전에서 사용 중인 요청이 끝날 때까지 연결 자원을 유지한다.

풀 대기 `poolWaitMillis`, 연결 `connectMillis`, TLS 협상과 응답 읽기 `readMillis`, 송신 전체 `totalMillis`는 밀리초 단위다. 전체 한도는 거래에 남은 시간과 송신 설정 중 짧은 값이다. HTTPS는 표준 인증서 신뢰와 호스트 이름 검증을 적용한다. 인증서 오류가 발생하면 대상 주소와 발급 기관, 신뢰 체인을 확인한다.

자동 재시도와 리디렉션은 사용하지 않는다. 일반 응답은 본문을 다 읽은 뒤 대상 연결을 반납하고 결과를 저장한다. 다운로드는 호출자에게 직접 전송하고 도중에 끊기면 부분 전송으로 기록한다. 송신 후 응답을 확인할 수 없는 경우 거래 ID로 대상 처리 여부를 먼저 대조한다.

## 콘솔에서 변경하는 표시·관측 정책

공통 코드 관리에서 다음 그룹의 값을 수정하고 적용한다. 단위와 참조 관계를 유지한다. 권한이 있는 사용자가 변경하며 서버가 전체 구성의 조합을 검사한다. 목록에서 개인이 직접 고른 유효한 건수는 공통 기본값보다 우선한다.

| 그룹 | 항목과 단위 | 변경할 때 확인할 내용 |
|---|---|---|
| LIST_PAGE_SIZE | 일반 목록의 건수 선택지 | 활성 선택지 5~100건. 기본값에서 사용하는 항목은 다른 값으로 먼저 변경한다. |
| LIST_PAGE_DEFAULT | DEFAULT 일반, CHART 일반 통계, TRADE 거래별 통계 | 초기 20·5·3건. 거래별은 공통 선택지와 거래별 추가 건수에서 고른다. |
| LIST_PAGE_POLICY | BLOCK 번호 묶음 1~20, TRADE_EXTRA 거래별 추가 건수 1~100 | 초기 10개와 3건. SEARCH_LIMIT은 기본 검색 조건 수(1~5개, 초기 5), BELL_SECONDS는 상단 알림 갱신 간격(초, 10~3600, 초기 60)이다. 짧게 설정하면 접속자별 관리 조회가 늘어난다. 묶음이 크면 좁은 창에서 줄이 늘어난다. |
| STAT_PRESET | 시간별 H, 일별 D, 월별 M, 연별 Y | 표시 이름과 사용 여부를 관리한다. 기간 단위와 숫자는 코드의 의미다. |
| DEPLOYMENT_POLICY | PREPARE_SECONDS·CONFIRM_SECONDS·MAX_ITEMS | 준비 60초(10~600), 전환 확인 30초(15~300), 여러 묶음의 설정 수 100건(1~100). 순차 적용은 서버별로 확인하며 정상 하트비트를 기다린다. 기한을 늘리면 느린 서버를 더 오래 기다린다. 시작한 작업의 기한은 유지한다. 한 묶음은 한도를 낮춘 뒤에도 최대 100건까지 분리 없이 단독으로 처리한다. |
| EXCEL_POLICY | LIST_ROWS·EXPORT_MIB·UPLOAD_ROWS·MAX_MIB·INFLATED_MIB | 일반 목록 5,000행, 출력 8MiB, 설정 업로드 시트당 5,000행, 입력 5MiB, 압축 해제 합계 32MiB가 각각 기본값이자 상한이다. 1부터 낮출 수 있다. 편집용 파일은 다시 올릴 수 있게 입출력 중 작은 제한을 적용한다. |
| TRANSFER_POLICY | MAX_ITEMS·MAX_MIB·RETENTION_HOURS·PARALLEL | 참조 포함 최대 100개, .jagpkg 최대 8MiB, 생성 파일 보존 24시간, 관리 노드별 가져오기·내보내기 합계 동시 2건이다. 각 값은 1부터 기본 상한까지 낮출 수 있다. 메모리가 작으면 PARALLEL을 1로 줄인다. 기존 파일 만료 시각은 생성 당시 기준을 유지한다. |
| STAT_POLICY | HOUR·DAY·MONTH·YEAR는 활성 빠른 기간 코드, HOUR_DAYS·DAY_DAYS·MONTH_MONTHS·YEAR_YEARS는 조회 상한 | 최대 7일·93일·36개월·10년. VIEW_ROWS는 구분별 상위 표시 건수(1~100, 기본 100)다. 기간 합계와 엑셀에는 전체 검색 결과가 반영된다. HOURLY_RETENTION은 시간 집계 보존 일수로 대시보드와 구분한다. |
| DASHBOARD_WINDOW | M 뒤의 숫자는 분 | 관측 간격과 연결된 지원 기간이다. 표시 이름은 변경할 수 있다. |
| DASHBOARD_POLICY | STEP_5·STEP_10·STEP_30·STEP_60·STEP_HISTORY | 각각 5분·10분·30분·60분 이내와 그보다 긴 이력의 표시 간격(초)이다. 기본 5·5·30·60·300초다. 5초의 배수이면서 300초를 나누는 값으로 지정한다. 긴 기간의 간격은 짧은 기간 이상이며 최대 360구간으로 제한한다. 수집과 파일 해상도는 그대로 유지한다. |
| DASHBOARD_POLICY | EXPORT_MULTI_MINUTES·EXPORT_SINGLE_MINUTES·EXPORT_CELLS | 이력 엑셀은 여러 Adapter 또는 자원만 선택하면 60분, 단일 Adapter는 1440분까지다. 각각 1~60분·다중 상한~1440분 범위에서 줄일 수 있다. 이력 조회 한도도 적용한다. 시간 열까지 포함한 8개 지표의 원자료 표 합계는 기본 500000셀까지 허용한다(1~500000). 대용량 파일이 부담되면 이 값을 낮춘다. |
| DASHBOARD_POLICY | DEFAULT_MINUTES·MAX_MINUTES·HISTORY_MINUTES, REFRESH_SECONDS·STATUS_SECONDS, AUTO_CHART·AUTO_STATUS, NEW_CHANNEL, LEGEND_COUNT | 초기 5분·60분·1440분·5초·30초·1·1·1·3개. AUTO_CHART와 AUTO_STATUS는 각 자동 갱신의 초깃값이다. 1은 켜짐, 0은 수동 조회다. 상태표와 상단 장애 표시는 같은 상태 확인 시각을 쓴다. 실시간 기본 기간은 5·10·30·60 중 실시간 최대 이하인 분 값으로 정한다. 예를 들어 DEFAULT_MINUTES의 표시 이름을 10으로 바꾸고 적용하면 새 대시보드는 최근 10분으로 열린다. 실시간 상한은 최대 60분, 이력은 실시간 상한 이상 1440분 이하, 갱신은 5~3600초, 요약 범례 이름은 1~6개다. 선택한 모든 통신 설정의 선과 전체 범례는 이 수치와 관계없이 표시한다. NEW_CHANNEL은 신규 통신 설정의 대시보드 표시 초깃값(1 켜짐, 0 꺼짐)이다. 기존 설정은 Adapter 관리에서 [대시보드 기본 표시]를 개별 수정·적용한다. dashboardHidden에 제외한 통신 설정 키만 저장한다. 사용자가 추가·해제한 선택은 로그인 동안만 유지한다. |
| DASHBOARD_POLICY | AUTO_CHART, AUTO_STATUS | 실시간 차트와 하단 상태 자동 갱신을 각각 1(켜짐, 기본) 또는 0(꺼짐)으로 설정한다. 차트 REFRESH_SECONDS와 상태 STATUS_SECONDS는 각각 5~3600초다. 차트 값을 10으로 바꿔도 5초 표본을 10초마다 읽으며 기간을 늘려도 해상도를 유지한다. 주기가 짧으면 관리 요청이 늘어난다. 이력 조회 중에는 차트를 자동으로 바꾸지 않는다. |
| DASHBOARD_POLICY | RETENTION_MONTHS | 기본 3개월. 0은 신규 이력 적재와 자동 만료 정리를 멈춘다. 1~99개월 범위에서 삭제 시점과 저장 용량을 확인하고 설정한다. 단축으로 만료된 이력은 기간을 다시 늘려도 복원되지 않는다. |

관측 이력은 거래 원문을 저장하지 않는다. 확정된 같은 구간의 관측 표본에서 실시간과 과거 추이를 계산한다. 아직 확정되지 않은 구간, 적재 지연, 누락은 0건과 구분한다. 화면 내보내기는 조회 범위와 권한을 다시 확인한다. 긴 기간과 많은 대상은 보관 비용을 높이므로 실제 데이터량과 정리 속도를 측정한다.

## 인증 정책의 신규 등록 기본값

공통 코드 `OAUTH_POLICY_DEFAULT`의 코드명에 정수를 입력합니다. `WINDOW`는 인증 실패 집계 시간, `LOCK`은 잠금 시간으로 각각 60~3600초입니다. `ATTEMPTS`는 3~100회입니다. `ACCESS`는 60~86400초, `SKEW`는 0~120초입니다. `ABSOLUTE`는 3600~7776000초이며 `IDLE`은 600초 이상 절대 시간 이하입니다. 변경·복원 후 적용하면 새 양식부터 사용합니다. 기존 발급 정책은 직접 편집합니다. 갱신 허용 시 최대 갱신 횟수는 양의 정수로 입력합니다.

# JAG 런타임 아키텍처·기술 선정·기능 그룹 계약 (04 U59)

> **지위:** 실행 구조, 기술 선정, 기능 그룹별 OSS–자체 개발 경계, 거래 기록 저널, 자원·스레드 모델, 개발 통제의 **권위 문서**다. 기능·화면·DB 의미는 01~03이 소유하고 여기서는 *어떻게 만드는가*만 정한다. 이 문서와 [core-engine-design.md](core-engine-design.md) §7.4 또는 01 기술표(T01~T34)가 다르면 **이 문서가 우선**하고, 차이는 같은 변경에서 해당 문서에 반영한다.
>
> **확인 수준 표기:** `[공식 확인]` 설계 단계에서 공식 문서로 확인한 사실(출처 URL 병기) · `[PoC 필요]` 실제 실행으로만 확인 가능한 사항(아직 미검증) · `[결정]` 사용자 결정 또는 이 문서의 설계 결정. **이 문서의 어떤 성능·호환·안정성 문장도 시험 완료를 뜻하지 않는다.**

---

## 0. 문서 권위 지도와 개발 참조 순서

| 질문 | 권위 문서 | 비고 |
|---|---|---|
| 무엇을 만드는가(기능·요구 ID) | JAG-01 기능 명세 | 기술 선택은 이 문서로 위임 |
| 화면·운영자 행동 | JAG-02 관리 UI 매뉴얼 + `admin-ui/` | UI 계약 원천은 02 §3.6 |
| 저장 구조 | JAG-03 DB 설계 | 저널 체크포인트·적재 키는 §5.9 |
| 결정·사용자 지시 | JAG-04 §15 차단 원장, §16.8 U 결정 | 최신 U 행이 이전 문장보다 우선 |
| 실행 구조·기술·OSS 경계·저널·통제 | **이 문서** | U59 |
| 엔진 세부 책임·상태·오류 | [core-engine-design.md](core-engine-design.md) | §0 안정성 원칙(U58) |
| 용량·자원 상한 | [adapter-capacity-contract.md](adapter-capacity-contract.md) | |
| 코딩·동기화·서버 재검증 표준 | [development-standards.md](development-standards.md) | §3.0, §3.4 |
| 기동 설정 키 | [configuration.md](../config/configuration.md) | |
| 개발 순서·수용 조건 | REQUIREMENTS §0.1 (I0~I8) | |
| 개발 규율 | ROOT `AGENTS.md` | §1 item 7 기술 통제 |

**개발 착수 시 읽는 순서:** AGENTS → REQUIREMENTS §0·§0.1·현재 묶음 → 04 최신 U 행 → 이 문서 §1·§3·해당 기능 그룹 카드(§7) → core-engine-design 해당 A 패키지 → 01/03 해당 절 → 용량 계약.

---

## 1. 기술 선정 원칙 (04 U59)

### 1.1 선정 순서 `[결정]`

1. 산업 현장에서 검증된 표준 기술·프레임워크의 **기본 기능**을 쓴다.
2. 부족하면 그 프레임워크의 **공식 확장 인터페이스**로 확장한다.
3. 그래도 부족하면 **검증된 전문 라이브러리**로 보완한다(같은 목적의 라이브러리를 두 개 두지 않는다).
4. 위 방법으로 충족되지 않는 영역만 **자체 개발**하고, 그 사유를 §7 카드에 적는다.

"자체 개발이 가능한가"보다 "기존 기술로 자체 개발을 줄일 수 있는가"를 먼저 묻는다. 반대로 수십 줄로 끝나는 단순 기능에 새 라이브러리를 들이지 않는다.

### 1.2 채택 기준 (모두 충족해야 채택)

| 기준 | 판단 근거 (Star·다운로드 수는 근거가 아니다) |
|---|---|
| 성숙도·개발 주체 | 정식 GA 릴리스 이력, 재단(Apache·Eclipse·OWASP·CNCF·PostgreSQL GDG) 또는 장기 지원 기업(Spring/Broadcom·Red Hat 등) 주도 |
| 지속성 | 최근 12개월 릴리스, 지원 기간 공지, 활발한 보안 대응 |
| 보안 | CVE·보안 공지 이력과 패치 속도; 직접·전이 의존 SCA 통과 |
| 호환성 | Java 25 · 외부 Tomcat 11 · Spring Boot 4.1 BOM · PostgreSQL 17과의 공식 호환 표 |
| 성능·안정성 | 목표 1,000 TPS/노드 지속·2,000 TPS 피크 **후보**에서 P02~P07 실측 |
| 확장성 | 공식 확장 인터페이스(공개 API)만으로 JAG 요구 구현 가능 |
| 라이선스 | Apache-2.0·MIT·BSD·EPL-2.0·PostgreSQL License 등 상용 재배포 가능; GPL/LGPL/AGPL·이중 라이선스 상용판 의존 금지(JDK Classpath Exception 제외) |
| 운영 복잡도 | 운영 필수 서버·미들웨어·JNI 네이티브 추가 없음(이미 필수인 PostgreSQL·업무 Kafka/RabbitMQ 제외) |

**채택 금지:** 실험·인큐베이팅 단계, 유지보수 중단, 개인 단독 유지 수준, 프레임워크 내부(비공개) 거래 의존, 프레임워크 소스 포크·수정.

---

## 2. 기술 결정표 — 채택 / 보완 / 유지 / 제외 (04 U59)

| 영역 | 결정 | 내용 | 확인 수준 |
|---|---|---|---|
| HTTP 중계 기반 | **채택(변경)** | **Spring Cloud Gateway Server Web MVC**를 HTTP/HTTPS 라우팅·중계·Predicate·Filter 기반으로 쓴다. 이전 "자체 Servlet Async + HC5 Async 중계" 기본안을 대체 | 공식 확인: 동적 목적지·사용자 Predicate/Filter·Servlet 컨테이너 대상 (§3.1). PoC 필요: 송신 client·대용량 streaming·성능 |
| 실행 모델 | **채택(변경)** | Java 25 가상 스레드 + Servlet blocking I/O. 업무 Connector에 Tomcat `StandardVirtualThreadExecutor` | 공식 확인: Tomcat 11 executor 문서. PoC 필요: 고정(pinning)·메모리·p99 |
| 비동기 I/O(WebFlux·Servlet Async+HC5 Async) | **제외(필수 아님)** | HTTP는 가상 스레드로 OS 스레드를 점유하지 않아 Non-blocking과 같은 자원 효과를 얻는다(U59, U66 재확인). TCP만 Netty NIO 이벤트 루프를 쓴다. SCG WebFlux는 Netty 기반 reactive 재작성이 필요해 제외. Servlet Async+HC5 Async는 가상 스레드 모델이 P02 수용 기준을 못 넘을 때만 재검토 | 결정 |
| 자체 Gateway 엔진 | **제외(조건부 fallback)** | §3.4의 반증 조건이 실측으로 성립할 때만 해당 부분(송신 handler)만 자체 구현. 엔진 전체 자체 개발 금지 | 결정 |
| 송신 HTTP client | **변경(HC5 classic + Spring RestClient)** | Apache HttpClient 5 **classic** 연결 풀·TLS·timeout을 `HttpComponentsClientHttpRequestFactory`로 Spring `RestClient`에 연결. 업무 송신(SCG)·Health·Callback·OAuth·알림 송신이 같은 방식을 쓰고 용도별 풀만 분리. HC5 Async는 제거 | PoC 필요: SCG 송신 경로의 RequestFactory 결합(문서 미기재) |
| 장애 격리 | **유지+보완** | Resilience4j Core: CircuitBreaker(장애 대상 자동 차단)·Bulkhead(semaphore, 인스턴스별 동시 거래)·**Retry(전송 증거 predicate 조건, 신규 사용)** | 결정; P02/P05 실측 |
| 인스턴스별 호출량 제한 | **채택(신규)** | **Bucket4j core**(로컬 메모리 토큰 버킷, 복수 bandwidth 예: 초당·분당 동시 적용). SCG MVC도 RateLimiter 필터에 Bucket4j를 통합(생태계 근거). 노드 로컬 빠른 거절 전용 | P05 실측 |
| 엄격 전역 한도·일/월 한도 | **유지(PostgreSQL 자체)** | 엄격 이동 구간(rolling hard cap)·quota·동시 lease는 PostgreSQL 짧은 transaction. 토큰 버킷은 이동 구간과 의미가 달라(버스트 허용) **전역 보장 수준을 완화하지 않기 위해** 대체하지 않는다. 노드 예약 예산(DB 왕복 감소)은 기존대로 strict rolling·epoch·UNKNOWN·회수 증명 전 비활성, P05 비교 후보 | P05 |
| 부하 분산(대상 선택) | **유지(JAG `TargetSelector`)** | Spring Cloud LoadBalancer 비교 후 제외: 선택 거래가 Reactor `Mono` 기반(blocking 스택에 Reactor 추가), 기본 인스턴스 목록 캐시 TTL이 snapshot 즉시 반영과 충돌, standby·우선순위 그룹 미지원으로 어차피 사용자 supplier 필요, 절감 코드가 RR·가중치 계산 수십 줄. JAG는 snapshot 목적지 + JAG Health + Circuit 상태로 선택 | 결정 |
| 업무 예약 실행 | **유지·단순화(Quartz 제외, U69에서 재확인)** | 서비스 통제 등 **시간 창**은 snapshot 데이터(시작·종료)로 컴파일해 요청마다 현재 시각과 비교 — 발화가 없으니 누락·중복 실행·클러스터 조정이 없다. 한 번 실행할 예약 작업은 기존 DB 영속 큐 `operation_job.available_at` + lease·fence(재기동 복구·클러스터 단일 실행 내장). 반복 규칙은 Spring `CronExpression`으로 다음 시각을 계산해 다음 작업을 등록. 내부 주기 작업은 `ScheduledExecutorService` + `pg_try_advisory_lock`. Quartz JDBC JobStore는 테이블 11개·별도 스레드 풀·misfire 의미가 기존 큐와 중복 | 결정 |
| 거래 기록 | **변경** | 거래당 DB commit → **로컬 내구 저널(fsync 그룹 커밋) + 일괄 DB 적재**. 유실 0, 적재 지연 허용 (§5) | PoC 필요: P07 무손실 장애 주입 |
| 저널 저장 방식 | **채택(신규)** | **내장 Apache ActiveMQ Artemis**(Spring Boot embedded 모드, in-VM만, NIO 저널 fsync·그룹 커밋, page·디스크 상한 차단·재전달). Chronicle Queue·SQLite·외부 broker 제외, 자체 FileChannel 저널은 P07 fallback (§5.4) | 결정; P07 |
| DB 적재 | **유지(JDBC batch)** | Spring JDBC `batchUpdate` + pgJDBC `reWriteBatchedInserts`. 목표 미달 시 pgJDBC `CopyManager` → staging → `INSERT … ON CONFLICT` 비교 | PoC 필요 |
| 거래 통계(U55) | **변경** | 메모리 recorder 대신 **저널 적재기가 같은 DB transaction에서 hourly upsert**(정확·멱등). `api_usage_gap`은 저널 손상 구간 기록용으로 의미 변경 | 결정 |
| TCP 업무 중계 | **채택(04 U66 → U73)** | **Camel Netty**(`camel-netty`, 하부 Netty 4.2 NIO). Netty 표준 디코더·`SslHandler`·유휴 감지·송신 연결 풀·같은 연결 다중 응답 매핑(`correlationManager`)을 Component 옵션으로 쓰고 JAG는 Netty Bootstrap·Pipeline을 직접 만들지 않는다. TCP 전용 이벤트 루프(기본 min(CPU,4))를 Camel `workerGroup`으로 공유, 업무 실행은 기존 가상 스레드 실행기 (§2.5·§3.6) | P13: 원시 Netty 기준선 대비 성능, 분할·병합·느린 연결, HTTP 회귀 |
| 파일·DB·스케줄 연계(U69) | **채택(U73 갱신)** | 파일 = **Camel File·Camel FTP의 `sftp:`**(readLock·doneFileName·move·moveFailed·streamDownload, U72로 FTP 없음), DB = Spring JDBC + HikariCP(Adapter별)·JSqlParser, EDI = StAEDI, 스케줄 = Spring `CronExpression` + JAG 회차 확보, 알림 = Boot Mail·`RestClient`, 로그 = Logback, 문맥 = Micrometer context-propagation. Spring Batch·Quartz·db-scheduler·camel-sql·camel-quartz는 실행 상태 이중 권위라 제외 (§2.5·§3.7) | 결정; P12·P13 실측 |
| 거래 ID(U70) | **채택(자체, 소형)** | `YYYYMMDDHH24MISSsss-{인스턴스 ID}-{SEQ5}`, 노드 메모리 `AtomicLong` CAS, 재기동·시간 역행 보호 ([핵심 엔진 §8.3.1](core-engine-design.md#831-공통-거래-id-생성기와-로그-추적-04-u70)) | 결정 |
| 메시징 | **변경(U73)** | **Camel Kafka**(하부 kafka-clients, 수동 커밋·`breakOnFirstError`·`pausable`)·**Camel Spring RabbitMQ**(하부 Spring AMQP 컨테이너, 수동 ack·publisher confirms). Spring for Apache Kafka는 쓰지 않는다(Camel Kafka와 같은 목적) | P13: 동적 생성·수동 완료·재연결 |
| 입력 검증 | **보완(신규)** | Jakarta Bean Validation(Hibernate Validator, Boot BOM)으로 DTO 형식 검증; 교차·권위 규칙은 도메인 검증기 | 결정 |
| 상태 노출 | **보완** | Spring Boot `ApplicationAvailability`(Liveness/Readiness) + `HealthIndicator`로 준비 상태 모델 통일. LB용 경로는 업무 Connector 메모리 판정 유지(U57) | 결정 |
| 구조 강제 시험 | **채택(신규, test scope)** | ArchUnit — 의존 방향·금지 거래·중복 구현 규칙 자동 검사 (§8) | 결정 |
| 공급망 | **채택(빌드 전용)** | Gradle dependency locking + dependency verification, CycloneDX Gradle plugin(SBOM), OWASP Dependency-Check 또는 OSV-Scanner(SCA), 라이선스 허용 목록 검사 | P01 도구 확정 |
| 분산 일관성·작업 큐·캐시·암호·OAuth·마이그레이션·Excel·UI | **유지** | T03~T07, T18~T21, T14, T11 그대로 (§7 카드에 재검토 결과) | 결정 |
| 통합 연계 엔진(U73) | **채택(B안)** | Apache Camel을 HTTP가 아닌 송수신에만 선택 결합. 업무 상태·정합성은 JAG 엔진 (§2.5) | P13 |
| 검토했으나 제외 | 제외 | Quartz·Spring Cloud LoadBalancer(위 행), Spring Integration(Camel과 같은 목적 — 하나만), Resilience4j RateLimiter(Bucket4j와 목적 중복 — 하나만 사용), ShedLock·picocli(소규모 유지 주체; 기존 DB 작업 큐·Boot 인자로 충분), springdoc(T15 계약 시험으로 충분), Spring Batch(적재는 단일 loop로 충분, 메타 테이블 추가), pg_partman(DB 확장 설치 운영 부담), Chronicle Queue(§5.4), SCG CircuitBreaker/Retry/RateLimiter/LoadBalancer 필터(정적 route 설정 기반 — JAG 동적 설정과 이중 경로) | 결정 |

### 2.1 기술 단일 책임 표 — 좌표·확장 지점·자체 개발 경계 (04 U71)

기능 하나에 기술 하나다. 아래 표에 없는 라이브러리는 쓰지 않으며, 같은 목적의 두 번째 라이브러리를 들이지 않는다(§2.2). **버전 열**의 'Boot BOM'은 Spring Boot 4.1 의존성 관리, 'SC BOM'은 Spring Cloud 2025.1.x BOM이 정한 버전이다. BOM 밖 라이브러리는 표의 계열 안에서 I0에 `gradle/libs.versions.toml`·`gradle.lockfile`·`gradle/verification-metadata.xml`로 정확한 버전과 해시를 고정한다. 그 뒤 버전을 바꾸는 일은 §8.1 절차를 따른다.

| 기능 | 모듈(단계) | 좌표 | 버전 | 쓰는 거래·확장 지점 | 자체 개발(왜 라이브러리로 안 되는가) | 검토 후 제외 |
|---|---|---|---|---|---|---|
| 웹·관리 API | 공통(0) | `org.springframework.boot:spring-boot-starter-web`·`-validation` | Boot BOM | `@RestController`, Bean Validation, `HandlerInterceptor` | 공통 요청 가드(U56, 권한 키·부하 상한) | Jersey(같은 목적) |
| 관리 인증·세션 | 공통(0) | `org.springframework.boot:spring-boot-starter-security` | Boot BOM | `SecurityFilterChain`, CSRF, 세션 고정 방지 | 권한 키 판정·보안 세대 fence | 자체 세션 저장소 |
| DB 접근·풀 | 공통(0) | `spring-boot-starter-jdbc`, `com.zaxxer:HikariCP`, `org.postgresql:postgresql` | Boot BOM | `NamedParameterJdbcTemplate`, `TransactionTemplate`, `batchUpdate` | 없음 | JPA·jOOQ·MyBatis(§3.7) |
| DB migration | 공통(0) | `org.flywaydb:flyway-core`, `flyway-database-postgresql` | Boot BOM | 단계별 versioned migration(§2.4) | 없음 | Liquibase(같은 목적) |
| 설정 스냅샷 보조 캐시 | 공통(0) | `com.github.ben-manes.caffeine:caffeine` | Boot BOM | 크기 상한 캐시 | 불변 스냅샷·세대 교체(G4) | 분산 캐시(운영 서버 추가) |
| JSON·XML 전문 | 공통(0) | `tools.jackson.core:jackson-databind`(Jackson 3), JDK StAX | Boot BOM | streaming, `JsonPointer`, 외부 엔티티 비활성 | 값 추출·삽입 규칙(G5) | Gson(같은 목적) |
| 조건식·정규식 | 공통(1) | `dev.cel:cel`, `com.google.re2j:re2j` | 0.x / 1.x 계열 고정 | 컴파일 캐시, 비용 상한, 선형 시간 정규식 | 명령코드별 검증 맵(U67) | 스크립트 엔진·`java.util.regex` 사용자 입력 |
| 거래 ID·문맥 | 공통(0) | JDK `AtomicLong`, `io.micrometer:context-propagation`, `org.slf4j:slf4j-api` MDC | JDK / Boot BOM | `TaskDecorator`, `ContextSnapshot` | 생성기 수십 줄(형식 고정, U70) | UUIDv7·Snowflake 라이브러리 |
| 파일 로그 | 공통(0) | `ch.qos.logback:logback-classic` | Boot BOM | `SiftingAppender`, `AsyncAppender(neverBlock)`, `SizeAndTimeBasedRollingPolicy`, `LoggingSystem.setLogLevel` | 수준 자동 복귀 타이머·민감 값 마스킹 인코더 | Log4j2(백엔드 이중화) |
| 지표 | 공통(0) | `io.micrometer:micrometer-core`, `org.hdrhistogram:HdrHistogram` | Boot BOM | `MeterRegistry`, 백분위 | 상태 보고·명령 ACK(U57) | 자체 지표 저장 |
| 키·암호 | 공통(1) | JDK JCA/JSSE, `org.bouncycastle:bcpkix-jdk18on`(PEM·CSR 범위만), `spring-security-crypto`(Argon2) | 1.x 계열 고정 / Boot BOM | `KeyStore`, `SSLContext`, `Argon2PasswordEncoder` | 없음 | 자체 암호 알고리즘 |
| HTTP 수신·라우팅 | GATEWAY(1) | `org.springframework.cloud:spring-cloud-starter-gateway-server-webmvc` | SC BOM | `RouterFunction`, `HandlerFilterFunction`, `BeforeFilterFunctions.uri()` | 스냅샷 라우터·목적지 선택·deadline(§3.5) | SCG WebFlux, 자체 Gateway 엔진 |
| HTTP 송신(업무·Health·Callback·OAuth·알림 공통) | GATEWAY(1) | `org.apache.httpcomponents.client5:httpclient5` + Spring `RestClient` | Boot BOM | `PoolingHttpClientConnectionManager`, `HttpComponentsClientHttpRequestFactory` | 용도별 풀 분리·송신 증거 | OkHttp·JDK `HttpClient`·HC5 Async(같은 목적) |
| 장애 격리 | GATEWAY(1) | `io.github.resilience4j:resilience4j-circuitbreaker`·`-bulkhead`·`-retry` | 2.x 계열 고정 | `CircuitBreakerRegistry`, `SemaphoreBulkhead`, `Retry` predicate | Adapter 키 연결 | SCG CircuitBreaker 필터·Resilience4j RateLimiter |
| 노드 호출량 | GATEWAY(1) | `com.bucket4j:bucket4j_jdk17-core` | 8.x 계열 고정 | 로컬 `Bucket`, 복수 bandwidth | 전역 엄격 한도(PostgreSQL, G3) | Guava RateLimiter(같은 목적) |
| OAuth·JWT | GATEWAY(1) | `spring-boot-starter-oauth2-authorization-server`·`-oauth2-resource-server`·`-oauth2-client` | Boot BOM | `RegisteredClientRepository`, `JwtDecoder`, `OAuth2AuthorizedClientManager` | 업무 Client·grant 도메인 | 자체 JWT 서명·검증 |
| 거래 기록 저널 | GATEWAY(1) | `spring-boot-starter-artemis`, `org.apache.activemq:artemis-jakarta-server` | Boot BOM | in-VM embedded, NIO 저널 fsync(§5.4) | 기록 형식·적재 transaction | Chronicle Queue·외부 broker |
| 엑셀·CSV | GATEWAY(1) | `org.apache.poi:poi-ooxml`(SXSSF), `org.apache.commons:commons-csv` | 5.x / 1.x 계열 고정 | 스트리밍 쓰기·읽기 상한 | 공통 엑셀 엔진(명세 등록형) | EasyExcel 등(같은 목적) |
| TCP 중계·Polling·Health | TCP(2) | `org.apache.camel.springboot:camel-netty-starter`(하부 `io.netty` 4.2) | Camel SB BOM | `netty:tcp://`, `sync`, `correlationManager`, `ChannelHandlerFactories`, `sslContextParameters`, `producerPoolMaxTotal` | 전문 코드 식별·응답 매핑 규칙·연결 세대 fence(§3.6) | 원시 Netty 직접 구성(P13 반증 시만), Spring Integration IP |
| Kafka | KAFKA(2) | `org.apache.camel.springboot:camel-kafka-starter` | Camel SB BOM | `allowManualCommit`·`KafkaManualCommit`, `breakOnFirstError`, `maxPollRecords`, `pausable` | 원천 완료 시점 규칙 | spring-kafka(같은 목적), 원시 poll 루프 |
| RabbitMQ | RABBITMQ(2) | `org.apache.camel.springboot:camel-spring-rabbitmq-starter`(하부 Spring AMQP) | Camel SB BOM | `acknowledgeMode`, `prefetchCount`, publisher confirms | 원천 완료 시점 규칙 | 원시 channel 루프, camel-rabbitmq(구 Component) |
| 스케줄 계산 | JOB(3) | Spring `CronExpression`, `ThreadPoolTaskScheduler` | Boot BOM | `next(ZonedDateTime)` | 회차 확보 `schedule_fire`·영업일 정책·누락 처리·다중 인스턴스 실행 소유권(`job_run` 임대·세대 번호, U74) | Quartz·db-scheduler·ShedLock(§2.3), camel-quartz·`timer:`·`scheduler:`(§2.5) |
| 실행 소유권·멱등 | JOB(3) | PostgreSQL(`ON CONFLICT`, `FOR UPDATE SKIP LOCKED`) | — | 고유 키·임대 epoch | 청크 루프·레코드 결과 반영(§3.7) | Spring Batch(§2.3), 분산 락 서버 |
| 영업일 | JOB(3) | JDK `java.time` | JDK | `LocalDate`, `DayOfWeek` | 공휴일 자료 적재·초안/확정 | ICU4J(§3.7) |
| 알림 Email | 공통(1) | `spring-boot-starter-mail`(Jakarta Mail·Eclipse Angus) | Boot BOM | `JavaMailSender` | 발송 실행기 상한·실패 버림 | Commons Email(같은 목적) |
| 알림 Slack·Mattermost·Webhook | 공통(1) | 위 HTTP 송신 공통 | — | `RestClient`, JDK `Mac`(HmacSHA256) | 채널별 본문 형식 | 채널 SDK |
| SFTP | FILE(4) | `org.apache.camel.springboot:camel-ftp-starter` — **`sftp:` 끝점만** | Camel SB BOM | `knownHosts`·`strictHostKeyChecking`, `streamDownload`, `tempFileName`, `doneFileName`, `readLock`, `move`·`preMove`·`moveFailed`, `idempotentRepository` | 경로 생성기·`IdempotentRepository` 구현(`job_run_file`) | MINA SSHD 직접 사용(SSH 라이브러리 이중화), FTP·FTPS(U72) |
| 로컬 디렉터리 | FILE(4) | `camel-file`(Camel core) | Camel SB BOM | `file:` 끝점, 위와 같은 옵션 | 기준 디렉터리 밖 접근 거절 | `WatchService`, 자체 스캔 |
| SQL 문장 검사 | JDBC(5) | `com.github.jsqlparser:jsqlparser` | 5.x 계열 고정 | `CCJSqlParserUtil.parseStatements` | 문장 종류·바인드 규칙(`job-sql`) | 정규식 검사 |
| 업무 DB Driver | JDBC(5) | `org.postgresql:postgresql` 포함, 그 밖은 설치자 배치 | Boot BOM / 고객 | 격리 `URLClassLoader` + SHA-256 허용 목록 | Driver 적재 관리 | 브라우저 업로드 |
| EDI 형식 | EDI(6) | `io.xlate:staedi` | 1.x 계열 고정 | `EDIStreamReader`, `EDIStreamWriter` | 세그먼트/요소 위치 추출 규칙 | Smooks, 자체 파서 |
| 관리 UI | 공통(0) | npm `react`·`react-dom` 19, `antd` 6, `typescript` 5.9, `vite` 7 (`admin-ui/package-lock.json`) | lockfile | 공통 디자인 시스템(`theme.css`), `UiPort` | 레코드 명세·권한 카탈로그 | 화면별 UI 라이브러리 추가, 달력 프레임워크(월 달력은 공통 `MonthGrid`) |
| Camel 공통 | TCP·KAFKA·RABBITMQ·FILE(2~4) | `org.apache.camel.springboot:camel-spring-boot-starter`, `camel-micrometer-starter` | Camel SB BOM(Boot 4.1 지원 LTS 계열) | Route Template, `RouteController`, `ProducerTemplate`·`ConsumerTemplate`, MDC 전파 | 설정 스냅샷 → 경로 생성기, 경로 교체·드레인 | Spring Integration, C안(HTTP까지 Camel) |
| 구조·공급망 검사 | 공통(0) | `com.tngtech.archunit:archunit-junit5`(test), `org.cyclonedx.bom`(Gradle plugin) | 1.x 계열 / 고정 | 의존 방향·금지 거래·모듈 경계 규칙 | 규칙 작성 | — |
| 통합 시험 | 공통(0) | `org.apache.camel:camel-test-spring-junit5`(단계 2부터), `org.testcontainers:postgresql`·`-kafka`·`-rabbitmq`·`-toxiproxy`, `org.wiremock:wiremock`, Playwright, JMeter | 승인 도구(01 T17·T26) | 실 DB·브로커·장애 주입 | 시나리오 | 내장 대역 DB(H2 등) |

**설치 범위:** `jag.modules.enabled`에 없는 모듈의 Bean·스레드·풀·Listener·Consumer·스케줄 tick은 만들지 않는다(Boot `@ConditionalOnExpression`의 모듈 조건 하나로 묶는다). 라이브러리 jar는 단일 WAR에 함께 들어가지만, 클래스는 적재되지 않고 외부 접속도 하지 않는다. 그래서 API Gateway 단독 설치는 Kafka·RabbitMQ·SFTP 서버·업무 DB가 없어도 기동된다. 모듈 목록은 관리 UI 세션(`Session.modules`)에도 그대로 내려가며 화면은 같은 표(`admin-ui/src/shared/config/feature-modules.ts`)로 메뉴·선택지를 숨긴다. 꺼진 모듈의 관리 API·엑셀·이관 요청은 서버가 `MODULE_DISABLED`로 거절한다.

### 2.2 같은 목적 중복 금지 표 (04 U71)

| 목적 | 하나만 쓴다 | 들이지 않는다 |
|---|---|---|
| HTTP 송신 | HC5 classic + `RestClient` | OkHttp, JDK `HttpClient`, WebClient, HC5 Async, 채널별 SDK |
| 호출량 제한 | Bucket4j(노드) + PostgreSQL(전역) | Resilience4j RateLimiter, Guava RateLimiter, SCG RateLimiter 필터 |
| 장애 격리·재시도 | Resilience4j(HTTP·Camel 공통) | Hystrix, SCG CircuitBreaker 필터, Camel 재전송(0 고정)·camel-resilience4j |
| 예약·반복 실행 | `CronExpression` + JAG 회차 확보 + DB 작업 큐 | Quartz, db-scheduler, ShedLock, JobRunr, `@Scheduled` 업무 실행, camel-quartz·`timer:`·`scheduler:` |
| HTTP가 아닌 송수신 | Camel Component(netty·kafka·spring-rabbitmq·file·sftp) | 원시 Netty Bootstrap, spring-kafka 리스너, MINA SSHD·JSch 직접 사용, Spring Integration |
| 중복 수집·처리 방지 | JAG PostgreSQL 고유 키(Camel에는 `IdempotentRepository` 구현으로 연결) | Camel 전용 Idempotent 표, 메모리 Idempotent 저장소 |
| 배치·청크 실행 | JAG 실행 엔진(A14) + Spring JDBC | Spring Batch, Spring Integration 흐름, camel-sql Consumer |
| 로깅 | SLF4J + Logback | Log4j2, JUL 직접 사용 |
| JSON | Jackson 3 | Gson, org.json |
| 메시지 저장 | Artemis 저널(기록) · PostgreSQL(권위) | 외부 MQ·Redis·Kafka를 내부 저장소로 |
| DB 접근 | Spring JDBC | JPA, jOOQ, MyBatis |
| SSH·SFTP | Camel FTP의 `sftp:`(하부 SSH 라이브러리는 Camel이 정한 것 하나) | MINA SSHD·JSch 직접 사용, FTP·FTPS 끝점(04 U72) |
| 화면 컴포넌트 | 공통 디자인 시스템 + Ant Design 6 | 다른 UI 킷, 화면 전용 달력·표 라이브러리 |

ArchUnit 규칙이 위 '들이지 않는다' 패키지의 import를 실패로 만든다(§8.2).

### 2.3 재평가 — Spring Batch·Spring Integration·Quartz·ShedLock (04 U71)

| 후보 | 얻는 것 | 잃는 것 | 판정 |
|---|---|---|---|
| **Spring Batch 6** | 청크·skip·재시작·JobRepository 이력 | JobRepository 9개 메타 표가 `job_run`과 **두 번째 실행 상태 권위**가 된다. 재시작 단위(StepExecution 문맥)가 '레코드별 확정 + TGT 성공 후 SRC 갱신만 재시도 + 노드 인계 epoch fence'를 표현하지 못해 결국 그 위에 같은 상태를 다시 만든다. 실행 이력 화면도 두 곳을 합쳐야 한다 | **제외.** 청크 크기·skip 한도·재시작 지점 개념만 JAG 실행 엔진에 따른다 |
| **Apache Camel 4 (B안)** | 공식 Component로 TCP·Kafka·RabbitMQ·SFTP·파일의 연결·소비·완료 파일·이동·일시 정지 | Camel 기본값(재전송·Stream Caching)이 JAG 계약과 다르면 덮어써야 한다 | **채택(§2.5)** — HTTP가 아닌 송수신만, 상태 권위 아님 |
| **Spring Integration 7 (SFTP·File)** | 원격 파일 동기화·필터·세션 캐시 | 흐름 정의(채널·어댑터 Bean)가 설정 스냅샷과 별도 구성 권위가 되고, Adapter를 화면에서 추가·삭제할 때마다 Bean을 동적으로 만들어야 한다. SFTP 하부는 어차피 MINA SSHD다 | **제외.** Camel과 같은 목적이라 하나(Camel)만 쓴다 |
| **Quartz(JDBC JobStore 클러스터 포함)** | cron·misfire·클러스터 회차 단일 발화 | JDBC JobStore 11개 표가 스케줄 정의(설정 스냅샷)와 이중 권위, Calendar 거래가 한국 영업일 정책(이전·다음 영업일, 확정 연도만)을 표현하지 못함. 클러스터 장애 복구(`requestsRecovery`)는 실행 중이던 작업을 **처음부터 다시 실행**하고 세대 번호가 없어 복구된 이전 노드의 늦은 결과를 막지 못한다(04 U74 §3 위반). 노드 시계로 checkin을 판정한다 | **제외** |
| **ShedLock** | 다중 노드 단일 실행 잠금 | 회차 기록이 없어 누락·중복 판단과 '지금 실행' 이력을 못 남김. `lockAtMostFor`가 지나면 멈춘 노드가 살아나도 계속 처리하며 세대 번호가 없다. `job_run` 실행 키·슬롯 고유 제약이 잠금과 기록을 한 번에 한다 | **제외(필요 없음)** |
| **Camel 클러스터 Route 정책(`camel-master`·`ClusteredRoutePolicy`)** | 클러스터에서 Route 하나만 활성 | 클러스터 서비스가 ZooKeeper·Consul·Kubernetes·JGroups 등 추가 인프라를 요구하고 PostgreSQL 구현이 없다. 리더 한 대가 모든 Route를 맡아 업무 분산이 안 되고, 인계 시 실행 건 체크포인트·세대 번호를 모른다 | **제외(04 U74)** — Camel Consumer는 `autoStartup=false`, Polling은 소유권을 얻은 실행 안에서만 |
| **`camel-quartz`·`timer:`·`scheduler:` Component** | Route 안의 주기 실행 | 노드마다 독립 발화해 다중 인스턴스에서 같은 업무가 동시에 돈다. JAG 스케줄러와 두 번째 발화 권위가 된다 | **제외(04 U73·U74)** |
| **Spring `@Scheduled`·`ThreadPoolTaskScheduler`** | 노드 안 타이머 | 클러스터 개념 없음 | **채택(타이머만)** — 회차 시각 계산과 깨우기만 하고, 실행 여부는 `job_run` 원자 생성이 정한다 |
| **Redis·etcd·ZooKeeper 분산 잠금** | 빠른 분산 잠금 | 운영 필수 서버 추가. 공용 PostgreSQL이 이미 권위이고 실행 건 생성·Heartbeat는 노드당 10초 1회 수준이라 DB 부하가 문제되지 않는다. Redis 잠금은 세대 번호가 없어 정지된 노드의 늦은 쓰기를 막지 못한다 | **제외(04 U74)** — 필요성이 측정으로 입증되면 04에 새 결정으로만 추가 |

스케줄러(언제 실행할지)와 실행 엔진(실행 상태 권위)은 분리한다. 모든 노드에서 스케줄러가 돌고, 같은 회차·같은 업무의 단일 실행은 `job_run`의 실행 키·슬롯 고유 제약과 임대·세대 번호가 보장한다([핵심 엔진 §8.2.1](core-engine-design.md#821-다중-인스턴스-실행-권위--같은-업무는-한-곳에서만-04-u74), 04 U74). 스케줄러는 회차를 확보하고 실행 요청 하나를 만들 뿐이다. 실행·재처리·On-Demand·수동 실행은 모두 같은 실행 엔진 진입점(`JobRunService.request`)으로 들어간다.

### 2.4 단계별 Flyway migration (04 U71)

migration은 추가만 한다. 파일 이름은 `V<단계>_<세 자리 순번>__<lower_snake_case>.sql`(예: `V3_001__job_run.sql`, Flyway 버전 3.001)로 단계마다 번호 대역을 나눠 다른 단계 작업과 충돌하지 않게 한다: 단계 0 `V0_xxx`(공통 기반·권한·코드·거래 ID·로그), 단계 1 `V1_xxx`(거래·Adapter·정책·OAuth·기록), 단계 2 `V2_xxx`(TCP·메시징·비동기), 단계 3 `V3_xxx`(`job_run`·`job_run_event`·`schedule_fire`·캘린더 문서), 단계 4 `V4_xxx`(`job_run_file`), 단계 5 `V5_xxx`(`job_run_record`·`job_record_key`), 단계 6 `V6_xxx`(EDI 형식 문서). 모듈이 꺼져 있어도 표는 만든다(설치 후 모듈을 켤 때 DDL이 필요 없도록). 빈 표는 자원을 쓰지 않는다.

### 2.5 통합 연계 엔진 — Apache Camel 선택적 결합 (04 U73)

**결론: B안.** HTTP API Gateway는 SCG Server Web MVC 그대로 두고(단계 1, Camel 없음), **HTTP가 아닌 모든 송수신(TCP·Kafka·RabbitMQ·SFTP·로컬 디렉터리)은 Camel 공식 Component 하나로** 한다. 업무 의미(인증·추출·검증·admission·거래 ID·기록·실행 상태·레코드 정합성·재처리)는 프로토콜과 무관한 JAG 공통 파이프라인과 실행 엔진이 그대로 가진다. Camel은 '연결하고, 받고, 보내고, 파일을 안전하게 가져오고 옮기는 일'만 한다.

| 기준 | A안 개별 라이브러리 | **B안 Gateway + Camel 선택적 결합** | C안 Camel 중심 통합 |
|---|---|---|---|
| 개발 공수 | 큼: 리스너 생성·중지, 재연결, 파일 readLock·완료 파일·이동·실패 이동, 소비 일시 정지를 프로토콜마다 직접 | **작음:** 위 기능이 Component 옵션. JAG는 경로 생성기 하나(설정 스냅샷 → Camel 경로)와 공통 파이프라인 연결만 | 작음(연계) / HTTP를 Camel로 다시 만들면 오히려 커짐 |
| HTTP 성능 | 영향 없음 | **영향 없음** — HTTP 경로에 Camel이 없다 | Exchange·형 변환이 hot path에 들어가 p99 증가, SCG와 이중 |
| 안정성 | 직접 구현 결함 위험 | **검증된 Component**, 단 Camel 기본값(재전송·stream caching·무제한 큐)은 JAG가 덮어쓴다(아래 규칙) | B와 같음 + 장애 범위가 HTTP까지 넓어짐 |
| 정합성 | JAG 엔진 | **JAG 엔진**(Camel은 상태 권위가 아님) | Camel 트랜잭션·재전송 의미와 JAG 실행 상태가 섞일 위험 |
| 확장 | 프로토콜마다 새 코드 | **Component 추가 + 경로 생성기 등록** | 같음 |
| 단계 1 독립성 | 유지 | **유지:** GATEWAY 단독 설치는 CamelContext를 만들지 않는다 | 깨짐(Gateway가 Camel에 의존) |
| 판정 | 제외 | **채택** | 제외 |

**쓰는 Camel 기능(공식 Component·EIP) — 자체 개발하지 않는다**

| 요구 | Camel 기능 | JAG가 하는 일(자체 개발) |
|---|---|---|
| TCP 수신·송신·Polling·Health 연결 확인 | **camel-netty** (`netty:tcp://`, `sync=true`, `sslContextParameters`, 송신 연결 풀 `producerPoolMaxTotal`, 같은 연결 다중 요청 응답 매핑 `correlationManager`, Netty 표준 디코더 `ChannelHandlerFactories`) | 전문 코드로 거래 식별, 거래 ID 응답 매핑 규칙(`NettyCamelStateCorrelationManager` 구현), 결과 불명 판정 |
| Kafka 수신·송신 | **camel-kafka** (수동 커밋 `allowManualCommit`·`KafkaManualCommit`, `breakOnFirstError`, 소비 일시 정지 `pausable`) | TGT 확인 후 커밋 규칙 |
| RabbitMQ 수신·송신 | **camel-spring-rabbitmq** (Spring AMQP 컨테이너, 수동 ack, publisher confirms) | TGT 확인 후 ack 규칙 |
| SFTP | **camel-ftp의 `sftp:` 끝점만** (`knownHosts`·`strictHostKeyChecking=yes`, `streamDownload`, `tempFileName`·`.part` 후 이름 변경, `doneFileName`=CHK, `readLock`=수집 완료 확인, `move`·`preMove`·`moveFailed`) | `ftp:`·`ftps:` 끝점은 경로 생성기가 만들지 않는다(04 U72) |
| 로컬 디렉터리 | **camel-file** (위와 같은 옵션, 원자 이동) | 허용 기준 디렉터리 밖 경로 거절 |
| 파일 중복 수집 방지 | `idempotentRepository` **공식 인터페이스 `IdempotentRepository`** | 구현체가 `job_run_file`(PostgreSQL)에 기록 — Camel 전용 표를 만들지 않는다 |
| 실행 중 파일 수집·TCP Polling 1회 | `ConsumerTemplate.receive(끝점, 제한 시간)`(Polling Consumer EIP)·`ProducerTemplate` | 언제 수집할지는 JAG 스케줄러·실행 엔진이 정한다 |
| 경로 생성·교체·중지 | Route Template + `RouteController`(만들고 → 시작 → 드레인 후 중지·제거) | 설정 스냅샷 세대 교체와 연결, 실패 시 기존 경로 유지 |
| 대용량 | `streamDownload`, Stream Caching(디스크 넘김 상한) | 중계 경로는 Stream Caching 끔(복사 금지) |
| 관측 | **camel-micrometer**(경로 지표를 기존 `MeterRegistry`로) | 인스턴스 상태 보고에 합침 |
| 시험 | **camel-test-spring-junit5**(test scope, `AdviceWith`·Mock 끝점) | 시나리오 |

**이중화 금지 — 한 책임에 한 주체**

| 책임 | 주체 | Camel에서 쓰지 않는 것 |
|---|---|---|
| 스케줄·Polling 시각 | JAG 스케줄러(`CronExpression` + `schedule_fire` + 영업일) | camel-quartz·`scheduler:`·`timer:`·`cron:`, 파일 Consumer의 상시 폴링 |
| 실행 소유권·선점·중복 방지 | JAG 실행 엔진(PostgreSQL 임대·fence·고유 키) | Camel 클러스터 서비스·`camel-sql` Idempotent 표(`CAMEL_MESSAGEPROCESSED`) |
| 재시도·장애 차단 | Resilience4j(HTTP·Camel 공통, 전송 증거 조건) + JAG 재처리 | Camel 재전송(`maximumRedeliveries` 0 고정), camel-resilience4j EIP |
| 트랜잭션 | Spring `TransactionTemplate`(JAG 청크 루프) | Camel `transacted()` |
| DB 조회·반영 | **Spring JDBC**(JAG 청크 루프) | **camel-sql** — `onConsume`·`onConsumeFailed`·`onConsumeBatchComplete`가 행별 결과 반영을 주지만, 선점 6방식·epoch fence·'TGT 성공 + SRC 갱신 실패' 독립 상태·갱신만 재실행·커밋 결과 불명을 표현하지 못해 결국 같은 상태를 JAG에 다시 만든다(한 기능이 두 곳에 나뉨). 제외 |
| 거래 ID·로그 문맥 | JAG 생성기 + MDC | Camel `breadcrumbId`를 거래 ID로 쓰지 않음. `use-mdc-logging`과 `mdcLoggingKeysPattern`으로 JAG MDC(`TX`·`EXEC`)를 Camel 스레드에 넘긴다 |
| 라우팅(어느 거래·업무로) | JAG 스냅샷 라우터 | Content-Based Router 등 Camel DSL로 업무 라우팅 |
| 업무 설정 | 관리 UI → 설정 스냅샷 → 경로 생성기 | 관리자가 쓰는 Camel DSL·YAML·Groovy·스크립트(금지) |

**Camel 기본값 덮어쓰기(안정성 규칙):** 재전송 0(결과 불명 거래 무단 재송신 금지), 중계 경로 Stream Caching 끔, 모든 Consumer·Producer 스레드 풀 상한·거절 정책 명시, Netty `workerGroup`은 TCP 전용 이벤트 루프 빈을 공유(Tomcat·HTTP 송신과 분리), Kafka `maxPollRecords`·RabbitMQ `prefetchCount` 상한, 파일 `maxMessagesPerPoll`·`streamDownload`, 경로마다 `shutdownTimeout`과 드레인. Adapter 하나의 경로 실패는 그 경로만 멈추고(`RouteController`), 다른 경로·HTTP는 영향이 없다.

**조립:** `TCP`·`KAFKA`·`RABBITMQ`·`FILE` 중 하나라도 켜진 설치만 CamelContext를 만든다. GATEWAY만 켜면 Camel 자동 구성을 제외해 Camel 스레드·클래스가 하나도 없다([핵심 엔진 §1.2](core-engine-design.md#12-기능-모듈과-단계별-조립--쓰지-않는-기능은-없는-것처럼-04-u71)).

**버전:** `org.apache.camel.springboot:camel-spring-boot-bom`의 **Spring Boot 4.1을 지원하는 LTS 계열**. I0에서 Boot 4.1·Java 25·Netty 4.2·Kafka client·Spring AMQP 버전 정렬을 확인하고 version catalog에 고정한다. 정렬되는 LTS 계열이 없으면 단계 2 착수를 P13 결과까지 멈추고 사용자에게 알린다(Gateway 단계 1은 영향 없음).

**P13 수용 `[PoC 필요]` (단계 2 착수 전):** ① TCP 중계를 원시 Netty 기준선과 비교해 p99 증가 10% 이내·처리량 감소 5% 이내, 분할·병합·초과 길이·느린 연결 1만에서 heap 고정 ② `correlationManager`로 한 연결 다중 거래 응답 매핑 오류 0 ③ Kafka 수동 커밋·RabbitMQ 수동 ack가 TGT 확인 전 커밋 0 ④ 스냅샷 교체 시 경로 추가·드레인·제거 후 스레드·연결 반환 ⑤ SFTP 1GB `streamDownload` heap 고정·`readLock`·`doneFileName`·`moveFailed` ⑥ HTTP p99 회귀 0. **반증 시:** 해당 프로토콜만 원시 라이브러리(Netty 4.2·kafka-clients·Spring AMQP)로 구현하고 Camel Component를 그 프로토콜에서 쓰지 않는다. 같은 프로토콜에 두 엔진을 두지 않는다.

---

### 2.6 통합 Adapter — 통신 설정 단위 런타임 (04 U79)

Adapter는 설정 묶음이고 실행 자원은 통신 설정 단위다. 기술 좌표는 §2.1 표 그대로이며 새 라이브러리를 더하지 않는다: HTTP Server·Client = SCG Server Web MVC·공통 HTTP Client, TCP = Camel Netty, Kafka = Camel Kafka, RabbitMQ = Camel Spring RabbitMQ(Spring AMQP), SFTP·로컬 = Camel SFTP/File, JDBC = Spring JDBC + HikariCP. 조립은 `jag.modules.enabled`(§1.2 기능 모듈) 안에서 **활성 설정이 있는 기능만** 런타임을 만든다. 설정 교체는 바뀐 설정만 새 세대로 준비 → 전환 → 이전 세대 drain → 폐기하며 무관 설정·Adapter는 재시작하지 않는다. 재접속·재구동은 운영 명령으로 대상 인스턴스의 해당 설정 런타임만 다시 만든다. 계약 전문: [핵심 엔진 §2.2.0](core-engine-design.md#220-통합-adapter와-통신-설정-단위-실행-04-u79).

## 3. HTTP 중계 — SCG Server Web MVC + 가상 스레드

![거래 처리 10단계](../images/request-flow.svg)

### 3.1 설계 단계에서 확인한 사실 `[공식 확인]`

| 사실 | 출처 |
|---|---|
| `HandlerFunctions.http()`를 인자 없이 쓰면 `MvcUtils.GATEWAY_REQUEST_URL_ATTR` 요청 속성의 URI로 보낸다. "This allows for dynamic targets" | https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/java-routes-api.html |
| 4.1.7부터 `http(String/URI)`는 deprecated, `http()` + `BeforeFilterFunctions.uri()` 권장 | 같은 문서 |
| 사용자 `RequestPredicate`·`HandlerFilterFunction` 구현과 `PredicateSupplier`/`FilterSupplier` 등록이 공식 확장 거래 | https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/writing-custom-predicates-and-filters.html |
| "built for Servlet-stack web applications … deployed to Servlet containers" (WAR 제한 문구 없음) | https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/working-with-servlets-and-filters.html |
| 표준 필터: AddRequestHeader·RemoveRequestHeader·AddResponseHeader·RemoveResponseHeader·RewritePath·RequestSize·Retry·CircuitBreaker·RateLimiter·TokenRelay 등 | gateway-handler-filter-functions 목차 |
| streaming media type 버퍼 속성 `spring.cloud.gateway.server.webmvc.streaming-buffer-size`(기본 16384) | appendix (일반 body streaming 여부는 문서 미기재) |
| Tomcat 11 `StandardVirtualThreadExecutor`(작업마다 새 가상 스레드), Connector `useVirtualThreads` | https://tomcat.apache.org/tomcat-11.0-doc/config/executor.html · /config/http.html |
| Spring Cloud 2025.1.x(Oakwood)가 Boot 4.1.x를 2025.1.2부터 지원 | Spring Cloud 릴리스 호환 표(P01에서 정확한 patch 고정) |

**문서로 확인되지 않은 것 `[PoC 필요]`:** 송신 HTTP client 종류와 교체 지점, 요청·응답 body의 streaming/buffering 동작, 런타임 route 교체 기능(아래 §3.2 방식으로 불필요), listener·TLS(이는 원래 Tomcat 책임).

### 3.2 구성 — 무엇을 SCG가 하고 무엇을 JAG가 하는가 `[결정]`

```
[Tomcat 11 업무 Connector 8443 · StandardVirtualThreadExecutor]   ← TLS·mTLS·포트: Tomcat(SSLHostConfig)
        │ Servlet blocking I/O (요청마다 가상 스레드)
        ▼
[Spring MVC DispatcherServlet] ── RouterFunctionMapping
        ▼
[JAG SnapshotRouterFunction]  ← RouterFunction 공식 인터페이스. route(request)가 AtomicReference<RuntimeSnapshot>의
        │                       불변 route index를 조회(설정 SQL 0, 재시작 0). 정적 route bean·YAML route 사용 안 함
        ▼
[route별 컴파일된 HandlerFilterFunction 체인]  ← snapshot 컴파일 시 1회 조립, 요청마다 조립·컴파일 금지
   ① 입장 제어(노드 admission semaphore · deadline 시작)        JAG (A13)
   ② 수신 인증·허용 IP·Client 식별                              JAG + Spring Security 구성요소 (A10)
   ③ 거래 제어: 로컬 호출량(Bucket4j)·엄격 전역 한도(PostgreSQL) JAG (A13)
   ④ 업무 정책: VALUE_ITEM 추출·CEL·전문 변환·가상 응답 단락      JAG (A12, virtual-response)
   ⑤ 표준 헤더 처리: Add/RemoveRequestHeader·RewritePath·
      RequestSize·X-Forwarded/hop-by-hop 정리                   SCG 표준 FilterFunctions 재사용
   ⑥ 목적지 선택: RR/weighted/standby·Health → BeforeFilterFunctions.uri()  JAG 선택 + SCG 적용
   ⑦ Adapter 격리: Bulkhead·CircuitBreaker(Resilience4j)         Resilience4j + JAG 설정
   ⑧ 저널 intent(송신 직전, Artemis 내구 send 대기)              JAG (A15, §5)
        ▼
[HandlerFunctions.http()] → [RestClient · HttpComponentsClientHttpRequestFactory · HC5 classic Adapter별 풀]  ← P02 결정 트리
        ▼
   ⑨ 응답 정책·응답 변환·저널 final(응답 직전)·단회 완료(CompletionGuard)   JAG
```

- **동적 설정:** route 추가·변경·삭제는 snapshot 원자 교체로 반영한다. SCG의 `RouterFunction`은 요청마다 `route()`가 호출되는 함수형 인터페이스이므로 사용자 구현 하나가 전체 업무 route를 대표한다. 내부 refresh 이벤트·비공개 registry를 쓰지 않는다.
- **표준 필터 재사용 규칙:** 정적 인자를 받는 SCG 표준 함수(헤더·경로·크기)는 snapshot 컴파일 때 route별 인자로 생성해 체인에 넣는다. 상태를 가진 SCG 필터(CircuitBreaker·Retry·RateLimiter·LoadBalancer)는 쓰지 않는다 — Resilience4j registry를 JAG가 Adapter 키로 직접 관리해야 동적 설정·인스턴스별 상태 조회가 한 경로가 된다.
- **프로토콜 중립:** ①~④·⑧·⑨는 `ExchangeStep`(프로토콜 중립 단계)으로 구현하고, HTTP에서는 `HandlerFilterFunction` 어댑터로, Kafka/RabbitMQ에서는 listener 어댑터로 같은 단계를 호출한다. 단계를 프로토콜별로 두 번 구현하지 않는다.
- **관리 평면:** 관리 API는 별도 관리 Connector(9443, U57)와 일반 Spring MVC `@RestController`로 처리하며 SCG route에 섞지 않는다.

### 3.3 가상 스레드 실행 규칙 `[결정]`

| 항목 | 규칙 |
|---|---|
| 스레드 상한 대체 | 가상 스레드는 풀 상한이 없으므로 **노드 입장 semaphore**(동시 거래 상한)와 **Adapter별 Bulkhead semaphore**가 자원 상한이다. 상한 초과는 대기 없이 또는 짧은 deadline 내 거절(503/429) |
| 연결 상한 | HC5 풀 `maxTotal`/`maxPerRoute`가 실제 소켓 상한. 풀 대기 timeout ≤ 남은 deadline |
| deadline | 요청 시작 시 monotonic deadline. 연결·응답 timeout은 남은 시간으로 계산, 감시자(watchdog)가 초과 시 HC5 요청 `cancel()`과 응답 단회 종결 |
| 고정(pinning) 방지 | Java 24+에서 `synchronized` 고정은 해소(JEP 491)되었으나 JNI·native 호출은 여전히 고정. hot path에 JNI 금지, JFR `jdk.VirtualThreadPinned` 0건이 P02 수용 기준 |
| ThreadLocal | 요청 범위 데이터는 `ScopedValue` 또는 요청 속성. 대용량 ThreadLocal 캐시 금지 |
| blocking 허용 범위 | 업무 가상 스레드에서 HC5 송수신·저널 내구 send 대기는 허용. **설정 SQL·전역 lock·동기 원격 관리 호출은 여전히 금지**(U58 S4) |
| 관리·적재·동기화 | 저널 적재기·LISTEN·동기화는 **전용 플랫폼 스레드**, Artemis 내부 스레드는 Artemis 설정으로 상한 고정 |

### 3.4 P02 수용 기준과 반증 조건 `[PoC 필요]`

**비교 기준선:** 같은 Tomcat 11 WAR에서 ⓐ SCG MVC + 가상 스레드 + HC5 classic, ⓑ 얇은 Servlet blocking handler + 가상 스레드 + HC5 classic(기준선, 운영 미탑재).

| 기준 | 합격선 |
|---|---|
| 처리량 | ⓐ가 ⓑ 대비 −10% 이내, 1,000 TPS/노드 지속·2,000 TPS 피크 후보 충족 |
| 지연 | p99 증가 +10% 이내; JAG 추가 처리 p95 ≤ 5 ms(후보) |
| 메모리 | 1 GiB 요청·응답, gzip·multipart, 느린 상대 256 stream에서 heap·direct·FD가 설정 상한 내(전체 body 메모리 적재 0) |
| 정확성 | 원본 바이트 hash 일치, HEAD/204/1xx/chunked/trailer, hop-by-hop 정리 |
| 수명주기 | timeout·client 취소·TGT 단절에서 응답 단회 종결, 부분 송신 증거(송신 시작/완료) 판별 |
| 동적 설정 | route 1,000개 교체 중 오류 0, 혼합 세대 0 |
| 가상 스레드 | `jdk.VirtualThreadPinned` hot path 0, carrier 고갈 0 |

**반증 조건(자체 구현으로 내려가는 유일한 경로):** SCG의 송신 경로가 ⓐ 공개 API로 Adapter별 HC5 풀/TLS 신원을 결합할 수 없거나, ⓑ body를 메모리에 전부 적재하거나, ⓒ 위 성능·정확성 기준을 원인 개선 후에도 못 넘으면 — **`HandlerFunction` 하나(송신 handler)만** JAG 구현(HC5 classic streaming)으로 교체한다. RouterFunction·필터 체인·표준 헤더 함수는 SCG를 그대로 쓴다. 이 경우에도 운영에 두 송신 경로를 함께 탑재하지 않는다.

### 3.5 구현 골격 — 개발 시 그대로 만든다 `[결정]`

패키지 루트 `io.utililabs.jag`, 패키지 이름은 core-engine-design A01~A19와 같다.

| 패키지 | 클래스(역할) | 사용하는 공식 API |
|---|---|---|
| `gateway.http` | `SnapshotRouterFunction implements RouterFunction<ServerResponse>` — snapshot route index 조회, 없으면 `Optional.empty()`(404 표준 오류) | `RouterFunction#route(ServerRequest)` |
| `gateway.http` | `ExchangeFilterAdapter implements HandlerFilterFunction<ServerResponse, ServerResponse>` — `ExchangeStep` 목록을 HTTP에 연결 | `HandlerFilterFunction#filter` |
| `gateway.core` | `ExchangeStep`(sealed interface: `Continue`/`Reject`/`ShortCircuit` 결과), `ExchangeContext`(UID·deadline·generation handle·증거), `CompletionGuard`(CAS 단회 완료) | JDK |
| `gateway.http` | `RouteFilterCompiler` — snapshot 컴파일 시 route별 SCG 표준 함수(`BeforeFilterFunctions.addRequestHeader/removeRequestHeader/rewritePath/requestSize`, `AfterFilterFunctions.*`)와 JAG 단계를 한 체인으로 조립 | SCG `BeforeFilterFunctions`·`AfterFilterFunctions` |
| `adapter.http` | `TargetSelector` — RR/weighted/standby·Health, 결과를 `BeforeFilterFunctions.uri()`로 적용 | SCG |
| `adapter.http` | `AdapterClientRegistry` — Adapter·TLS 신원 revision별 `CloseableHttpClient`(HC5 classic) 1개와 그 위의 `RestClient` 1개, 교체 시 drain 후 close | HC5 `PoolingHttpClientConnectionManagerBuilder`·`RequestConfig`·`SSLContext`, Spring `RestClient`·`HttpComponentsClientHttpRequestFactory` |
| `shared.http` | `OutboundClients` — Health·Callback·OAuth·알림용 `RestClient`(용도별 HC5 풀 분리, 등록 목적지·TLS 검증 강제) | Spring `RestClient` |
| `traffic` | `NodeAdmission`(Semaphore), `AdapterIsolation`(Resilience4j `BulkheadRegistry`·`CircuitBreakerRegistry`, 키 = Adapter ID), `LocalRateLimiter`(Bucket4j `Bucket`, 키 = 범위·대상, snapshot 교체 시 설정 변경분만 재생성), `StrictAdmission`(PostgreSQL 짧은 transaction) | Resilience4j Core, Bucket4j core |
| `transaction.journal` | §5.10 | Artemis embedded, Jakarta Messaging |
| `bootstrap` | `GatewayRoutesConfig` — `SnapshotRouterFunction` 단일 bean 등록, `spring.cloud.gateway.server.webmvc.routes` 속성 사용 안 함 | Spring `@Bean` |
| `operations` | `TimeWindowEvaluator`(서비스 통제 시간 창 판정, snapshot), `ScheduledActionPlanner`(`CronExpression`으로 다음 `operation_job` 등록) | Spring `CronExpression` |

**P02 1주차 결정 트리(개발 중 재논의 없이 결과로 결정):**
1. SCG의 `HandlerFunctions.http()` 송신 경로가 `RestClient`/`ClientHttpRequestFactory`를 공개 bean·설정으로 교체 가능한가? → **예:** `AdapterRoutingRequestFactory`(요청 속성의 Adapter ID로 `AdapterClientRegistry`의 HC5 client를 고르는 `ClientHttpRequestFactory`) 등록. **아니오:** 2로.
2. 송신 handler를 `AdapterForwardHandler implements HandlerFunction<ServerResponse>`(Adapter의 `RestClient`로 요청 body를 `InputStream` 스트리밍, 응답은 `StreamingResponseBody`)로 둔다. RouterFunction·필터·표준 함수는 그대로.
3. 1 또는 2에서 §3.4 기준 통과 → 확정, 04 §15에 결과 기록. 둘 다 미통과 → 원인 개선 후 재측정, 그래도 미통과면 사용자 확인(Servlet Async + HC5 Async 재검토).

---

### 3.6 TCP 업무 중계 — Camel Netty(Netty 4.2 NIO) (04 U66·U73)

**U73 갱신:** 아래 비교에서 고른 Netty를 **Camel Netty Component로 감싸 쓴다.** 디코더·`SslHandler`·유휴 감지·연결 풀은 그대로 Netty 표준이고, 리스너 생성·중지·재연결·송신 풀·같은 연결 다중 응답 매핑(`correlationManager`)을 Camel이 맡는다. JAG는 Netty Bootstrap·Pipeline을 직접 만들지 않는다. 구성·P02 기준은 그대로이며, Camel 경유 성능은 P13(§2.5)이 원시 Netty 기준선과 비교한다.

**비교 `[결정]`:**

| 후보 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **Netty 4.2 NIO** | 길이 필드(위치·크기·바이트 순서·보정)·구분자·고정 길이 디코더가 최대 길이를 본문 할당 전에 검사(`failFast`). `SslHandler`로 JDK TLS 재사용, `IdleStateHandler`·`FixedChannelPool`·쓰기 역압 표준 제공. Java 8+ 지원으로 Java 25 호환, Apache 2.0, 장기 운영 사례 다수 | 의존성 추가(약 6개 jar), ByteBuf 참조 해제 규율 필요, 이벤트 루프 blocking 금지 | **채택** |
| JDK NIO(Selector·AsynchronousSocketChannel) 직접 | 의존성 없음 | 분할·병합 수신, TLS(SSLEngine 직접 래핑), 유휴·풀·역압을 모두 자체 구현 = 자체 TCP 프레임워크 | 제외(U59 ④ 자체 개발 최소화 위반) |
| Blocking Socket + 가상 스레드 | 코드 단순, SSLSocket 사용 | 전문 경계·풀·유휴 처리 자체 구현, 느린 연결마다 대기 스레드·버퍼 점유, 거래 ID 다중 매핑 구현 부담 | 제외 |
| 기존 통신 엔진 재사용(SCG·HttpClient 5) | 추가 없음 | HTTP 전용, TCP 스트림 처리 불가 | 해당 없음 |
| Reactor Netty·Spring Integration TCP | 상위 추상화 | Reactor 스택 추가(U59에서 제외), 범용 통합 프레임워크는 범위 초과 | 제외 |

**구성:** TCP 전용 `EventLoopGroup`(수신 accept 1 + I/O min(CPU,4))은 Tomcat·HttpClient·메시징 컨테이너와 분리한다. 파이프라인 = (수신) CIDR 필터 → `SslHandler`(선택) → 전문 경계 디코더(최대 길이·전문 완성 제한) → 거래 접수 핸들러(admission 후 가상 스레드로 넘김) / (송신) `FixedChannelPool`(대상 서버별) → `SslHandler` → 디코더 → 응답 매핑 핸들러(연결당 1건 또는 거래 ID 진행 표). 이벤트 루프 안에서 DB·원격 호출·blocking 작업 금지, 프레임 버퍼는 해당 거래 종료 시 즉시 해제(ArchUnit·leak detector 시험). TCP Adapter가 하나도 활성화되지 않은 노드는 이벤트 루프를 만들지 않는다. 상세 계약은 [핵심 엔진 §2.2.2](core-engine-design.md#222-tcp-adapter-실행-계약-04-u66).

**P02 수용 `[PoC 필요]`:** 분할·병합·지연 헤더·초과 길이 거절에서 메모리 상한 유지, 느린 연결 1만 개에서 HTTP p99·처리량 회귀 5% 이내, 대상 서버 단절·재연결 폭주 억제, TLS 교체 무중단, leak detector 0건.

### 3.7 파일·DB·스케줄 연계 — 검증된 라이브러리 조합 (04 U69)

원칙은 §1.1과 같다: 이미 쓰는 Spring·JDK 기본 기능 → 공식 확장 → 검증된 전문 라이브러리 → 그래도 없는 부분만 자체 개발. 실행 상태의 권위는 JAG 실행 엔진 하나(§8 [핵심 엔진](core-engine-design.md#8-거래-실행-계약--처리-단계파일db스케줄재처리-04-u69u89))이며, 라이브러리가 자기 상태 저장소를 따로 갖는 선택은 피한다(상태가 두 곳이면 승인·동기화·장애 인계가 어긋난다).

| 영역 | 채택 | 이유 | 검토 후 제외 |
|---|---|---|---|
| DB 연결·SQL 실행 | **Spring JDBC**(`NamedParameterJdbcTemplate`·`TransactionTemplate`) + **HikariCP**(Adapter마다 별도 `HikariDataSource`) | Boot BOM에 이미 있음. 이름 바인딩·배치·트랜잭션 경계·풀 상한·누수 감지 표준 제공 | JPA/Hibernate(사용자 업무 DB에 엔터티 매핑 불필요·SQL 통제 약함), jOOQ(상용 DB 방언 유료), MyBatis(XML 매퍼는 화면 등록 SQL과 이중 관리) |
| 청크·재처리 | **자체(얇은 청크 루프)** = Spring JDBC 위 선점 → 반영 → 커밋 확인 → 결과 반영 | 레코드별 SRC 결과 반영·소유권 fence·결과 불명·후행만 재실행이 핵심이라 실행 상태를 JAG 한 곳에 둔다. 루프 자체는 작다 | **Spring Batch**: JobRepository가 두 번째 실행 상태 권위. **camel-sql**: `onConsume`·`onConsumeFailed`가 행별 반영을 주지만 epoch fence·SRC 갱신 실패 독립 상태·갱신만 재실행을 표현 못 함(§2.5) |
| JDBC Driver | **pgJDBC**(BSD-2) WAR 포함. 그 밖은 설치자가 둔 파일을 SHA-256 허용 목록으로 격리 ClassLoader 적재 | Oracle(FUTC)·SQL Server(MIT)·MySQL(GPL+FOSS 예외)·MariaDB(LGPL)는 라이선스·버전을 고객이 정하는 것이 일반적 | 브라우저 업로드(임의 코드 실행 경로) |
| SQL 문장 검사 | **JSqlParser 5.x**(Apache 2.0 선택) | 단일 문장·문장 종류(SELECT/DML)·금지 구문을 구문 트리로 확인. 정규식 검사의 우회 위험 제거 | 정규식·키워드 검사만(우회 가능) |
| SFTP | **Camel FTP의 `sftp:` 끝점**(U73) | 호스트 키 고정 검증(`knownHosts`·`strictHostKeyChecking=yes`), `streamDownload`, 임시 이름 후 이름 변경, 완료 파일(`doneFileName`=CHK), 수집 완료 확인(`readLock`), 이동·실패 이동을 옵션으로 제공. TCP·메시징과 같은 Camel 경로 생성기로 만든다 | MINA SSHD·JSch 직접 사용(Camel 하부와 이중), Spring Integration, FTP·FTPS(U72) |
| 로컬 디렉터리 | **Camel File**(`file:` 끝점, U73) | SFTP와 같은 옵션(readLock·doneFileName·move·moveFailed)·원자 이동, 실행 중 1회 수집은 `ConsumerTemplate.receive` | `WatchService`(NFS·SMB에서 사건 누락), 자체 스캔 |
| EDI | **StAEDI**(`io.xlate:staedi`, Apache 2.0) | EDIFACT·X12 스트리밍 파서, 구분자 자동 인식, 세그먼트·요소 위치 오류 보고 | Smooks(변환 플랫폼, 범위 초과), 자체 파서 |
| 스케줄 | **Spring `CronExpression` + `ThreadPoolTaskScheduler`** + JAG `schedule_fire` 회차 확보(`INSERT … ON CONFLICT DO NOTHING`) | 의존성 추가 없음. 스케줄 정의는 승인·동기화된 설정 스냅샷이 권위, DB는 회차당 1행 | **Quartz**(11개 표의 별도 상태 저장소가 설정 스냅샷과 이중 권위, Calendar 거래가 한국 영업일 정책을 표현 못 함), db-scheduler(작업 데이터를 자기 표에 보관 — 같은 이중 권위), ShedLock(잠금만 제공, 회차 기록 없음) |
| 영업일 계산 | **JDK `java.time`** + 제품 포함 공휴일 자료(연도별, 한국천문연구원 특일 정보 대조) + 선택 OpenAPI 가져오기(`RestClient`) | 음력·임시공휴일은 계산보다 공인 자료가 정확 | ICU4J 음력 계산(중국력 기준이라 해에 따라 한국 음력과 하루 차이, 13MB) |
| 알림 | Email = **Spring Boot Mail**(Jakarta Mail/Eclipse Angus Mail), Slack·Mattermost·Webhook = 기존 **`RestClient`**(HC5) | Boot 표준. Webhook 서명은 JDK `Mac`(HmacSHA256) | 채널별 SDK(Slack SDK 등, 발송만 하는데 의존성 과다) |
| 파일 로그 | **Logback**(Boot 기본): `SiftingAppender`(MDC `adapter`별 파일), `AsyncAppender`(`neverBlock`, 유한 대기열), `SizeAndTimeBasedRollingPolicy`(`totalSizeCap`), `DuplicateMessageFilter`. 수준 변경은 Boot `LoggingSystem.setLogLevel("jag.adapter.<ID>")` | 표준 기능만으로 Adapter별 파일·수준·회전·폭주 방지가 된다 | Log4j2 추가(로깅 백엔드 이중화) |
| 거래 문맥 전파 | **Micrometer context-propagation**(Boot BOM) + Spring `TaskDecorator` | 가상 스레드·실행 풀·메시징 컨테이너에서 MDC 자동 전파 | 스레드마다 수동 복사 |
| 거래 ID 생성 | **JDK `AtomicLong`**(자체, 수십 줄) | 형식이 `YYYYMMDDHH24MISSsss-{인스턴스 ID}-{SEQ5}`로 정해져 있어 라이브러리 형식과 맞지 않는다 | UUIDv7·ULID·Snowflake 라이브러리(형식 불일치) |
| 실행 소유권·멱등 | **PostgreSQL** 고유 키·`ON CONFLICT`·`FOR UPDATE SKIP LOCKED`·임대 epoch | JAG DB에 이미 있는 기능 | 분산 락 서버(Redis·ZooKeeper, 운영 필수 서버 추가 금지) |

**자원 배치:** 처리 단계 거래 실행 풀(노드당 기본 4, 상한 16)·파일 전송 풀(Adapter별)·JDBC 풀(Adapter별)·스케줄 tick 스레드 1개·알림 발송 실행기(유한)는 실시간 업무 Connector·Netty 이벤트 루프·메시징 컨테이너와 분리한다(§4 표).

**P12 수용 `[PoC 필요]`:** 4종 DB 선점 경쟁 이중 확보 0, 커밋 중 단절 → 결과 불명 확정 경로, 10만 건 DB→DB에서 heap 상한 유지(fetch size·청크), SFTP 1GB 스트리밍 메모리 고정, 노드 강제 종료 후 임대 만료 인계·늦은 결과 fence, 배치 최대 부하 중 HTTP p99 회귀 5% 이내.

## 4. 실행 평면·스레드·풀·자원 모델

![장애 격리: Adapter마다 풀과 상한이 따로 있다](../images/isolation.svg)

| 실행 단위 | 스레드 | 상한·격리 | 실패 시 |
|---|---|---|---|
| 업무 수신(HTTP) | 가상 스레드(업무 Connector executor) | 노드 입장 semaphore, Adapter Bulkhead, HC5 풀 | 빠른 거절 503/429, 대기 큐 무한 금지 |
| 메시징 consumer | Camel Kafka consumer 스레드(`consumersCount`)·Camel Spring RabbitMQ listener container(Spring AMQP), Adapter별 concurrency(04 U73) | prefetch·`maxPollRecords`, pause/resume(`pausable`) | TGT 지연 시 pause(backpressure), 원천 완료 보류 |
| TCP 수신·송신 | Camel Netty event loop(Netty 4.2 NIO, Adapter별 또는 공유 그룹) | 연결 수·프레임 최대 바이트·correlation 대기 상한 | event loop에서 DB·파일·정책 등 블로킹 작업 금지 — 업무 가상 스레드로 넘긴다. 상한 초과는 빠른 거절 |
| 저널(내장 Artemis) | Artemis 내부 스레드(설정 상한) | 메모리 `max-size-bytes` 초과 시 page, `max-disk-usage`에서 send 차단 | send는 남은 deadline까지 대기 → 거래 거절. **버리지 않음** |
| 처리 단계 거래·스케줄 내부 실행(U69·U89) | 플랫폼 실행 풀(노드당 기본 4, 상한 16) + 스케줄 tick 1개 | 업무별 동시 실행 한도, JDBC 풀·파일 전송 풀 Adapter별, 임시 디스크 상한, 실시간 혼잡 시 새 청크 착수 지연 | 임대 만료 → 다른 노드 인계, 확정 안 된 건은 결과 불명 |
| 저널 적재기 | 플랫폼 1개/노드 | 전용 DB 풀 2 | backoff 1s→60s, 저널에 누적(유실 없음) |
| 설정 동기화·LISTEN | 플랫폼 2개 | 전용 DB 연결 2(LISTEN 1 + 조회 1) | 마지막 snapshot으로 거래 지속 |
| Tier A 권위 transaction(전역 strict·비동기 접수·멱등) | 업무 가상 스레드에서 호출 | 업무 DB 풀(Hikari, 노드 예산 내) + statement_timeout | fail-closed(신규 거절) |
| 관리 API | 관리 Connector executor(플랫폼, 제한) | 관리 DB 풀, 사용자당 동시 조회 2 | 관리 장애가 거래로 전파 금지 |
| 비동기 작업 worker | 제한 executor | DB 큐 SKIP LOCKED, lease | 재claim·UNKNOWN |
| Health·Callback·알림·OAuth 송신 | 용도별 HC5 classic 풀 + `RestClient` | 업무 풀과 격리 | 업무 영향 0 |
| 진단 파일 로그 | Logback AsyncAppender | 유한 큐, `neverBlock=true` | 버림 + 버린 수 계측 |

**DB 연결 예산(노드당 후보):** 업무 Tier A 10 · 적재 2 · 동기화 2 · 관리 5 · 작업 worker 3 · 처리 단계 거래 실행 권위(JAG DB의 실행 건 생성·Heartbeat·확정, JOB 모듈이 켜졌을 때만) 3 = 25. 배치 거래가 읽고 쓰는 **업무 DB**는 JDBC Adapter별 HikariCP로 따로 세며 이 예산에 넣지 않는다. 가상 스레드는 대기 비용을 줄일 뿐 처리량을 보장하지 않으므로 모든 실행 단위는 위 표의 독립 상한으로 막는다. 노드 수 × 25 ≤ PostgreSQL `max_connections` − 관리 여유. 정확 값은 P05/P07 측정 후 확정.

**금지 패턴:** 요청마다 스레드 풀·client·ObjectMapper 생성 · 무한 큐(`LinkedBlockingQueue()` 기본 생성자) · hot path 설정 SQL · `CompletableFuture` 기본 common pool에서 blocking · `Thread.sleep` 재시도 루프 · 가상 스레드 풀링 · catch 후 무시.

---

## 5. 거래 기록 수집·저널·DB 적재 (무손실, 지연 허용)

![거래 기록 저널과 DB 적재](../images/journal.svg)

### 5.1 원칙 `[결정]`

- **유실 0, 적재 지연 허용(노드 디스크가 살아 있는 한).** DB가 느리거나 멈춰도 거래 기록은 로컬 저널에 내구 보존되고 복구 후 적재된다. 로컬 저널은 노드 디스크 자체의 손실까지 막는 HA가 아니다 — 그 경우 아직 적재하지 않은 구간은 `journal_gap`으로 표시하고 RPO는 '적재 지연 시간'만큼이다. 저널 용량 한도에 닿으면 새 거래는 송신 전에 거절한다(READY → DEGRADED → UNAVAILABLE로 상태 표시).
- 거래 처리 경로에서 **거래당 DB INSERT/commit을 하지 않는다**(Tier A 예외 제외). 기록은 저널 그룹 커밋(fsync)으로 내구화한다.
- **"정책 제외"와 "장애 유실"을 구분한다.** 로그 정책으로 수집하지 않은 것은 `정책 제외`로 집계하고, 수집하기로 한 기록이 사라지는 경로는 설계상 없어야 하며 손상 시 `api_usage_gap`/`journal_gap`에 구간과 사유를 남긴다.

### 5.2 기록 등급

| 등급 | 대상 | 내구화 | DB 반영 |
|---|---|---|---|
| **A 동기 권위** | 비동기 접수(202 전), 멱등 claim, strict 전역 permit, 작업 claim/완료, 보안 상태 변경, 관리 변경 + 감사. **이 경로를 타는 거래는 `transaction_trace` 루트와 송신 intent(`transaction_attempt`)도 같은 transaction에서 commit**(03 FK: `async_job.tx_id`, `idempotency_record`, `concurrency_lease.attempt_id`) | DB 짧은 transaction commit | 즉시 |
| **B 필수 증거** | 수신, **송신 intent(TGT 송신 전)**, 결과, 최종 trace, 인증 이벤트, 차단 이벤트 | 저널 fsync 후 다음 단계 진행(intent는 송신 전, final은 응답 전) | 일괄 적재 |
| **C 선택 상세** | 로그 정책이 허용한 Header/Body(마스킹·암호화 적용 후) | 수집된 경우 B와 같은 저널·같은 내구성 | 일괄 적재 |
| **D 진단** | 시스템·디버그 파일 로그 | best effort | 없음(파일) |

### 5.3 로그 유형별 계약

| 유형 | 등급 | 생성 시점 | 저장 위치 | 정책 제외 가능 |
|---|---|---|---|---|
| 거래 일반(trace) | B | 수신·최종 | 저널 → `transaction_trace` | 불가(필수) |
| 송신 intent·attempt | B | TGT 송신 직전·결과 | 저널 → attempt 테이블 | 불가 |
| Header/Body | C | 수집 정책 충족 시 | 저널 → 상세 테이블 | 가능(`정책 제외` 집계) |
| 인증·차단 이벤트 | B | 판정 시 | 저널 → 인증·차단 이력 | 불가 |
| 관리자 감사 | A | 관리 transaction 내 | DB 직접 | 불가 |
| 시스템·진단 | D | 수시 | `<name>_yyyyMMdd.log` | 해당 없음 |
| 거래 통계 | 파생 | 적재 transaction 내 | `api_usage_hourly` upsert | 정책과 무관(전 거래 집계) |

### 5.4 저널 기술 선정 — 내장 Apache ActiveMQ Artemis (04 U59 2차 검토)

| 후보 | 장점 | 단점·위험 | 판정 |
|---|---|---|---|
| **Apache ActiveMQ Artemis 내장(embedded)** | Apache 재단, 기업 운영 검증(HornetQ 계승, 상용 배포판 존재), Apache-2.0. 내구 저널(fsync·그룹 커밋), 메모리 초과 시 page 파일, 디스크 상한 시 생산자 차단, 미확인 메시지 재전달, 저널 로드·손상 tail 처리 내장. Spring Boot가 embedded 모드를 공식 조립(Boot BOM 버전 관리). 운영 서버 추가 없음 | 의존성 크기(Netty 포함), 내부 스레드·메모리 튜닝 필요, 저널 파일은 Artemis 형식(같은 버전 CLI로 점검) | **채택** |
| Chronicle Queue (오픈 소스판) | 매우 빠른 memory-mapped 추가 기록 | 기본 동작이 OS page cache 의존이며 오픈 소스판의 fsync 보장 범위가 제한적, 복제는 상용판, off-heap·JVM 전역 `--add-opens` 필요(외장 Tomcat 전체 영향), 단일 기업 open-core | 제외 |
| 자체 FileChannel 저널 | 의존성 0, 의미 완전 제어 | 저널 형식·tail 절단·손상 처리·복구 도구를 직접 만들고 장애 시험으로 입증해야 함(가장 어려운 부분) | **P07 fallback**(Artemis가 수용 기준 미달 시에만) |
| SQLite WAL(sqlite-jdbc) | 검증된 내장 DB | JNI 네이티브(가상 스레드 고정·WAR 재배포 클래스로더 위험), 커뮤니티 드라이버 | 제외 |
| 외부 Kafka/RabbitMQ/BookKeeper | 복제 내장 | 운영 필수 서버 추가, 업무 broker와 장애 결합 | 제외 |

**Artemis 구성(내부 고정값 — 운영 콘솔에서 바꾸지 않음):**

| 항목 | 값 | 이유 |
|---|---|---|
| 조립 | Spring Boot Artemis embedded 모드 + `ArtemisConfigurationCustomizer`, **in-VM acceptor만**(네트워크 acceptor 금지) | 공격면 0, 원격 접근 불가 |
| 데이터 위치 | `jag.journal.path` 하위 `journal/`·`paging/`·`bindings/`·`large-messages/` | 노드 전용 디렉터리 |
| 저널 | `journal-type=NIO`(JNI·libaio 미사용), `persistence-enabled=true`, `journal-sync-non-transactional=true`, `journal-sync-transactional=true`, `journal-datasync=true` | 응답 전 fsync 완료 보장, 순수 Java |
| 그룹 커밋 | `journal-buffer-timeout` | P07 실측으로 확정(지연·처리량 균형) |
| 주소 정책 | 큐 `jag.journal`, `address-full-policy=PAGE`, `max-size-bytes` 메모리 상한 | DB 장기 장애 시 backlog를 디스크 page로 내구 보존 |
| 디스크 상한 | `max-disk-usage` = 로그 설정의 위험 임계 + 5%p(최대 98%) | JAG가 위험 임계에서 먼저 신규 거래를 거절하고, Artemis 차단은 최후 방어 |
| 전송 | Jakarta Messaging(JMS 3.1) `PERSISTENT` 동기 send(`blockOnDurableSend=true`) | send 반환 = 디스크 내구화 완료 |
| 메시지 키 | `node_id`, `boot_id`, `record_seq`(boot 내 단조 증가), `record_type`, `tx_id`, `received_at`(거래 수신 시각, 재전달에도 불변) | DB 멱등 키·결번 검사·파티션 키 |
| 재전달 (04 U87 BE-08) | 주소 `jag.journal`: `max-delivery-attempts=-1`(무제한), `redelivery-delay=1000`·`redelivery-delay-multiplier=2`·`max-redelivery-delay=60000`, dead-letter·expiry 주소 미지정. 보류 주소 `jag.journal.hold`(같은 저널, 만료·자동 삭제 없음) | 유한 재전달 한도나 DLQ 자동 폐기가 기록 보존 원칙을 깨지 않게 한다. 영구 실패 메시지만 보류 주소로 옮겨 보존한다(아래 §5.5) |
| payload | 로그 정책대로 마스킹·JCK 암호화 후 기록 | 저널 파일에도 원문 비밀 없음 |

**인프라 전제:** 이중화 저장소(RAID1 또는 복제 볼륨), fsync를 지키는 쓰기 캐시(BBU/PLP). `jag setup check`가 경로 쓰기·fsync·여유 공간을 확인하고 이중화 여부는 운영자 확인 항목으로 표시한다.

### 5.5 적재기(loader)

1. 전용 플랫폼 스레드 1개가 **transacted JMS session**으로 메시지를 최대 건수·바이트·대기 시간까지 모은다.
2. **한 DB transaction**에서 수신 순서대로:
   - `transaction_trace`: `INSERT … ON CONFLICT (tx_id) DO UPDATE` — 수신 레코드가 루트를 만들고, 최종 레코드는 **결과 열이 비어 있을 때만** 채운다(순서·중복과 무관하게 멱등). Tier A 경로에서 동기 생성된 루트도 같은 규칙.
   - `transaction_attempt`·`transaction_step`·`transaction_payload_log`·인증/차단 사건: `INSERT … ON CONFLICT (received_at, node_id, boot_id, record_seq) DO NOTHING`(파티션 테이블, 비파티션은 `(node_id, boot_id, record_seq)`, §5.9). Tier A에서 동기 생성된 attempt는 `attempt_id`로 결과 열만 채움.
   - 같은 거래의 수신 레코드가 자식보다 먼저 기록되므로 FK 순서가 지켜진다.
   - `api_usage_hourly` upsert: 이번 transaction에서 **결과 열이 처음 채워진 trace**만 가산(`RETURNING`으로 판별) → 재전달 중복 0.
3. DB commit 성공 → JMS `session.commit()`(확인). Artemis가 확인된 메시지를 저널에서 정리한다(**DB 저장 확인 후 정리**).
4. **DB commit 결과 불명 또는 JMS 확인 전 종료** → 메시지가 재전달되고 ON CONFLICT·"결과 비어 있을 때만" 규칙으로 중복 0.
5. DB 장애 → `session.rollback()`, backoff 1s→60s, 메시지는 Artemis에 내구 보존(page 포함). 거래는 계속(저장소 위험 임계 전까지). **연결 오류(SQLSTATE 08·57P·53 계열)는 재전달 실패로 세지 않는다:** 적재기는 DB 연결 확인이 성공할 때까지 소비를 멈추고(backoff), 소비 → 롤백을 반복하지 않는다(04 U87 BE-08).
6. **영구 실패 격리:** 같은 묶음이 연결 오류가 아닌 이유로 3회 연속 실패하면 1건씩 나눠 적재한다. 1건으로도 실패하는 메시지(형식·제약 위반 등)는 같은 JMS 트랜잭션에서 보류 주소 `jag.journal.hold`로 옮기고 `JOURNAL_LOAD_HELD` 경보(node·boot·record_seq·SQLSTATE, 원문 없음)를 남긴다. 보류 메시지는 자동 삭제하지 않으며, 원인을 고친 뒤 `jag journal replay-held`(감사)로 원래 주소에 되돌려 같은 멱등 규칙으로 적재한다. 보류 건수는 [인스턴스 관리] 저널 상태와 결번 대조에 보이고, 보류가 남은 boot는 대조에서 gap이 아니라 '보류'로 분류한다.

### 5.6 장애 유형별 내구성 보장 범위

| 장애 | 보장 | 복구 |
|---|---|---|
| 프로세스 강제 종료(kill -9) | **유실 0** — send가 반환된 기록은 fsync 완료 | 재기동 시 Artemis가 저널을 다시 읽어 미확인 메시지를 재전달. 새 boot는 `BOOT` 표시 메시지를 먼저 보내고, 적재기가 이 표시에 도달하면 이전 boot의 **intent만 있고 결과가 없는 거래를 DB에서 `UNKNOWN`으로 확정**(무단 재실행 금지) |
| 서버 재기동·OS 장애·전원 상실 | **유실 0**(fsync를 지키는 저장소 전제) | 위와 같음 |
| DB 장애(분~시간) | **유실 0**, 적재 지연만 | 메모리 상한 초과분은 page 파일로 내구 보존, DB 복구 후 자동 적재. 지연 경보는 로그 설정의 경보 기준 |
| 디스크 부족 | **유실 0** — 기록을 버리지 않고 거절 | 경고 임계: 알림. 위험 임계: 준비 상태 DOWN·신규 거래 503. 진행 중 거래의 send가 막히면 남은 deadline까지 대기 후 실패(송신 전이면 송신 포기) |
| 저널 파일 손상 | 손상 범위만 영향, 범위 명시 | Artemis 로드 실패 시 노드 준비 상태 DOWN·경보. 해당 디렉터리를 격리(이름 변경)하고 새 저널로 기동, 격리본은 같은 버전 Artemis CLI `data exp`로 내보내 `jag journal import`로 적재. 회수 불가분은 `journal_gap(reason=CORRUPTED)` |
| 서버 손실(디스크 보존) | **유실 0** | 저널 볼륨을 다른 호스트에 연결해 `jag journal recover --path <dir>`(적재 전용 모드로 내장 Artemis를 띄워 원 node_id로 비움) |
| 서버와 디스크 동시 손실 | 이중화 저장소면 유실 0, 아니면 **마지막 적재 이후 미적재분 손실 가능**(RPO = 그 시점 backlog) | 설계 범위 밖. `journal_gap(reason=STORAGE_LOST)`과 client·TGT 원장 대조로 범위 확정. Artemis 복제(primary/backup JVM 쌍)는 노드마다 JVM·네트워크가 추가돼 제외하고 저장소 이중화로 보장 |
| 대조(reconcile) | 결번 탐지 | 일 1회, 종료된 boot의 `record_seq` 연속성 검사 → 결번은 재전달 대기 또는 gap으로 분류 |

### 5.7 운영 설정 — 기존 **로그 설정 관리 > DB 공통 정책**에 추가 (신규 메뉴 없음)

| 설정 | 기본(후보) | 범위 | 반영 |
|---|---|---|---|
| DB 적재 주기 | 5초 | 1~60초 | 설정 동기화(재시작 없음) |
| 1회 최대 적재 | 1,000건 | 100~10,000건 | 설정 동기화 |
| 적재 지연 경보 | 60초 | 30~3,600초, 주기×3 이상 | 설정 동기화 |
| 저널 경고 임계 | 70% | 50~80% | 설정 동기화 |
| 저널 위험 임계 | 85% | 60~95%, 경고+5%p 이상 | 보안 즉시 반영(준비 상태, Artemis `max-disk-usage` 동시 갱신) |

경로·fsync·그룹 커밋 값은 운영 콘솔에서 바꿀 수 없다(내구성 계약 보호). 권한: `log-settings:edit`(04 U52). 기본값은 P07 실측 후 확정하며 확정 전 값은 후보다.

### 5.8 관측

인스턴스 상세 **'거래 기록 적재'** 섹션과 메트릭·알림: 미적재 건수(Artemis 큐 메시지 수), 가장 오래된 미적재 경과, 저널 저장소 사용률, 마지막 적재 시각·건수, 상태(정상 / 지연 / 장애). 정상 범위는 경과 ≤ 적재 주기 × 3. 메트릭: `jag.journal.backlog`, `jag.journal.oldest.age`, `jag.journal.usage.ratio`, `jag.journal.load.last`(Micrometer; Artemis 내부 지표는 같은 registry에 연결).

### 5.9 DB 계약 (03 §6.3.2)

| 대상 | 추가·변경 | 이유 |
|---|---|---|
| `journal_gap` (신규) | `node_id`, `boot_id`, `from_seq`, `to_seq`, `reason`(CORRUPTED·STORAGE_LOST), `detected_at`, `resolved_by`; PK(node_id, boot_id, from_seq) | 회수 못 한 구간 명시(장애 유실과 정책 제외 구분) |
| `transaction_trace` | `node_id`, `boot_id`, `result_loaded_at` 열 추가 | 통계 1회 가산 판별, UNKNOWN 확정 대상 탐색 |
| `transaction_attempt`·`transaction_step`·`transaction_payload_log`·`operational_event`(인증·차단 kind) | `node_id`, `boot_id`, `record_seq` 열 + 멱등 키. **시간 파티션 테이블은 파티션 키를 포함해야 부모 UNIQUE를 둘 수 있으므로** 멱등 키 = UQ(`received_at`, node_id, boot_id, record_seq)이고 적재 `ON CONFLICT` 대상도 같다(04 U87 BE-02). `received_at`은 거래 수신 시각으로 저널 메시지에 실려 재전달·자정 넘김에도 바뀌지 않는다. 비파티션 테이블은 UQ(node_id, boot_id, record_seq) | 재전달 멱등(파티션 경계 포함) |
| `api_usage_gap` | `reason` 열 추가, `journal_gap`의 시간 투영 | 통계 화면 누락 표시 |

진행 위치는 Artemis 확인(ack)이 관리하므로 별도 체크포인트 테이블은 두지 않는다. 권한: 런타임 계정은 위 테이블 INSERT/UPDATE만(DELETE 없음), 적재기는 업무 DB 풀과 분리된 전용 풀(노드당 2)을 쓴다.

### 5.10 구현 골격 `[결정]`

| 클래스 (`transaction.journal`) | 책임 | 사용하는 공식 API |
|---|---|---|
| `TransactionJournal` (interface) | `append(JournalRecord)` — 반환 시 내구화 완료. 거래 코드가 쓰는 유일한 거래 | — |
| `JournalRecord` (record) | type·tx_id·boot_id·record_seq·payload, 형식 버전 1 | Jackson 3(또는 고정 binary) |
| `ArtemisJournal implements TransactionJournal` | in-VM `ConnectionFactory`, 스레드별 producer, `PERSISTENT` 동기 send, 남은 deadline을 send timeout으로 | Jakarta Messaging 3.1, Artemis JMS client |
| `JournalServerConfig` | §5.4 고정 구성, in-VM acceptor만, 디스크 상한 동기 갱신 | Spring Boot `ArtemisConfigurationCustomizer`, Artemis `Configuration`·`AddressSettings` |
| `JournalLoader` | transacted session 묶음 수신 → `TransactionTemplate` 한 번에 trace·상세·통계 → `session.commit()` | Jakarta Messaging, Spring JDBC `batchUpdate` |
| `JournalRecovery` | BOOT 표시 처리·이전 boot UNKNOWN 확정·`recover/import` CLI | Spring Boot `ApplicationRunner` |
| `JournalHealth` | backlog·oldest age·사용률 계측, 임계 → `ApplicationAvailability` Readiness | Micrometer, Boot Availability |
| `JournalSettings` | 로그 설정 관리 값(§5.7)을 snapshot에서 반영 | — |

거래 코드는 송신 전 intent와 응답 전 final에서 `journal.append(...)`를 호출하고 반환(=fsync 완료)을 기다린다. 실패·timeout이면 송신 전에는 송신하지 않고, 송신 후에는 TGT 결과를 응답하되 기록은 복구 시 `UNKNOWN`으로 남는다.

**P07 fallback:** Artemis가 §5.11 기준을 원인 개선 후에도 못 넘으면 같은 `TransactionJournal` 인터페이스로 JDK `FileChannel` 저널(64 MiB 세그먼트, `length|CRC32C|type|seq|tx_id|payload`, `force(false)` 그룹 커밋, DB `journal_checkpoint`)을 구현한다. 운영에 두 구현을 함께 탑재하지 않는다.

### 5.11 무손실 검증(P07) `[PoC 필요]`

client 원장(보낸 요청)·TGT 원장(받은 요청)·DB를 대조한다. 주입: send 전후·DB commit 전후·JMS 확인 전후 kill -9, 전원 차단(VM 강제 종료), DB 30분 정지 후 복구, 디스크 가득 참, 저널 파일 손상, 네트워크 단절, Tomcat 재배포(undeploy/redeploy), **자정 직전 DB commit 후 JMS 확인 누락 → 자정 이후 재전달**(원문·통계 1회 반영), **영구 실패 메시지 1건 주입**(보류 이동·나머지 적재 계속·replay 후 1회 반영). DB 30분 정지 규모 = 노드당 2,000 TPS × 거래당 3기록 × 1,800초 = 1,080만 기록(목표 기반 산술값) — 누락·중복, 적재 지연, 디스크 사용량, 정상 유입을 받으면서 따라잡는 속도를 실측한다(04 U87 BE-08).

| 합격 기준 | 값 |
|---|---|
| 누락·중복 | 누락 0, 중복 0, 결과 불명은 모두 명시적 `UNKNOWN` |
| 정책 제외 | 정책 제외 건수 = 정책 기대값 |
| 디스크 부족 | 거절이 유실보다 먼저 발생 |
| 지연 | durable send 추가 p99 ≤ 3 ms(후보), 2,000 TPS × 거래당 3기록 = 6,000 기록/초/노드 지속 |
| 자원 | heap·스레드 상한 내, 재배포 후 스레드·파일 잠금 잔존 0, `jdk.VirtualThreadPinned` 0 |
| 호환 | Java 25·Tomcat 11·Boot 4.1 BOM Artemis 버전 조합 기동 |

---

## 6. PostgreSQL 집중 검토

| 사용처 | 거래 경로 영향 | 결정 |
|---|---|---|
| 설정·권한 조회 | 없음(snapshot) | 유지 |
| 거래 기록 | **제거**(저널 + 적재) | U59 변경 |
| 통계 | 적재 transaction에 흡수 | U59 변경 |
| strict 전역 한도·비동기 접수·멱등 | 해당 기능 사용 거래만 짧은 transaction | 유지(기능 의미상 권위 필요) |
| 설정 동기화 | 힌트 + 주기 대조 | 유지(U57) |
| 비동기 작업 큐 | worker만 | 유지 |

DB 장애 중: 일반 거래 지속(snapshot·저널), strict·비동기 접수 거래는 fail-closed, 관리 변경 불가, 적재 지연. 별도 캐시 서버·MQ를 내부 용도로 추가하지 않는다.

---

## 7. 기능 그룹 계약 카드

각 카드: **선정 기술(BOM 관리 버전) · 기본 기능 활용 · 공식 확장 · 자체 개발과 사유 · 허용/금지 · 검증.** 버전은 P01에서 Boot 4.1 / Spring Cloud 2025.1.x BOM으로 고정하며 BOM 밖 버전 지정은 보안 예외(01 10.4)만 허용한다.

### G1 HTTP 중계·연결 (A05·A06 HTTP)
- **기술:** SCG Server Web MVC, Spring MVC WebMvc.fn, Tomcat 11, HC5 classic + Spring `RestClient`, Resilience4j.
- **기본 기능:** 라우팅 함수, `HandlerFunctions.http()`, 헤더·경로·크기 필터, X-Forwarded/hop-by-hop 처리, Tomcat TLS·mTLS·Connector.
- **공식 확장:** `RouterFunction`(snapshot 조회), `HandlerFilterFunction`(JAG 단계), `BeforeFilterFunctions.uri()`(목적지), `ClientHttpRequestFactory`/송신 handler 결합(P02).
- **자체 개발:** 목적지 선택(RR/weighted/standby, Health 반영 — Spring Cloud LoadBalancer 제외 사유는 §2), 단회 완료·부분 송신 증거, deadline 감시자 — SCG에 해당 기능이 없거나 JAG 동적 설정과 결합해야 하기 때문.
- **유지 요구:** Adapter별 연결 풀·클라이언트 인증서(mTLS 송신)·동적 수신 포트(Tomcat Connector, C260)·대용량 파일 스트리밍(전체 body 메모리 적재 금지)·거래 취소·송신 증적(intent → 송신 시작 → 완료)은 이 구조에서도 그대로 계약이다.
- **금지:** 자체 HTTP 파서·연결 풀·TLS 구현, 정적 YAML route, SCG 비공개 클래스 상속, 요청마다 client 생성.
- **검증:** §3.4.

### G2 인증·인가·OAuth (A04·A10)
- **기술:** Spring Security 7.1(관리 인증·세션·CSRF), Spring Authorization Server(자체 Client Credentials), Resource Server(JWT 검증·JWKS 캐시), OAuth2 Client(외부 토큰).
- **자체 개발:** 권한 키 `메뉴ID:행위` 판정(U52), 보안 세대 epoch·세션 fence, 업무 Client·거래 grant 도메인, 서버 2차 검증 가드(U56) — 제품 고유 권한 모델.
- **금지:** 자체 JWT 서명·검증 구현, 자체 비밀번호 해시, 자체 세션 저장소.

### G3 거래 제어·부하 차단 (A13)
- **역할 분담:**

| 제어 | 기술 | 의미 |
|---|---|---|
| 인스턴스별 호출량 | Bucket4j core(로컬 토큰 버킷, 복수 bandwidth) | 빠른 거절(429). 노드 로컬이라 전역 합계 보장 아님 |
| 인스턴스별 동시 거래 | Resilience4j Bulkhead(semaphore) + 노드 입장 Semaphore | 초과 즉시 503 |
| 장애 대상 자동 차단 | Resilience4j CircuitBreaker(Adapter 키) | Circuit 열림 시 TGT 미호출 |
| 엄격 전역 호출량·이동 구간·일/월 quota·전역 동시 lease | PostgreSQL 짧은 transaction(자체) | 정확 보장(초과 0). 토큰 버킷으로 대체하지 않음 |
| DB 왕복 감소 | 노드 예약 예산(자체, 기본 비활성) | strict rolling·epoch·UNKNOWN·회수 증명(P05) 후에만 활성 |

- **자체 개발:** 다중 범위 원자 admission(거래·Client·SRC·전체 동시 판정), quota·rolling hard cap, concurrency lease 회수 — 검증된 라이브러리 중 PostgreSQL 단일 권위로 다중 범위를 원자 처리하는 것이 없음(Bucket4j JDBC 확장은 버킷 단위 CAS·토큰 버킷 의미라 엄격 이동 구간과 다름).
- **금지:** Bucket4j·Caffeine·로컬 카운터를 전역 권위로 사용, 노드 간 직접 통신으로 한도 공유, 성능을 이유로 엄격 한도를 토큰 버킷으로 완화, Resilience4j RateLimiter 병행 사용.

### G4 동적 설정·동기화 (A03) — 심화
- **기술:** AtomicReference 불변 snapshot, Caffeine(보조 캐시), pgJDBC LISTEN/NOTIFY, Spring JDBC.
- **흐름:** 관리 commit(DB 권위) → NOTIFY 힌트 → 노드 조회(권위) → 컴파일(route index·필터 체인·CEL) → 준비 검증 → 원자 교체 → ACK 기록. 누락은 주기 대조(설정 10초·명령 2초)로 복구. 실패 시 기존 snapshot 유지·실패 ACK.
- **자체 개발:** snapshot 컴파일러·세대 관리·ACK — 제품 설정 모델 고유. 동기화 전송은 DB 기능 재사용.
- **금지:** 관리 노드가 게이트웨이로 직접 push, 부분 교체, 요청 중 컴파일.

### G5 전문 처리·정책 (A12)
- **기술:** Jackson 3 streaming·`JsonPointer`(RFC 6901), JDK StAX(외부 엔티티 비활성), CEL Java, RE2/J(정규식 선형 시간).
- **자체 개발:** VALUE_ITEM 추출·삽입 규칙, 응답 규칙, 고정·가변 길이 전문 codec(MS949 등 원본 인코딩 보존) — 업무 전문 형식은 제품 고유.
- **금지:** 자체 JSON/XML 파서, 임의 스크립트 엔진, 전체 body 일괄 UTF-8 변환.

### G6 메시징 (A05 messaging)
- **기술(U73):** Camel Kafka(`allowManualCommit`·`KafkaManualCommit`, `breakOnFirstError`, `maxPollRecords`, `pausable`, 하부 kafka-clients), Camel Spring RabbitMQ(하부 Spring AMQP 컨테이너, 수동 ack, `prefetchCount`, publisher confirms). 경로는 설정 스냅샷에서 Route Template로 만들고 `RouteController`로 시작·드레인·제거.
- **자체 개발:** 원천 완료 시점 규칙(TGT 확인 후 commit/ack), Adapter별 container 생성·중지를 snapshot에 연결.
- **금지:** 자체 poll 루프·재연결 로직, 자동 커밋(enable.auto.commit=true), 무한 prefetch.
- **검증:** P02 메시징 — 동적 생성/중지, rebalance 중 중복·유실, broker 재기동, TGT 지연 시 pause.

### G6b TCP 업무 중계 (A05 tcp, 04 U66)
- **기술(U73):** Camel Netty(`netty:tcp://`, `sync`, `correlationManager`, `producerPoolMaxTotal`, `sslContextParameters`) + Netty 4.2 표준 디코더(`LengthFieldBasedFrameDecoder`·`DelimiterBasedFrameDecoder`·`FixedLengthFrameDecoder`, `ChannelHandlerFactories`로 연결)·`SslHandler`·`IdleStateHandler`.
- **자체 개발:** 전문 코드로 거래 식별, 연결당 1건/거래 ID 응답 매핑 표, 연결 세대 fence, 결과 불명 판정, snapshot 연동 리스너 생성·중지.
- **금지:** 자체 소켓 루프·자체 TLS, 이벤트 루프 blocking, 최대 길이 검사 전 버퍼 할당, 업무 전문 Health, 결과 불명 자동 재송신.
- **검증:** P02 TCP — 분할·병합·지연·초과 길이, 거래 ID 매핑 오류 유형, 재연결 폭주, HTTP 회귀.

### G6c 파일·DB·스케줄 연계 (A05 jdbc·file, A14 실행 엔진, 04 U69)

- **기본:** Spring JDBC·HikariCP·`CronExpression`·Logback. **전문 라이브러리:** Camel File·Camel FTP(`sftp:`)·JSqlParser·StAEDI·Boot Mail. **자체:** 청크 루프·선점·결과 반영·회차 확보·영업일 정책·거래 ID 생성기.
- **경계:** 실행 상태 권위는 `job_run`·`job_run_record`·`job_run_file` 하나. 정의는 설정 스냅샷. 상세 계약 [핵심 엔진 §8](core-engine-design.md#8-거래-실행-계약--처리-단계파일db스케줄재처리-04-u69u89), 선정 근거 §3.7.

### G7 거래 기록·저널·적재·통계 (A15·A16) — 심화
- **기술:** 내장 Apache ActiveMQ Artemis(Spring Boot embedded, NIO 저널), Jakarta Messaging 3.1, JCK(payload 암호화), Spring JDBC batch, pgJDBC.
- **기본 기능 활용:** 내구 저널·fsync·그룹 커밋·page·디스크 상한 차단·미확인 재전달·기동 시 저널 로드.
- **자체 개발:** 기록 형식·적재 transaction(멱등 upsert·통계 가산)·BOOT 표시와 UNKNOWN 확정·결번 대조·`recover/import` CLI·관측 — 제품 데이터 모델 고유.
- **금지:** 기록 버림(진단 D 제외), 거래 경로 DB INSERT(Tier A 제외), DB commit 전 JMS 확인, Artemis 네트워크 acceptor·외부 접속, `journal-sync-*`=false, 메시지 만료(expiry)·DLQ 자동 폐기.

### G8 비동기 작업·Callback·Polling (A14) — 심화
- **기술:** PostgreSQL `FOR UPDATE SKIP LOCKED` 큐, lease·fence, JDK `ScheduledExecutorService`, Spring `CronExpression`, `RestClient` + HC5 classic(Callback 별도 풀).
- **흐름:** 접수 transaction(Tier A, 202 전 commit) → worker claim(lease) → 실행 → 결과 기록·Callback → 완료. lease 만료는 재claim, 결과 불명은 `UNKNOWN`으로 남기고 자동 재실행하지 않는다.
- **예약 실행:** 시간 창(서비스 통제 점검·차단 예약)은 snapshot 데이터로 판정(발화 없음). 한 번 실행할 예약은 `operation_job.available_at`(재기동 복구·클러스터 단일 실행은 claim·lease로 보장), 반복 규칙은 `CronExpression`으로 다음 작업 등록. 외부 거래를 실행하는 작업은 fence 토큰을 송신 직전 재확인하고 결과 불명은 `UNKNOWN` — 장애 복구 중 중복 송신 0.
- **자체 개발 사유:** Quartz(JDBC JobStore 테이블 11개·별도 스레드 풀·misfire 의미가 기존 큐와 중복, 외부 거래 UNKNOWN·fence 미지원), JobRunr(오픈판 LGPL), db-scheduler(UNKNOWN·Adapter 용량 연계 없음) — 큐 자체는 PostgreSQL 기능 재사용.

### G9 암호·키 (A11)
- **기술:** JCK(AEAD·HMAC·OTP), JDK JCA/JSSE, Bouncy Castle(필요 범위), Spring Security Crypto(Argon2).
- **금지:** 자체 암호 알고리즘, 키 원문 로그·재조회.

### G10 운영·관측·Health·알림 (A18·A19)
- **기술:** Micrometer, Boot `ApplicationAvailability`·`HealthIndicator`, JMX MXBeans, HdrHistogram, `RestClient` + HC5 classic(Health·알림 별도 풀).
- **자체 개발:** 인스턴스 상태 보고·명령 ACK(U57), 사건 전이·억제 규칙.
- **금지:** 관측을 위한 거래 경로 DB 쓰기, 실시간 count DB scan.

### G11 관리 API·UI (A02·A04·admin-ui)
- **기술:** Spring MVC, Jakarta Bean Validation, Jackson, POI SXSSF·Commons CSV, React 19·Ant Design 6·TanStack Query·CodeMirror·ECharts.
- **자체 개발:** 공통 요청 가드(U56), 레코드 명세·권한 카탈로그(admin-ui `record-specs.ts`·`permissions.ts`).
- **금지:** 화면별 CRUD 복제, 화면 코드의 역할 이름 판정, 운영 번들의 Mock·fixture.

### G12 설치·마이그레이션 (A01)
- **기술:** Flyway Community, Spring Boot `ApplicationRunner`(같은 WAR CLI), pgJDBC.
- **금지:** runtime DDL, 자동 clean/repair, 별도 설치 서버.

---

## 8. 개발 통제와 자동 검사

### 8.1 기술·구조 변경 절차 (AGENTS §1 item 7과 동일)

1. 기존 정본에서 해당 기능 그룹 카드(§7)와 승인 기술(§2)을 확인한다.
2. 선정 기술의 기본 기능 → 공식 확장 순서로 해결책을 찾는다.
3. 그래도 필요하면 변경 제안서를 쓴다: 목적, 후보 비교(§1.2 기준), 라이선스·SCA, 영향 모듈, 대안, 되돌리기.
4. 사용자 승인을 받는다(04 U 행 기록).
5. 정본(이 문서·01 기술표·03·configuration)을 **먼저** 고친다.
6. Gradle version catalog·dependency lock·verification 메타데이터를 갱신한다.
7. ArchUnit·계약 시험을 갱신하고 구현한다.
8. SBOM·SCA·라이선스 검사와 회귀 시험 결과를 인계 문서에 남긴다.

### 8.2 자동 검사 (CI 필수)

| 검사 | 도구 | 규칙 |
|---|---|---|
| 의존성 허용 목록 | Gradle version catalog + dependency locking + `verification-metadata.xml` | 목록 밖 좌표·버전 → 빌드 실패 |
| 구조 | ArchUnit | 도메인이 Servlet/SCG/HC5/JDBC 타입 의존 금지; `..adapter..`만 HC5; `java.net.http.HttpClient`·`new Thread`·`Executors.newCachedThreadPool`·무한 `LinkedBlockingQueue` 금지; SCG `..internal..`/비공개 패키지 참조 금지; 같은 목적 공통 컴포넌트(예: 두 번째 RateLimiter·JSON 파서) 금지 |
| 계약 | JUnit 계약 시험 | 관리 API 스키마(T15)와 DTO·권한 카탈로그 일치, 저널 레코드 형식 호환 |
| 설계 | `docs/tools/verify-design-contract.py` 외 2종 | 정본 간 불일치 |
| 공급망 | CycloneDX SBOM, OWASP Dependency-Check 또는 OSV-Scanner, 라이선스 허용 목록 | 고위험 CVE·금지 라이선스 → 실패 |
| UI | `npm run build` + 누출 검사 | 운영 번들 Mock·fixture 0 |

### 8.3 지속적 기술 관리

- 모든 버전은 Boot/Spring Cloud BOM과 version catalog 한 곳에서 관리한다. 최신이라는 이유로 올리지 않고 **BOM 조합으로 검증된 GA**만 쓴다.
- 분기 1회: SBOM 갱신, SCA, 지원 종료(EOL) 확인. 보안 패치는 회귀 시험 후 적용하고 04에 기록한다.
- 유지보수 중단·EOL 발표 시: 영향 분석 → 대체 후보 비교(§1.2) → 승인 → 정본 선반영.

---

## 9. PoC·수용 기준 요약

| PoC | 목적 | 핵심 합격선 | 상태 |
|---|---|---|---|
| P01 | 빌드·BOM·WAR·공급망 | Boot 4.1 + Spring Cloud 2025.1.2 이상(2025.1.0~1.1은 Boot 4.1 미지원) + Camel LTS + Tomcat 11 외부 WAR 기동, SBOM/SCA/라이선스 통과 | 미검증 |
| P02 HTTP | SCG MVC + 가상 스레드 | §3.4 | 미검증 |
| P02 메시징 | Camel Kafka·Camel Spring RabbitMQ 경로 | G6 검증 항목 | 미검증 |
| P05 | 전역 한도·DB 예산·Bucket4j | 1/2/3/N 노드 경합 초과 0, 연결 예산 내, Bucket4j 로컬 한도 정확도·핫패스 비용 | 미검증 |
| P07 | 내장 Artemis 저널 무손실 | §5.11 | 미검증 |
| P03 | snapshot 동기화 | 혼합 세대 0, 누락 신호 복구 | 미검증 |
| P12 | 처리 단계 거래 실행 | §3.7 | 미검증 |
| P13 | Camel 선택 결합(U73) | §2.5: TCP 원시 Netty 대비 p99 +10%·처리량 −5% 이내, 응답 매핑 오류 0, 수동 커밋·ack 선행 0, 경로 교체 자원 반환, SFTP 1GB heap 고정, HTTP 회귀 0 | 미검증 |

---

## 10. 검토 의견 반영 결과 (2026-12-19 사용자 검토)

| 검토 항목 | 판정 | 반영 |
|---|---|---|
| SCG Server Web MVC 우선 검토, Non-blocking 비필수 | **채택** | §2·§3. 이전 "자체 엔진 유지" 판단 철회 — 정적 route 우려는 사용자 `RouterFunction`으로 해소, CB/Retry 필터 중복은 해당 필터만 미사용으로 해소 |
| 가상 스레드 검토 | **채택(P02 수용)** | §3.3·§3.4 |
| 자체 엔진은 근거가 있을 때만 | **채택** | §3.4 반증 조건, 교체 범위를 송신 handler로 한정 |
| 전 기능 그룹 OSS 우선 재검토 | **채택** | §7 G1~G12, 메시징·검증·상태 노출 보완 |
| 거래당 DB commit 최소화·무손실 | **채택** | §5 |
| 기록 등급·유형별 계약·정책 제외 구분 | **채택** | §5.2·§5.3 |
| 디스크 가득 참 처리 | **보완** | 버림 대신 신규 거래 거절(유실 금지 원칙) |
| 저널 OSS 활용 | **채택(2차 검토로 변경)** | 내장 Apache ActiveMQ Artemis(§5.4). 자체 FileChannel 저널은 P07 fallback |
| PostgreSQL 집중 | **보완** | §6 — 거래 기록·통계를 거래 경로에서 제거 |
| 임의 구현 방지·자동 검사 | **채택** | §8, AGENTS §1 item 7 |
| 문서 권위·추적성 | **채택** | §0 |
| 지속적 기술 관리 | **채택** | §8.3 |
| 성능·호환 완료 판단 | **유보** | 모든 수치는 후보, §9 PoC 전 미검증 |

**자기 검토:** ① 사용자 결정 축소 없음 — U29 역할 분리, U55 통계 기간·차원, U56 24시간 한도, U57 DB 중개 동기화 유지. ② 이 문서가 바꾼 이전 문장: 01 T02/T32·P02, core-engine-design A05·§7.4 업무 I/O·기록 행, adapter-capacity MF-06, REQUIREMENTS P02 행 — 같은 변경에서 갱신. ③ 남은 위험: SCG 송신 client 교체 지점과 body streaming이 문서로 확인되지 않음 → P02 첫 주차 확인 항목, 실패 시 §3.4 반증 경로.

### 10.1 2차 검토(대안 기술 비교표) 판정

| 검토 영역 | 현재(U59 1차) | 제안 | 최종 판정 | 근거 요약 |
|---|---|---|---|---|
| Gateway 중계 엔진 | SCG Server Web MVC | SCG Server Web MVC | **채택(이미 반영)** | §3 |
| HTTP 연결 관리 | HC5 classic | HC5 Classic + Spring RestClient | **채택** | SCG 송신·Health·Callback·OAuth·알림을 RestClient 한 방식으로 통일, Adapter별 HC5 풀 유지 |
| 동적 라우팅 | SCG RouterFunction | SCG Predicate·Filter·RouterFunction | **채택(이미 반영)** | 사용자 `RouterFunction`이 snapshot 조회, 표준 필터 함수 재사용 |
| 부하 분산 | JAG TargetSelector | Spring Cloud LoadBalancer | **제외(현행 유지)** | Reactor `Mono` 거래, 목록 캐시 TTL과 즉시 반영 충돌, standby 미지원, 절감 미미 |
| 업무 예약 실행 | ScheduledExecutorService | Quartz | **제외(현행 단순화)** | 시간 창 = snapshot 판정, 예약 1회 = DB 큐 `available_at`, 반복 = `CronExpression` — Quartz 기능이 기존 큐와 중복 |
| 거래량·동시 거래 제어 | Resilience4j + PostgreSQL | Bucket4j + Resilience4j + PostgreSQL | **채택(역할 분담)** | 로컬 호출량 Bucket4j, 동시 거래·차단 Resilience4j, 엄격 전역·quota PostgreSQL(의미 완화 없음) |
| Kafka 연계 | Spring for Apache Kafka | Spring for Apache Kafka | **U73에서 Camel Kafka로 변경** | §2.5·G6 |
| RabbitMQ 연계 | Spring AMQP | Spring AMQP | **유지(U73: Camel Spring RabbitMQ 하부)** | §2.5·G6 |
| 개발 통제 | ArchUnit + Gradle locking | ArchUnit + Gradle locking | **채택(이미 반영)** | §8 |
| 로그 적재 전 저장 | 자체 FileChannel 저널 | Chronicle Queue / Artemis / 자체 | **Artemis 내장 채택**, 자체 저널은 P07 fallback, Chronicle 제외 | §5.4 — 가장 어려운 crash 일관성을 검증된 구현으로 대체 |
| DB 적재 | Spring JDBC batch | 유지 | **유지** | §5.5 |
| 장애 복구·정리 | 체크포인트 후 세그먼트 삭제 | DB 저장 확인 후 정리 | **채택** | DB commit 후 JMS 확인 → Artemis 정리 (§5.5) |

**변경 영향:** 01 §2.1.2 표, 03 §6.3.2(`journal_checkpoint` 제거, 키 `(node_id, boot_id, record_seq)`), configuration 저널 절, AGENTS 버전 줄(변경 없음), REQUIREMENTS I0·I2·P07 문구. UI 변경 없음(로그 설정 관리 적재 설정·인스턴스 '거래 기록 적재' 섹션은 저장 기술과 무관).

# JAG 런타임 아키텍처 (04 U59)

실행 구조, 기술 선정, 라이브러리와 자체 개발의 경계, 저널, 스레드·풀, 개발 통제를 정하는 **권위 문서**다. 무엇을 만드는가는 01~03이, 엔진의 구조와 순서는 [핵심 엔진](core-engine-design.md)이 정하고 여기서는 **무엇으로 어떻게 만드는가**를 정한다. 01 기술표(T01~T34)와 다르면 이 문서가 우선하며 같은 변경에서 01도 맞춘다.

확인 수준은 셋이다: `[공식 확인]` 공식 문서·소스로 확인한 사실, `[PoC 필요]` 실제로 돌려 봐야 아는 것(아직 미검증), `[결정]` 사용자 결정 또는 설계 결정. **이 문서의 성능·호환·안정성 문장은 시험을 마쳤다는 뜻이 아니다.**

## 0. 문서 지도

| 질문 | 권위 문서 |
|---|---|
| 무엇을 만드는가(기능·요구 ID) | JAG-01 기능 명세 |
| 화면과 운영자 행동 | JAG-02 관리 UI 매뉴얼 + `admin-ui/` |
| 저장 구조 | JAG-03 DB 설계 + [DB–UI 대응](db-ui-mapping.md) |
| 사용자 결정 | JAG-04 §16.8 U 결정(최신 행 우선), §15 검수 원장 |
| 개발 순서와 수용 조건 | REQUIREMENTS §0.1·§3 |
| 개발 규율 | ROOT `AGENTS.md` |
| 엔진 구조·순서·상태·오류 | [핵심 엔진](core-engine-design.md) |
| 기술·라이브러리·저널·스레드 | **이 문서** |
| 폴더·패키지·파일 | [프로젝트 구조](project-structure.md) |
| 코딩·API·오류·DB·로그·시험 표준, 동기화 | [개발 표준](development-standards.md) |
| 용량·자원 상한 | [용량 계약](adapter-capacity-contract.md) |
| 기동 설정 키 | [설정 참조](../config/configuration.md) |

**착수할 때 읽는 순서:** AGENTS → REQUIREMENTS §0·현재 묶음 → 04 최신 U 행 → 핵심 엔진 §0·§1 → 이 문서 §2·§7의 해당 카드 → 핵심 엔진 §7의 해당 모듈 → 01·03의 해당 절.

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

**채택 금지:** 실험·인큐베이팅 단계, 유지보수 중단, 개인 단독 유지 수준, 프레임워크 비공개 API 의존, 프레임워크 소스 포크·수정.

## 2. 기술 결정 (04 U59)

라이브러리와 좌표는 §2.1 표가 전부다. 아래는 대안을 따져 보고 정한 구조 결정이다.

| 영역 | 결정 | 이유와 범위 | 확인 |
|---|---|---|---|
| HTTP 중계 | **Spring Cloud Gateway Server Web MVC** | 라우팅 함수·필터·Header 처리를 그대로 쓰고 업무 판단은 공통 실행기가 한다(§3). 엔진 전체를 자체 개발하지 않는다. 송신 핸들러만 §3.4의 반증 조건에서 바꿀 수 있다 | 공식 확인, P02 |
| 실행 모델 | **Java 25 가상 스레드 + 블로킹 I/O** | 기다리는 동안 OS 스레드를 잡지 않아 Non-blocking과 같은 자원 효과를 얻고 코드는 단순하다. WebFlux와 Servlet Async + HC5 Async는 쓰지 않으며, P02를 끝내 통과하지 못할 때만 사용자 확인 뒤 다시 본다 | P02 |
| 송신 HTTP | **HttpClient 5 classic + Spring `RestClient`** | 업무·Health·Callback·OAuth·알림이 같은 방식을 쓰고 풀만 용도별로 나눈다 | P02 |
| 대상 서버 선택 | **자체 `TargetSelector`** | Spring Cloud LoadBalancer는 선택 API가 Reactor `Mono` 기반이고, 목록 캐시가 스냅샷 즉시 반영과 충돌하며, 대기 서버·우선순위를 지원하지 않는다. 줄어드는 코드는 분배 계산 수십 줄이다 | 결정 |
| 장애 격리·재시도 | **Resilience4j**(CircuitBreaker·Bulkhead·Retry) | 통신 설정·대상 서버마다 따로 둔다. 재시도는 '보내지 않았다'는 증거와 남은 시간이 있을 때만 하며 조건은 실행기가 준다 | P02·P05 |
| 인스턴스 호출량 | **Bucket4j**(로컬 토큰 버킷) | 초당·분당 한도를 함께 건다. 인스턴스 안에서 빨리 거절하는 용도다 | P05 |
| 전역 한도·일/월 Quota | **PostgreSQL 짧은 트랜잭션(자체)** | 엄격한 이동 구간은 순간 몰림을 허용하는 토큰 버킷과 의미가 다르다. 노드별 사전 배분은 안전 증명(P05) 전에는 끈다 | P05 |
| 거래 기록 | **내장 Artemis 저널 + JDBC 일괄 적재** | 거래마다 DB에 쓰지 않는다. 유실 0, 적재 지연 허용(§5) | P07 |
| 거래 통계 | **적재기가 같은 DB 트랜잭션에서 집계** | 별도 기록기가 없고 다시 적재해도 두 번 세지 않는다 | P07 |
| HTTP가 아닌 송수신 | **Apache Camel 공식 Component** | TCP·Kafka·RabbitMQ·SFTP·로컬. 연결과 송수신만 맡고 업무 상태는 JAG가 갖는다(§2.5) | P13 |
| 예약과 반복 | **스냅샷의 시간 창 + DB 작업 큐 + `CronExpression`** | 점검·차단 시간 창은 거래마다 현재 시각과 비교해 발화 자체가 없다. 한 번 실행할 작업은 `operation_job.available_at`, 업무 스케줄은 회차 확보로 처리한다. Quartz를 쓰면 상태가 두 곳이 된다(§2.3) | 결정 |
| 구조 강제 | **ArchUnit** | 의존 방향·금지 API·중복 구현을 CI에서 막는다(§8) | 결정 |

**쓰지 않기로 한 것:** Quartz·ShedLock·Spring Batch·Spring Integration(§2.3), Spring Cloud LoadBalancer, Resilience4j RateLimiter(Bucket4j와 같은 목적), picocli(Boot 인자로 충분), springdoc(계약 시험으로 충분), pg_partman(DB 확장 설치 부담), Chronicle Queue(§5.4), 상태를 가진 SCG 필터(CircuitBreaker·Retry·RateLimiter·LoadBalancer).

### 2.1 기술 단일 책임 표 — 좌표·확장 지점·자체 개발 경계 (04 U71)

기능 하나에 기술 하나다. 아래 표에 없는 라이브러리는 쓰지 않으며, 같은 목적의 두 번째 라이브러리를 들이지 않는다(§2.2). **버전 열**의 'Boot BOM'은 Spring Boot 4.1 의존성 관리, 'SC BOM'은 Spring Cloud 2025.1.x BOM이 정한 버전이다. BOM 밖 라이브러리는 표의 계열 안에서 I0에 `gradle/libs.versions.toml`·`gradle.lockfile`·`gradle/verification-metadata.xml`로 정확한 버전과 해시를 고정한다. 그 뒤 버전을 바꾸는 일은 §8.1 절차를 따른다.

| 기능 | 모듈(단계) | 좌표 | 버전 | 쓰는 API·확장 지점 | 자체 개발(왜 라이브러리로 안 되는가) | 검토 후 제외 |
|---|---|---|---|---|---|---|
| 웹·관리 API | 공통(0) | `org.springframework.boot:spring-boot-starter-web`·`-validation` | Boot BOM | `@RestController`, Bean Validation, `HandlerInterceptor` | 공통 요청 가드(U56, 권한 키·부하 상한) | Jersey(같은 목적) |
| 관리 인증·세션 | 공통(0) | `org.springframework.boot:spring-boot-starter-security` | Boot BOM | `SecurityFilterChain`, CSRF, 세션 고정 방지 | 권한 키 판정·보안 세대 fence | 자체 세션 저장소 |
| DB 접근·풀 | 공통(0) | `spring-boot-starter-jdbc`, `com.zaxxer:HikariCP`, `org.postgresql:postgresql` | Boot BOM | `NamedParameterJdbcTemplate`, `TransactionTemplate`, `batchUpdate` | 없음 | JPA·jOOQ·MyBatis(§3.7) |
| DB migration | 공통(0) | `org.flywaydb:flyway-core`, `flyway-database-postgresql` | Boot BOM | 단계별 versioned migration(§2.4) | 없음 | Liquibase(같은 목적) |
| 설정 스냅샷 보조 캐시 | 공통(0) | `com.github.ben-manes.caffeine:caffeine` | Boot BOM | 크기 상한 캐시 | 불변 스냅샷·세대 교체(G4) | 분산 캐시(운영 서버 추가) |
| JSON·XML 전문 | 공통(0) | `tools.jackson.core:jackson-databind`(Jackson 3), JDK StAX | Boot BOM | streaming, `JsonPointer`, 외부 엔티티 비활성 | 값 추출·삽입 규칙(G5) | Gson(같은 목적) |
| 조건식·정규식 | 공통(1) | `dev.cel:cel`, `com.google.re2j:re2j` | 0.16.0 / 1.9 고정 | 컴파일 캐시, 비용 상한, 선형 시간 정규식 | 명령코드별 검증 맵(U67) | 스크립트 엔진·`java.util.regex` 사용자 입력 |
| 거래 ID·문맥 | 공통(0) | JDK `AtomicLong`, `io.micrometer:context-propagation`, `org.slf4j:slf4j-api` MDC | JDK / Boot BOM | `TaskDecorator`, `ContextSnapshot` | 생성기 수십 줄(형식 고정, U70) | UUIDv7·Snowflake 라이브러리 |
| 파일 로그 | 공통(0) | `ch.qos.logback:logback-classic` | 1.6.10 (core 동일) | `SiftingAppender`, `AsyncAppender(neverBlock)`, `SizeAndTimeBasedRollingPolicy`, `LoggingSystem.setLogLevel` | 수준 자동 복귀 타이머·민감 값 마스킹 인코더 | Log4j2(백엔드 이중화) |
| 지표 | 공통(0) | `io.micrometer:micrometer-core`, `org.hdrhistogram:HdrHistogram` | Boot BOM | `MeterRegistry`, 백분위 | 상태 보고·명령 ACK(U57) | 자체 지표 저장 |
| 관리자 암호 | 공통(0) | Spring Security Crypto·`org.bouncycastle:bcprov-jdk18on` | Boot BOM·1.86 | `Argon2PasswordEncoder` | 암호 변경 정책과 세션 폐기 | 자체 해시·임의 하향 |
| 보호 저장·MFA | 공통(0) | [UtiliLabs java-crypto-kit 공식 기본 JAR](https://github.com/UtiliLabs/java-crypto-kit/releases/tag/v0.2.1) | 0.2.1 | `keymaterial`을 통한 AEAD·HMAC·OTP | 사용 목적·키 참조·필드별 문맥 | 로컬 재빌드 JAR·별도 암호 구현 |
| 키·암호 | 공통(1) | JDK JCA/JSSE, `org.bouncycastle:bcpkix-jdk18on`(PEM·CSR 범위만), `spring-security-crypto`(Argon2) | 1.x 계열 고정 / Boot BOM | `KeyStore`, `SSLContext`, `Argon2PasswordEncoder` | 없음 | 자체 암호 알고리즘 |
| HTTP 수신·라우팅 | GATEWAY(1) | `org.springframework.cloud:spring-cloud-starter-gateway-server-webmvc` | SC BOM | `RouterFunction`, `HandlerFilterFunction`, `ProxyExchange`, `BeforeFilterFunctions` | 공통 실행기 연결·대상 선택·제한 시각(§3.2·§3.5) | SCG WebFlux, 자체 Gateway 엔진 |
| HTTP 송신(업무·Health·Callback·OAuth·알림 공통) | GATEWAY(1) | `org.apache.httpcomponents.client5:httpclient5` + Spring `RestClient` | Boot BOM | `PoolingHttpClientConnectionManager`, `HttpComponentsClientHttpRequestFactory` | 용도별 풀 분리·송신 증거 | OkHttp·JDK `HttpClient`·HC5 Async(같은 목적) |
| 장애 격리 | GATEWAY(1) | `io.github.resilience4j:resilience4j-circuitbreaker`·`-bulkhead`·`-retry` | 2.x 계열 고정 | `CircuitBreakerRegistry`, `SemaphoreBulkhead`, `Retry` predicate | 통신 설정·대상 서버 키 연결 | SCG CircuitBreaker 필터·Resilience4j RateLimiter |
| 노드 호출량 | GATEWAY(1) | `com.bucket4j:bucket4j_jdk17-core` | 8.x 계열 고정 | 로컬 `Bucket`, 복수 bandwidth | 전역 엄격 한도(PostgreSQL, G3) | Guava RateLimiter(같은 목적) |
| OAuth·JWT | GATEWAY(1) | `spring-boot-starter-security-oauth2-authorization-server`·`spring-boot-starter-security-oauth2-resource-server`·`spring-boot-starter-security-oauth2-client` | Boot BOM | `RegisteredClientRepository`, `JwtDecoder`, `OAuth2AuthorizedClientManager` | 업무 Client·grant 도메인 | 자체 JWT 서명·검증 |
| 거래 기록 저널 | GATEWAY(1) | `spring-boot-starter-artemis`, `org.apache.activemq:artemis-jakarta-server` | Boot BOM | in-VM embedded, NIO 저널 fsync(§5.4). 브로커 외부 TLS용 pem-keystore 제외 | 기록 형식·적재 transaction | Chronicle Queue·외부 broker |
| 엑셀·CSV | GATEWAY(1) | `org.apache.poi:poi-ooxml`(SXSSF), `org.apache.commons:commons-csv` | 6.0.1 / 1.14.1 | 스트리밍 쓰기·읽기 상한 | 공통 엑셀 엔진(명세 등록형) | EasyExcel 등(같은 목적) |
| TCP 중계·Polling·Health | TCP(2) | `org.apache.camel.springboot:camel-netty-starter`(하부 `io.netty` 4.2) | Camel SB BOM | `netty:tcp://`, `sync`, `correlationManager`, `ChannelHandlerFactories`, `sslContextParameters`, `producerPoolMaxTotal` | 전문 코드 식별·응답 매핑 규칙·연결 세대 fence(§3.6) | 원시 Netty 직접 구성(P13 반증 시만), Spring Integration IP |
| Kafka | KAFKA(2) | `org.apache.camel.springboot:camel-kafka-starter` | Camel SB BOM | `allowManualCommit`·`KafkaManualCommit`, `breakOnFirstError`, `maxPollRecords`, `pausable` | 원천 완료 시점 규칙 | spring-kafka(같은 목적), 원시 poll 루프 |
| RabbitMQ | RABBITMQ(2) | `org.apache.camel.springboot:camel-spring-rabbitmq-starter`(하부 Spring AMQP) | Camel SB BOM | `acknowledgeMode`, `prefetchCount`, publisher confirms | 원천 완료 시점 규칙 | 원시 channel 루프, camel-rabbitmq(구 Component) |
| 스케줄 계산 | JOB(3) | Spring `CronExpression`, `ThreadPoolTaskScheduler` | Boot BOM | `next(ZonedDateTime)` | 회차 확보 `schedule_fire`·근무일 정책·누락 처리·다중 인스턴스 실행 소유권(`job_run` 임대·세대 번호, U74) | Quartz·db-scheduler·ShedLock(§2.3), camel-quartz·`timer:`·`scheduler:`(§2.5) |
| 실행 소유권·멱등 | JOB(3) | PostgreSQL(`ON CONFLICT`, `FOR UPDATE SKIP LOCKED`) | — | 고유 키·임대 epoch | 청크 루프·레코드 결과 반영(§3.7) | Spring Batch(§2.3), 분산 락 서버 |
| 근무일 | JOB(3) | JDK `java.time` | JDK | `LocalDate`, `DayOfWeek` | 공휴일 날짜 표·대체공휴일 규칙(제품 포함, 외부 접속 없음) | ICU4J(§3.7) |
| 알림 Email | 공통(0 계정 전달, 1 알림) | `spring-boot-starter-mail`(Jakarta Mail·Eclipse Angus) | Boot BOM | `JavaMailSender` | 발송 실행기 상한·실패 버림 | Commons Email(같은 목적) |
| 알림 Slack·Mattermost·Webhook | 공통(1) | 위 HTTP 송신 공통 | — | `RestClient`, JDK `Mac`(HmacSHA256) | 채널별 본문 형식 | 채널 SDK |
| SFTP | FILE(4) | `org.apache.camel.springboot:camel-ftp-starter` — **`sftp:` 끝점만** | Camel SB BOM | `knownHosts`·`strictHostKeyChecking`, `streamDownload`, `tempFileName`, `doneFileName`, `readLock`, `move`·`preMove`·`moveFailed`, `idempotentRepository` | 경로 생성기·`IdempotentRepository` 구현(`job_run_file`) | MINA SSHD 직접 사용(SSH 라이브러리 이중화), FTP·FTPS(U72) |
| 로컬 디렉터리 | FILE(4) | `camel-file`(Camel core) | Camel SB BOM | `file:` 끝점, 위와 같은 옵션 | 기준 디렉터리 밖 접근 거절 | `WatchService`, 자체 스캔 |
| SQL 문장 검사 | JDBC(5) | `com.github.jsqlparser:jsqlparser` | 5.x 계열 고정 | `CCJSqlParserUtil.parseStatements` | 문장 종류·바인드 규칙(`job-sql`) | 정규식 검사 |
| 업무 DB Driver | JDBC(5) | `org.postgresql:postgresql` 포함, 그 밖은 설치자 배치 | Boot BOM / 고객 | 격리 `URLClassLoader` + SHA-256 허용 목록 | Driver 적재 관리 | 브라우저 업로드 |
| EDI 형식 | EDI(6) | `io.xlate:staedi` | 1.x 계열 고정 | `EDIStreamReader`, `EDIStreamWriter` | 세그먼트/요소 위치 추출 규칙 | Smooks, 자체 파서 |
| 관리 UI | 공통(0) | npm `react`·`react-dom` 19, `antd` 6, `typescript` 5.9, `vite` 7 (`admin-ui/package-lock.json`) | lockfile | 공통 디자인 시스템(`theme.css`), `UiPort` | 레코드 명세·권한 카탈로그 | 화면별 UI 라이브러리 추가, 달력 프레임워크(월 달력은 공통 `MonthGrid`) |
| Camel 공통 | TCP·KAFKA·RABBITMQ·FILE(2~4) | `org.apache.camel.springboot:camel-spring-boot-starter`, `camel-micrometer-starter` | Camel SB BOM(Boot 4.1 지원 LTS 계열) | Route Template, `RouteController`, `ProducerTemplate`·`ConsumerTemplate`, MDC 전파 | 설정 스냅샷 → 경로 생성기, 경로 교체·드레인 | Spring Integration, C안(HTTP까지 Camel) |
| 구조·공급망 검사 | 공통(0) | `com.tngtech.archunit:archunit-junit5`(test), `org.cyclonedx.bom`(Gradle plugin) | 1.x 계열 / 고정 | 의존 방향·금지 API·모듈 경계 규칙 | 규칙 작성 | — |
| 통합 시험 | 공통(0) | `org.apache.camel:camel-test-spring-junit5`(단계 2부터), `org.testcontainers:postgresql`·`-kafka`·`-rabbitmq`·`-toxiproxy`, `org.wiremock:wiremock`, Playwright, JMeter | 승인 도구(01 T17·T26) | 실 DB·브로커·장애 주입 | 시나리오 | 내장 대역 DB(H2 등) |

**설치 범위:** `jag.modules.enabled`에 없는 모듈의 Bean·스레드·풀·Listener·Consumer·스케줄 tick은 만들지 않는다(Boot `@ConditionalOnExpression`의 모듈 조건 하나로 묶는다). 라이브러리 jar는 단일 WAR에 함께 들어가지만, 클래스는 적재되지 않고 외부 접속도 하지 않는다. 그래서 API Gateway 단독 설치는 Kafka·RabbitMQ·SFTP 서버·업무 DB가 없어도 기동된다. 모듈 목록은 관리 UI 세션(`Session.modules`)에도 그대로 내려가며 화면은 같은 표(`admin-ui/src/shared/config/feature-modules.ts`)로 메뉴·선택지를 숨긴다. 꺼진 모듈의 관리 API·엑셀·이관 요청은 서버가 `MODULE_DISABLED`로 거절한다.

**JCK 공급 경로** — 개발 PC와 CI는 [공식 기본 JAR](https://github.com/UtiliLabs/java-crypto-kit/releases/tag/v0.2.1)만 사용한다. `settings.gradle`에서 해당 모듈의 저장소를 배포처로 제한하고 Gradle 검증 메타데이터로 해시를 고정한다. 운영에는 WAR 안의 JAR를 사용한다. Maven POM이 없는 파일이므로 [태그의 라이선스](https://github.com/UtiliLabs/java-crypto-kit/blob/v0.2.1/LICENSE)와 릴리스 해시를 함께 대조한다. [Bouncy Castle 라이선스](https://www.bouncycastle.org/licence.html)는 원본 제공 JAR의 고지문을 보존한다. 공급처나 버전이 달라지면 해당 버전의 라이선스와 해시를 다시 결정한다.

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
| 로깅 | SLF4J + Logback. POI의 로그 전달용 `log4j-api`와 `log4j-to-slf4j`만 동일 버전으로 허용 | Log4j Core·1.x, 다른 로그 구현체, 업무 코드의 Log4j·JUL 직접 사용 |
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
| **Quartz(JDBC JobStore 클러스터 포함)** | cron·misfire·클러스터 회차 단일 발화 | JDBC JobStore 11개 표가 스케줄 정의(설정 스냅샷)와 이중 권위, Calendar API가 한국 근무일 정책(이전·다음 근무일, 등록 연도만)을 표현하지 못함. 클러스터 장애 복구(`requestsRecovery`)는 실행 중이던 작업을 **처음부터 다시 실행**하고 세대 번호가 없어 복구된 이전 노드의 늦은 결과를 막지 못한다(04 U74 §3 위반). 노드 시계로 checkin을 판정한다 | **제외** |
| **ShedLock** | 다중 노드 단일 실행 잠금 | 회차 기록이 없어 누락·중복 판단과 '지금 실행' 이력을 못 남김. `lockAtMostFor`가 지나면 멈춘 노드가 살아나도 계속 처리하며 세대 번호가 없다. `job_run` 실행 키·슬롯 고유 제약이 잠금과 기록을 한 번에 한다 | **제외(필요 없음)** |
| **Camel 클러스터 Route 정책(`camel-master`·`ClusteredRoutePolicy`)** | 클러스터에서 Route 하나만 활성 | 클러스터 서비스가 ZooKeeper·Consul·Kubernetes·JGroups 등 추가 인프라를 요구하고 PostgreSQL 구현이 없다. 리더 한 대가 모든 Route를 맡아 업무 분산이 안 되고, 인계 시 실행 건 체크포인트·세대 번호를 모른다 | **제외(04 U74)** — Camel Consumer는 `autoStartup=false`, Polling은 소유권을 얻은 실행 안에서만 |
| **`camel-quartz`·`timer:`·`scheduler:` Component** | Route 안의 주기 실행 | 노드마다 독립 발화해 다중 인스턴스에서 같은 업무가 동시에 돈다. JAG 스케줄러와 두 번째 발화 권위가 된다 | **제외(04 U73·U74)** |
| **Spring `@Scheduled`·`ThreadPoolTaskScheduler`** | 노드 안 타이머 | 클러스터 개념 없음 | **채택(타이머만)** — 회차 시각 계산과 깨우기만 하고, 실행 여부는 `job_run` 원자 생성이 정한다 |
| **Redis·etcd·ZooKeeper 분산 잠금** | 빠른 분산 잠금 | 운영 필수 서버 추가. 공용 PostgreSQL이 이미 권위이고 실행 건 생성·Heartbeat는 노드당 10초 1회 수준이라 DB 부하가 문제되지 않는다. Redis 잠금은 세대 번호가 없어 정지된 노드의 늦은 쓰기를 막지 못한다 | **제외(04 U74)** — 필요성이 측정으로 입증되면 04에 새 결정으로만 추가 |

스케줄러(언제 실행할지)와 실행 엔진(실행 상태 권위)은 분리한다. 모든 노드에서 스케줄러가 돌고, 같은 회차·같은 업무의 단일 실행은 `job_run`의 실행 키·슬롯 고유 제약과 임대·세대 번호가 보장한다([핵심 엔진 §8.2.1](core-engine-design.md#821-다중-인스턴스-실행-권위--같은-업무는-한-곳에서만-04-u74), 04 U74). 스케줄러는 회차를 확보하고 실행 요청 하나를 만들 뿐이다. 실행·재처리·On-Demand·수동 실행은 모두 같은 실행 엔진 진입점(`JobRunService.request`)으로 들어간다.

### 2.4 단계별 Flyway migration (04 U71)

migration은 추가만 한다. 파일 이름은 `V<단계>_<세 자리 순번>__<lower_snake_case>.sql`(예: `V3_001__job_run.sql`, Flyway 버전 3.001)로 단계마다 번호 대역을 나눠 다른 단계 작업과 충돌하지 않게 한다: 단계 0 `V0_xxx`(공통 기반·권한·코드·거래 ID·로그), 단계 1 `V1_xxx`(거래·Adapter·정책·OAuth·기록·비동기 접수), 단계 2 `V2_xxx`(TCP·메시징), 단계 3 `V3_xxx`(`job_run`·`job_run_event`·`schedule_fire`·캘린더 문서), 단계 4 `V4_xxx`(`job_run_file`), 단계 5 `V5_xxx`(`job_run_record`·`job_record_key`), 단계 6 `V6_xxx`(EDI 형식 문서). 모듈이 꺼져 있어도 표는 만든다(설치 후 모듈을 켤 때 DDL이 필요 없도록). 빈 표는 자원을 쓰지 않는다.

### 2.5 통합 연계 엔진 — Apache Camel 선택적 결합 (04 U73)

**결론: B안.** HTTP API Gateway는 SCG Server Web MVC 그대로 두고(단계 1, Camel 없음), **HTTP가 아닌 모든 송수신(TCP·Kafka·RabbitMQ·SFTP·로컬 디렉터리)은 Camel 공식 Component 하나로** 한다. 업무 의미(인증·추출·검증·허가·거래 ID·기록·실행 상태·레코드 정합성·재처리)는 JAG의 공통 실행기와 실행 엔진이 가진다. Camel은 '연결하고, 받고, 보내고, 파일을 안전하게 가져오고 옮기는 일'만 한다.

| 기준 | A안 개별 라이브러리 | **B안 Gateway + Camel 선택적 결합** | C안 Camel 중심 통합 |
|---|---|---|---|
| 개발 공수 | 큼: 리스너 생성·중지, 재연결, 파일 readLock·완료 파일·이동·실패 이동, 소비 일시 정지를 프로토콜마다 직접 | **작음:** 위 기능이 Component 옵션. JAG는 경로 생성기 하나(설정 스냅샷 → Camel 경로)와 공통 실행기 연결만 | 작음(연계) / HTTP를 Camel로 다시 만들면 오히려 커짐 |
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
| 스케줄·Polling 시각 | JAG 스케줄러(`CronExpression` + `schedule_fire` + 근무일) | camel-quartz·`scheduler:`·`timer:`·`cron:`, 파일 Consumer의 상시 폴링 |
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

**P13 수용 `[PoC 필요]` (단계 2 대상, 전체 구현 후 최종 통합 시험에서 수행):** ① TCP 중계를 원시 Netty 기준선과 비교해 p99 증가 10% 이내·처리량 감소 5% 이내, 분할·병합·초과 길이·느린 연결 1만에서 heap 고정 ② `correlationManager`로 한 연결 다중 거래 응답 매핑 오류 0 ③ Kafka 수동 커밋·RabbitMQ 수동 ack가 TGT 확인 전 커밋 0 ④ 스냅샷 교체 시 경로 추가·드레인·제거 후 스레드·연결 반환 ⑤ SFTP 1GB `streamDownload` heap 고정·`readLock`·`doneFileName`·`moveFailed` ⑥ HTTP p99 회귀 0. **반증 시:** 해당 프로토콜만 원시 라이브러리(Netty 4.2·kafka-clients·Spring AMQP)로 구현하고 Camel Component를 그 프로토콜에서 쓰지 않는다. 같은 프로토콜에 두 엔진을 두지 않는다.

## 3. HTTP 중계 — SCG Server Web MVC + 가상 스레드

![거래 처리 12단계](../images/request-flow.svg)

### 3.1 확인한 사실 `[공식 확인]`

| 사실 | 출처 |
|---|---|
| `RouterFunction#route(ServerRequest)`는 요청마다 불린다. 구현 하나가 모든 업무 경로를 대표할 수 있어 런타임 route 교체 기능이 필요 없다 | [Java Routes API](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/java-routes-api.html) |
| `HandlerFunctions.http()`를 인자 없이 쓰면 요청 속성의 URI로 보낸다(동적 대상). 4.1.7부터 `http(URI)` 대신 `http()` + `BeforeFilterFunctions.uri()`를 권한다 | 같은 문서 |
| 사용자 `RequestPredicate`·`HandlerFilterFunction` 구현은 공식 확장 방법이다 | [Custom Predicates and Filters](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/writing-custom-predicates-and-filters.html) |
| 송신은 공개 인터페이스 `ProxyExchange`가 맡는다. 기본 빈 `RestClientProxyExchange`는 같은 타입의 사용자 빈이 있으면 만들어지지 않는다(`@ConditionalOnMissingBean`) | [프로젝트 저장소](https://github.com/spring-cloud/spring-cloud-gateway)의 소스 |
| 요청 본문은 흘려보내고, 응답 본문은 핸들러 안이 아니라 `ServerResponse`를 쓸 때 복사한다. 그래서 거래를 끝내는 시점은 본문 전송 뒤여야 한다 | 같은 소스 |
| Servlet 컨테이너에 배포하는 앱을 위한 모듈이다 | [Servlets and Filters](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/working-with-servlets-and-filters.html) |
| Tomcat 11은 작업마다 새 가상 스레드를 쓰는 `StandardVirtualThreadExecutor`를 제공한다 | [Tomcat Executor](https://tomcat.apache.org/tomcat-11.0-doc/config/executor.html) |
| Spring Cloud 2025.1.x는 2025.1.2부터 Boot 4.1을 지원한다 | Spring Cloud 릴리스 호환 표 |

`[PoC 필요]` 소스로 확인한 두 줄은 실제로 고정할 버전에서 P02 첫 주에 다시 확인한다.

### 3.2 구성 — 무엇을 SCG가 하고 무엇을 JAG가 하는가 `[결정]`

```text
[Tomcat 업무 Connector · 가상 스레드]      TLS·mTLS·포트·Header 크기
        ▼
[SnapshotRouterFunction]                   현재 스냅샷의 경로 색인만 조회. 항상 핸들러를 돌려준다
        ▼
[ExchangeFilter]        → prepare()        1~6단계. 거절은 공통 오류로, 동기 가상은 10~11단계와 complete()로 연결
        ▼
[SCG 표준 함수 → http() 핸들러]            Header 추가·삭제, 경로 재작성, X-Forwarded, hop-by-hop 정리
        ▼
[JagProxyExchange]      → dispatch()       7~11단계. 대상 선택·송신 확정·송신·재시도·최종 기록
        ▼
[CompletingServerResponse] → complete()    본문 전송이 끝나면(실패해도) 12단계
```

비동기 접수는 실제·가상 모두 [공통 실행 순서](core-engine-design.md#14-거래-한-건의-실행-순서--세-구간-12단계)의 1~6단계를 거쳐 접수 commit 후 202를 반환한다. 접수 시 응답 템플릿을 최종 결과로 반환하지 않는다. 워커는 접수 때 고정한 실행 방식과 현재 권한을 대조하고, 가상이면 7~9단계를 생략해 10~12단계에서 최종 결과를 저장한다. Callback 실패는 전달만 다시 처리한다.

JAG가 SCG에 붙는 곳은 이 넷뿐이다. 단계마다 필터를 하나씩 만들지 않는다.

| 연결점 | 공개 API | 규칙 |
|---|---|---|
| `SnapshotRouterFunction` | `RouterFunction#route` | 경로가 없거나 Method가 다르면 거절 핸들러(404·405)를 돌려준다. `Optional.empty()`를 돌려주지 않는다. 그래야 모든 거절이 같은 기록과 오류 형식을 거친다 |
| `ExchangeFilter` | `HandlerFilterFunction#filter` | 거래마다 하나. `Arrival`을 만들어 `prepare`를 부르고 결과를 요청 속성에 담는다 |
| `JagProxyExchange` | `ProxyExchange#exchange` | `dispatch`를 부른다. 실제 전송은 `adapter.http.HttpTargetSender`가 하고 TCP·메시지·처리 단계 거래도 같은 구현을 쓴다. 재시도하면 대상 서버가 바뀔 수 있으므로 실제 주소는 여기서 정하고, SCG에 준 URI는 자리표시 값이다 |
| `CompletingServerResponse` | `ServerResponse#writeTo` | 응답 쓰기를 감싸 성공·실패·연결 끊김 모두에서 `complete`를 한 번 부른다 |

- **동적 설정:** 경로 추가·변경·삭제는 스냅샷 교체로 반영한다. 정적 route 빈, YAML route, 내부 refresh 이벤트, 비공개 registry를 쓰지 않는다.
- **표준 함수:** 인자가 고정된 함수(Header·경로)는 스냅샷을 만들 때 거래별로 조립해 둔다. 요청마다 조립하지 않는다.
- **관리 평면:** 관리 API는 별도 관리 Connector와 일반 `@RestController`로 처리하고 업무 경로에 섞지 않는다.

### 3.3 가상 스레드 규칙 `[결정]`

| 항목 | 규칙 |
|---|---|
| 상한 | 가상 스레드에는 풀 상한이 없다. 노드 입장 허가와 통신 설정별 동시 처리 허가가 상한이다. 넘으면 바로 또는 짧게 기다린 뒤 거절한다 |
| 연결 | HC5 풀의 `maxTotal`·`maxPerRoute`가 실제 소켓 상한이다. 풀 대기 시간은 남은 시간을 넘지 않는다 |
| 제한 시각 | 연결·응답 시간은 남은 시간으로 계산한다. 공용 감시 타이머 하나가 시각을 넘긴 요청을 `cancel()`해 대기를 깨운다 |
| 고정(pinning) | Java 24부터 `synchronized`는 문제없지만(JEP 491) JNI·네이티브 호출은 여전히 고정된다. 거래 경로에 JNI를 쓰지 않는다. `jdk.VirtualThreadPinned` 0건이 P02 기준이다 |
| 문맥 | 거래 데이터는 `ExchangeContext`로 넘긴다. ThreadLocal은 로그 MDC에만 쓰고 큰 객체를 담지 않는다 |
| 기다려도 되는 것 | HC5 송수신, 저널 내구 쓰기, DB 통로의 짧은 트랜잭션. 설정 SQL·전역 잠금·관리용 원격 호출은 안 된다 |
| 플랫폼 스레드 | 적재기·LISTEN·동기화·스케줄·실행 풀은 전용 플랫폼 스레드를 쓴다(§4) |

### 3.4 P02 수용 기준과 반증 조건 `[PoC 필요]`

비교 대상: 같은 Tomcat 11 WAR에서 ⓐ 위 구성, ⓑ 얇은 Servlet 블로킹 핸들러 + 가상 스레드 + HC5 classic(기준선, 운영에 넣지 않음).

| 기준 | 합격선 |
|---|---|
| 처리량 | ⓐ가 ⓑ보다 10% 넘게 낮지 않다. 노드당 1,000 TPS 지속·2,000 TPS 피크(후보) 충족 |
| 지연 | p99 증가 10% 이내, JAG 추가 처리 p95 5 ms 이하(후보, [핵심 엔진 §1.7](core-engine-design.md#17-성능-예산과-본문기록-규칙)의 비용 상한 안에서) |
| 메모리 | 1 GiB 요청·응답, gzip·multipart, 느린 상대 256개에서 heap·직접 메모리·파일 핸들이 상한 안. 흘려보내는 본문을 메모리에 다 올리지 않음 |
| 정확성 | 원본 바이트 hash 일치, HEAD·204·1xx·chunked·trailer, hop-by-hop 정리 |
| 수명주기 | 시간 초과·호출자 취소·대상 단절에서 응답 1회·자원 반환 1회, 전송 시작 여부 판별 |
| 동적 설정 | 경로 1,000개 교체 중 오류 0, 세대 섞임 0 |
| 가상 스레드 | 거래 경로의 `jdk.VirtualThreadPinned` 0 |

**반증 조건 — 자체 구현으로 내려가는 유일한 길:** ⓐ 고정한 버전에서 `ProxyExchange`가 공개 확장이 아니거나 통신 설정별 풀·TLS 신원을 붙일 수 없다, ⓑ 본문을 메모리에 다 올린다, ⓒ 원인을 개선해도 위 기준을 넘지 못한다. 이때도 **송신 핸들러 하나만** JAG의 `HandlerFunction`(HC5 classic 스트리밍)으로 바꾸고 라우팅·필터·표준 함수는 SCG를 그대로 쓴다. 두 송신 경로를 함께 운영에 넣지 않는다.

### 3.5 구현 골격 — 이 이름과 위치로 만든다 `[결정]`

| 패키지 | 클래스와 역할 | 쓰는 공식 API |
|---|---|---|
| `gateway.core` | `DefaultExchangeEngine`(12단계), `ExchangeContext`, `ExecutionPlan`, `StepResult`, `CompletionGuard` | JDK |
| `gateway.http` | `SnapshotRouterFunction`, `ExchangeFilter`, `JagProxyExchange`, `CompletingServerResponse`, `RouteFunctionCompiler`(거래별 표준 함수 조립) | SCG `RouterFunction`·`HandlerFilterFunction`·`ProxyExchange`·`BeforeFilterFunctions` |
| `adapter.channel` | `ChannelRuntime`, `ChannelRegistry`(스냅샷 교체 때 만들고 마감), `TargetSelector`, 동시 처리 허가·Circuit | Resilience4j `BulkheadRegistry`·`CircuitBreakerRegistry` |
| `adapter.http` | `HttpTargetSender`, 통신 설정·TLS 세대별 `CloseableHttpClient` | HC5 `PoolingHttpClientConnectionManagerBuilder`·`RequestConfig` |
| `shared.http` | `OutboundClients` — Health·Callback·OAuth·알림용 `RestClient`(용도별 풀, 등록 목적지·TLS 검증 강제) | Spring `RestClient`·`HttpComponentsClientHttpRequestFactory` |
| `traffic` | `NodeAdmission`(메모리 허가), `LocalRateLimiter`(Bucket4j), `StrictAdmission`(PostgreSQL) | Bucket4j core, Spring JDBC |
| `transaction` | `DispatchLedger`와 저널(§5.10) | Artemis, Jakarta Messaging |
| `operations` | `TimeWindowEvaluator`(시간 창 판정), `ScheduledActionPlanner`(다음 `operation_job` 등록) | Spring `CronExpression` |
| `bootstrap` | `GatewayRoutesConfig` — 위 라우터 빈 하나만 등록. `spring.cloud.gateway.server.webmvc.routes` 속성은 쓰지 않는다 | Spring `@Bean` |

**P02 첫 주 확인 순서(결과로 정하고 다시 논의하지 않는다):**

1. 고정한 버전에서 `ProxyExchange` 사용자 빈이 기본 구현을 대신하는가, 응답 본문 복사가 `writeTo`에서 일어나는가 → 예: 위 구성으로 확정.
2. 아니면 송신 핸들러를 `HandlerFunction` 구현으로 바꾼다. `ExchangeFilter`와 `CompletingServerResponse`는 그대로 쓴다.
3. 1 또는 2에서 §3.4 기준을 통과하면 04 §15에 결과를 남기고 확정한다. 둘 다 통과하지 못하면 원인을 개선해 다시 재고, 그래도 안 되면 사용자에게 확인한다.

### 3.6 TCP 업무 중계 — Camel Netty(Netty 4.2 NIO) (04 U66·U73)

Netty 4.2를 **Camel Netty Component로 감싸 쓴다.** 디코더·`SslHandler`·유휴 감지·연결 풀은 Netty 표준이고, 리스너 생성·중지·재연결·송신 풀·같은 연결 다중 응답 매핑(`correlationManager`)은 Camel이 맡는다. JAG는 Netty Bootstrap·Pipeline을 직접 만들지 않는다. Camel을 거칠 때의 성능은 P13(§2.5)이 원시 Netty 기준선과 비교한다.

**비교 `[결정]`:**

| 후보 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **Netty 4.2 NIO** | 길이 필드(위치·크기·바이트 순서·보정)·구분자·고정 길이 디코더가 최대 길이를 본문 할당 전에 검사(`failFast`). `SslHandler`로 JDK TLS 재사용, `IdleStateHandler`·`FixedChannelPool`·쓰기 역압 표준 제공. Java 8+ 지원으로 Java 25 호환, Apache 2.0, 장기 운영 사례 다수 | 의존성 추가(약 6개 jar), ByteBuf 참조 해제 규율 필요, 이벤트 루프 blocking 금지 | **채택** |
| JDK NIO(Selector·AsynchronousSocketChannel) 직접 | 의존성 없음 | 분할·병합 수신, TLS(SSLEngine 직접 래핑), 유휴·풀·역압을 모두 자체 구현 = 자체 TCP 프레임워크 | 제외(U59 ④ 자체 개발 최소화 위반) |
| Blocking Socket + 가상 스레드 | 코드 단순, SSLSocket 사용 | 전문 경계·풀·유휴 처리 자체 구현, 느린 연결마다 대기 스레드·버퍼 점유, 거래 ID 다중 매핑 구현 부담 | 제외 |
| 기존 통신 엔진 재사용(SCG·HttpClient 5) | 추가 없음 | HTTP 전용, TCP 스트림 처리 불가 | 해당 없음 |
| Reactor Netty·Spring Integration TCP | 상위 추상화 | Reactor 스택 추가(U59에서 제외), 범용 통합 프레임워크는 범위 초과 | 제외 |

**구성:** TCP 전용 `EventLoopGroup`(수신 accept 1 + I/O min(CPU,4))은 Tomcat·HttpClient·메시징 컨테이너와 분리한다. 파이프라인 = (수신) CIDR 필터 → `SslHandler`(선택) → 전문 경계 디코더(최대 길이·전문 완성 제한) → 접수 핸들러(완성된 전문을 가상 스레드로 넘겨 공통 실행기를 부름) / (송신) `FixedChannelPool`(대상 서버별) → `SslHandler` → 디코더 → 응답 매핑 핸들러(연결당 1건 또는 거래 ID 진행 표). 이벤트 루프 안에서 DB·원격 호출·blocking 작업 금지, 프레임 버퍼는 해당 거래 종료 시 즉시 해제(ArchUnit·leak detector 시험). TCP Adapter가 하나도 활성화되지 않은 노드는 이벤트 루프를 만들지 않는다. 상세 계약은 [핵심 엔진 §2.2.2](core-engine-design.md#222-tcp-adapter-실행-계약-04-u66).

**P02 수용 `[PoC 필요]`:** 분할·병합·지연 헤더·초과 길이 거절에서 메모리 상한 유지, 느린 연결 1만 개에서 HTTP p99·처리량 회귀 5% 이내, 대상 서버 단절·재연결 폭주 억제, TLS 교체 무중단, leak detector 0건.

### 3.7 파일·DB·스케줄 연계 — 검증된 라이브러리 조합 (04 U69)

원칙은 §1.1과 같다: 이미 쓰는 Spring·JDK 기본 기능 → 공식 확장 → 검증된 전문 라이브러리 → 그래도 없는 부분만 자체 개발. 실행 상태의 권위는 JAG 실행 엔진 하나(§8 [핵심 엔진](core-engine-design.md#8-거래-실행-계약--처리-단계파일db스케줄재처리-04-u69u89))이며, 라이브러리가 자기 상태 저장소를 따로 갖는 선택은 피한다(상태가 두 곳이면 승인·동기화·장애 인계가 어긋난다).

| 영역 | 채택 | 이유 | 검토 후 제외 |
|---|---|---|---|
| DB 연결·SQL 실행 | **Spring JDBC**(`NamedParameterJdbcTemplate`·`TransactionTemplate`) + **HikariCP**(통신 설정마다 별도 `HikariDataSource`) | Boot BOM에 이미 있음. 이름 바인딩·배치·트랜잭션 경계·풀 상한·누수 감지 표준 제공 | JPA/Hibernate(사용자 업무 DB에 엔터티 매핑 불필요·SQL 통제 약함), jOOQ(상용 DB 방언 유료), MyBatis(XML 매퍼는 화면 등록 SQL과 이중 관리) |
| 청크·재처리 | **자체(얇은 청크 루프)** = Spring JDBC 위 선점 → 반영 → 커밋 확인 → 결과 반영 | 레코드별 SRC 결과 반영·소유권 fence·결과 불명·후행만 재실행이 핵심이라 실행 상태를 JAG 한 곳에 둔다. 루프 자체는 작다 | **Spring Batch**: JobRepository가 두 번째 실행 상태 권위. **camel-sql**: `onConsume`·`onConsumeFailed`가 행별 반영을 주지만 epoch fence·SRC 갱신 실패 독립 상태·갱신만 재실행을 표현 못 함(§2.5) |
| JDBC Driver | **pgJDBC**(BSD-2) WAR 포함. 그 밖은 설치자가 둔 파일을 SHA-256 허용 목록으로 격리 ClassLoader 적재 | Oracle(FUTC)·SQL Server(MIT)·MySQL(GPL+FOSS 예외)·MariaDB(LGPL)는 라이선스·버전을 고객이 정하는 것이 일반적 | 브라우저 업로드(임의 코드 실행 경로) |
| SQL 문장 검사 | **JSqlParser 5.x**(Apache 2.0 선택) | 단일 문장·문장 종류(SELECT/DML)·금지 구문을 구문 트리로 확인. 정규식 검사의 우회 위험 제거 | 정규식·키워드 검사만(우회 가능) |
| SFTP | **Camel FTP의 `sftp:` 끝점**(U73) | 호스트 키 고정 검증(`knownHosts`·`strictHostKeyChecking=yes`), `streamDownload`, 임시 이름 후 이름 변경, 완료 파일(`doneFileName`=CHK), 수집 완료 확인(`readLock`), 이동·실패 이동을 옵션으로 제공. TCP·메시징과 같은 Camel 경로 생성기로 만든다 | MINA SSHD·JSch 직접 사용(Camel 하부와 이중), Spring Integration, FTP·FTPS(U72) |
| 로컬 디렉터리 | **Camel File**(`file:` 끝점, U73) | SFTP와 같은 옵션(readLock·doneFileName·move·moveFailed)·원자 이동, 실행 중 1회 수집은 `ConsumerTemplate.receive` | `WatchService`(NFS·SMB에서 사건 누락), 자체 스캔 |
| EDI | **StAEDI**(`io.xlate:staedi`, Apache 2.0) | EDIFACT·X12 스트리밍 파서, 구분자 자동 인식, 세그먼트·요소 위치 오류 보고 | Smooks(변환 플랫폼, 범위 초과), 자체 파서 |
| 스케줄 | **Spring `CronExpression` + `ThreadPoolTaskScheduler`** + JAG `schedule_fire` 회차 확보(`INSERT … ON CONFLICT DO NOTHING`) | 의존성 추가 없음. 스케줄 정의는 승인·동기화된 설정 스냅샷이 권위, DB는 회차당 1행 | **Quartz**(11개 표의 별도 상태 저장소가 설정 스냅샷과 이중 권위, Calendar API가 한국 근무일 정책을 표현 못 함), db-scheduler(작업 데이터를 자기 표에 보관 — 같은 이중 권위), ShedLock(잠금만 제공, 회차 기록 없음) |
| 근무일 계산 | **JDK `java.time`** + 제품에 넣는 음력 공휴일 날짜 표 + 엑셀 올리기. 외부 자료 연동 없음(폐쇄망, 04 U101) | 표는 개발할 때 공표값으로 넣고 시험으로 고정한다. 임시공휴일은 관리자가 더한다 | ICU4J 음력 계산(중국력 기준이라 해에 따라 한국 음력과 하루 차이, 13MB) |
| 알림 | Email = **Spring Boot Mail**(Jakarta Mail/Eclipse Angus Mail), Slack·Mattermost·Webhook = 기존 **`RestClient`**(HC5) | Boot 표준. Webhook 서명은 JDK `Mac`(HmacSHA256) | 채널별 SDK(Slack SDK 등, 발송만 하는데 의존성 과다) |
| 파일 로그 | **Logback**(Boot 기본): `SiftingAppender`(MDC `adapter`별 파일), `AsyncAppender`(`neverBlock`, 유한 대기열), `SizeAndTimeBasedRollingPolicy`(`totalSizeCap`), `DuplicateMessageFilter`. 수준 변경은 Boot `LoggingSystem.setLogLevel("jag.adapter.<ID>")` | 표준 기능만으로 Adapter별 파일·수준·회전·폭주 방지가 된다 | Log4j2 추가(로깅 백엔드 이중화) |
| 거래 문맥 전파 | **Micrometer context-propagation**(Boot BOM) + Spring `TaskDecorator` | 가상 스레드·실행 풀·메시징 컨테이너에서 MDC 자동 전파 | 스레드마다 수동 복사 |
| 거래 ID 생성 | **JDK `AtomicLong`**(자체, 수십 줄) | 형식이 `YYYYMMDDHH24MISSsss-{거래용 서버 코드 6자}-{SEQ5}`로 정해져 있어 라이브러리 형식과 맞지 않는다 | UUIDv7·ULID·Snowflake 라이브러리(형식 불일치) |
| 실행 소유권·멱등 | **PostgreSQL** 고유 키·`ON CONFLICT`·`FOR UPDATE SKIP LOCKED`·임대 epoch | JAG DB에 이미 있는 기능 | 분산 락 서버(Redis·ZooKeeper, 운영 필수 서버 추가 금지) |

**자원 배치:** 처리 단계 거래 실행 풀(노드당 기본 4, 상한 16)·파일 전송 풀·JDBC 풀(통신 설정별)·스케줄 tick 스레드 1개·알림 발송 실행기(유한)는 실시간 업무 Connector·Netty 이벤트 루프·메시징 컨테이너와 분리한다(§4 표).

**P12 수용 `[PoC 필요]`:** 4종 DB 선점 경쟁 이중 확보 0, 커밋 중 단절 → 결과 불명 확정 경로, 10만 건 DB→DB에서 heap 상한 유지(fetch size·청크), SFTP 1GB 스트리밍 메모리 고정, 노드 강제 종료 후 임대 만료 인계·늦은 결과 fence, 배치 최대 부하 중 HTTP p99 회귀 5% 이내.

## 4. 실행 평면·스레드·풀·자원 모델

![장애 격리: 통신 설정마다 풀과 상한이 따로 있다](../images/isolation.svg)

JAG가 만드는 스레드와 풀은 아래가 전부다. 표에 없는 스레드·풀을 만들지 않는다.

| 실행 단위 | 스레드 | 상한과 격리 | 넘치거나 실패하면 |
|---|---|---|---|
| HTTP 수신 | 가상 스레드(업무 Connector) | 노드 입장 허가, 통신 설정별 동시 처리 허가, HC5 풀 | 대기 없이 거절 판정(503·429), 접수 후에는 §5.2의 내구 확인 적용 |
| TCP 수신·송신 | Netty 이벤트 루프(TCP 전용, 기본 `min(CPU, 4)`) + 완성된 전문마다 가상 스레드 | 연결 수, 전문 최대 크기, 응답 대기 표 | 거절하거나 연결 종료. 이벤트 루프에서 DB·정책·원격 호출 금지 |
| 메시지 소비 | Camel consumer 스레드. 한 스레드가 한 건씩 끝까지 처리 | 통신 설정의 '한 대 Consumer 수', `max.poll.records`·prefetch | 대상이 막히면 소비 일시 정지. 원천은 완료하지 않음 |
| 저널 쓰기 | 업무 스레드가 세션 풀에서 세션을 얻어 기다림 | 세션 풀(후보 64), Artemis 메모리·디스크 상한 | 제한 시각까지 기다린 뒤 거래를 거절. 기록을 버리지 않음 |
| 접수 거절 기록 | 플랫폼 1개 | 별도 유한 대기열·세션 예산, 기존 내장 저널 공유 | 건별 내구 확인, 포화 전 해당 수신 제한·경보([핵심 엔진 §1.7](core-engine-design.md#17-성능-예산과-본문기록-규칙)) |
| 제한 시각 감시 | 플랫폼 1개 | 거래당 예약 1개, 끝나면 취소 | — |
| 저널 적재 | 플랫폼 1개 | 전용 DB 풀 2 | 1초부터 60초까지 간격을 늘리며 재시도. 저널에 쌓임 |
| 설정 동기화·LISTEN | 플랫폼 2개 | 전용 DB 연결 2 | 마지막 스냅샷으로 거래 계속 |
| DB 통로 트랜잭션 | 부르는 스레드 | 업무 DB 풀, `statement_timeout` | 새 거래 거절 |
| 비동기·Callback·알림 작업 | 플랫폼 worker(종류별 유한) | DB 큐 `SKIP LOCKED`, 임대 | 다시 선점하거나 UNKNOWN |
| 처리 단계·내부 실행 | 플랫폼 실행 풀(노드당 기본 4, 최대 16) + 스케줄 tick 1개 | 업무별 동시 실행, 통신 설정별 JDBC·파일 전송 풀, 임시 디스크 | 다른 인스턴스가 인계, 확정되지 않은 건은 결과 불명 |
| Health·Callback·OAuth·알림 송신 | 부르는 스레드 | 용도별 HC5 풀 | 업무 영향 없음 |
| 관리 API | 관리 Connector 스레드(플랫폼) | 관리 DB 풀, 사용자당 동시 조회 2 | 관리 요청만 거절 |
| 진단 파일 로그 | Logback `AsyncAppender` | 유한 큐, `neverBlock=true` | 버리고 버린 수를 센다 |

**DB 연결 예산(인스턴스당 후보):** DB 통로 거래 10 · 적재 2 · 동기화 2 · 관리 5 · 작업 worker 3 · 실행 엔진 3(JOB 모듈을 켰을 때만) = 25. 처리 단계 거래가 읽고 쓰는 업무 DB는 통신 설정별 HikariCP로 따로 센다. `인스턴스 수 × 25 ≤ max_connections − 관리 여유`를 지킨다. 정확한 값은 P05·P07 측정 뒤 정한다.

**금지:** 요청마다 스레드 풀·client·ObjectMapper 만들기, 끝없는 큐(`LinkedBlockingQueue()` 기본 생성자), 거래 경로의 설정 SQL, `CompletableFuture` 기본 풀에서 기다리기, `Thread.sleep` 재시도 루프, 가상 스레드 풀링, 예외를 잡고 무시하기.

## 5. 거래 기록 수집·저널·DB 적재 (무손실, 지연 허용)

![거래 기록 저널과 DB 적재](../images/journal.svg)

### 5.1 원칙 `[결정]`

- **노드 디스크가 살아 있는 한 유실 0, 적재 지연은 허용한다.** DB가 느리거나 멈춰도 기록은 로컬 저널에 남고 복구되면 적재된다. 저널은 디스크 자체의 손실까지 막지 못한다. 그때는 적재하지 못한 구간을 `journal_gap`으로 표시한다.
- **유실보다 거절이 먼저다.** 저널이 용량 한도에 닿으면 새 거래를 보내기 전에 거절한다.
- **정책 제외와 유실을 구분한다.** 로그 정책으로 모으지 않은 것은 '정책 제외'로 세고, 모으기로 한 기록이 사라진 구간은 사유와 함께 남긴다.

### 5.2 무엇을 어디에 남기는가

거래 기록은 [핵심 엔진 §1.7](core-engine-design.md#17-성능-예산과-본문기록-규칙)의 두 종류다. 실제 송신에 들어가는 시도마다 송신 확정 기록을 남기고, 거래 단위 최종 기록은 한 번만 집계한다. 가상 응답·송신 전 거절은 가짜 송신 시도를 만들지 않는다. 통로는 계획이 정한다.

| 기록 | 남기는 때 | 통로 | 뺄 수 있나 |
|---|---|---|---|
| 송신 확정 기록(수신 정보·대상·시도) | 8단계, 보내기 전 | 저널. DB 통로 거래는 DB 트랜잭션 | 아니오 |
| 최종 기록(결과·소요·통계 차원) | 11단계, 응답 전. 다운로드는 전송이 끝난 뒤 | 저널. DB 통로 거래는 결과를 DB에도 같은 단계에서 남긴다 | 아니오 |
| 상세(Header·Body·추출값·단계) | 위 두 기록에 함께 싣는다 | 위와 같음 | 로그 정책으로 가능 |
| 접수 거절(1~5단계, 04 U97) | 건별 최종 기록 내구 확인 후 거절 응답 | 전용 쓰기 대기열 → 기존 저널 | 생략·표본 추출·합계 대체 금지. 필수 보안 감사도 별도 보존 |
| 비동기 접수, 멱등 선점, 전역 허가, 작업 상태 | 상태가 바뀔 때 | DB 트랜잭션 | 아니오 |
| 보안 상태 변경, 관리 변경과 감사 | 변경할 때 | 변경과 같은 DB 트랜잭션 | 아니오 |
| 진단 파일 로그 | 수시 | 파일 | 넘치면 버리고 센다 |
| 거래 통계 | 적재할 때 | 적재 트랜잭션에서 `api_usage_hourly` 갱신 | 로그 정책과 무관 |

**거절 기록의 용량과 확인.** 수신 단계는 최소 이력과 부수되는 필수 사건에 필요한 최대 바이트를 계산해 접수 가능량에서 차감한다. 저장 예산에서 이미 쌓인 미적재·보류 바이트, 진행 중 예약, 정상 거래 마감용 여유를 뺀 잔량과 실제 디스크 여유를 함께 확인한다. 메모리 대기열 진입을 저장 완료로 취급하지 않는다. 내장 저널의 그룹 커밋은 여러 요청의 디스크 쓰기를 함께 처리해도 거래별 레코드와 식별자를 유지한다. 성공한 쓰기만 예약에서 실제 사용량으로 전환한다. 클라이언트 연결이 먼저 끊겨도 이미 생성한 필수 기록을 취소하지 않는다.

확정 응답이 제한 시각 안에 오지 않으면 해당 수신을 제한하고 저장 실패·확인 불명을 구별해 경보한다. 원래 키와 기록을 보존하고 복구 때 대조한다. TGT를 호출하지 않으며 원천을 완료 처리하지 않는다. 저널 자체에 기록할 수 없는 장애의 경보를 같은 대기열에 재귀적으로 넣지 않는다. 통신 장애·저장소 파손으로 증거를 회수하지 못한 구간은 누락으로 표시한다.

**DB 통로 거래**는 `async_job`·`idempotency_record`·`concurrency_lease`가 거래·시도를 참조한다. `transaction_trace`는 최초 권위 처리 시 만든다. 비동기 접수는 작업·루트·멱등 키를 함께 commit한다. 실제 송신이 필요한 경우에만 같은 루트 아래 `transaction_attempt`를 시도별 송신 확정과 함께 만든다. DB와 저널은 별개의 내구 저장소다. 11단계에서 DB에 결과·작업 상태를 먼저 확정하고 동일 거래 ID로 최종 기록을 남긴다. 두 저장 사이에 중단되면 DB에서 확정된 거래를 다시 보내지 않고 §5.5의 미적재 건으로 복구한다.

### 5.4 저널 기술 선정 — 내장 Apache ActiveMQ Artemis (04 U59)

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
| 묶음 확정 | `journal-buffer-timeout` 0.5 ms에서 시작 | NIO 기본값(약 3.3 ms)으로 두 번 기다리면 JAG 추가 처리 p95 5 ms를 넘는다. 값은 P07 실측으로 확정 |
| 주소 정책 | 큐 `jag.journal`, `address-full-policy=PAGE`, `max-size-bytes` 메모리 상한 | DB 장기 장애 시 backlog를 디스크 page로 내구 보존 |
| 디스크 상한 | `max-disk-usage` = 로그 설정의 위험 임계 + 5%p(최대 98%) | JAG가 위험 임계에서 먼저 신규 거래를 거절하고, Artemis 차단은 최후 방어 |
| 전송 | Jakarta Messaging 3.1 `PERSISTENT` 동기 송신(`blockOnDurableSend=true`), 유한 세션 풀(§5.10) | 송신이 반환되면 디스크에 확정된 것 |
| 메시지 키 | `node_id`, `boot_id`, `record_seq`(boot 내 단조 증가), `record_type`, `tx_id`, `received_at`(거래 수신 시각, 재전달에도 불변) | DB 멱등 키·결번 검사·파티션 키 |
| 재전달 (04 U87 BE-08) | 주소 `jag.journal`: `max-delivery-attempts=-1`(무제한), `redelivery-delay=1000`·`redelivery-delay-multiplier=2`·`max-redelivery-delay=60000`, dead-letter·expiry 주소 미지정. 보류 주소 `jag.journal.hold`(같은 저널, 만료·자동 삭제 없음) | 유한 재전달 한도나 DLQ 자동 폐기가 기록 보존 원칙을 깨지 않게 한다. 영구 실패 메시지만 보류 주소로 옮겨 보존한다(아래 §5.5) |
| payload | 로그 정책대로 마스킹·JCK 암호화 후 기록 | 저널 파일에도 원문 비밀 없음 |

**인프라 전제:** 이중화 저장소(RAID1 또는 복제 볼륨), fsync를 지키는 쓰기 캐시(BBU/PLP). `jag setup check`가 경로 쓰기·fsync·여유 공간을 확인하고 이중화 여부는 운영자 확인 항목으로 표시한다.

### 5.5 적재기(loader)

1. 전용 플랫폼 스레드 1개가 **transacted JMS session**으로 메시지를 최대 건수·바이트·대기 시간까지 모은다.
2. **한 DB transaction**에서 수신 순서대로 처리한다. 멱등 키는 메시지 봉투가 아닌 저장할 상세 행마다 유일해야 한다. 한 봉투에 같은 테이블의 여러 단계나 payload가 들어가면 최초 내구 기록 전에 기존 `record_seq`의 연속 범위를 배정하고 각 행의 번호를 보존한다. 자식이 없는 메시지도 최소 한 번호를 쓴다. 재전달·분할·보류 해제 시 번호를 다시 부여하지 않는다. 결번 대조도 배정된 범위를 기준으로 한다. 같은 키의 거래·시도·내용이 다르면 정상 중복으로 무시하지 않고 격리한다.
   - `transaction_trace`: `INSERT … ON CONFLICT (tx_id) DO UPDATE` — 송신 확정 기록이 거래 루트와 시도를 만들고, 최종 기록이 **결과 열이 비어 있을 때만** 채운다. 거절·가상 응답처럼 최종 기록만 있는 거래는 최종 기록이 루트도 만든다. DB 통로 거래는 기존 루트·시도와 확정 결과를 덮어쓰지 않고 상세와 통계를 더한다. DB 결과가 없는 경우 실제 결과의 권위 확인 전 성공 처리하지 않는다.
   - `transaction_attempt`·`transaction_step`·`transaction_payload_log`·인증/차단 사건: `INSERT … ON CONFLICT (received_at, node_id, boot_id, record_seq) DO NOTHING`(파티션 테이블, 비파티션은 `(node_id, boot_id, record_seq)`, §5.9). DB 통로에서 먼저 만든 시도는 `attempt_id`로 비어 있는 열만 채운다.
   - 저널 쓰기 순서만으로는 FK 순서를 보장할 수 없다. 재전달 지연이나 보류 때문에 최종 기록이 먼저 도착하면 같은 거래 ID와 시도 ID로 선행 기록을 대조한다. 한 묶음은 루트 → 시도 → 상세 → 집계 순으로 적재한다. 필수 선행 행이 없으면 해당 거래의 적재와 집계만 보류하고 먼저 저장된 결과를 다시 보내지 않는다. 의도 기록이 필요 없는 거절·가상 응답은 예외다.
   - `api_usage_hourly` upsert: 통계 활성 여부와 관계없이 최종·거절 기록의 순번은 `transaction_trace.result_record_seq`, 별도로 보낸 응답 완료 순번은 `response_record_seq`에 보존한다. 최종 기록의 거래 ID마다 조건부 갱신(`WHERE result_loaded_at IS NULL RETURNING tx_id`)으로 이번에 선점한 거래만 통계 활성 시 더한다. 선점과 합산이 한 번에 commit되거나 함께 rollback된다. 응답 결과 열의 NULL 여부로 중복을 판별하면 먼저 DB에 확정한 결과가 통계에서 빠진다.
3. DB commit 성공 → JMS `session.commit()`(확인). Artemis가 확인된 메시지를 저널에서 정리한다(**DB 저장 확인 후 정리**).
4. **DB commit 결과 불명 또는 JMS 확인 전 종료** → 같은 키로 재전달한다. 상세 행은 멱등 키로 중복을 막고 집계는 위 최초 적재 조건으로 중복을 막는다.
5. DB 장애 → `session.rollback()`, backoff 1s→60s, 메시지는 Artemis에 내구 보존(page 포함). DB 권위가 필요 없는 기존 스냅샷 거래만 저장소 위험 임계 전까지 계속한다. 비동기 접수·엄격 전역 허가·멱등 선점 등 DB 권위가 필요한 경로는 신규 실행을 거절한다. **연결 오류(SQLSTATE 08·57P·53 계열)는 재전달 실패로 세지 않는다:** 적재기는 DB 연결 확인이 성공할 때까지 소비를 멈추고(backoff), 소비 → 롤백을 반복하지 않는다(04 U87 BE-08).
6. **영구 실패 격리:** 잠금 대기 초과·교착·직렬화 실패·선행 기록 지연은 일시 장애로 분리하고 묶음을 rollback한 뒤 지연 재시도한다. 일시 장애 이외에 같은 묶음이 3회 연속 실패하면 나눠 적재한다. 단건으로도 재현되는 영구 오류(형식·제약 위반 등)가 확인된 메시지와 선행 기록의 보류가 확인된 종속 기록은 같은 JMS 트랜잭션에서 보류 주소 `jag.journal.hold`로 옮기고 `JOURNAL_LOAD_HELD` 경보(node·boot·record_seq·SQLSTATE, 원문 없음)를 남긴다. 보류 메시지는 자동 삭제하지 않으며, 원인을 고친 뒤 `jag journal replay-held`(감사)로 원래 주소에 되돌려 루트와 시도를 먼저 확인하고 같은 멱등 규칙으로 적재한다. 보류 건수는 [인스턴스 관리] 저널 상태와 결번 대조에 보이고, 보류가 남은 boot는 대조에서 gap이 아니라 '보류'로 분류한다.

**회수 불가 구간 확정.** 운영자가 복원본·지연·보류 기록과 상대 원장을 대조한 뒤 중지된 노드에서 `jag journal confirm-gap`으로 확인한 회차·순번 범위와 사유를 감사와 함께 기록한다. 이미 적재된 순번이나 기존 구간과 겹치면 거절한다. 확인되지 않은 마지막 순번을 추정하지 않는다.

**이전 회차와 두 저장소의 대조.** 재기동·DB 복구 때와 정기 대조 때 이전 소유자의 종료와 세대를 확인한다. 완료된 DB 통로 거래 중 `result_loaded_at`이 비어 있으면 원래 저널의 미확인·재전달·보류 기록을 우선 적재한다. 저널 쓰기 전 중단이 확인되어도 DB에 확정된 결과와 집계에 필요한 차원이 모두 남아 있으면 같은 거래 ID와 최초 적재 조건으로 통계만 보완한다. 확인하지 못한 값이나 상세를 지어내지 않는다. 아직 대조 중이면 지연, 복구 불가로 판정된 범위만 `journal_gap`에 남긴다. DB commit 응답 유실은 먼저 권위 행을 다시 읽는다. 미확정 결과를 성공 처리하거나 거래 자체를 재실행하지 않는다.

### 5.6 장애 유형별 내구성 보장 범위

| 장애 | 보장 | 복구 |
|---|---|---|
| 프로세스 강제 종료(kill -9) | **유실 0** — send가 반환된 기록은 fsync 완료 | 재기동 시 Artemis가 저널을 다시 읽어 미확인 메시지를 재전달. 새 boot의 `BOOT`는 이전 회차 대조를 시작하는 신호다. §5.5의 재전달·보류·DB 결과를 먼저 확인한다. 송신 확정만 있고 결과 증거가 없으면 `UNKNOWN`으로 격리하며 재송신하지 않는다 |
| 서버 재기동·OS 장애·전원 상실 | **유실 0**(fsync를 지키는 저장소 전제) | 위와 같음 |
| DB 장애(분~시간) | **유실 0**, 적재 지연만 | 메모리 상한 초과분은 page 파일로 내구 보존, DB 복구 후 자동 적재. 지연 경보는 로그 설정의 경보 기준 |
| 디스크 부족 | **유실 0** — 기록을 버리지 않고 거절 | 경고 임계: 알림. 위험 임계: 준비 상태 DOWN·신규 유입 제한. 이미 접수한 건은 §5.2에 따라 기록하고 503을 반환한다. 진행 중 거래의 send가 막히면 남은 deadline까지 대기 후 실패(송신 전이면 송신 포기) |
| 저널 파일 손상 | 손상 범위만 영향, 범위 명시 | Artemis 로드 실패 시 노드 준비 상태 DOWN·경보. 해당 디렉터리를 격리(이름 변경)하고 새 저널로 기동, 격리본은 같은 버전의 Artemis 공식 도구로 내보내 별도 격리 저장소에 복원하고 `jag journal import --path <격리 저장소>`로 적재한다. 운영 WAR에는 도구를 포함하지 않는다. 회수 불가분은 `journal_gap(reason=CORRUPTED)` |
| 서버 손실(디스크 보존) | **유실 0** | 저널 볼륨을 다른 호스트에 연결해 `jag journal recover --path <dir>`(적재 전용 모드로 내장 Artemis를 띄워 원 node_id로 비움) |
| 서버와 디스크 동시 손실 | 이중화 저장소면 유실 0, 아니면 **마지막 적재 이후 미적재분 손실 가능**(RPO = 그 시점 backlog) | 설계 범위 밖. `journal_gap(reason=STORAGE_LOST)`과 client·TGT 원장 대조로 범위 확정. Artemis 복제(primary/backup JVM 쌍)는 노드마다 JVM·네트워크가 추가돼 제외하고 저장소 이중화로 보장 |
| 대조(reconcile) | 결번 탐지 | 하루 한 번, 끝난 부팅 회차의 `record_seq`가 이어지는지 검사해 결번을 재전달 대기 · 보류 · 쓰지 못한 번호(`JOURNAL_WRITE_FAILED`) · 유실 구간으로 나눈다 |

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

| 대상 | 열과 제약 | 이유 |
|---|---|---|
| `journal_gap` | `node_id`, `boot_id`, `from_seq`, `to_seq`, `reason`(CORRUPTED·STORAGE_LOST), `detected_at`, `resolved_by`; PK(node_id, boot_id, from_seq) | 회수 못 한 구간 명시(장애 유실과 정책 제외 구분) |
| `transaction_trace` | `node_id`, `boot_id`, `result_loaded_at` | 통계를 한 번만 더하는 판별, UNKNOWN 확정 대상 찾기 |
| `transaction_attempt`·`transaction_step`·`transaction_payload_log`·`operational_event`(인증·차단 kind) | `node_id`, `boot_id`, `record_seq` 열 + 멱등 키. **시간 파티션 테이블은 파티션 키를 포함해야 부모 UNIQUE를 둘 수 있으므로** 멱등 키 = UQ(`received_at`, node_id, boot_id, record_seq)이고 적재 `ON CONFLICT` 대상도 같다(04 U87 BE-02). `received_at`은 거래 수신 시각으로 저널 메시지에 실려 재전달·자정 넘김에도 바뀌지 않는다. 비파티션 테이블은 UQ(node_id, boot_id, record_seq) | 재전달 멱등(파티션 경계 포함) |
| `api_usage_gap` | `reason`, `journal_gap`의 시간 투영 | 통계 화면 누락 표시 |

진행 위치는 Artemis 확인(ack)이 관리하므로 별도 체크포인트 테이블은 두지 않는다. 권한: 런타임 계정은 위 테이블 INSERT/UPDATE만(DELETE 없음), 적재기는 업무 DB 풀과 분리된 전용 풀(노드당 2)을 쓴다.

### 5.10 구현 골격 `[결정]`

| 클래스 (`transaction`) | 책임 | 쓰는 공식 API |
|---|---|---|
| `DispatchLedger` (공개 포트) | `confirm`·`settle`. 실행기가 아는 유일한 기록 통로 | — |
| `JournalDispatchLedger` · `DbDispatchLedger` | 저널 통로와 DB 통로 구현. 계획의 '기록 통로' 값으로 고른다 | Spring `TransactionTemplate` |
| `journal.TransactionJournal` | `append(JournalRecord)`. 반환하면 디스크에 확정된 것이다 | — |
| `journal.JournalRecord` | 형식 번호·종류·거래 ID·부팅 회차·순번·내용. 형식 번호는 1부터 올리고 적재기는 이전 번호도 읽는다 | Jackson 3 |
| `journal.ArtemisJournal` | in-VM 연결 1~2개 위의 **유한 세션 풀**(세션 + producer, 후보 64). 세션을 얻어 `PERSISTENT` 동기 송신을 하고 남은 시간을 넘기면 실패로 돌려준다 | Jakarta Messaging 3.1, Artemis JMS client |
| `journal.JournalServerConfig` | §5.4 고정 구성, 디스크 상한 동기 갱신 | Boot `ArtemisConfigurationCustomizer`, Artemis `Configuration`·`AddressSettings` |
| `journal.RejectionRecorder` | 접수 거절 전용 유한 큐와 쓰기 스레드, 1초 단위 묶음 | JDK |
| `journal.JournalLoader` | 묶음 수신 → DB 트랜잭션 하나로 거래·상세·통계 → `session.commit()` | Jakarta Messaging, Spring JDBC `batchUpdate` |
| `journal.JournalRecovery` | `BOOT` 표시, 이전 부팅의 UNKNOWN 확정, `recover`·`import`·`replay-held` CLI | Boot `ApplicationRunner` |
| `journal.JournalHealth` | 미적재 건수·경과·사용률 계측, 임계를 넘으면 준비 상태 내림 | Micrometer, Boot Availability |

**세션 풀을 쓰는 이유:** JMS 세션은 한 번에 한 스레드만 쓸 수 있는데, 가상 스레드는 요청마다 새로 생겨 '스레드별 producer'를 다시 쓸 수 없다. 여러 세션이 동시에 보내면 Artemis가 디스크 확정을 묶어 처리한다.

**순번 `record_seq`는 최초로 저널에 보내기 직전에 §5.5의 범위로 붙인다.** 내구 확인이 오지 않은 경우 `JOURNAL_WRITE_FAILED` 사건과 원래 순번을 대조한다. 내구 확인 응답을 받지 못해도 원본 기록을 유실로 단정하지 않는다.

**실패할 때:** 송신 확정을 쓰지 못하면 보내지 않고 503으로 끝낸다. 보낸 뒤 최종 기록에 실패하면 [핵심 엔진 §1.4](core-engine-design.md#14-거래-한-건의-실행-순서--세-구간-12단계)에 따라 응답·업무 결과·적재 상태를 분리한다. 메시지 원천은 완료하지 않는다.

**P07에서 기준을 못 넘으면** 같은 `TransactionJournal` 뒤에서 ① 적은 수의 쓰기 통로 + 비동기 확인(`confirmationWindowSize` 설정 필수)을 먼저 시험하고, 그래도 안 되면 ② JDK `FileChannel` 저널(64 MiB 세그먼트, `length|CRC32C|type|seq|tx_id|payload`, `force(false)` 묶음 확정, DB `journal_checkpoint`)로 바꾼다. 두 구현을 함께 운영에 넣지 않는다.

### 5.11 무손실 검증(P07) `[PoC 필요]`

호출자 원장(보낸 요청)·대상 원장(받은 요청)·DB를 대조한다.

- **주입:** 저널 쓰기 전후·DB commit 전후·JMS 확인 전후의 강제 종료(kill -9), 전원 차단(VM 강제 종료), DB 30분 정지 뒤 복구, 디스크 가득 참, 저널 파일 손상, 네트워크 단절, Tomcat 재배포, 자정 직전 DB commit 뒤 확인 누락 → 자정 이후 재전달(원문·통계 1회 반영), 적재할 수 없는 메시지 1건(보류 이동·나머지 적재 계속·되돌린 뒤 1회 반영·같은 거래의 최종 기록 선도착·잠금 충돌·한 메시지 내 복수 단계와 요청/응답 payload·DB 결과 선확정 뒤 저널 쓰기 전 중단), 인증 실패·경로 미일치·호출량 초과 폭주(수신별 유입 제한, 정상 거래 마감 여력 보존, 상세 OFF에서도 접수한 거절 ID 집합과 최소 이력 일치, 재전달 후 중복 0건).
- **규모:** 2,000 TPS × 거래당 2건 = 초당 4,000건. DB 30분 정지면 720만 건이다. 누락·중복, 적재 지연, 디스크 사용량, 정상 유입을 받으며 따라잡는 속도를 실측한다(04 U87 BE-08).

| 합격 기준 | 값 |
|---|---|
| 누락·중복 | 누락 0, 중복 0, 결과 불명은 모두 `UNKNOWN`으로 표시 |
| 정책 제외 | 정책 제외 건수 = 정책 기대값 |
| 디스크 부족 | 유실보다 거절이 먼저 |
| 지연 | 저널 쓰기 1회 p99 3 ms 이하(후보), 초당 4,000건 지속 |
| 자원 | heap·스레드 상한 안, 재배포 뒤 스레드·파일 잠금 0, `jdk.VirtualThreadPinned` 0 |
| 호환 | Java 25 · Tomcat 11 · Boot 4.1 BOM의 Artemis 버전 조합 기동 |

---

## 6. PostgreSQL 사용 범위

| 쓰는 곳 | 거래 경로 | 비고 |
|---|---|---|
| 설정·권한 | 읽지 않음 | 스냅샷 |
| 거래 기록·통계 | 쓰지 않음 | 저널 → 적재기 |
| 메시지 수신·비동기·멱등·전역 한도·처리 단계 | 짧은 트랜잭션 | 여러 인스턴스가 함께 봐야 하는 거래만 |
| 설정 동기화 | 없음 | LISTEN/NOTIFY 신호 + 주기 대조 |
| 작업 큐 | 없음 | worker만 |

DB가 멈추면 보안 권위 확인이 필요 없는 HTTP·TCP 요청 거래는 계속하고(스냅샷·저널), DB 통로 거래는 새로 받지 않으며, 관리 변경은 할 수 없고, 적재는 미뤄진다. 내부 용도로 캐시 서버나 MQ를 더하지 않는다.

---

## 7. 기능 그룹 계약 카드

카드마다 쓰는 기술, 자체 개발하는 부분과 이유, 금지, 검증을 적는다. 좌표와 버전은 §2.1, 엔진 계약은 [핵심 엔진](core-engine-design.md)이 원천이다. BOM 밖 버전은 보안 예외(01 §10.4)만 허용한다.

### G1 HTTP 중계·연결 (A05·A06)

- **기술:** SCG Server Web MVC, Tomcat 11, HC5 classic + Spring `RestClient`, Resilience4j.
- **자체 개발:** 공통 실행기 연결(§3.2의 네 곳), 대상 서버 선택, 단회 완료, 전송 증거, 제한 시각 감시. SCG에 없거나 동적 설정과 결합해야 하는 부분이다.
- **지켜야 할 것:** 통신 설정별 연결 풀과 송신 인증서, 수신 Connector 구성(C260), 흘려보내는 대용량 본문, 취소, 송신 확정 → 전송 시작 → 완료의 증거.
- **금지:** 자체 HTTP 파서·연결 풀·TLS, YAML route, SCG 비공개 클래스 상속, 요청마다 client 생성.
- **검증:** §3.4.

### G2 인증·인가·OAuth (A04·A10)

- **기술:** Spring Security 7.1(관리 로그인·세션·CSRF), Spring Authorization Server(Client Credentials, Authorization Code + PKCE, Refresh Token), Resource Server(JWT 검증·JWKS 캐시), OAuth2 Client(외부 토큰·업무 IdP).
- **자체 Client와 거래 허용 범위** 운영 포인터 전환 시 같은 트랜잭션에서 승인된 Client·서버·실효 발급 정책을 `oauth_client`에 연결한다. 일반 설정으로 긴급 차단을 해제하지 않는다. 등록된 업무 채널 코드(`allowed_channels`)는 수신 경로가 아니다. 인증서로 식별한 등록 Client는 승인 조건 한 행의 `callerChannel`이 등록 채널과 같고 `channel`의 Adapter·통신 설정 및 `cidrs`도 같은 행에서 요청과 일치해야 한다. 인증서 전용 등록의 경로 목록은 기존 경로와 승인 조건의 교집합만 허용한다. 적용 대기 중인 다른 버전에서 변경된 권한을 가져다 쓰지 않는다.
- **자체 개발:** 권한 키 `메뉴 ID:행위` 판정(U52), 보안 세대와 세션 차단, Client·거래 사용 권한 도메인, 서버 2차 검증 가드(U56). 제품 고유의 권한 모델이다.
- **금지:** 자체 JWT 서명·검증, 자체 비밀번호 해시, 자체 세션 저장소.
- **검증:** P04.

### G3 거래 제어·부하 차단 (A13)

| 제어 | 기술 | 뜻 |
|---|---|---|
| 노드·수신 설정·거래의 동시 처리 | 메모리 허가 | 넘으면 바로 503 |
| 인스턴스별 호출량 | Bucket4j | 빠른 거절(429). 전역 합계를 보장하지 않는다 |
| 통신 설정·대상 서버별 동시 처리와 차단 | Resilience4j Bulkhead·CircuitBreaker | 막히면 대상을 부르지 않는다 |
| 엄격 전역 호출량·이동 구간·일/월 Quota·동시 처리 | PostgreSQL 짧은 트랜잭션(자체) | 초과 0. 토큰 버킷으로 바꾸지 않는다 |
| 노드별 사전 배분 | 자체, 기본 끔 | 안전 증명(P05) 뒤에만 켠다 |

- **자체 개발:** 여러 범위(거래·Client·수신 설정·전체)의 허가를 한 번에 판정하는 부분, 이동 구간, 점유 회수. PostgreSQL 하나를 권위로 여러 범위를 원자 처리하는 라이브러리가 없다(Bucket4j의 JDBC 확장은 버킷 단위 토큰 방식이라 뜻이 다르다).
- **금지:** 메모리 계수를 전역 권위로 쓰기, 인스턴스끼리 직접 통신해 한도 공유, 성능을 이유로 엄격 한도 완화, Resilience4j RateLimiter 병행.
- **검증:** P05.

### G4 동적 설정·동기화 (A03)

- **기술:** `AtomicReference` 불변 스냅샷, Caffeine(보조 캐시), pgJDBC LISTEN/NOTIFY, Spring JDBC.
- **흐름:** 관리 commit → 신호 → 노드가 DB에서 조회 → 컴파일 → 준비 검증 → 한 번에 교체 → ACK. 신호를 놓치면 주기 대조(설정 10초, 명령 2초)로 따라잡는다. 실패하면 이전 스냅샷을 유지하고 실패로 보고한다.
- **자체 개발:** 스냅샷 컴파일러·세대·ACK. 제품의 설정 모델에 묶여 있다.
- **금지:** 관리 노드가 게이트웨이를 직접 호출해 밀어 넣기, 일부만 교체, 거래 중 컴파일.
- **검증:** P03.

### G5 전문 처리·정책 (A12)

- **기술:** Jackson 3 streaming·`JsonPointer`, JDK StAX(외부 엔티티 끔), CEL Java 0.16.0, RE2/J 1.9. 구분자 전문은 승인된 Commons CSV 1.14.1을 사용한다. 구분자·제한 패턴은 추적 본문 상한 내에서만 해석한다.
- **자체 개발:** 값 추출·값 설정 규칙, 응답 규칙, 고정·가변 길이 전문 해석(MS949 등 원본 인코딩 보존).
- **금지:** 자체 JSON·XML 파서, 스크립트 엔진, 본문 전체의 UTF-8 변환.
- **검증:** P03.

### G6 메시징 (A05)

- **기술(U73):** Camel Kafka(`allowManualCommit`·`KafkaManualCommit`·`breakOnFirstError`·`maxPollRecords`·`pausable`), Camel Spring RabbitMQ(수동 ACK·`prefetchCount`·publisher confirm). 경로는 스냅샷에서 Route Template으로 만들고 `RouteController`로 시작·마감·제거한다.
- **자체 개발:** 원천 완료 시점 규칙([핵심 엔진 §2.2.1](core-engine-design.md#221-메시징-adapter-실행-계약-c255256)), 스냅샷과 경로의 연결.
- **금지:** 자체 poll 루프·재연결, 자동 commit, 상한 없는 prefetch.
- **검증:** P02 메시징 · P13 — 동적 생성·중지, 소유 변경 중 중복·유실, broker 재기동, 대상 지연 때 일시 정지.

### G6b TCP 업무 중계 (A05, 04 U66)

- **기술(U73):** Camel Netty + Netty 4.2 표준 디코더·`SslHandler`·`IdleStateHandler`(§3.6).
- **자체 개발:** 전문 코드로 거래 찾기, 응답 짝짓기, 연결 세대 차단, 결과 불명 판정.
- **금지:** 자체 소켓 루프·TLS, 이벤트 루프에서 기다리기, 최대 길이를 확인하기 전 버퍼 할당, 업무 전문으로 상태 확인, 결과 불명 자동 재송신.
- **검증:** P02 TCP · P13.

### G6c 파일·DB·스케줄 (A05·A14, 04 U69)

- **기술:** Spring JDBC·HikariCP·`CronExpression`, Camel File·`sftp:`, JSqlParser, StAEDI, Boot Mail(§3.7).
- **자체 개발:** 청크 루프·선점·레코드 결과 반영·회차 확보·근무일 정책.
- **경계:** 실행 상태의 권위는 `job_run`·`job_run_record`·`job_run_file` 하나다. 계약은 [핵심 엔진 §8](core-engine-design.md#8-거래-실행-계약--처리-단계파일db스케줄재처리-04-u69u89).
- **검증:** P12.

### G7 거래 기록·저널·적재·통계 (A15·A16)

- **기술:** 내장 Artemis(NIO 저널), Jakarta Messaging 3.1, JCK(내용 암호화), Spring JDBC batch.
- **자체 개발:** 기록 형식, 적재 트랜잭션(멱등·통계), `BOOT` 표시와 UNKNOWN 확정, 결번 대조, `recover`·`import` CLI, 관측.
- **금지:** 기록 버리기(진단 로그 제외), 저널 통로 거래의 DB 쓰기, DB commit 전 JMS 확인, Artemis 네트워크 acceptor, `journal-sync-*`를 끄기, 메시지 만료·자동 폐기.
- **검증:** P07.

### G8 비동기 작업·Callback·Polling (A14)

- **기술:** PostgreSQL `FOR UPDATE SKIP LOCKED` 큐, 임대·세대 번호, JDK `ScheduledExecutorService`, `CronExpression`, `RestClient`(Callback 전용 풀).
- **흐름:** 접수 트랜잭션 → 202 → worker 선점 → 실행 → 결과 기록 → 전달. 임대가 끝나면 다시 선점하고, 결과를 모르면 UNKNOWN으로 두고 자동으로 다시 실행하지 않는다.
- **예약:** 시간 창은 스냅샷으로 판정하고, 한 번 실행할 작업은 `operation_job.available_at`, 반복은 `CronExpression`으로 다음 작업을 등록한다. 외부를 부르는 작업은 보내기 직전에 세대 번호를 다시 확인한다.
- **라이브러리를 쓰지 않는 이유:** Quartz는 상태 표 11개와 별도 풀이 기존 큐와 겹치고 UNKNOWN·세대 번호가 없다. JobRunr은 공개판이 LGPL이고, db-scheduler는 결과 불명과 통신 설정 용량을 다루지 못한다.
- **검증:** P06.

### G9 암호·키 (A11)

- **기술:** JCK(AEAD·HMAC·OTP), JDK JCA/JSSE, Bouncy Castle(PEM·CSR 범위), Spring Security Crypto(Argon2).
- **금지:** 자체 암호 알고리즘, 키 원문 로그·재조회.
- **검증:** P04·P07.

### G10 운영·관측·Health·알림 (A18·A19)

- **기술:** Micrometer, Boot `ApplicationAvailability`·`HealthIndicator`, JMX MXBean, HdrHistogram, `RestClient`(전용 풀), Boot Mail.
- **자체 개발:** 인스턴스 상태 보고·명령 ACK(U57), 사건 전이·억제.
- **금지:** 관측을 위해 거래 경로에서 DB에 쓰기, 실시간 건수를 DB 전체 조회로 세기.

### G11 관리 API·UI (A02·A04·admin-ui)

- **기술:** Spring MVC, Jakarta Bean Validation, Jackson, POI SXSSF·Commons CSV, React 19·Ant Design 6·TypeScript·Vite. 차트·달력·편집기·서버 상태 라이브러리는 더하지 않는다(공통 컴포넌트로 만든다).
- **자체 개발:** 공통 요청 가드(U56), 화면 명세와 권한 카탈로그(`record-specs.ts`·`permissions.ts`).
- **금지:** 화면별 CRUD 복제, 화면 코드에서 역할 이름으로 판정, 운영 번들의 Mock·fixture.

### G12 설치·마이그레이션 (A01)

- **기술:** Flyway Community, Boot `ApplicationRunner`(같은 WAR의 CLI), pgJDBC.
- **금지:** 실행 중 DDL, 자동 clean·repair, 별도 설치 서버.

---

## 8. 개발 통제와 자동 검사

### 8.1 기술·구조를 바꾸는 절차 (AGENTS §1-7과 같음)

1. 해당 카드(§7)와 승인 기술(§2)을 확인한다.
2. 이미 고른 기술의 기본 기능 → 공식 확장 순서로 해결책을 찾는다.
3. 그래도 필요하면 변경 제안을 쓴다: 목적, 후보 비교(§1.2), 라이선스·SCA, 영향 모듈, 대안, 되돌리는 방법.
4. 사용자 승인을 받는다. 기존 라이브러리의 호환 보안 패치는 승인된 범위에서 적용한다. 신규 기술·비호환 변경·보안 정책 변경은 따로 확인한다.
5. 정본(이 문서·01 기술표·03·설정 참조)을 **먼저** 고친다.
6. version catalog·dependency lock·verification 메타데이터를 갱신한다.
7. ArchUnit·계약 시험을 갱신하고 구현한다.
8. SBOM·SCA·라이선스 검사와 회귀 시험 결과를 인계에 남긴다.

### 8.2 자동 검사 (CI 필수)

| 검사 | 도구 | 실패 조건 |
|---|---|---|
| 의존성 목록 | Gradle version catalog + dependency locking + `verification-metadata.xml` | 목록에 없는 좌표·버전 |
| 모듈 방향 | ArchUnit | [핵심 엔진 §1.8](core-engine-design.md#18-모듈-의존-방향)의 단계를 거스르는 import, 다른 모듈의 하위 패키지 import, 순환 |
| 엔진 경계 | ArchUnit | `gateway.core`가 Servlet·SCG·HttpClient·Camel·JDBC 타입을 import. HC5는 `adapter.http`·`shared.http`, Camel은 `adapter`에서만 |
| 금지 API | ArchUnit | `java.net.http.HttpClient`, `new Thread`, `Executors.newCachedThreadPool`, 상한 없는 큐, `Thread.sleep`, `System.out`, SCG 비공개 패키지, §2.2의 '들이지 않는다' 패키지 |
| 계약 | JUnit 계약 시험 | 관리 API 스키마와 DTO·권한 카탈로그 불일치, 저널 기록 형식의 이전 번호를 읽지 못함 |
| 설계 | `docs/tools/verify-*.py` | 정본 사이의 불일치, 끊어진 링크 |
| 공급망 | CycloneDX SBOM, OSV-Scanner로 제품·시험 Gradle 잠금, 빌드 플러그인 잠금과 npm 잠금의 직접·전이 의존성 검사, 라이선스 허용 목록 | 알려진 취약점, 누락된 검사 결과, 금지 라이선스 |
| 화면 | `npm run build` + 누출 검사 | 운영 번들에 Mock·fixture·검토 계정 |

검사마다 일부러 규칙을 어긴 예제를 두어 검사가 실제로 실패하는지 확인한다.

### 8.3 버전 관리

- 버전은 Boot·Spring Cloud·Camel BOM과 version catalog 한 곳에서 관리한다. 새 버전이라는 이유로 올리지 않고 BOM 조합으로 검증된 정식 버전만 쓴다.
- 공개 저장소의 `JAG dependency security`는 main 잠금 변경 시와 매주 월요일 07:17 KST에 실행한다. 수동 실행도 가능하며 통합 시험의 선행 검사로 재사용한다.
- 작업 재개·의존성 변경·공개 전에 운영과 빌드 의존성을 공개 보안 공지와 대조한다. 분기마다 지원 종료도 확인한다. 호환 보안 패치를 버전 카탈로그에 고정하고 적용 후 실제 해석 버전을 다시 검사한다. 배포 전 통합 회귀와 공급망 검사 결과를 확인한다.
- Artemis가 사용하는 Commons Configuration은 2.15.1로 제한한다. 빌드 경로에서만 Guava 33.7.2-jre와 Commons Lang 3.20.0을 사용한다. 제품 Commons Lang은 BOM과 잠금으로 관리한다. 세 구성 요소는 Apache-2.0이며 보안 패치 변경 시 기존 잠금·검증 파일과 카탈로그를 한 단위로 관리한다.
- 유지보수가 끝난 기술은 영향 분석 → 후보 비교(§1.2) → 승인 → 정본 수정 순서로 바꾼다.

---

## 9. PoC와 수용 기준 요약

전체 PoC 목록과 시점은 REQUIREMENTS가 원천이다. 아래는 이 문서의 결정을 확인하는 PoC다. 모두 아직 실행하지 않았다.

| PoC | 확인하는 것 | 합격선 |
|---|---|---|
| P01 | 빌드·BOM·WAR·공급망 | Boot 4.1 + Spring Cloud 2025.1.2 이상 + Camel LTS + Tomcat 11 외부 WAR 기동, SBOM·SCA·라이선스 통과 |
| P02 HTTP | SCG MVC + 가상 스레드 | §3.4 |
| P02 메시징·TCP | Camel 경로 | G6·G6b |
| P03 | 스냅샷 동기화 | 세대 섞임 0, 놓친 신호 복구 |
| P05 | 전역 한도·DB 예산·Bucket4j | 1·2·3대와 그 이상의 경합에서 초과 0, 연결 예산 안 |
| P07 | 저널 무손실 | §5.11 |
| P12 | 처리 단계 실행 | §3.7 |
| P13 | Camel 선택 결합 | §2.5 |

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

**채택 금지:** 실험·인큐베이팅 단계, 유지보수 중단, 개인 단독 유지 수준, 프레임워크 내부(비공개) API 의존, 프레임워크 소스 포크·수정.

---

## 2. 기술 결정표 — 채택 / 보완 / 유지 / 제외 (04 U59)

| 영역 | 결정 | 내용 | 확인 수준 |
|---|---|---|---|
| HTTP 중계 기반 | **채택(변경)** | **Spring Cloud Gateway Server Web MVC**를 HTTP/HTTPS 라우팅·중계·Predicate·Filter 기반으로 쓴다. 이전 "자체 Servlet Async + HC5 Async 중계" 기본안을 대체 | 공식 확인: 동적 목적지·사용자 Predicate/Filter·Servlet 컨테이너 대상 (§3.1). PoC 필요: 송신 client·대용량 streaming·성능 |
| 실행 모델 | **채택(변경)** | Java 25 가상 스레드 + Servlet blocking I/O. 업무 Connector에 Tomcat `StandardVirtualThreadExecutor` | 공식 확인: Tomcat 11 executor 문서. PoC 필요: 고정(pinning)·메모리·p99 |
| 비동기 I/O(WebFlux·Servlet Async+HC5 Async) | **제외(필수 아님)** | Non-blocking은 요구사항이 아니다(사용자 지시). SCG WebFlux는 Netty 기반 reactive 재작성이 필요해 제외. Servlet Async+HC5 Async는 가상 스레드 모델이 P02 수용 기준을 못 넘을 때만 재검토 | 결정 |
| 자체 Gateway 엔진 | **제외(조건부 fallback)** | §3.4의 반증 조건이 실측으로 성립할 때만 해당 부분(송신 handler)만 자체 구현. 엔진 전체 자체 개발 금지 | 결정 |
| 송신 HTTP client | **변경(HC5 classic + Spring RestClient)** | Apache HttpClient 5 **classic** 연결 풀·TLS·timeout을 `HttpComponentsClientHttpRequestFactory`로 Spring `RestClient`에 연결. 업무 송신(SCG)·Health·Callback·OAuth·알림 송신이 같은 방식을 쓰고 용도별 풀만 분리. HC5 Async는 제거 | PoC 필요: SCG 송신 경로의 RequestFactory 결합(문서 미기재) |
| 장애 격리 | **유지+보완** | Resilience4j Core: CircuitBreaker(장애 대상 자동 차단)·Bulkhead(semaphore, 인스턴스별 동시 거래)·**Retry(전송 증거 predicate 조건, 신규 사용)** | 결정; P02/P05 실측 |
| 인스턴스별 호출량 제한 | **채택(신규)** | **Bucket4j core**(로컬 메모리 토큰 버킷, 복수 bandwidth 예: 초당·분당 동시 적용). SCG MVC도 RateLimiter 필터에 Bucket4j를 통합(생태계 근거). 노드 로컬 빠른 거절 전용 | P05 실측 |
| 엄격 전역 한도·일/월 한도 | **유지(PostgreSQL 자체)** | 엄격 이동 구간(rolling hard cap)·quota·동시 lease는 PostgreSQL 짧은 transaction. 토큰 버킷은 이동 구간과 의미가 달라(버스트 허용) **전역 보장 수준을 완화하지 않기 위해** 대체하지 않는다. 노드 예약 예산(DB 왕복 감소)은 기존대로 strict rolling·epoch·UNKNOWN·회수 증명 전 비활성, P05 비교 후보 | P05 |
| 부하 분산(대상 선택) | **유지(JAG `TargetSelector`)** | Spring Cloud LoadBalancer 비교 후 제외: 선택 API가 Reactor `Mono` 기반(blocking 스택에 Reactor 추가), 기본 인스턴스 목록 캐시 TTL이 snapshot 즉시 반영과 충돌, standby·우선순위 그룹 미지원으로 어차피 사용자 supplier 필요, 절감 코드가 RR·가중치 계산 수십 줄. JAG는 snapshot 목적지 + JAG Health + Circuit 상태로 선택 | 결정 |
| 업무 예약 실행 | **유지·단순화(Quartz 제외)** | 서비스 통제 등 **시간 창**은 snapshot 데이터(시작·종료)로 컴파일해 요청마다 현재 시각과 비교 — 발화가 없으니 누락·중복 실행·클러스터 조정이 없다. 한 번 실행할 예약 작업은 기존 DB 영속 큐 `operation_job.available_at` + lease·fence(재기동 복구·클러스터 단일 실행 내장). 반복 규칙은 Spring `CronExpression`으로 다음 시각을 계산해 다음 작업을 등록. 내부 주기 작업은 `ScheduledExecutorService` + `pg_try_advisory_lock`. Quartz JDBC JobStore는 테이블 11개·별도 스레드 풀·misfire 의미가 기존 큐와 중복 | 결정 |
| 거래 기록 | **변경** | 거래당 DB commit → **로컬 내구 저널(fsync 그룹 커밋) + 일괄 DB 적재**. 유실 0, 적재 지연 허용 (§5) | PoC 필요: P07 무손실 장애 주입 |
| 저널 저장 방식 | **채택(신규)** | **내장 Apache ActiveMQ Artemis**(Spring Boot embedded 모드, in-VM만, NIO 저널 fsync·그룹 커밋, page·디스크 상한 차단·재전달). Chronicle Queue·SQLite·외부 broker 제외, 자체 FileChannel 저널은 P07 fallback (§5.4) | 결정; P07 |
| DB 적재 | **유지(JDBC batch)** | Spring JDBC `batchUpdate` + pgJDBC `reWriteBatchedInserts`. 목표 미달 시 pgJDBC `CopyManager` → staging → `INSERT … ON CONFLICT` 비교 | PoC 필요 |
| API 사용 통계(U55) | **변경** | 메모리 recorder 대신 **저널 적재기가 같은 DB transaction에서 hourly upsert**(정확·멱등). `api_usage_gap`은 저널 손상 구간 기록용으로 의미 변경 | 결정 |
| 메시징 | **보완(변경)** | 원시 `kafka-clients`/`amqp-client` 직접 루프 → **Spring for Apache Kafka / Spring AMQP** listener container(수동 ack·pause/resume·동적 생성) 사용. 원시 client는 그 하부로 유지 | PoC 필요: 동적 생성·수동 완료·재연결 |
| 입력 검증 | **보완(신규)** | Jakarta Bean Validation(Hibernate Validator, Boot BOM)으로 DTO 형식 검증; 교차·권위 규칙은 도메인 검증기 | 결정 |
| 상태 노출 | **보완** | Spring Boot `ApplicationAvailability`(Liveness/Readiness) + `HealthIndicator`로 준비 상태 모델 통일. LB용 경로는 업무 Connector 메모리 판정 유지(U57) | 결정 |
| 구조 강제 시험 | **채택(신규, test scope)** | ArchUnit — 의존 방향·금지 API·중복 구현 규칙 자동 검사 (§8) | 결정 |
| 공급망 | **채택(빌드 전용)** | Gradle dependency locking + dependency verification, CycloneDX Gradle plugin(SBOM), OWASP Dependency-Check 또는 OSV-Scanner(SCA), 라이선스 허용 목록 검사 | P01 도구 확정 |
| 분산 일관성·작업 큐·캐시·암호·OAuth·마이그레이션·Excel·UI | **유지** | T03~T07, T18~T21, T14, T11 그대로 (§7 카드에 재검토 결과) | 결정 |
| 검토했으나 제외 | 제외 | Quartz·Spring Cloud LoadBalancer(위 행), Resilience4j RateLimiter(Bucket4j와 목적 중복 — 하나만 사용), ShedLock·picocli(소규모 유지 주체; 기존 DB 작업 큐·Boot 인자로 충분), springdoc(T15 계약 시험으로 충분), Spring Batch(적재는 단일 loop로 충분, 메타 테이블 추가), pg_partman(DB 확장 설치 운영 부담), Chronicle Queue(§5.4), SCG CircuitBreaker/Retry/RateLimiter/LoadBalancer 필터(정적 route 설정 기반 — JAG 동적 설정과 이중 경로) | 결정 |

---

## 3. HTTP 중계 — SCG Server Web MVC + 가상 스레드

![거래 처리 10단계](../images/request-flow.svg)

### 3.1 설계 단계에서 확인한 사실 `[공식 확인]`

| 사실 | 출처 |
|---|---|
| `HandlerFunctions.http()`를 인자 없이 쓰면 `MvcUtils.GATEWAY_REQUEST_URL_ATTR` 요청 속성의 URI로 보낸다. "This allows for dynamic targets" | https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/java-routes-api.html |
| 4.1.7부터 `http(String/URI)`는 deprecated, `http()` + `BeforeFilterFunctions.uri()` 권장 | 같은 문서 |
| 사용자 `RequestPredicate`·`HandlerFilterFunction` 구현과 `PredicateSupplier`/`FilterSupplier` 등록이 공식 확장 API | https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/writing-custom-predicates-and-filters.html |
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

## 4. 실행 평면·스레드·풀·자원 모델

![장애 격리: Adapter마다 풀과 상한이 따로 있다](../images/isolation.svg)

| 실행 단위 | 스레드 | 상한·격리 | 실패 시 |
|---|---|---|---|
| 업무 수신(HTTP) | 가상 스레드(업무 Connector executor) | 노드 입장 semaphore, Adapter Bulkhead, HC5 풀 | 빠른 거절 503/429, 대기 큐 무한 금지 |
| 메시징 consumer | Spring Kafka/AMQP container 스레드(Adapter별 concurrency 설정) | prefetch·max.poll.records, pause/resume | TGT 지연 시 pause(backpressure), 원천 완료 보류 |
| 저널(내장 Artemis) | Artemis 내부 스레드(설정 상한) | 메모리 `max-size-bytes` 초과 시 page, `max-disk-usage`에서 send 차단 | send는 남은 deadline까지 대기 → 거래 거절. **버리지 않음** |
| 저널 적재기 | 플랫폼 1개/노드 | 전용 DB 풀 2 | backoff 1s→60s, 저널에 누적(유실 없음) |
| 설정 동기화·LISTEN | 플랫폼 2개 | 전용 DB 연결 2(LISTEN 1 + 조회 1) | 마지막 snapshot으로 거래 지속 |
| Tier A 권위 transaction(전역 strict·비동기 접수·멱등) | 업무 가상 스레드에서 호출 | 업무 DB 풀(Hikari, 노드 예산 내) + statement_timeout | fail-closed(신규 거절) |
| 관리 API | 관리 Connector executor(플랫폼, 제한) | 관리 DB 풀, 사용자당 동시 조회 2 | 관리 장애가 거래로 전파 금지 |
| 비동기 작업 worker | 제한 executor | DB 큐 SKIP LOCKED, lease | 재claim·UNKNOWN |
| Health·Callback·알림·OAuth 송신 | 용도별 HC5 classic 풀 + `RestClient` | 업무 풀과 격리 | 업무 영향 0 |
| 진단 파일 로그 | Logback AsyncAppender | 유한 큐, `neverBlock=true` | 버림 + 버린 수 계측 |

**DB 연결 예산(노드당 후보):** 업무 Tier A 10 · 적재 2 · 동기화 2 · 관리 5 · 작업 worker 3 = 22. 노드 수 × 22 ≤ PostgreSQL `max_connections` − 관리 여유. 정확 값은 P05/P07 측정 후 확정.

**금지 패턴:** 요청마다 스레드 풀·client·ObjectMapper 생성 · 무한 큐(`LinkedBlockingQueue()` 기본 생성자) · hot path 설정 SQL · `CompletableFuture` 기본 common pool에서 blocking · `Thread.sleep` 재시도 루프 · 가상 스레드 풀링 · catch 후 무시.

---

## 5. 거래 기록 수집·저널·DB 적재 (무손실, 지연 허용)

![거래 기록 저널과 DB 적재](../images/journal.svg)

### 5.1 원칙 `[결정]`

- **유실 0, 적재 지연 허용.** DB가 느리거나 멈춰도 거래 기록은 로컬 저널에 내구 보존되고 복구 후 적재된다.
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
| API 사용 통계 | 파생 | 적재 transaction 내 | `api_usage_hourly` upsert | 정책과 무관(전 거래 집계) |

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
| 메시지 키 | `node_id`, `boot_id`, `record_seq`(boot 내 단조 증가), `record_type`, `tx_id` | DB 멱등 키·결번 검사 |
| payload | 로그 정책대로 마스킹·JCK 암호화 후 기록 | 저널 파일에도 원문 비밀 없음 |

**인프라 전제:** 이중화 저장소(RAID1 또는 복제 볼륨), fsync를 지키는 쓰기 캐시(BBU/PLP). `jag setup check`가 경로 쓰기·fsync·여유 공간을 확인하고 이중화 여부는 운영자 확인 항목으로 표시한다.

### 5.5 적재기(loader)

1. 전용 플랫폼 스레드 1개가 **transacted JMS session**으로 메시지를 최대 건수·바이트·대기 시간까지 모은다.
2. **한 DB transaction**에서 수신 순서대로:
   - `transaction_trace`: `INSERT … ON CONFLICT (tx_id) DO UPDATE` — 수신 레코드가 루트를 만들고, 최종 레코드는 **결과 열이 비어 있을 때만** 채운다(순서·중복과 무관하게 멱등). Tier A 경로에서 동기 생성된 루트도 같은 규칙.
   - `transaction_attempt`·`transaction_step`·`transaction_payload_log`·인증/차단 사건: `INSERT … ON CONFLICT (node_id, boot_id, record_seq) DO NOTHING`. Tier A에서 동기 생성된 attempt는 `attempt_id`로 결과 열만 채움.
   - 같은 거래의 수신 레코드가 자식보다 먼저 기록되므로 FK 순서가 지켜진다.
   - `api_usage_hourly` upsert: 이번 transaction에서 **결과 열이 처음 채워진 trace**만 가산(`RETURNING`으로 판별) → 재전달 중복 0.
3. DB commit 성공 → JMS `session.commit()`(확인). Artemis가 확인된 메시지를 저널에서 정리한다(**DB 저장 확인 후 정리**).
4. **DB commit 결과 불명 또는 JMS 확인 전 종료** → 메시지가 재전달되고 ON CONFLICT·"결과 비어 있을 때만" 규칙으로 중복 0.
5. DB 장애 → `session.rollback()`, backoff 1s→60s, 메시지는 Artemis에 내구 보존(page 포함). 거래는 계속(저장소 위험 임계 전까지).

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
| `transaction_attempt`·`transaction_step`·`transaction_payload_log`·`operational_event`(인증·차단 kind) | `node_id`, `boot_id`, `record_seq` 열 + UQ(node_id, boot_id, record_seq) | 재전달 멱등 |
| `api_usage_gap` | `reason` 열 추가, `journal_gap`의 시간 투영 | 통계 화면 누락 표시 |

진행 위치는 Artemis 확인(ack)이 관리하므로 별도 체크포인트 테이블은 두지 않는다. 권한: 런타임 계정은 위 테이블 INSERT/UPDATE만(DELETE 없음), 적재기는 업무 DB 풀과 분리된 전용 풀(노드당 2)을 쓴다.

### 5.10 구현 골격 `[결정]`

| 클래스 (`transaction.journal`) | 책임 | 사용하는 공식 API |
|---|---|---|
| `TransactionJournal` (interface) | `append(JournalRecord)` — 반환 시 내구화 완료. 거래 코드가 쓰는 유일한 API | — |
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

client 원장(보낸 요청)·TGT 원장(받은 요청)·DB를 대조한다. 주입: send 전후·DB commit 전후·JMS 확인 전후 kill -9, 전원 차단(VM 강제 종료), DB 30분 정지 후 복구, 디스크 가득 참, 저널 파일 손상, 네트워크 단절, Tomcat 재배포(undeploy/redeploy).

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
- **자체 개발:** 권한 키 `메뉴ID:행위` 판정(U52), 보안 세대 epoch·세션 fence, 업무 Client·API grant 도메인, 서버 2차 검증 가드(U56) — 제품 고유 권한 모델.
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

- **자체 개발:** 다중 범위 원자 admission(API·Client·SRC·전체 동시 판정), quota·rolling hard cap, concurrency lease 회수 — 검증된 라이브러리 중 PostgreSQL 단일 권위로 다중 범위를 원자 처리하는 것이 없음(Bucket4j JDBC 확장은 버킷 단위 CAS·토큰 버킷 의미라 엄격 이동 구간과 다름).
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
- **기술:** Spring for Apache Kafka(`ConcurrentMessageListenerContainer`, `AckMode.MANUAL_IMMEDIATE`, pause/resume), Spring AMQP(`DirectMessageListenerContainer`, 수동 ack, publisher confirms), 하부 kafka-clients/amqp-client.
- **자체 개발:** 원천 완료 시점 규칙(TGT 확인 후 commit/ack), Adapter별 container 생성·중지를 snapshot에 연결.
- **금지:** 자체 poll 루프·재연결 로직, 자동 커밋(enable.auto.commit=true), 무한 prefetch.
- **검증:** P02 메시징 — 동적 생성/중지, rebalance 중 중복·유실, broker 재기동, TGT 지연 시 pause.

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
| P01 | 빌드·BOM·WAR·공급망 | Boot 4.1 + Spring Cloud 2025.1.x + Tomcat 11 외부 WAR 기동, SBOM/SCA/라이선스 통과 | 미검증 |
| P02 HTTP | SCG MVC + 가상 스레드 | §3.4 | 미검증 |
| P02 메시징 | Spring Kafka/AMQP container | G6 검증 항목 | 미검증 |
| P05 | 전역 한도·DB 예산·Bucket4j | 1/2/3/N 노드 경합 초과 0, 연결 예산 내, Bucket4j 로컬 한도 정확도·핫패스 비용 | 미검증 |
| P07 | 내장 Artemis 저널 무손실 | §5.11 | 미검증 |
| P03 | snapshot 동기화 | 혼합 세대 0, 누락 신호 복구 | 미검증 |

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
| 부하 분산 | JAG TargetSelector | Spring Cloud LoadBalancer | **제외(현행 유지)** | Reactor `Mono` API, 목록 캐시 TTL과 즉시 반영 충돌, standby 미지원, 절감 미미 |
| 업무 예약 실행 | ScheduledExecutorService | Quartz | **제외(현행 단순화)** | 시간 창 = snapshot 판정, 예약 1회 = DB 큐 `available_at`, 반복 = `CronExpression` — Quartz 기능이 기존 큐와 중복 |
| 거래량·동시 거래 제어 | Resilience4j + PostgreSQL | Bucket4j + Resilience4j + PostgreSQL | **채택(역할 분담)** | 로컬 호출량 Bucket4j, 동시 거래·차단 Resilience4j, 엄격 전역·quota PostgreSQL(의미 완화 없음) |
| Kafka 연계 | Spring for Apache Kafka | Spring for Apache Kafka | **채택(이미 반영)** | G6 |
| RabbitMQ 연계 | Spring AMQP | Spring AMQP | **채택(이미 반영)** | G6 |
| 개발 통제 | ArchUnit + Gradle locking | ArchUnit + Gradle locking | **채택(이미 반영)** | §8 |
| 로그 적재 전 저장 | 자체 FileChannel 저널 | Chronicle Queue / Artemis / 자체 | **Artemis 내장 채택**, 자체 저널은 P07 fallback, Chronicle 제외 | §5.4 — 가장 어려운 crash 일관성을 검증된 구현으로 대체 |
| DB 적재 | Spring JDBC batch | 유지 | **유지** | §5.5 |
| 장애 복구·정리 | 체크포인트 후 세그먼트 삭제 | DB 저장 확인 후 정리 | **채택** | DB commit 후 JMS 확인 → Artemis 정리 (§5.5) |

**변경 영향:** 01 §2.1.2 표, 03 §6.3.2(`journal_checkpoint` 제거, 키 `(node_id, boot_id, record_seq)`), configuration 저널 절, AGENTS 버전 줄(변경 없음), REQUIREMENTS I0·I2·P07 문구. UI 변경 없음(로그 설정 관리 적재 설정·인스턴스 '거래 기록 적재' 섹션은 저장 기술과 무관).

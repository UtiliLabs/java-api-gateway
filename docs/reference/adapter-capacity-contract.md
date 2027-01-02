# Adapter 용량 보호·운영 비용·확장 계약 (r112)

**현행 보완 원천 — C228~C237 및 C261.** 01 T23/OPS-002/SCP-007/API-001/TGT-001~008/HTTP-005/MTR-001~004/HA-006/OPS-004·007/ERR-004, 02 A.02~04/A.14/A.16/A.24, 03 §6.3~6.6/§7.27 및 기존 P05/P10을 구체화한다. 기존 96개 기능 ID와 19개 Java 모듈을 유지한다. 03 §6.3의 기본 48개 및 추가 11개 물리 원천을 따른다. 1차 수신·송신은 HTTP/HTTPS·TCP·Kafka·RabbitMQ의 16개 조합이다(04 U66). TCP의 연결별 진행 건수·프레임 길이·읽기 제한·세션 범위는 [핵심 엔진 §2.2.2](core-engine-design.md#222-tcp-adapter-실행-계약-04-u66), 공통 허가·대기·격리는 이 문서를 적용한다. TCP Health 점검은 별도 예산을 쓴다. 이 문서가 신규 요구의 현재 설계 원천이며 Word의 기존 해당 표현에 우선 적용한다. 나머지 Word 계약은 유지한다. `CAP-xx`는 기존 ID의 세부 추적 번호이지 독립 기능이나 별도 승인 권한이 아니다. 운영 수치 및 정확한 추가 schema key의 P10 확정 조건은 유지한다. §5.1~5.5는 01 T23/OPS-002/SCP-007 및 통합 표준 §3의 Memory-First 세부 실행 계약이다. 기존 5초/60+1 ring, 통계 DB 미사용, 엄격 전역 한도의 DB 권위는 유지한다.

## 1. 설정과 실제 제한의 단일 책임

| ID | 측정/설정 | 단위·권위·경계 | 입력 소유 / 기존 구현 책임 |
|---|---|---|---|
| CAP-01 | SRC 수신 연결 최대·accept backlog | 노드·listener별 TCP socket 수, 대기 socket 수. HTTP/2 동시 stream과 업무 요청은 별도. OS/Tomcat 실제 상한과 read/handshake/idle timeout 적용 | Adapter SRC 수신 설정의 기존 상속/직접 입력, adapter D03 |
| CAP-02 | TGT 송신 연결 최대·pool | 노드별 Adapter/pool 및 endpoint route의 연결 수; idle/leased/connecting, pool 획득 대기와 원격 처리 permit은 별도. HTTP/2 지원 시 stream별 제한 별도 | Adapter TGT 기존 pool 설정, adapter D03 |
| CAP-03 | SRC 업무 최대 동시 처리 | SRC별 진행 요청 수: 수신 admission부터 로컬 응답/물리 정리까지, 한 연결의 다중 요청도 각각 계산. 노드 로컬 자원 한도와 전역 승인 동시 한도를 모두 적용 | 호출량·부하 관리의 SRC scope + Adapter 정책 참조/허용 override, traffic D07 |
| CAP-04 | TGT 업무 최대 동시 처리 | Adapter/공유 그룹의 원격 실행 permit 합계. 노드·endpoint 로컬 bulkhead 및 연결 수와 독립. UNKNOWN도 원격 점유 포함 | 호출량·부하 관리 TGT/공유 그룹 scope, traffic D07 |
| CAP-05 | SRC 지속 rate/burst 및 기간 quota | 수신·인증 전 abuse 제한, 승인된 업무 admission/접수 quota, 재생 응답의 무차감 구별. TPS·burst·quota 단위 및 비용은 기존 01 MTR-002 | 호출량·부하 관리, traffic D07 |
| CAP-06 | TGT 최대 dispatch rate | 엄격 rolling 1초·60초 상한의 교집합(정책은 C246 확정, 실제 수치/물리 키는 P10), 시도 1회당 허가 1개. 재시도/Callback도 해당 실제 송신 경계에서 평가 | 호출량·부하 관리, traffic D07 |
| CAP-07 | 유한 대기 | 노드 로컬 queue 및 승인된 전역 WAIT 점유, 최대 건수·대기 ms·전체 deadline, queued와 running 분리. pool 대기·비동기 영속 큐를 합산 오표시하지 않음 | 호출량 정책 + 통신 정책 실효 timeout, traffic/adapter/asyncjob D03/07/08 |
| CAP-08 | 자원 안전 상한 | Header/Body/stream buffer, handshake, worker/executor, 메모리, 디스크, DB pool, 로그/export/Health/인증/배치/알림. 개별 한도와 노드 전체 예산의 교집합 | 설치/시스템 기존 안전 프로파일, bootstrap/operations 및 각 소유 D01/03/09/10 |
| CAP-09 | 공유 용량·서비스 격리 | 같은 승인 그룹의 여러 TGT/API 합산. 다른 그룹의 local bulkhead/queue/pool/예산 분리. 동일 IP만으로 그룹 자동 생성 금지 | 공통 정책에서 그룹 관리, TGT에서 기존 그룹 선택, traffic D07 |
| CAP-10 | 자동 제한·장애·복구 | NORMAL/WARN/LIMIT/OPEN/RECOVERING 및 Health/CB/수동 통제 독립 합성; 실제 fresh 측정·최소 표본·hysteresis·dwell | 호출량·부하 관리의 기존 임계·회복 설정; operations D10 / traffic D07 |
| CAP-11 | 강제 정리와 결과 확정 | 종료 신호, 로컬 자원 물리 반환, 송신 증거, 원격 결과/permit 반환을 서로 구분 | gateway/adapter D03, traffic D07, transaction D09 |
| CAP-12 | 변경·관측·비용 | 기존 후보/활성/실효값/출처/ACK/통제/알림/거래 추적, DB 설정 조회 0회 및 권위 상태 접근 구별 | configuration/operations D02/10, D11 UI, D12 회귀 |

### 1.1 적용 및 입력 규칙

- 필수 안전 한도는 상속 또는 직접 양의 정수(단위 명시)로 표현한다. `0=무제한`, 음수, overflow, 알 수 없는 enum, 승인 상한 초과는 거절. 대기 미사용은 명시 모드(REJECT)로 표현하며 큐 크기 0의 의미와 구별한다. 기존 선택 기능의 OFF는 해당 선택 기능만 비활성화하며 보호 자체를 제거하지 않는다. 기본 상속은 유효한 승인 시스템값이 존재해야 한다. 운영 숫자를 신규 확정하지 않는다.
- SRC/TGT/API/Client/그룹/환경/노드의 **각 범위가 소비하는 동일 단위의 제한을 모두 만족**해야 한다. 서로 다른 시간 창·비용·pool/stream/업무 permit을 단순 min 한 값으로 합치지 않는다. 동일 단위라도 공유 그룹 잔여와 단독 최대는 다르다. 거래 override는 상위 하드 상한을 완화할 수 없다. UI는 구성 상한·현재 잔여·적용 범위와 제한 원인을 별개로 표시한다.
- SRC의 수신 연결 설정과 TGT pool은 Adapter 소유, 공통 업무 한도/회복 조건은 `traffic_policy` 소유. Adapter에서 업무 정책 등록값을 복제 저장하지 않고 기존 정책 참조 및 허용 필드 override만 사용한다. 기본 적용 정책이 없는 안전 한도는 적용 거절. 변경이 기존 허가량보다 낮으면 신규 허가를 차단하며 기존 기록/lease를 초기화하지 않는다. 강제 종료는 §3 조건에 따르며 단순 한도 축소만으로 성공 중인 요청을 일괄 종료하지 않는다.
- 동일 공유 그룹이라도 SRC 요청 quota와 TGT dispatch count는 다른 축이다. 인증 이전에는 신뢰되지 않은 Client ID/Header를 전역 식별자로 사용하지 않고 listener/신뢰 프록시 기반의 bounded local abuse 제어만 수행한다. 임의 키의 무한 cardinality 금지.
- 설정 등록은 기존 후보 저장·검증·동기화·노드별 ACK를 사용한다. 사용 중 연결 변경은 준비→전환→drain으로 적용하고 중첩 세대의 peak 자원 예산 검사. 적용 실패 노드는 이전 활성/안전 격리 상태를 명시. 자동 제한은 런타임 상태이며 설정 revision을 임의 변경하지 않는다.

## 2. 수신→처리→송신의 단일 경로

```text
OS/Connector (연결·handshake·header 제한)
  → SRC local 입구/부하 방어 (대기·buffer·worker 예산)
  → snapshot 고정 + 인증/인가 + route/policy (기존 평가 순서)
  → SRC/API/Client quota·동시 admission
  → TGT/공유 그룹/노드 상태 및 유한 대기 (실행 permit 미보유)
  → 제한된 pool 획득·권위 dispatch 검사/permit·필수 attempt 기록
  → 송신 → 응답 또는 종료 → 로컬 반환 + 독립 원격 점유 판정
```

세부 순서는 01 §2.4 및 03 §7.27의 권위 트랜잭션을 따른다. **TCP(04 U66)도 같은 단일 경로를 쓴다.** OS/Connector 단계는 Netty 전용 이벤트 루프의 연결 수·CIDR·TLS handshake·전문 경계 상한(최대 프레임·프레임 시간)이 대신하고, 송신 단계의 pool은 대상 endpoint별 `FixedChannelPool`(연결당 처리 중 1건 기본)이며 대기 수·획득 시간 상한을 넘으면 빠르게 거절한다. 쓰기 버퍼는 `WriteBufferWaterMark`로 묶어 느린 상대가 heap을 잡지 못하게 하고, 재연결은 최소·최대 간격 지수 backoff로 폭주를 막는다([핵심 엔진 §2.2.2](core-engine-design.md#222-tcp-adapter-실행-계약-04-u66)). 실제 네트워크 I/O 중 DB lock을 유지하지 않는다. 다중 scope 권위 처리는 안정된 lock 순서/원자 검사로 부분 허가와 누락 반환을 막는다. 대기 중 실행 permit은 보유하지 않으며 이미 취득한 다른 예약도 상태·정리 주체를 추적한다. 대기 만료/클라이언트 disconnect/취소는 송신 직전 fence에서 다시 검사. 모든 일반 송신·비동기 worker·승인 실제 시험은 동일 안전 경계를 호출하고 Health/인증/알림의 측정·실행 예산은 업무와 분리한다. 대체 endpoint도 공유 그룹 등 모든 상한을 재검증하며 1차 지원 범위를 벗어난 우회 경로는 제공하지 않는다.

## 3. 차단·오류 응답·연결 종료 및 자동 복구

| ID | 발생 조건 | 요청/연결 처리 | 기록 및 재시도 |
|---|---|---|---|
| F01 | SRC TCP/handshake/accept backlog 포화, HTTP 파싱 전 | 신규 연결 거절 또는 안전 close; HTTP 응답 보장 불가 | listener/OS 관측, 집계; 업무 UID 미발급 시 거래 로그가 있는 것처럼 표시하지 않음 |
| F02 | 수신·인증 후 호출자/Client/API quota/rate 초과(미송신) | 표준 429, 안전하게 산출 가능한 Retry-After만. 연결은 정상 재사용 가능하면 유지 | 제한 scope·정책·실효값 및 reason, 업무 송신 0 |
| F03 | Gateway/SRC 실행 자원·TGT/그룹·pool·queue 포화(미송신), OPEN/통제 | 유한 대기 허용 때만 대기, 불가/만료 시 기존 503(통제 직접 응답은 승인 계약) | queue/running·제어 이유 구분, Retry-After 임의 추정 금지 |
| F04 | Header/Body 제한·slow request·handshake/idle/전체 timeout | 미송신·미commit·유효 HTTP일 때 기존 4xx/503/timeout 의미에 맞는 오류. 읽지 않은 본문 때문에 재사용 불안전하면 close; 응답 예산 소진 시 강제 정리 | 정확 reason, 송신 여부·실제 bytes 기록, 실제 상태 기준 |
| F05 | TGT 미송신 확정 및 연결 실패 | 승인된 retry/failover/남은 deadline 내에서만 재평가, 실패 시 기존 502/503 등 오류 매핑 | 시도별 원인, 무한 재시도 금지, 단순 연결 오류로 미송신 추정 금지 |
| F06 | TGT 송신 시작 후 timeout/부분 송신/응답 유실 | 미commit이면 504 등 기존 결과 불명 응답, HTTP/1.1 불안전 연결 폐기, HTTP/2는 가능한 해당 stream reset | UNKNOWN, 원격 종료 미확인 permit 유지. 자동 재송신·강제 해제 금지 |
| F07 | 응답 commit 이후 오류, stream 제한 초과 | 새로운 HTTP 상태·오류 Body 주입 금지; 해당 stream/연결 정리, 이미 전송된 bytes 표시 | 부분 전송·원격 결과 미확인 여부 독립, 성공으로 위장 금지 |
| F08 | 클라이언트 disconnect/관리 승인된 차단·종료 | 미송신 대기 즉시 제거, 진행은 기존 drain/안전 deadline; 응답 불가면 transport 취소·정리 | 로컬 완료와 원격 점유·업무 결과 분리, 다른 거래/stream 정리 금지(연결 전체 장애는 예외) |
| F09 | DB 권위/필수 기록 실패, generation fence 불명 | 신규 승인/송신 fail-closed; 기존 진행은 승인된 안전 종료/저널 계약 | 다른 노드의 허가를 로컬 counter로 대신하지 않음, 결과 재확인 |
| F10 | 임계치 초과·CB OPEN·노드 이상 | 범위 내 신규 차단, 대기 제거/만료 정책 적용, 필요한 진행만 F06~08 정리; 자원 예산 분리 | 원인별 이벤트·알림, 공유 OPEN과 endpoint CB 구분 |
| F11 | 임계 회복 | fresh 표본·dwell·hysteresis·제한된 probe/허가로 RECOVERING→NORMAL | 재유입 한도 유지, 반복 실패 OPEN, 수동 통제/승인 fence/UNKNOWN 점유 우선 |
| F12 | 제한 정책 축소·노드 증설/축소 | 현재 점유·기존 rate 이력 보존, 새 허가 차단 및 peak budget 검증; graceful drain | 무허가 초기화 금지, 기존 요청/원격 permit 별도 추적 |

**강제 종료의 필수 기준:** 요청/응답 단계별 deadline, idle/slow I/O, 크기·버퍼 상한 위반, 프로토콜 안전성 훼손, 사용 불가 연결, client disconnect, 승인된 긴급 통제 또는 시스템 자원 보호상 안전 응답 불가를 공통 종료 경계로 처리한다. 정상 HTTP 응답이 가능한 경우에도 제한된 응답 완료 시간/버퍼를 초과하면 물리 정리한다. 무한 대기·무한 재시도·무제한 응답 예약 금지. 종료 신호·소켓/stream 정리·executor/메모리 반환·로컬 permit 반환은 단회 완료 경계. 원격 업무 종료 증거 없는 전역 TGT permit은 UNKNOWN으로 유지한다. 기존 복구 권한/증거 승인 전 강제 반환 버튼 또는 자동 재실행은 제공하지 않는다.

**장애 전파 방지:** 업무·관리/OAuth·Health·로그/파일·비동기/Callback·알림·대량 조회/Excel 실행 예산을 격리하고 시스템 전체 CPU/heap/native/FD/DB pool/디스크 예산을 검증한다. 단일 JVM에서 물리 자원 완전 분리라고 주장하지 않는다. 노드 안전 제어/관리 응답의 최소 예약 용량 및 샘플링/집계 상한을 설계하고, 포화 때 낮은 우선순위 관리 작업은 제한한다(인가 우회 금지). 강제 JVM 종료를 정상 과부하 대응 수단으로 사용하지 않는다. 실제 부하와 다른 그룹의 지연·정상 처리 확인은 P02/P05/P09/P10/P11 및 D12에서 시행한다.

### 3.1 단일 컨테이너 장애 전파 방지 강화 (C261, CAP-01~12/F01~12/OP)

**최상위 불변식.** 단일 WAR/JVM·공용 실행 엔진을 기준으로 한다. 별도 JVM이나 Adapter별 executor 생성은 보호 계약의 대체 수단이 아니다. 모든 소비 자원에 유한 상한·소유자·최소 예약·반환 증거가 있어야 하며, 시스템 전체 hard cap과 승인된 엄격 전역 한도를 절대 초과하지 않는다. 장애 격리는 공유 CPU/GC/OS/디스크/DB의 물리 한계 내에서 검증할 목표이지 무장애 보장이 아니다. JAG-MTR-003/004의 강화이며 별도 엔진, 메뉴, 통계 DB 및 기능 ID를 만들지 않는다.

**원인 귀속 및 제어 키 (환경/노드·세대·경로·scope ID 포함).** 인증 전에는 신뢰된 listener/접속 경계의 bounded 입구 자원만 통제하고, 인증 후에는 승인된 immutable route 참조에 따라 Client→SRC→거래→Endpoint→TGT→공유 그룹에 해당하는 제한을 독립 검사한다. 메시징 소비 경로 및 관리/보조 작업은 별도의 lane과 key로 제어한다. 다음 표의 원인 범위는 상위 범위 자동 확대의 근거가 아니다. 관측 누락/낮은 표본/정상 업무 오류는 다른 범위의 OPEN 근거로 사용할 수 없다.

| 원인 및 계측 주체 | 최소 차단 범위 | 상위 통제의 독립 조건 | 정상 업무 보호 |
|---|---|---|---|
| 검증된 Client의 abuse/quota/동시성 | 해당 Client | SRC 자체 socket/stream/worker 포화 증거 | 동일 SRC의 다른 Client 예약 유지 |
| listener/SRC 입구 연결·TLS·slow body | 해당 listener/SRC | 노드 실제 물리 포화 | 다른 listener 및 보호된 처리 lane 유지 |
| 거래 처리 버퍼·동시성·유한 대기 포화 | 해당 거래 | 상위 공유 자원 자체 고갈 | 같은 Adapter의 다른 거래 허가 유지 |
| Endpoint transport/timeout/Health 실패 | 해당 Endpoint CB | TGT 가용 Endpoint 전부 불능 또는 TGT 자체 자원 고갈 | 다른 Endpoint의 독립 상태/허가 유지; 대체 송신은 미송신 증거와 승인 계약 하에만 |
| TGT pool/원격 동시 처리 상한 | 해당 TGT | 그룹 합산의 독립 상한/측정 위반 | 다른 TGT 및 그룹 영향 금지 |
| 승인 공유 용량 그룹의 집계 상한/실제 장애 | 해당 그룹 | 노드 공통 hard cap | 동일 그룹만 제한; Endpoint/CB와 상태 합성, 그룹 밖 불변 |
| broker consumer lag/처리 포화 | 해당 consumer/partition 또는 Queue 소비 경로 | broker 연결/채널 자체 한도·노드 hard cap | Kafka pause/resume+poll 유지, RabbitMQ prefetch/consumer 제어; 무한 redelivery·임의 ACK/폐기 금지 |
| Excel·관리 조회·알림·진단·보조 작업 | 해당 기능/lane | 공통 관리 lane 실제 포화 | 정상 실시간 거래와 필수 감사/복구 예약 보존 |
| CPU·GC·heap·direct·thread·FD/socket·DB·queue·디스크 | 가장 큰 원인이 아니라 측정으로 귀속 가능한 소비자부터 | 노드 hard cap 위반 임박·귀속 불가의 안전 필요 | 보조 제한→귀속 범위 제한→필요한 신규 admission 제한; 기존 안전 종료/필수 기록·복구는 예약으로 유지 |

**상태와 복구 (MTR-004, CAP-10, F10~12).** 상태 key별 NORMAL/WARN/LIMIT/OPEN/RECOVERING과 `manual`, `security`, `health`, `breaker`, `fence`, `known`, `local/remote occupancy`를 독립 보관한다. 실효 허가는 적용되는 모든 범위 및 물리/권위 예산의 교집합이다. 자동 복구는 자신의 자동 상태만 변경한다. 인증 실패·요청 검증 실패·승인된 업무 오류·운영자 차단을 TGT transport 실패로 계수하지 않는다. HTTP 4xx/5xx 일괄 분류도 금지하고 원천 결과/통신 실패/대상 계약을 분리한다. 정상 호출 표본이 없는 경우 성공률 100%로 표시하지 않는다.

- 기존 관측 5초/60+1 ring 및 bounded 측정 사용. `window`, `minimumSample`, `sampleTTL`, `warn/limit/open`, `recover`, `minDwell`, `maxProbeInFlight`, `probeInterval`, `rampStep`, `rampDwell`은 기존 안전 프로파일에서 도출/상속; scope·지표별 단위/비율, 오류 분류, 설정 revision 및 유효 시각을 함께 고정한다. `recover < warn < limit < open`, 양의 유한 시간·표본·probe, 허용된 안전 상한을 검증한다. 정확 운영 수치는 기존 승인 P10/실측으로 확정; 임의 무한 기본값 금지. 관리자가 복잡한 값을 모두 직접 지정할 필요 없이 승인된 상속값을 우선 적용한다. 미설정 또는 잘못된 상속은 후보 적용 거절.
- **검증용 초기 프로파일 제안(운영 확정 아님):** 자원 사용률/포화율에 대해 WARN 60%, LIMIT 75%, OPEN 90%, 회복 40%, 관측 창 30초·TTL 15초·최소 20건·dwell 30초·복구 확인 동시 1건·단계별 1 permit 증가를 후보로 삼는다. 표본이 없는 hard cap/심각한 연결 장애는 별도 즉시 제한. 실패율·P95/P99·GC 등 다른 단위의 지표에 이 비율을 일률 적용하지 않는다. 기존 승인 프로파일이 더 엄격하면 기존값을 유지하며, 실제 자원/업무 기준선과 P10 승인 없이 이 후보를 배포하지 않는다.
- 단일 관측 세대/시각의 중복·역행·stale·다른 scope/boot/epoch는 회복 성공 근거에서 제외. 일반 threshold 평가는 유효 표본≥minimumSample 및 window 충족 후만 수행한다. 직접 측정된 hard cap/심각한 transport 장애(예: 사용 가능한 연결 0, 안전한 자원 반환 불가)는 중간 상태를 거치지 않고 해당 scope를 OPEN. 관측 공백 자체를 장애로 확대하지 않되 hard cap/필수 권위/안전 여부를 확인할 수 없는 영향 경로의 신규 허가는 차단한다. 기존 차단은 stale 관측으로 해제하지 않는다.
- NORMAL→WARN→LIMIT→OPEN은 지표 심각도에 따라 중간 상태 생략 가능. WARN/LIMIT 해제는 recover 이하·fresh·최소 표본·상태 dwell과 연속 안정 구간을 모두 충족한다. 안정 시작은 첫 유효 저압 표본 시각이며, 회복 임계 초과·최소 표본 미달·관측 TTL 초과 공백 시 초기화한다. 상태 체류시간만으로 NORMAL 승격을 금지한다. OPEN 체류 후 제한 probe 진입은 NORMAL 해제와 별개이다. OPEN은 새 복구 epoch를 생성해 RECOVERING에서 제한된 probe/실거래만 허용한다. probe는 실제 처리용량·승인·security·manual·UNKNOWN 점유와 동일한 상한을 소모하고, 전역 권위 필요 시 기존 lease/dispatch 계약 사용. 이전 epoch의 probe 성공·실패·압력·critical 표본은 현재 상태를 갱신하지 않는다. 현재 권위의 독립 물리 hard cap 및 실제 통신 실패는 probe epoch와 구분하며 즉시 안전 차단을 유지한다. source/scope/node boot/관측 창 및 소유권을 검증한 후 모델에 전달한다. 미완료 probe는 승격 근거 금지. 각 ramp는 별도 fresh 성공 표본·dwell·remaining budget을 만족한 뒤 bounded step으로 증가; 정상 승인 상한까지만 회복. 실패/심각한 압력은 OPEN 재전환하고 새 backoff/복구 확인을 예약. 단순 timer나 관리 조회가 OPEN을 해제하지 않는다. 노드·경로 복구 폭주는 공용 recovery lane과 jitter/동시 probe 상한으로 제한한다.

**자원별 예산 및 공정성 (CAP-01~09/11).** 각 요청은 resource vector(정수 단위, 추정 상한을 실제 사용과 보정)를 보유하며 대기/실행/송신/정리 단계마다 별도 owner를 가진다. local admission의 다중 자원 예약은 안정된 순서의 원자적 검사·부분 획득 시 즉시 rollback; 대기 중에는 실행/원격 permit을 보유하지 않는다. 기존 설정 캐시/세대와 물리 상한을 고정하고, 전체 deadline과 취소를 다음 단계마다 재확인한다. 각 자원마다 전체 사용량, lane별 상한 및 다른 lane의 미사용 최소 예약을 보호한다. 예약을 이미 소비한 자원은 이중 차감하지 않는다. §3.1의 아래 실행 허가·반환 규칙을 단일 원천으로 사용한다. 정상 업무끼리는 승인 scope별 유한 동시성/queue 및 가중 공정 허가(활성 경로 bounded cardinality, starvation 방지), 보조 lane은 정상 최소 예약을 소비하지 못한다. 자원 단위가 다른 값의 합산·한 값 min 처리 금지. 필요 없는 자원은 예약하지 않고 actual bytes/chunk 증분 예약; 정리 비용 사전 확보.

| 자원 | 소유권과 실제 해제 경계 | 격리·최소 예약 |
|---|---|---|
| Socket/FD, TLS handshake, HTTP stream | listener/Connector→연결/stream close 확인; handshake 전 거래 ID 가정 금지 | listener별 연결/handshake rate/동시성 + 전체 FD; HTTP/2 stream 별도 |
| worker, queue, timer | executor/task ticket·enqueue/dequeue/CAS/terminal | 공용 실행기+scope/lane별 bounded permits; 대기·실행 분리, 비차단 timer·가상 응답도 전체 budget 사용 |
| heap/direct buffers, 파일 | codec/stream/chunk byte ticket, 파일 owner; release 확인 | body/header/chunk·동시 aggregate hard cap; 저널 quota·디스크 여유와 실제 IO 비용 |
| TGT pool 및 원격 permit | 연결/stream 종료와 원격 종료 증거 독립; UNKNOWN 유지 | endpoint/pool/인증서 정책별 상한과 TGT/그룹 전역 lease; 실제 호출만 차감 |
| DB | Q0 설정 SQL 0, Q1~Q5 실제 transaction 및 pool checkout/return | 권위/필수 기록/복구 최소 예약; 관리 대량 조회 제한, lock을 I/O 중 보유하지 않음 |
| 로그/디스크 | 선택 로그와 필수 권위 기록 분리; 기존 bounded 저널/내구성 실패 처리 | 선택 진단·대량 export부터 제한, 필수 기록 실패 시 안전 차단(F09), 디스크 한도와 cleanup 예약 |
| OAuth/Health/알림/broker/관리 | lane ticket + 각 소유 모듈의 연결/queue/ack 관리 | 별도 제한된 lane, 관리 read/export/진단 먼저 감소; security/Health probe 폭주 금지; 필수 작업 최소 예약 |

노드 보호는 원인별 실제 관측 및 여유 예산과 hard cap을 조합한다. 과부하 시 비필수 보조/관리 조회/Excel/선택 진단을 제한하고 새 업무의 안전한 admission을 유지하다가 실제 공통 자원 고갈 임박 시에만 노드 전체 신규 수용을 줄인다. 회수/연결 종료·필수 기록·인증 필수 처리·복구 경로의 실행 예약은 기존 `bootstrap/operations`와 owner가 공동 계산하되 이미 소진된 물리 자원을 예약이라는 이름으로 추가 확보할 수 있다고 가정하지 않는다. JVM 재시작은 개별 업무 장애 처리의 기본 정책이 아니며 별도 기존 승인 장애/rolling 절차만 적용한다.

**거래 및 권위 (F01~12).** 미송신 요청은 기존 429/503 및 제한된 wait/deadline; handshake 실패는 HTTP/거래 ID 보장 불가. 송신 후 결과 불명은 504 등 기존 오류/응답 commit 정책, local cleanup 단회, 원격 lease 유지 및 UNKNOWN 경보. 검증된 종료 증거/최신 fence/권위 CAS 이전 원격 permit 반환 금지. 미송신 증거만으로 자동 송신 금지: 승인 retry/failover·남은 deadline·동일 정책 재검증 및 재시도 예산이 모두 필요. 송신 후 자동 재전송/허위 성공/로그 유실 금지. 메시징 offset/ACK/confirm·retry ownership은 기존 MSG-06~09를 유지. 가상 응답은 TGT 자원 미점유, Gateway 자원 벡터·기존 인증/미터링은 동일; 장애 fallback 금지. TLS handshake 및 회전 자원은 C260과 합성하고 선택적 보안 약화 금지.

**실시간 경로 및 비용 불변식 (C261 성능 보강).** 아래 표는 공통 실행기의 기존 CAP/MTR 처리 책임을 상세화하며 새 보호 엔진·카운터·저장소를 만들지 않는다. 정상 요청의 보호 비용은 전체 등록 수가 아니라 컴파일된 해당 경로의 제한 수 K와 실제 사용하는 자원 축 R에만 비례한다. K와 R에는 유한 승인 상한을 둔다. 핫 경로는 이미 선택된 immutable route의 직접 참조, 현 상태 bit/epoch, 기존 호출량 계수, 실제 실행 허가/반환 및 기존 관측 업데이트만 사용한다. 상태 판정/통계/집계·이력 직렬화/자원 분석은 별도 제한된 기존 작업에서 수행한다. 단, 실제 hard cap 및 긴급 fence는 해당 할당/송신 직전에 즉시 확인하여 평가 주기 사이에도 초과를 허용하지 않는다.


**핫 경로 허용 연산(전체 목록).** ① 캐시된 정책·보호 상태 확인 ② 기존 카운터 증감 ③ 실행 허가 획득·반환 ④ 장애 Endpoint 제외(기존 CB/Health 상태 참조) ⑤ 실시간 관측용 지연 분포 갱신(고정 구간, DB·네트워크 추가 0회). 거래 통계는 기존 최종 기록의 차원을 적재기가 읽는다(04 U59). 이 밖의 판정·통계·이력·자원 분석은 비동기 기존 작업으로 분리하고 거래당 DB/네트워크 추가 0건, 보호 엔진 자체 자원(메모리·작업 수·이벤트) 상한을 적용한다.

| 단계 | 핫 경로의 책임 | 분리된 책임 / 금지 |
|---|---|---|
| 경로 준비 (D02/D07) | 승인 scope 및 자원 핸들의 고정 순서·중복 제거, 설정 세대와 적용 ACK 확인 | 후보 컴파일/참조 검증에서만 전체 탐색. 요청 문자열·Header에서 임의 보호 key 생성 금지. |
| 수신 (D03/D07) | listener/연결/stream, 인증 후 Client/API, 크기·rate·동시성의 해당 제한만 검사 | 신규 DB 조회·외부 조회·전체 상태 순회·시스템 CPU/GC 직접 조회 금지. 기존 필수 Q1~Q5 권위·내구 호출은 별도 계수. |
| 실행 및 송신 (D03/D07) | 필요한 자원만 단계별 허가, 기존 Endpoint CB/Health/fence, 승인된 엄격 전역 허가, deadline 확인 | 정상 경로의 새로운 보호 lock·queue·timer 생성 금지. 원격 lease/dispatch의 기존 권위와 가상 응답 예외 경계 유지. |
| 응답 및 종료 (D03/D09) | 기존 실행 결과/지연 기록과 실제 자원 반환; 독립 원격 종료 증거 | 추가 전문 복사/문자열화, 매 거래 장애 로그/DB 저장, UNKNOWN 원격 점유 임의 반환 금지. |
| 비동기 관측 (D10) | 기존 bounded ring·카운터와 상태 전환 이벤트 사용 | 기존 공유 scheduler의 제한된 batch, monotonic clock, 고정된 관측 예산; 전체 설정 재생성 및 정상 pool 재연결 금지. |

**실행 허가·자원 반환 알고리즘.** lane별 예약과 전체 hard cap은 아래 불변식으로 정의한다. 자원마다 독립 단위 사용; CPU/GC 압력은 hard cap/실제 자원 상한과 별개의 비동기 피드백이다. Worker/queue/heap/direct/socket/stream/handshake/timer/target pool/DB/disk/diskIO/FD는 소유 모듈에서 실제 할당 크기와 제한을 확인한다. 자원 총량 T, lane i의 사용 U_i/최소 예약 R_i/최대 M_i, 신규 사용 x에 대해 `sum(U_i)+x <= T`, `U_i+x <= M_i`, `sum(U_i)+x+sum(j≠i,max(0,R_j-U_j)) <= T`를 만족해야 한다. `sum(R_i)<=T`, `R_i<=M_i<=T`, 음수/overflow/권위 불명 금지. 큐→실행 전환 시 실제 반환되는 대기 자원만 차감하고 아직 소유 중인 body/spool은 새 owner에게 인계 또는 계속 계상한다.

- 구현은 기존 exact permit/카운터를 재사용한다. 노드 전체 모니터 lock, 거래 전체를 직렬화하는 공용 lock, I/O 중 lock 보유 금지. 고정된 lane별 최소 예약 credit와 공유 잔여 credit를 자원별로 분할하여 합계가 T 이하임을 보장한다. 공용 잔여는 필요 시 제한된 shard에 사전 분배(합계 보존)하고 유휴 credit 재분배는 느린 경로에서 수행한다. 서로 다른 shard의 근사 합계로 엄격 상한을 승인하지 않는다. 외부 DB 권위는 기존 strict scope에만 유지하며 새로운 전역 통신을 추가하지 않는다.
- 요청은 준비된 handle의 안정 순서로 필요한 credit만 원자적으로 try-acquire한다. 하나라도 실패하면 획득한 local credit만 역순 반환하고 송신하지 않는다. 실패 이후 대기/재시도는 기존 제한된 queue 또는 즉시 거절 계약을 적용한다. 제한 없는 CAS spin/무한 retry 금지; 경합 시 빠른 거절/유한 대기. 공용 카운터가 병목이면 credit 분할을 조정하되 합계를 확대하지 않는다. 복수 자원 예약은 실행 관점의 전건 성공/실패, 중간 보유량 역시 hard cap 안에서 계상한다. 순차 설계 oracle은 이 불변식을 검증하는 도구이지 Java 동시성 구현을 의미하지 않는다.
- owner token은 node boot/요청 또는 작업 ID/단계/단조 generation의 조합으로 구별한다. 대기 WAIT는 유한 queue와 필요한 buffer만 소유, 실행 RUN으로 넘어가기 직전에 최신 fence/deadline/실효 scope 및 실행 credit 확인. 부분 획득 rollback과 대기 취소는 각각 실제 정리 후 단회 반환한다. RUN→송신 직전 권위·deadline 재검증, dispatch 상태 전이는 중복 송신을 방지한다. 실행 완료/취소/timeout의 경합은 terminal CAS로 단일 owner만 정리를 수행하고 실제 close/return 이전 credit 반환 금지. 이전 token, stale callback 및 이미 반환된 token은 현재 owner에게 영향을 주지 못한다. 원격 lease의 확정은 기존 DB/종료 증거에서만 수행한다.
- 정상 경로는 대기가 없으면 queue를 사용하지 않는다. 기존 유한 대기만 사용하며 lane/scope별 FIFO 및 순환 공정 허가를 적용한다. 차단된 scope head가 다른 정상 scope를 막지 않게 한다. 경로·lane별 최소 예약은 승인된 예산과 물리 자원 범위 내에서만 보장 가능하다. 스케줄러 활성 키 수, 회차별 방문·실행 수, 만료 정리 수에 상한을 두며 큐 전체를 매 요청 순회하지 않는다. 만료/취소의 전문·버퍼 정리는 실제 반환 후 계상한다.
- 새 설정은 기존 active 점유/UNKNOWN을 승계한다. 하향 한도 적용은 신규 admission을 먼저 막고 기존 실제 종료로 수렴한다. 기존/신규 세대의 credit 총합이 물리 상한을 초과하지 않으며 기존 연결이나 pool은 영향 정책 변경에만 선택적으로 교체한다.

**관측 실패와 상태 평가 비용.** 마지막 유효 승인 정책과 권위 fence가 확인된 경우에만 상태 관측 stale 시 `min(마지막 실효 허가, 승인 hard cap, 보수적 stale cap)`으로 제한한다. stale cap은 기존 안전 프로파일로 확정하고 미설정·불명은 해당 경로 신규 허가 0; OPEN·수동·보안·실제 포화·권위 불명은 stale fallback으로 해제하지 않는다. 확인된 현재 epoch의 복구 실패는 일반 최소 표본보다 우선하며 지연된 이전 epoch의 성공으로 복구 단계 승격 금지. 상태가 같으면 중복 이벤트를 만들지 않고 동일 장애의 선택 로그/알림은 기존 rate limit/coalescing으로 제한한다. 필수 감사·거래 기록은 기존 내구 계약으로 보존한다. 노드 관측·Health·probe는 공용 scheduler의 제한된 lane에서 수행, 중복 in-flight 금지, 실패 backoff/jitter·단계별 ramp 및 retry 상한을 적용한다. 정상 상태의 평가 빈도는 기존 관측 주기와 승인 정책 범위 내에서 낮게 유지한다. 보호 평가 CPU·worker/queue·heap/direct·상태 cardinality/ring·이력·Health/probe에 각각 유한 예산을 두고 포화 시 새 비필수 관측을 제한하며 마지막 유효 관측의 시각·품질을 명시한다. 보안과 정확한 허가는 근삿값/관측 오류로 우회하지 않는다. 보호 설정은 기존 승인 기본값 상속 및 허용 예외; 추천은 기존 관측의 읽기 결과로만 제안하고 후보·승인 없이 적용하지 않는다.

**정상 상태 성능 인수 (사용자 승인 목표, P05/P09/P10/P11/D12).** 기존 보호 기능이 유지된 비교 기준 A와 C261 강화 적용 B를 동일 JVM/장비/설정/데이터/부하·외부 대상/측정 도구 조건에서 비교한다. 비교용 변형은 QA에서만 사용하고 운영에서 보호를 우회하는 switch를 제공하지 않는다. 성공 처리량을 동일 offered load에서 비교하며 빠른 실패·차단·로그 유실로 TPS/지연을 개선한 경우 실패다. 독립 시험에서 JVM warm-up 후 A/B 순서를 교대, 최소 5쌍의 독립 측정(제안 방법; 변동이 크면 추가 반복) 및 분산/측정 오차·paired ratio의 보수적 상한을 보고한다. 단순 평균만 통과시키지 않고 동일 workload별로 목표와 정합성을 만족해야 한다. 오차 때문에 경계를 판단할 수 없으면 미검증으로 남긴다.

| 지표 | 고정 사용자 목표 | 판단 |
|---|---|---|
| 정상 성공 TPS 감소율 | ≤1% | `100*(TPS_A-TPS_B)/TPS_A`; 성공률·처리 결과도 비교 |
| P95 및 P99 응답시간 증가율 각각 | ≤2% | `100*(L_B-L_A)/L_A`; P50과 tail·오류 포함 별도 기록 |
| 보호 추가 거래별 DB 조회·외부 통신 | 각각 0건 | 기존 권위/내구 필수 Q1~Q5와 신규 보호 호출 구분, 실제 SQL/network 관측 |
| 반복 장애 자원 누수 | 0건 | owner/credit/pool/connection/thread/queue 및 heap/direct/FD의 정상 수렴, UNKNOWN은 실제 원격 종료 전 유지 |
| 보호 상태 데이터 및 보호 엔진 자원 | 무한 증가 금지·고갈 방지 | cardinality/ring/queue/시간/CPU/heap/direct/worker/Health/probe·이력의 설정 상한과 정리 증거 |

시험은 정상 최대 처리량, 고속 소량/대용량 전문, 연결/동시 요청 집중, 다수 SRC·Client·거래·TGT, 특정 SRC/TGT 장애 중 무관 업무, Kafka/RabbitMQ 부하 중 HTTP, 복합 장애, 반복 차단·복구, 보호 엔진 지연/오류, CPU/Heap/GC/Direct/DB Pool, 로그 및 Health 폭주와 기존 전체 회귀를 포함한다. 각 시나리오의 성공률/TPS/P50/P95/P99/CPU/heap/direct/GC/Lock 경합/객체 할당량/자원 반환 및 정합성 증거를 남긴다. 장애 업무 외의 정상 업무는 동일 조건 정상 기준선·승인 SLO와 비교; 물리 한계의 영향을 명시한다. 목표 실패는 원인 분석→소스/아키텍처 수정→표적 시험→전체 회귀로 해결하며 보호 제거·임계 완화·목표 임의 변경 금지. 불가피한 목표 변경은 사용자 승인 전 미달이다. 이 실물 시험은 개발 후 필수 수용 조건이며 A 설계 관문 분자·분모로 계산하지 않는다.

**설계(A) 및 개발 후 독립 수용(P/D).** 같은 workload·구성·시간/노드 조건의 정상 기준선과 장애 주입 중 정상 업무군을 분리하여 성공률/TPS/P95/P99, dropped/timeout, 각 자원 peak/반환, 원격 UNKNOWN/lease, DB Q0/권위·로그 및 데이터 정합성을 비교한다. 실제 기준 허용치는 승인 SLO/P10/실측으로 고정하고 측정 전에 명시; 누락/표본 부족은 미검증, 평균만 합격 금지. 부하 시험은 단일 컨테이너로 SRC·Client·거래·Endpoint·TGT·공유 그룹·consumer·관리 각각 및 조합, 반복 장애/복구 폭주/대용량/누수/재시도/UNKNOWN/로그 적체/DB·디스크 압박을 포함. 안전 불변식(무관한 scope의 자동 차단 없음, 무권한 재전송/허위 성공/잘못된 lease 반환/필수 기록 유실 0, 각 자원 hard cap 위반 0)을 검증한다. 정상 거래의 강화 순수 부담은 위 사용자 승인 1%/2%/2% 목표를 변경 없이 적용한다. 장애 중 정상 업무의 별도 미확정 SLO·운영 수치만 P10에서 승인·고정한다. A는 원천/상태/자원 소유/권위/API/UI·오류 및 정적 모델·업무 조작 검수, 실물 TLS/HTTP/broker/DB/GC/OS 및 장애 성능은 P02/P05/P09/P10/P11/D12. 산술/가정 모델로 완전 격리·SLO를 선언하지 않는다.

## 4. 관리자 UI — 기존 화면에서 끝까지 처리

02 화면·행위에 용량 정보를 더하는 규칙이다. [화면 설계안](adapter-capacity-preview.html)은 예시 숫자로 조작해 보는 독립 시안이다. 운영 콘솔은 기존 디자인 토큰/공통 컴포넌트를 사용한다. 화면 단위로 기능을 추가하고 전체 메뉴를 복제하지 않는다.

| 진입 / 기존 ID | 화면 정보와 조작 | 후속 연결·보호 |
|---|---|---|
| Adapter 관리 (`adapters`, ADP-11/12/16/17, 04 U79 통합) | 기본 목록 기존 열 유지. 상세/등록/수정에 '연결 및 처리 한도' 구획: 연결 수·노드 범위, 정책 검색 선택, 실효 업무 한도·출처·현재/후보·적용 상태. 기본값 상속을 먼저 표시하고 상세 설정은 펼침. TGT endpoint pool·Health는 기존 부모 팝업 유지 | 정책 ID→호출량·부하 관리 상세(traffic.read); 권한 있는 경우만 편집/신규. 원래 입력·스크롤·목록 필터 보존해 복귀. 소속 거래 표/별도 메뉴 금지. |
| 호출량·부하 관리 (`traffic-control`, UI-14-05/07, MTR-06/07/09/10/11/12) | 기본 검색 3개 유지. 상세·등록: 적용 범위, 지속 rate/burst 또는 rolling, quota, 동시 실행, 대기, 공유 그룹, 자동 제한/복구 구획. 적용 조건에 따라 입력 숨김/비활성 이유. 검증은 적용 범위/상위 한도/변경 영향·오류 미리보기, 실제 송신 없음 | 후보 저장과 운영 적용 분리. 기존 MTR-COPY 복사/중지·삭제/Excel 적용표 유지. 정책 참조 변경 영향 확인 및 기존 승인 필요 시 재승인. |
| Adapter 운영 상태 (UI-05-09, A.14 내부) | 연결/업무/대기/dispatch 각각 현재값/한도/단위와 범위. 전역/노드 관측 구분. 포화·자동 제한·CB·수동 통제·UNKNOWN 별도 상태, 시각/결측/원인. C261 공통 조회: scope/대상/실효 임계값·자원 사용·발생 시각/지속·영향 거래·다음 복구 확인·복구 및 재차단 이력. 읽기 권한·환경·관측 TTL 검증. 노드 상세 기존 팝업 | 해당 정책·거래·인스턴스·서비스 통제 연결, 범위/기간/권한 유지. 운영 상태에서 직접 정책 저장 금지. |
| 대시보드 (`dashboard`, MON-01~03) | 기존 TGT 송신 TPS·종결건수 차트와 자원 차트 유지. 하단 Adapter 장애 우선 상태에 포화 사유 표시, 수신/허용/차단/원격 결과 불명 등 상세 지표는 Adapter 운영 상태에 표시. 내부 5초 관측, 화면별 자동 갱신 기본 켜짐(공통 코드 REFRESH_SECONDS 차트 초기 5초·STATUS_SECONDS 상태 초기 30초, AUTO_CHART·AUTO_STATUS 개별 설정) 및 수동 갱신 독립, 누락을 0으로 합산하지 않음 | 어댑터 상세·거래 오류 조회로 연결, 모니터 권한 및 로그 조회 제한. |
| 서비스 통제 관리 (`service-controls`, A.16 SVC-04/07) | 기존 계획 점검/긴급 통제. 현재 자동 제한과 수동 통제의 독립 원인·적용 범위·진행 영향·노드 ACK. 새 통제 버튼이나 권한을 만들지 않음 | 종료/해제는 자신의 통제만 해제, 다른 OPEN/한도/UNKNOWN 상태 유지. 강제 permit 반환/임의 retry 금지. |
| 알림·거래·설정 적용 이력 | 기존 알림 설정의 허용된 이벤트/수신 규칙 사용. 과부하/복구 reason과 시각/범위, 거래 단계/attempt/종료와 결과 불명, 적용 generation/ACK | 누락된 이벤트 유형·정확 코드가 있으면 공통 카탈로그/P10에서 확정. 알림 중복 억제/자원 한도; 미결 발송 주기 추정 금지. 로그 OFF여도 필수 권위 사건 보존. |

**공통 조작:** 서버 인가 read/create/edit/clone/validate/retire/export 등 기존 행위의 승인 범위만 사용. 복사등록은 새로운 ID와 기존 허용 설정값만, 비밀·활성 상태·운영 이력·rate/lease·통제 상태 미복사. 기존 대상에 승인된 Excel 양식은 새 허용 필드를 동일 DTO/schema/단위/상속 의미로 추가하며 import 전 검증·행별 오류·전건 원자 후보 저장·비밀 제외. 신규 Excel 대상 여부나 권한을 임의 확대하지 않는다. 현재값/후보값/실효값은 비교 표시, 422 입력 유지·409 재조회·403 보호 제거·응답 유실 결과 조회. 배포 버튼은 실제 권위 확인까지 성공 표시 금지. 검증·동기화·오류·복귀는 `CandidateActions`, `DetailFields`, `RecordFrame`, `Feedback`, `RecordsTable` 등 재사용.

## 5. DB/API/캐시 및 확장 규칙

- 설정의 유일한 물리 원천은 `config_object/config_version` 및 `config_reference`/release 계열. 기존 `target_adapter.max_connections` 논리 필드 및 SRC typed 수신 한도, `traffic_policy`의 rate/concurrency/queue/timeout/breaker/size/retry 구성 재사용. 신규 필드의 기존 key 충돌/단위/이관 호환성, JSON Schema·SQL CHECK·허용 override·환경 기본값은 P10에서 확정한다. 새 테이블/중복 컬럼/별도 정책 엔진 금지. 노드 물리 연결·stream·queue의 실제 admission 카운터는 로컬 정확 제어 권위, 별도 집계/표출은 bounded 메모리 관측(전역 허가 비권위), 전역 `rate_counter/concurrency_lease`는 기존 DB 권위. 원격 종료 증거·attempt/fence를 기존 원천에 연결한다. 기존 MTR-002 비용/시간 단위와 UNKNOWN 승인 조건을 해제하지 않는다.
- 읽기 DTO: 대상 ID/종류, scope, 정책 참조/revision, 설정값/상속 여부/실효값·출처/단위, 관측값/시각/노드 boot/generation/품질(STALE/미관측 포함), 제한 사유 및 허용 조작. 쓰기 DTO: 허용 설정·참조·base revision/digest만. 사용량/실효값/권한/보호/lease/ACK는 서버 권위 값이며 입력으로 받지 않는다. 기존 거래 경로·권한 사용, 새 wire key와 정확 코드 확정 전 구현 금지.
- 정적 설정·참조·임계값은 후보 준비에서 검증/컴파일해 immutable snapshot에 캐시. hot path 설정/정책 DB SELECT 0회. 로컬 hard ceiling은 빠른 선차단으로 비싼 권위 접근 감소. 승인된 엄격 전역 rate/lease/fence/필수 쓰기는 DB 원자 계약 유지. 관측 집계는 bounded memory, 배치/주기적 표출; 매 요청 UI polling/DB 통계 저장 금지. 샘플링은 선택 진단에 한정한다. 거절 이력·필수 사건·권위 증거는 건별 보존한다. 장애 알림/Health/관리 API의 rate/timeout과 cardinality도 제한.
- **기능 추가 비용:** 기존 gateway 실행 순서/traffic admission 인터페이스를 유지하고 adapter transport가 protocol capability(연결·stream·취소·종료 증거)를 제공. 새 정책 종류는 소유 모듈에 typed evaluator/schema/검증/표출/Excel/이관/테스트를 추가; 공통 실행기·DTO·관리 UI를 통째로 복제하지 않는다. 실제 두 사용처가 없으면 범용 프레임워크·별도 서비스·Redis/MQ를 추가하지 않는다. 미래 TCP 업무는 별도 승인 후 listener/framing/codec·업무 종료 확인 capability 추가; 현재 TCP Health 외 구현 금지.
- 변경의 사전 영향 검수: ① 요구/단위/기본값/상속 ② 실행·실패·자원 수명 ③ 원천/버전·거래/인가 ④ 목록·상세·등록·수정·복사·Excel·미리보기·적용/복귀 ⑤ 로그·관측·통제/알림·복구 ⑥ 설치/업그레이드·문서·시험. 해당 없음은 근거를 기록하고, 누락/중복/운영 수작업 증가 시 변경 범위에서 해결. 공통 구조 개선은 영향을 받는 업무 전체 회귀. 기존 정상 설정·공개 API·권한은 승인 없는 변경 금지.

### 5.1 메모리 우선 실행 아키텍처 (C231)

```text
                    PostgreSQL (기존 권위 원천)
        설정/승인/세대 ── commit 신호 ──► 준비·검증·ACK
              ▲                                │ atomic swap
              │ 필수 권위만                      ▼
 SRC → gateway → RuntimeSnapshot + local admission → TGT
       │           정확 계수 / 허가·반환       │
       ├── 원천 거래/attempt/필수 감사 ──► 권위 기록·저널
       ├── 선택 파일/DB 로그 ───────────► 별도 유한 sink
       └── 메모리 counter/histogram ────► 5초 sampler / ring
                                              │
                                 보호 내부 경로 / node cache
                                              │
                           Admin UI · 장애 판단 · 알림 · 파일 집계
```

| ID | 상태 종류 | 메모리 / DB 책임 | 수명·갱신 |
|---|---|---|---|
| MF-01 | 정적 설정·라우팅·정책·메시지·실효 로그 레벨 | configuration 불변 snapshot, 보조 Caffeine. 요청별 설정 SQL/compile 0 | 승인 generation의 준비→원자 교체, 참조 중 retired 유지, 보안 fence 독립 |
| MF-02 | 실제 active connection/stream/request/queue 및 로컬 가용 permit | adapter/traffic의 정확한 원자 admission·반환 계수, bounded 구조. 지표 DB 쓰기/읽기 0 | 획득 전 상한 검사와 예약을 동일 원자 경계로, 단회 반환. LongAdder 근사값으로 허가 금지 |
| MF-03 | 수신/허용/차단/attempt/완료/error/bytes·latency | 기존 Micrometer/JDK 계수, LongAdder 등 관측 전용 및 고정 histogram. 요청별 샘플 객체/DB 집계 없음 | 5초 sampler, 대시보드용 계수만 최대 720구간+현재 1구간, 최근 오류는 60구간, histogram 전체 복제 금지, 고정 범위/labels |
| MF-04 | 전역 현재 관측 및 UI | operations가 노드 내부 관리 API에서 공유 수집, immutable view cache. 화면마다 DB 집계·노드 fan-out 금지 | node/boot/generation/seq/UTC window, freshness/coverage. 미수신 N/A, 0 아님 |
| MF-05 | 엄격 전역 rate/quota/lease·UNKNOWN, 회수/fence | 기존 rate_counter/concurrency_lease 및 권위 트랜잭션. 로컬 값은 선차단·관측 전용 | 원자 권위 검사, 시간/세대/종료 증거. DB 불명 신규 승인 차단 |
| MF-06 | 필수 거래 상태/attempt/멱등/async/감사 | 기존 내구성 기록·기존 저널 계약. 캐시/파일 집계로 대체 금지 | 송신 전 필수 내구화(U59: attempt/trace는 로컬 저널 fsync, 멱등·async 접수·감사는 DB commit), 기록별 승인 복구·멱등. 로그 OFF와 독립 |
| MF-07 | 파일 로그/선택 DB 로그 | 기록 시점 활성 로그 설정 캐시, 별도 제한된 기록 자원. 기존 평문/암호화/OFF 정책 유지 | 보호 변환 후 sink, 기록 모드/세대/UID 일관. 선택 기록의 batch·비동기화는 원래 내구성 계약 허용 시만 |
| MF-08 | 구성 동기화/노드 상태 | 기존 release/manifest/ACK/heartbeat 권위. metric 값을 heartbeat 또는 config DB에 복제 금지 | 변경 신호+제한된 reconciliation, 실제 ACK. 업무량과 독립된 주기 |
| MF-09 | 운영 집계·오류 이벤트 | 현재 관측 ring/cache, 기존 파일 로그의 허용 집계/기존 운영 사건 기록. 실시간 관측은 메모리에서 읽는다. 기간별 거래 통계는 최종 기록 적재와 같은 DB 트랜잭션에서 시간별로 집계한다(04 U55·U59). 별도 기록기와 거래 경로의 통계용 DB 호출은 없다 | 정해진 주기/상태 전이·rate 제한·반복 억제. 필수 감사 및 개별 권위 사건은 억제하지 않음 |
| MF-10 | 업무 로그 조회 및 관리 다운로드 | 실제 저장 기록의 권위 조회, 기간/페이지/권한/시간 상한, 별도 pool | 필요한 요청 시만 DB, 민감 정보 캐시 금지, 로그아웃/회수 시 폐기 |

**정확 제어와 근사 관측의 분리:** 로컬 허가 시점에 카운터의 check+reserve는 원자적으로 처리한다. permit 객체/상태는 해당 연결/요청 수명에 한정하며 등록된 scope의 제한된 레지스트리를 사용한다. 요청 ID·Header 원문·임의 Client·URI·오류 메시지 문자열을 metric label로 등록하지 않는다. local connection count는 실제 물리 소켓 close 완료, 업무 active는 해당 요청의 최종 로컬 자원 정리, queue는 제거/승격 완료에 각각 1회 반환한다. timeout callback과 정상 완료·취소가 경합해도 CAS 등 단회 종결로 음수/중복 반환을 막는다. 실제 connection pool 지표를 다시 별도 추정하지 않는다. 정책 세대 교체 후에도 안정 scope ID의 활성 점유를 공유하고 retired 자원 반환까지 합산한다. 세대 변경으로 counter 초기화·제한 우회 금지. 부하 제어용 시간은 단조 경과, UI 시각은 UTC/KST 기존 표기. 관측 LongAdder의 비원자 복합 읽기를 권위 한도 판정에 사용하지 않는다.

### 5.2 집계·관측·메모리 상한

- 01 T23의 한 노드당 공유 sampler와 기존 5초 완료 bucket을 재사용한다. TPS=송신 시도/5초, 종결 건수=종결 시점 계수; queue/active/connection은 순간 gauge로 별도 표시하고 서로 더하지 않는다. 요청/attempt/Callback/Health/인증/시험을 각각 다른 의미로 집계한다. 동일 window와 histogram layout의 bucket을 합산한 후 percentile 계산(노드별 p99 평균 금지). 기존 1/3/5분·최대 6선·그룹 이동 계약 유지.
- 노드 집계는 환경+node ID+boot ID+generation+seq+window로 중복/역순을 제거하고 노드 membership/fence와 대조한다. 구간 안의 세대 변경은 동일 안정 scope의 관측임이 확인될 때만 합성하고, scope 의미 변경 시 분리/N/A로 처리한다. 종료된 boot의 마지막 관측은 과거 완료 구간에만 남기고 현재 active 합에 더하지 않는다. 최신 샘플 부재 시 N/A/부분 관측 및 마지막 수집 시각, 기대/관측 노드 수. 누락 노드 값을 0으로 채우거나 관측 합을 전역 권위 잔여로 계산하지 않는다. 원격 UNKNOWN 전역 점유는 권위 확인 시각과 함께 별도 표시; 권위 조회는 관리 자원에서 제한된 주기/요청에만 허용, 일반 UI 갱신마다 실행하지 않는다.
- 동일 수집 cache는 대시보드·Adapter 상세·인스턴스·알림에서 재사용한다. 기존 내부 보호 경로 및 T23 fan-out 후보(4/노드 in-flight 1, 2초/5초 timeout)를 P09에서 검증·확정; 화면 탭·브라우저 수에 비례한 노드 조회 금지. 기존 권한·범위 필터 후 DTO 반환. 대시보드 자동 갱신은 기본 켜짐(차트 5초, 상태 30초)이며 수동/자동 새로고침은 해당 cache만 소비, 중첩 요청 제거·숨김 탭 중지·오류 backoff. 내부 수집·권위 heartbeat와 브라우저 polling은 독립한다.
- 메모리 비용은 등록 scope 수 × 61 × 누적 counter 수 × 원시값 크기 + gauge + histogram bucket + scope index/객체 + 이전/현재 집계/직렬화·동시 조회 + snapshot/pool/queue로 계산한다. 예: 기존 T23의 TGT 1,000×61×3×8 = 1,464,000 bytes 원시값(약 1.40MiB). 새 관측 gauge는 ring에 모두 저장할 필요 없음; 최신 gauge로 충분한 항목은 한 값만, 차트가 승인된 항목만 ring 보존. scope 수·histogram layout/범위·worker·응답 크기에 상한을 설정한다. TPS와 무관하게 메모리 유한. 준비 세대 및 retired 계수 구조까지 peak 합산, 필수 제어 계수 eviction 금지. 예산 초과 시 선택 진단/표출의 세분화·갱신 빈도 축소, 신규 설정 적용 거절/부하 차단; 필수 제어·감사 생략 금지. 운영 상한 수치는 P09/P10에서 승인.

### 5.3 DB·로그·동기화 최소화와 장애 처리

- 일반 거래의 설정·실효 정책·로그 레벨·운영 지표 SQL은 0회. DB 접근이 필요한 기존 권위(엄격 전역 admission/dispatch, 즉시 회수/인가, 내구성/멱등/async/필수 감사)는 동일 트랜잭션 내 재조회 제거·필요 컬럼·인덱스·별도 풀로 최소화한다. 권위 write/commit/fence의 의미를 지키면서 결합 가능한 작업만 결합한다. 소켓 I/O 중 DB transaction 유지 금지. DB에 실시간 active 수·TPS·raw metric을 기록하거나 UI의 COUNT 반복 실행으로 실시간 값 산출 금지.
- 전역 제한의 로컬 예약 예산은 기존 01의 PoC 후보이며 현재 기본 비활성. 이후 별도 승인 시에만 기존 권위 계약 안에서 검토한다. 노드에 나눠준 미사용 예약과 실행/UNKNOWN의 합이 전역 상한 이하, epoch/fence와 재분배·실행 증거를 만족해야 한다. 분리/재기동/축소 시 이전 권한의 실제 무효 확인 전 재할당 금지. strict rolling의 시간 창 전체에서 제한을 보장하지 못하는 batch/rate token은 불허. 활성 전역 상한을 로컬 합산으로 대체하지 않는다. 이 검증 전 현재 DB 권위 경로 유지.
- 파일 로그와 운영 집계는 같은 메모리 snapshot을 사용하되 각 기록 시각/구간·scope·노드·generation·reason·observed coverage를 표시. 파일 로그 수준 및 DB 업무 원문 저장 설정은 독립. 원문 평문 기본/암호화/OFF의 기존 계약 변경 없음. 비밀 제거/보호 변환은 queue 입구 전에 수행, 원문·비밀을 관측 ring에 적재하지 않는다. 통계 파일/발송은 기존 허용 로그 기능에 연결하며 승인 없는 별도 통계 배치나 저장소를 만들지 않는다. 권위 거래 UID·attempt는 기존 원천에 남고 관측 요약에 거래별 UID를 쌓지 않는다. 로그·지표는 서로 대조 가능하되 늦은 commit/샘플 경계·로그 OFF로 숫자가 다를 수 있음을 UI에 명시.
- sink별 bounded queue/bytes·파일 회전·디스크 여유·write timeout·재시도 상한, 관리/업무 권위 자원과 별도 예산. 포화 시 선택 진단/집계 출력 축소 및 상태 전이 경보, 필수 기록은 기존 승인 저널/안전 차단 적용. 접수된 거절의 최소 이력도 건별 필수 기록이다([핵심 엔진 §1.7](core-engine-design.md#17-성능-예산과-본문기록-규칙), 04 U97). 반복 억제·샘플링은 이 이력과 필수 보안 사건에 적용하지 않는다. 필수 기록 유실·무한 메모리·WAS 종료·허위 성공 금지. 저널 full 또는 내구성 불명은 신규 필수 업무를 안전하게 거절하고 기존 기록을 보존한다. 동일 사건 재처리는 기존 UID/멱등 키로만 수행하며 중복 기록/무한 재시도 금지. 기존 실패/회복 경보는 별도 경량 제한 경로로 기록, 오류 로그 폭주로 원 장애 확대 금지.
- DB 설정 동기화는 기존 LISTEN 등록 commit→권위 generation/digest 조회→중복/누락/역전 reconciliation→후보 준비·검증→원자 전환→실제 노드 ACK. 설정/로그레벨 변경을 요청마다 DB에서 확인하지 않는다. 권위/보안 fence 불명 시 기존 HA 계약대로 신규 처리 차단; 단순 관측 실패로 활성 거래를 무조건 중단하지 않으며 관측 의존 자동 허가·회복은 승인 안전 상태로 유지한다. 캐시 무효화·재동기화는 실행 점유/UNKNOWN/로그 이력을 지우지 않는다.

### 5.4 유지보수 비용과 설계 인수

기존 모듈과 공통 UI에서 제공한다. 새 `cache`, `metric`, `capacity` 최상위 모듈·별도 외부 서버·통계 DB를 만들지 않는다. 실제 두 소비처 이상에서 확인된 공통 기능만 기존 소유 모듈에서 공개 인터페이스로 제공한다. 설정 필드 추가는 typed schema와 기본값/상속/검증/권위 저장/표시·Excel 계약의 동일 소유자를 통과한다. 운영자의 기본 업무(등록→복사/수정→실효값 확인→미리 검증→승인·동기화→상태 확인→오류/복구)를 각 화면에서 반복 구현하지 않는다. 정책 변경이 관련 거래에 적용되는 영향 목록과 노드 결과를 확인하고 거래 일괄 수정을 요구하지 않는다. 자동 회복의 수동 override 금지 등 기존 인가 유지. 01 T23·기존 S01~S12에 다음 검증을 결합한다.

| 인수 연결 | 추가 확인 (실제 실행은 단계 C) |
|---|---|
| S01/S02/S06 (D02) | warmed 설정·로그레벨·metric SQL 0, generation 전환 중 정확 local 점유 유지, 활성/retired 정리와 peak 예산 |
| S03/S07 (D03/D07/D10) | 연결/업무/대기/stream 단위, 단회 반환 경합, 1/2/N노드·포화·정책 축소·부하 중 다른 서비스 정상, heap/FD/queue/DB pool 분리 |
| S08/S09 (D07/D10) | DB 장애·boot/fence/UNKNOWN·권위 접근과 관측 분리, 중복/역순/누락 수집, 엄격 전역 초과 0 |
| S11/S12 (D10/D11) | 화면/로그 동일 관측 시각·단위/coverage, 실제 ACK, 권한 회수, no fan-out/UI DB 집계, 과부하 시 관리 UX 안전 |
| D09/D12/P07/P09/P10/P11 | 로그 mode·저널/디스크 full·선택 기록 제한과 필수 내구성, 5초 bounded 집계·관측 ON/OFF 성능, 기능 추가 시 공통 영향 회귀 |

### 5.5 다중 노드 용량·동기화·장애 격리 (C232)

서버군은 기존 환경의 권위 membership 단위이며, 독립 환경 간 허가를 합치지 않는다. LB 또는 서버별 관측 상태가 membership/권위 허가를 대신하지 않는다. 신규 Redis·공유 JVM cache·전용 master 서버를 필수 도입하지 않는다. 1대에도 동일 코드 경계와 단위, 2대·3대·N대에도 동일 정책 의미를 적용한다.

| ID | 계약 | 설계 적용 |
|---|---|---|
| HA-C01 | 노드별 상한 | 환경 기본 노드 안전 프로파일을 상속하고 허용 노드별 override로 CPU/heap/FD/worker/연결/대기/DB pool 등 실제 사양에 맞춤. 노드와 SRC/TGT/endpoint local limit 모두 만족. 물리 소켓·stream과 원격 업무 permit은 별도 축. |
| HA-C02 | 서버군 전체 상한 | 기존 정책에 있는 환경·SRC·TGT·거래·Client·공유 그룹별 전역 업무 concurrency/rate/quota/WAIT를 각각 권위 검사. 상한은 노드 수와 무관, 서버 추가로 자동 곱하지 않음. 물리 연결 수는 노드/connector/pool hard ceiling을 기본으로 하고 전체 원격 연결의 엄격 상한이 필요한 경우 별도 권위 예약(기존 lease 의미로 표현 가능한지 P10 검증); 구현 전 단순 관측 합을 하드 제한으로 표기 금지. |
| HA-C03 | 정상 허가 | local check+reserve → 해당 전역 scope 권위 확인/예약 → 필수 기록/fence → 실제 송신. 모든 단계에서 실패하면 실제 획득한 예약만 역순 반환; 미송신/송신 증거로 원격 반환 결정. 전역 비설정 scope를 위해 신규 DB 호출 금지; 다른 필수 권위는 유지. |
| HA-C04 | 분배 | 고정 균등 분할을 기본으로 강제하지 않는다. 가용 노드에 LB가 분배하며 각각 로컬 상한, 전역 권위 검사. 편중 시 해당 노드 제한을 초과하지 않고 다른 노드의 용량은 기존 LB/readiness 구성으로 활용. LB 재시도는 미송신·멱등 계약에 따르며 JAG가 외부 LB 구성을 자동 변경하지 않음. 공정성은 유한 queue 및 scope별 예산, 공유 그룹에서 특정 업무의 독점·기아를 검증(P05/P09/P10). |
| HA-C05 | 노드 추가/재합류 | 고유 node/boot ID, DB 권위 membership/epoch, 활성 manifest/digest, 보안 fence, 자원 준비, 실제 ACK/readiness 충족 이후 신규 트래픽. 기존 실행/UNKNOWN은 초기화하지 않음. 캐시 전체 복제를 기본값으로 강제하지 않으며 각 노드가 권위 세대의 자기 소유 불변 snapshot을 구성. |
| HA-C06 | 종료/장애 | 계획 종료는 readiness 제외→신규 거절→유한 drain→실제 local 자원 정리→권위 반환/UNKNOWN→종료 상태. 장애/망 분리/heartbeat 만료만으로 원격 permit 해제 금지. 장애 노드의 미확정 실행은 상한에서 유지; 별도 복구 증거 및 승인 필요. |
| HA-C07 | 설정 적용 | node override·군 상한은 기존 후보/승인/manifest 경로 사용. 권위 상한 축소 시 이전 세대 신규 허가 차단, 기존 active·rolling history·UNKNOWN 보존, 사용량이 상한 아래로 내려갈 때까지 신규 제한. 변경 중 세대별 snapshot 공존 예산 검사. rollback도 새 승인 전이이며 이전 permit 초기화 금지. |
| HA-C08 | 가용성 vs 정확성 | DB/fence 장애 시 엄격 전역 신규 허가 불가. 캐시된 config로 권위 없는 fail-open 금지; 기존 승인 안전 경계에 따라 허용된 독립 업무만 계속. UI 수집 장애는 데이터 N/A이며 그 자체가 신규 권위 허가나 강제 종료 근거가 아님. DB pool·공유 로그·관리 수집도 군/노드 예산으로 장애 전파 검토. |
| HA-C09 | 집계 | 각 노드의 5초 window·boot/generation/seq·freshness를 검증하고 같은 단위/scope만 합산. 군 active 관측치와 권위 점유(UNKNOWN 포함), 노드별 한도/포화/관측 누락을 분리. 한 번 수집한 cache를 UI/알림/파일 집계가 공유. 순간 gauge를 기간 합산하지 않음. |
| HA-C10 | 최적화 확장 | 로컬 예약 배분은 승인된 기존 PoC 후보만. 안전 불변식 `unused valid reservations + confirmed active + unresolved <= global cap`와 rolling 전 창의 엄격한 rate, 예약 소유 epoch/fence/실제 무효 확인 및 회수의 원자성을 증명하기 전에는 비활성. 자동 재분배·만료만으로 사용 중 권한을 되살리는 구현 금지. |
| HA-C11 | 운영 UX | 기존 인스턴스에서 노드 상태/실효 안전 프로파일/세대/마지막 관측과 편중을 확인; 호출량·부하 관리에서 군 정책과 local override의 출처·영향을 확인; Adapter 운영 상태에서 군/노드 수치 전환 및 드릴다운. 노드 등록/설정 권한 신규 부여 금지: 기존 설치·설정 권위와 적용 작업을 사용. |
| HA-C12 | 변화 비용 | 1→2→3→N대 증설 시 거래/SRC/TGT 재등록이나 동일 정책 노드별 복제 불필요. 예외 노드만 승인된 override. 기존 참조 closure, schema/Excel/이관, node bootstrap 및 회귀 경로 재사용. Redis·메시지 브로커·별도 모니터링 제품 도입은 실제 병목 근거와 별도 승인 필요. |

동시 업무 예시(운영 기본값 아님): global 100, 각 node local 60이면 정상 1/2/3대의 이론 상한은 60/100/100이다. 노드 1의 active 55, 노드 2의 active 40, 노드 3의 active 0일 때 노드 1·2·3 어느 쪽도 전체 5건보다 더 허가할 수 없다. node 1의 원격 55건이 UNKNOWN이 되면 나머지 가용 노드 합계 신규 허가는 최대 5건(기존 40건 유지)이다. 로컬 상한을 줄이거나 장애가 해소되어도 기존 점유가 확인되어 반환되기 전까지 전체 잔여는 증가하지 않는다. 실제 허가는 다른 scope·시간창·권위/자원 조건의 교집합이라 더 적을 수 있다. 군 설정값 100과 해당 순간의 물리 처리 가능량을 같은 값으로 표기하지 않는다. TPS와 quota도 동일 scope/시간창의 권위 한도를 공유하되 concurrency 예시를 rate 알고리즘으로 재사용하지 않는다.

P05/P09/P10/P11의 결정/실제 시험: 노드별 프로파일 저장 위치·허용 override·전역 물리 연결 강제 필요 여부와 기존 lease 표현 가능성, boot/epoch·LB 연결 유지 및 준비 상태, DB 경합·인덱스·정리, 서로 다른 사양/노드 편중/추가·제거·partition/재시작/정책 축소/동시 적용·rollback, 원격 UNKNOWN과 전체 한도, 다중 노드 집계 누락 및 장애 전파를 검증한다. 정확한 wire key·운영 수치·추가 물리 원천·LB 제품 변경은 승인 전 확정하지 않는다. 실제 개발 전에도 모든 관련 화면과 설정/권위/오류/복귀의 의미 검수는 단계 A 잔여에 포함한다.

### 5.6 인스턴스 자동 등록·수용량 미리보기·장애 운영 (C235~C237)

**원천:** 01 HA-003/006/008·OPS-003/004, 02 §4.15/A.15 INS-03/07 및 UI-36-03/05/06/07, §4.24, 03 `node_instance`/`system_setting`/`operation_job`/`rate_counter`/`concurrency_lease`/`node_deployment_status`/`node_cache_state`. 기존 UI-36-07 `GET /admin/api/v1/cluster/capacity`, `POST /admin/api/v1/cluster/capacity/validate` 재사용. [용량 화면 보완](adapter-capacity-preview.html#instances). 본 절은 기존 계약의 구체화이며 권한·메뉴·저장 원천 신설 또는 운영 기본 수치 확정이 아니다.

#### 5.6.1 등록·설정 책임과 자동 연동

| ID | 책임·권위 | 운영자 조작 및 자동 반영 |
|---|---|---|
| NC01 | 기존 bootstrap의 cluster/env/node_id/boot_id, 검증 주소, 서비스 Port 및 자원 프로파일. 실행 노드는 자동 발견·등록; node_id 단일 membership, boot_id CAS 및 recovery epoch. | 설치/증설 시 고유 노드 ID 및 승인 환경/프로파일 설정. 기존 인스턴스 목록에 자동 등장; 상태는 준비 중으로 시작. 주소/명칭 정정은 검증된 기동 설정과 일치해야 한다. 등록 수를 수동 복제하지 않는다. |
| NC02 | 환경 기본 안전 프로파일·최소 정상 노드 수·전체 DB 예산은 기존 `system_setting` 및 승인 설치 설정. 노드별 예외는 허용 override만. | 인스턴스 상세의 기존 예산 검증(UI-36-07)에서 현재/후보, 사양별 실효값, 충돌, 적용 영향 확인. `system.config.request`로 승인된 변경 경로 이동. 검증만으로 저장하지 않는다. |
| NC03 | SRC/TGT 연결 한도는 Adapter 소유; 업무 동시성/TPS/대기/공유 그룹은 호출량 정책 소유. | 공통 정책에서 한 대 기준 입력/상속과 별도 서버군 상한 설정. SRC/TGT 등록·수정 화면에서 읽기 전용 자동 산출과 관련 정책 연결. 노드 변경마다 거래/Adapter 재등록·복사 불필요. |
| NC04 | 현재 등록 멤버와 신규 허가 적격 멤버는 다르다. 준비 완료·활성 세대/키/epoch·lease·자원 예산·통제·readiness 및 해당 scope 경로를 확인. | 등록/준비/Ready/Drain/장애/복귀/제외 상태를 기존 목록에 표출. 설정 적용 완료 수와 현재 멤버 수를 혼합하지 않는다. 승인 제외 이후 구성 용량에서 제거하되 이력/미확정 점유 유지. |
| NC05 | 동일 env/scope·단위·generation의 공유 bounded snapshot과 독립 권위 조회. | 등록/제외/ACK/상태 전이/프로파일·정책 변경 시 기존 동기화 경로의 invalidate 및 제한 주기 재계산. 관리자 새로고침은 캐시 읽기. 결과 시각·coverage·권위 조회 시각과 현재/후보 구분. |

권장 내부 설계: operations 모듈의 공통 용량 projection 계산기(부작용 없는 순수 함수)와 bounded snapshot provider를 분리한다. configuration의 유효 정책/참조/세대, traffic의 승인 한도/권위 점유 조회, adapter의 scope별 자원 실효값을 typed DTO로 받아 계산한다. UI/로그/알림/Drain 영향 검증은 같은 단위 정의와 계산기를 재사용하되 실제 허가는 traffic의 권위 경계가 수행한다. 후보 preview는 독립 입력값으로 실행하고 활성 snapshot을 변경하지 않는다. 노드별 상태 fan-out은 C234 공유 수집 캐시, heartbeat/lease/ACK는 기존 권위 경로 사용. 거래별 membership/용량 SELECT 금지. 추적 가능한 snapshotId와 revision을 포함하고 늦은 응답의 이전 세대 덮어쓰기 금지.

#### 5.6.2 자동 계산 및 표출 — 동일 업무 동시성 축의 예

`R` = 해당 환경의 등록된 미제외 멤버 집합(장애·준비·Drain 포함), `E` = 현재 확인된 신규 허가 적격 멤버의 부분집합. 각 노드 `L_i` = 해당 scope/동일 단위에 승인된 실효 로컬 상한(프로파일·Adapter·정책·노드 공통 자원 상한의 교집합). `G` = 승인된 해당 scope의 엄격 군 상한. 군 상한 미설정이 허용되는 경우만 계산상 +∞, UI는 '군 상한 미설정'으로 표출하며 필수 안전 한도는 유지한다.

| ID | 화면 값 | 계산 또는 표시 원칙 |
|---|---|---|
| NC06 | 등록 수 / 신규 허가 적격 수 / 관측 수 | 각각 R, E 및 fresh telemetry coverage. 미수신·고립 노드를 0건 또는 Ready로 간주하지 않는다. 계획 증설/축소는 후보 집합으로 별도 표시. |
| NC07 | 등록 기준 이론 상한 | `min(G, Σ_R L_i)`. 등록된 노드가 모두 적격이고 외부 병목·점유가 없을 때의 상한. 설정 불명 시 완전한 합계로 표시 금지. |
| NC08 | 확인된 가동 이론 상한 | `min(G, Σ_E L_i)`; 미확인 적격성은 제외하며 '확인된 노드 기준'과 coverage 표시. 최소 정상 수/권위 조건을 충족하지 못하는 경우 신규 허가 보장값이 아님을 명시. |
| NC09 | 최악 1대 장애 시 이론 상한 | 정상 계획 집합 R에 대해 `min(G, Σ_R L_i - max_R L_i)` (빈 집합 0). 현재 추가 1대 장애는 E 기준 별도 계산. 계획 집합에 장애 노드가 있으면 복구 가정임을 표시한다. 최소 정상 수 미달이면 계획 Drain/설정 활성화 등 해당 조치를 차단한다. 비계획 장애만으로 정상 노드 전체의 신규 업무를 자동 차단하지 않는다. 별도로 승인된 런타임 안전 정책·권위 실패가 있을 때만 해당 scope를 제한한다. 사용자 입력의 목표 업무량과 비교하여 여유 또는 부족분 표시. 목표는 검토 입력값이며 별도 저장 정책/강제 기준을 만들지 않는다. |
| NC10 | 현재 신규 허가 여유 상계 | fresh 로컬 여유 `Σ_E max(0,L_i-A_i)`와 `max(0,G-U)`의 min. A_i는 같은 축의 실제 로컬 점유, U는 권위 점유(미확정·유효 예약 포함, 중복계수 금지). 다른 scope/시간창·자원·fence에 의해 더 낮아질 수 있음. 권위 불명/필수 관측 누락은 '확인 불가' 또는 확인된 범위만, fail-closed scope의 실제 신규 허가 0. |
| NC11 | 단위별 산정 | 연결/stream/업무/queue/TPS/시간창을 분리. 공유 자원과 같은 그룹의 중첩 scope는 독립 합산 금지. TPS는 동일 rate 창의 구성 상한만 합산하며 순간 관측/잔여 허가는 별도 rolling 권위. 외부 TGT 수용량·DB·LB·CPU를 검증하지 않은 수치를 보장 TPS로 표기 금지. |

예시: 동일 60건 노드·군 100건·다른 병목 없음. 정상 등록 1/2/3대의 이론 상한은 60/100/100, 최악 1대 장애 후 0/60/100건. 3대(80/60/40)·군 150이면 정상 150, 최악 1대 장애 100. 3대 중 1대 장애, 60/60 정상, 원격 UNKNOWN 55, 정상 active 40, 군 100인 동일 permit 축에서는 신규 허가 최대 5(로컬 잔여 80과 전역 잔여 5의 교집합). 원격 UNKNOWN이 로컬 active와 같은 permit이면 U에서 중복 합산하지 않는다. 예시 값은 운영 기본값이 아니다.

#### 5.6.3 장애·증설·점검 상태 전이와 운영 조율

| ID | 상황 | 자동 처리 / 운영 조작 |
|---|---|---|
| NC12 | 신규 노드 기동 | membership/boot 확인→설정·키·DB/노드 예산 검증→캐시 prepare 및 ACK→readiness. Ready 이후에만 E에 추가; 군 G 자동 확대 금지. 동일 ID 중복 기동 거절/격리. LB의 실제 경로 확인은 외부 운영 절차. |
| NC13 | 1대 장애/격리 | 장애 노드 신규 허가 제외, 정상 노드 로컬/군 한도 유지, LB readiness 배제 연동. 미송신 증명 거래만 기존 안전 재처리 조건 평가. 송신 결과 불명은 UNKNOWN 유지. 살아 있는 노드의 전역 한도를 자동 완화하거나 기존 연결을 일괄 종료하지 않음. 실패 노드에 대한 무한 수집·재시도 금지. |
| NC14 | 계획 점검/축소 | INS-07/UI-36-06 영향 확인: 대상 제외 후 적격 수·scope별 이론 용량·DB/미확정 점유·최소 정상 수·현재 처리량/검토 목표와 비교. 최소 정상 수·권위·승인 안전 조건 미달이면 차단; 단순 용량 부족 경고의 승인 처리 기준은 기존 운영 정책/P10에서 확정. 권한·node/boot/revision CAS로 동시 Drain 경쟁 재검사. |
| NC15 | Drain 수행/완료 | 신규 admission 및 새 작업 선점 중지, readiness 제외, 기존 요청 유한 종료. 미종결은 완료로 표시하지 않고 timeout/UNKNOWN/로컬 정리를 구분. 임의 삭제/권위 permit 반환 금지. 계획 취소는 실행 전 취소이며 진행 중 즉시 복귀가 아님. |
| NC16 | 재기동/복귀 | 새 boot 검증, 최신 승인 세대·키/fence·DB/pool/자원 점검, 미확정 거래 보존, 승인 재합류/제한적 복구 조건 충족 후 E 추가. 기존 readiness/CB/수동 통제와 독립. 복구 폭주 제한, 실제 ACK 및 외부 경로 확인. |
| NC17 | 전역 또는 관측 장애 | DB 권위 불명은 해당 엄격 신규 허가 fail-closed, 허용 독립 기능만 계속. UI 관측 장애는 결측/STALE이지 실제 장애 단정 또는 permit 회수 신호가 아님. 노드 한 대의 관리 수집 실패가 전체 동기화/업무 thread를 점유하지 않도록 bounded timeout·격리·backoff. |

#### 5.6.4 화면 연결·설정 조작 및 개발 인수

| 기존 화면/행위 | 추가 표출 및 입력 위치 | 연결·보호 |
|---|---|---|
| 인스턴스 관리 A.15 목록/상세 | 상단 등록/Ready/Drain/장애/준비 수, 용량 요약은 scope 및 단위 선택. 상세는 사양·프로파일·실효 한도·출처·세대·관측·권위 시각. UI-36-07 예산 검증의 현재/후보, 정상/장애/증설/축소 비교. | node.read 및 기존 상세/운영 권한. 노드 등록은 bootstrap; 신규 수동 등록/삭제/복사/Excel 업로드 메뉴 없음. INS-03 내려받기는 인가된 현재 노드와 관측 coverage 포함. 변경 요청/설정 동기화는 기존 승인/ACK. |
| Adapter 등록/수정(수신·송신 통신 설정) | 한 대 기준 연결 한도(상속/직접), 업무 정책 참조. 바로 아래 등록/적격 수, 등록 기준·가동·최악 1대 장애 시 이론 상한, 군 제한 및 현재 여유 읽기 전용. 후보 입력 시 즉시 예비 계산, 서버 검증 전 미확정. | 정책 변경은 기존 호출량 관리. 대상 권한 충족 시 상세 링크; 원래 폼/입력 보존 후 복귀. TGT는 외부 endpoint 수를 JAG 인스턴스 수와 구별. 복사/Excel에는 설정 입력만, 노드 수·산출치·active는 미저장. |
| 호출량·부하 관리 §4.24 | 노드별/군 한도를 명시 단위로 설정. 기존 검증 화면에서 정상/노드 장애/후보 증감 비교, 부족한 축·공유 그룹 영향·한도 축소 시 기존 점유. | 동일 입력값 정책의 소유권 유지. 거래/TGT 재등록 불필요. 현재와 후보, 적용 및 실패 ACK 분리. 서버 검증에서 최신 revision/membership 재확인. |
| Adapter 운영 상태/대시보드 | 가동 이론 상한 대비 진행/대기/차단/UNKNOWN, 장애 영향과 scope별 상태; 등록 수·가동 수·관측 수를 함께 표시. 대시보드는 요약, 상세는 Adapter/인스턴스. | 공통 5초 메모리 집계, 대시보드 자동 갱신 기본 켜짐(차트 5초·상태 30초, 인스턴스의 10초 선택과 독립), 수동 갱신은 공유 snapshot 재사용. 누락 노드 0 처리 금지. 세부 접근 권한/환경 유지. |
| 인스턴스 Drain/복귀·설정 적용 이력·서비스 통제·알림 | 전후 수용량/최소 정상 수/진행·UNKNOWN/권한·대상/사유, 실제 상태 및 실패 원인. 동기화 이력 당시 대상 수와 현재 등록 수 분리. | 403/409/422/503 및 응답 유실: 원래 입력/조회 유지, 권한 회수 보호, 동일 job/권위 상태 재조회. 기존 node.operate/resync/승인/알림 규칙만 사용. |

권장 운영 순서(서버 등록은 업무 설정 선행 필수가 아님, §5.7): (1) 기본 안전 프로파일 및 군 제한 설정 → (2) 노드 설치 및 자동 등록 → (3) 인스턴스 예산 검증/설정 적용 ACK → (4) SRC/TGT 및 호출량 화면 자동 산출 확인 → (5) Adapter 운영 상태에서 포화/실제 여유 확인 → (6) 점검 전 Drain 영향 검증, 장애 시 정상 노드 상태·UNKNOWN·알림 확인 → (7) 복구 준비 및 재합류 후 새 snapshot 확인. 인스턴스 수 변화는 공통 projection 입력 변화이며 설정 복제·별도 통계 DB 또는 화면별 계산기를 만들지 않는다.

D01/D02: bootstrap/membership/프로파일/세대·권한과 P10 wire/schema; D03/D06/D07: 실효 scope·자원/군 허가 및 미확정 거래; D08/D09: 작업 선점/attempt/결과 불명·감사; D10: projection/수집/상태 전이/기존 capacity 거래 및 동시 Drain CAS; D11: 등록·설정·운영/오류 복귀 연결과 공통 컴포넌트; D12: 1/2/3/N·이질 사양·등록/중복 boot·장애/망분리·동시 Drain/설정 적용·재합류·DB/외부 LB 실제 인수. 계산 예시는 설계 산술이며 성능 측정 결과가 아니다.


### 5.6.5 Adapter 등록·수정 화면의 구체적 조작 계약 (C237)

[Adapter 관리](`adapters`) 등록·상세·수정·복사 폼 내부(통신 설정별)에 **연결 및 처리 한도** 구획을 배치한다. 인스턴스 관리 메뉴는 등록/실제 노드 상태의 원천이고 Adapter는 자신의 연결 설정 원천, 호출량·부하 관리는 업무 정책 원천이다. 세 메뉴의 설정을 각각 재입력하게 하지 않는다.

| 순서 | 입력/표출 | 검증 및 연결 |
|---|---|---|
| 1. 대상 | 환경·SRC/TGT 및 listener/endpoint 등 기존 입력 | 환경·대상 변경 시 이전 계산 무효화, 해당 범위의 인가된 공통 snapshot 재조회. 미등록 신규 대상은 후보 참조 closure 기준. |
| 2. 연결 한도 | 상속(출처 및 실효값) / 직접 입력, 1대 기준 단위. SRC는 수신 연결/대기 socket/stream, TGT는 outbound pool/route. | 동일 노드에서 여러 Adapter가 공통 connector/pool을 공유하면 해당 물리 상한을 중복 합산하지 않음. 해당 scope 미지원 또는 연결 한도 불명은 N/A. |
| 3. 업무 정책 | 기존 정책 검색 선택, 노드별 동시 처리/군 동시 처리/TPS/대기/초과 처리 실효값 읽기 전용 | 기존 승인된 override 이외 중복 편집·저장 금지. 참조 정책 변경 시 같은 폼으로 복귀하며 입력 유지. 참조 없음/미승인 정책은 기존 계약에 따라 검증 실패. |
| 4. 자동 산출 | 등록/Ready/관측 수, 연결 축과 업무 축 각각 등록 기준/현재 적격/정상 계획 N−1/현재 추가 1대 장애 이론 상한 | NC06~11 동일 계산; 예시처럼 연결 수와 업무 건수를 min 하지 않음. TGT 외부 endpoint 수는 JAG 노드와 독립. 등록된 모든 노드에서 해당 Adapter가 실제 활성화된다는 가정 및 범위를 표시. |
| 5. 장애 가정 | 필요 목표, 추가 계획 노드 수/프로파일, 계획 제외 대상은 검토용 입력 | 현재 membership을 바꾸지 않는 별도 가정. 목표 부족 및 최소 정상 수 미달을 구별. 증설 전/후와 N−1을 동시에 비교. 권위 여유는 가정 결과로 생성하지 않음. |
| 6. 저장/적용 | 후보 검증→저장→기존 승인/동기화→노드 ACK 및 실효값 확인 | 서버에서 최신 membership/scope/revision/예산 재검증; 계산 시점 변경 시 다시 미리보기. 409/422/503 입력 보존·재확인, 권한 상실 403 보호. 후보 저장이 곧 Ready가 아님. |

UI 권장 구현: 기존 공통 폼에서 `CapacitySummary` / `CapacityScenarioPreview`에 해당하는 공통 컴포넌트를 재사용(이름 비강제). Adapter 종류별 연결 입력만 분기, 공통 typed projection과 일관된 단위·quality 표기를 사용한다. 화면에서는 입력에 따른 예비 계산만 수행하고, 서버 검증/실제 허가 권위를 대신하지 않는다. 입력마다 DB·노드 fan-out을 수행하지 않는다. 폼 변경은 메모리에서 즉시 예비 산출하며, 명시 검증/저장 시 기존 서버 경로를 사용한다. 공통 관측 snapshot 갱신은 기존 화면 갱신 정책을 준수한다. 오류/결측은 입력을 지우지 않고 표시한다. 복사/Excel/내려받기는 기존 승인 범위에서 입력 가능한 설정만 이관하고 등록 수·실시간 사용량·가정·산출값은 저장/업로드 대상에서 제외한다.

[SRC](adapter-capacity-preview.html#source)·[TGT](adapter-capacity-preview.html#adapter) 각각의 조작 가능한 설계 미리보기는 기본 입력 두 가지(한 대 기준 연결 상한의 상속/직접, 업무 정책 선택), 자동 계산 요약과 부족 안내를 먼저 표시한다. 상세 장애·증설 비교와 고급 연결 설정은 기본 접힘으로 제공한다. 인스턴스 시나리오의 검토용 등록·장애 수 변경은 두 폼에 동시에 반영하며 실제 노드 수 입력 필드는 두지 않는다. SRC와 TGT 입력은 서로 독립이고 계산기는 공통이다. 고정 운영 예시와 가정 변경 결과는 분리 표시한다. 이 단순 동종 노드 예시는 공통 UI 설계 동작을 설명하기 위한 것으로 실제 DB, 권위 검사, 이질 노드, 공유 connector, 외부 LB/TGT, 저장·권한·ACK를 대신하지 않는다. 실제 D11 인수는 두 등록 화면·수정·복사·Excel 및 정책 연결/오류 복귀를 모두 검증한다.

#### 5.6.6 사용자 경험 단순화 (C238)

- 기존 등록 화면 내 기본 입력과 고급 입력의 점진적 공개. 초기 기본값은 기존 승인값을 상속하고 직접 지정 시에만 숫자를 편집한다. 노드 수/실효값/가동 용량/장애 가정은 읽기 전용 파생값이며 추가 필수 입력을 만들지 않는다. 정상 상태 및 최악 1대 장애 기준을 동시에 보여주고 부족분에는 관련 설정 화면과 복귀 동선을 제공한다. 고급 설정의 검증 오류는 해당 구획을 자동으로 열고 오류 필드에 포커스한다.
- 정책 참조는 검색/선택/실효 요약으로 구성한다. 폼 내에서 정책을 중복 수정하지 않는다. 다른 메뉴 이동 전 기존 미저장 이탈 보호와 복귀 컨텍스트(환경/객체/후보/검색)를 보존한다. 등록·수정·복사·Excel은 같은 입력 schema와 검증을 사용하고 요약은 저장하지 않는다. 사용자에게 서버군/노드별 개념의 반복 입력을 요구하지 않는다.
- 기존 화면의 입력을 보존하고 노드 증감은 공통 관측 스냅샷으로 갱신한다. 후보 검증 시 최신 membership/정책 revision을 확인하고 이전 계산을 무효화하되 사용자 입력을 초기화하지 않는다. 저장/적용/실제 ACK는 기존 공통 상태를 재사용한다. 미수신·권위 불명은 수치 0으로 표시하지 않는다.
- 실제 React에는 기존 feature와 공통 폼/권한/오류/동기화 구성요소를 사용한다. 별도 계산 화면이나 새로운 메뉴/정책 테이블은 만들지 않는다. 기본 흐름이 복잡해지지 않는지 D11에서 신규/수정/복사/Excel·권한 회수·정책 이동 후 복귀·노드 등록/제외 반영·좁은 화면의 입력 및 표출을 전수 검토한다. 현재 HTML은 검토 시안으로 실제 저장 계약이 아니다.

### 5.7 인스턴스 0대에서 사전 구축·운영 복구 (C239)

환경 및 승인된 업무 참조만 있으면 membership이 빈 집합이어도 SRC/TGT·거래·정책·로그 설정의 등록/수정/복사/Excel/이관/후보 검증·신청을 허용한다. 물리 서버의 존재는 구성 입력의 FK 또는 저장 전제조건이 아니다. 노드 자체에 귀속되는 예외·운영 명령은 실제 인가 대상이 필요하다. 후보 등록은 승인·활성화와 독립이며 기존 승인 권위의 미결 조건을 우회하지 않는다. 0대에는 실제 송신/Health/노드 제어를 수행할 수 없다. 관리 평면이 아직 기동되지 않았다면 UI/API 자체 접속은 불가능하며 기존 설치/이관 절차를 사용한다.

| 상태 | 저장·검증 | 적용 및 관제 |
|---|---|---|
| 등록 0대 확인 | 일반 설정 저장/구조 검증 가능; 실환경 검사 미수행 | 등록/가동/실제 이론 상한 0; 배포 대상 없음, ACK 성공 0/0으로 표시 금지 |
| 노드 등록 정보 미수신 | 인가·서버 권위가 유효한 설정 저장은 기존 계약대로; 동적 검증은 미확인 | 등록 수·용량 —/결측, 실제 0대로 대체 금지 |
| 최초 노드 등록 준비 | 설정 입력 변경 없이 최신 승인 세대·키·예산 검증 | ACK/readiness 충족 전 거래 금지; 등록과 Ready 구별 |
| 등록 후 장애·모두 제외 | 업무 설정 유지; 노드 제어는 기존 대상 검증 | 가동 0, 미종결 원격 점유 유지; 기존 상태·이력 보존 |

사전 용량 비교는 계획 대수/프로파일을 선택 입력으로만 사용한다. 0대 기본 실제 상한과 계획 상한을 별도 표시하고 전역/공유 상한을 함께 적용한다. 가정 1대 장애는 존재하는 노드 중 최댓값 제외, 0대는 0. 실제 적용 가능성과 성능 보증은 아니다. 기존 `CapacitySummary`와 검증/동기화/권한을 재사용하고 동기화 대상 없음은 준비/대기 또는 기존 결과 코드에 매핑한다(P10 정확한 wire 미확정, 임의 상태 코드 추가 금지). 0→1→2→0대·결측·승인/ACK 실패·복사/Excel·이관 시 설정 보존을 D01/D02/D03/D06/D10/D11/D12에서 검사한다.

### 5.8 운영 보호 및 설정 추천의 추가 상세화 (C240)

기존 노드/군 한도, 공유 용량, timeout, Health, 로그 및 동기화 계약을 확장 설명한다. 기능을 위한 신규 외부 의존성·업무 메뉴·별도 권위 원천을 만들지 않는다. 다음 표의 각 행은 구현 추천, 불변 조건, 기존 UI 진입과 시험을 하나로 관리한다.

| ID / 책임 | 권장 구현 및 실패 경계 | 기존 UI 연결 / 검수 조건 |
|---|---|---|
| OP01 D01/D02/D11 초기 구축 | 기존 seed/bootstrap·설정 검증으로 환경→필수 공통 설정→Adapter/정책→거래→승인/동기화→첫 호출; 참조에만 의존, 무관한 순서를 강제하지 않음. | Quick Start와 기존 화면 링크, 단계별 완료/미확인/다음 조치. 재설치 멱등, 0대 사전 구성, 비밀 미노출. |
| OP02 D01/D07/D10 노드 자원 예산 | 총 Heap/직접 버퍼·Thread/연결·DB pool·로그 큐·디스크 예산과 업무별 bounded executor/queue/permit. CPU/GC는 보호 지표이지 CPU 정밀 할당 보장 아님. 운영값은 기존 profile/환경 상속. | 인스턴스 예산 검증에서 기본/override/실효값·공유 한도·부족 축 표시; 단위 혼합 금지. 적은 사양·증설·한도 축소·포화 시험. |
| OP03 D03/D07/D08/D09/D10 업무 격리 | 기존 admission 단계의 SRC/API/TGT/공유 그룹·로컬 물리 자원 제한을 결합. 관리/Health/로그/동기화/비동기 자원의 유한 예산 독립; 전체 상한 유지. 순서 고정 또는 원자 다중 permit 획득/실패 역순 반환, 무한 대기 금지. | 호출량/운영 상태의 병목 축과 관련 업무 링크. 한 거래 폭주·관리 대량 조회·로그 실패에도 다른 허용 경로의 예약 자원 유지 확인. |
| OP04 D03/D06/D07 외부 시스템 합산 한도 | 여러 TGT가 같은 외부 시스템에 연결되면 기존 공유 용량 그룹 참조. 명시 그룹 ID 권위; DNS/IP/URL 동일만으로 자동 병합하지 않음. retry/실제 outbound attempt도 기존 정책에 따라 계수. | TGT 폼 정책/그룹 선택 및 기존 합계·그룹 상한·동일 단위 추천값; overbooking 경고(정책상 허용 여부 별도). 교차 거래/노드/재시도 합산 및 참조 권한 검수. |
| OP05 D03/D07/D10 복구 재유입 | 기존 CB/Health/Drain/ACK/fence에 bounded probe·backoff+jitter와 점진 허가(권장 ramp, 안전 상한 이내). 재합류는 최신 generation 검증 후, 기존 UNKNOWN 해제 금지. 실패 시 다시 격리; 무조건 재실행 금지. | 인스턴스·Adapter 운영 상태에 준비/제한 복귀/정상과 이유·다음 확인 시점, 기존 복귀 명령. 연속 장애·복구 폭주·수동 차단 병행. |
| OP06 D01/D05/D07/D10 시각 이상 | 경과/deadline/로컬 rate에는 monotonic clock, 인증/DB 권위·감사에는 기존 UTC 기준. 시스템 시계 품질/노드 편차 관측, 허용 오차는 승인값. 시간 이상이 권위 판정에 영향을 줄 때 해당 기능 신규 허가 제한; 정상 독립 기능 유지. | 인스턴스 진단/기존 알림에 시각 편차·미확인·조치 안내(외부 NTP 운영), UI에서 OS 시계 변경 금지. 시계 전후 이동·노드 편차·관측 결측 검수. |
| OP07 D03/D10 DNS·연결 수명 | 승인된 HTTP client의 제한 DNS cache/TTL·실패 backoff·connection TTL/idle eviction. DNS 갱신 후 새 연결만 새 주소 사용, 기존 연결 안전 drain; TLS hostname/인증·허용 egress 검증 유지. 전송 후 불명은 재송신 금지. | TGT 연결 상태의 endpoint·최근 확인·실패 원인/연결 상태 안전 표시, 기존 연결 시험/통제. DNS 실패/변경·TLS 불일치·진행 연결 보호 시험. |
| OP08 D07/D10/D11 노드 편중 | 공통 메모리 관측창에서 노드별 사용률·제한 사유·coverage를 비교(상이한 용량이면 정규화). 누락 0 처리 금지. 자동 LB 재설정/강제 연결 이동 없음. | 인스턴스/Adapter 상태의 편중 안내, 연결 수/업무 수/TPS 별 표시. 가동 1대/이질 노드/부분 관측/실제 전역 한도 검수. |
| OP09 D02/D07/D09/D10 DB 병목 | Q0~Q5 분류 유지. 기존 권위 SQL 결합·적정 index/짧은 transaction/pool budget을 우선, 필수 송신 의도·audit·UNKNOWN 내구성 유지. 예약 permit은 §3.3의 미승인 최적화 후보; 아래 OP16 비교 적용. | 인스턴스 진단의 pool 대기/권위 지연·제한 scope; 조회 DB와 업무 권위 자원 분리. 설정 SQL 0, lock 경합/DB 불가/풀 포화/복구 검수. |
| OP10 D02/D06/D10/D11 의존 관계 | 기존 config_reference와 불변 세대 closure를 공통 읽기 projection으로 사용, 연결 수/깊이/페이지 제한 및 cycle 표시. 권한 밖 객체명/개수 유출 금지. | Adapter/API/정책 상세의 참조 목록과 관련 화면 이동·복귀, 필요 시 간단 그래프(필수 별도 메뉴 없음). 후보/활성·누락/삭제 영향·인가 검수. |
| OP11 D02/D06/D07/D10/D11 변경 사전 검증 | 현재와 후보의 effective config diff, 참조 closure·용량·승인·적용 예산을 기존 검증 경로에 결합. 클라이언트 계산은 예비, 서버 검증 digest/revision은 변경 즉시 무효. | 저장 전 요약·부족/경고/차단 분리, 오류 필드 자동 열기. 동기화 전 재검증, 경합 409·422·권한 회수·결과 불명 복귀. |
| OP12 D09/D10/D11 장애 분석 | 공통 memory snapshot의 scope/node/boot/generation/시각/coverage와 안전 사건 코드, 관련 trace/attempt 링크를 규칙 기반으로 연결. 원인 후보와 확인 사실 구별; 기존 저장 허용 기록만 조회. | Adapter 운영 상태·알림·거래 상세에 원인 후보/관련 설정/다음 확인, 이탈 복귀. 불명/로그 OFF/권한 제한/이전 시점과 현재 상태 검수. |
| OP13 D02/D06/D10/D11 환경 비교 | 기존 설정 이관의 manifest/참조·diff/보호 필드 계약을 재사용. 비밀 원문 비교/환경 교차 권한 우회 금지, 논리 ID 매핑과 누락 설명. | 설정 이관 미리보기에서 개발/검증/운영 비교, 원천/대상 및 변경 여부 표시; 적용은 기존 후보/승인. 누락·다른 키·충돌·전건 원자 검수. |
| OP14 D07/D10/D11 추천 | 사용자가 명시한 목표·실제 인가 snapshot·단위별 상한/공유 예산으로 설명 가능한 추천. 실측 용량이 없으면 이론 예시, 부족 시 원인/대안 표시. 자동 저장/승인/한도 증대 금지. | Adapter·호출량·예산 검증의 기존 입력에 선택 적용, 기본 상속 우선. 0대/결측·이질/overbooking·정책 변경·추천 후 기존 검증. |
| OP15 D09/D10/D11 파일 로그 | [운영 UI 계약 §파일 로그](operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241)의 공통 sink·캐시·상태/레벨 연결. | SRC/TGT/인스턴스 상세→파일 로그 설정→원 화면 복귀. DB 저장 모드와 독립; 경로 고정/권한 보호. |
| OP16 D07/D09 전역 허가 최적화 판단 | 기존 엄격 DB 권위는 초기 기준. node-local quota/lease 후보는 grant에 epoch/fence·원자 합계, 노드당 permit/속도 window, 미확정 원격 점유 보존, crash/partition/DB 불가 시 안전 회수 증거가 필요. lease expiry만으로 원격 처리 반환 금지. 필수 송신 의도 기록과 별개. | 기존 호출량 설정으로 운영자가 내부 알고리즘을 선택하게 하지 않음. 초기 P05에서 DB SQL/거래·p95/p99·처리량·권위 안전성 비교, P09/P11에서 혼합 부하/장애, D12에서 최종 회귀. 안전성 입증 및 기존 승인 경계(C245) 충족 전 대안 비활성. |

**OP02/03/09 동시 관리 부하의 물리 보호 (R123-20):** 별도 관리 WAR나 신규 서비스는 추가하지 않는다. 노드별 각 물리 자원 축 r(Heap bytes, direct/native bytes, 실행 thread 수, FD/connection 수, DB connection 수, 디스크 bytes, 디스크 쓰기량/시간)를 따로 검증한다. 노드의 안전 상한 `B_r`, JVM/OS/DB 및 복구 여유 `R_r`, 기존 업무·보안 회수·필수 기록·관리 등 실행 클래스별 최대 예약 `L_{class,r}`는 `R_r + Σ L_{class,r} ≤ B_r`이어야 한다. HTTP와 메시징의 예약은 둘 다 양수(실제 활성 업무 기준), 권위·필수 기록·Health/제어 경로에는 포화 중에도 다른 작업이 침범하지 못하는 예약을 둔다. 미사용 Adapter에는 실행 예약/handle을 만들지 않는다. 예약을 초과하는 비보장 잔여의 공유는 물리 잔여 확인 및 우선 보호를 해치지 않는 경우에만 허용한다. 동일 물리 풀의 내부 논리 permit은 중복 합산하지 않고, 독립 물리 풀·이전/신규 세대 중첩·임시 파일은 합산한다. 수치는 운영 승인 예산(P05/P09/P10)으로 고정하고 0=무한 허용 금지. CPU/GC는 측정 보호 지표이며 물리 분할 보장은 아니다.

| 작업 클래스 | 독립 상한·실행 계약 | 포화·취소·실패의 기대 처리 |
|---|---|---|
| HTTP/메시징 신규 업무 및 진행 | node/Adapter/공유 scope의 connection·worker·queue·buffer 및 권위 permit, [메시징 내부 메모리](core-engine-design.md#221-메시징-adapter-실행-계약-c255256) 포함 | 기존 CAP-01~12에 따라 해당 신규 유입 제한. 진행 건은 안전 deadline; 원격 불명은 보존. 관리/Excel/정리 폭주 때문에 예약을 넘겨주지 않음. |
| 설정 조회·대량 목록 | 최대 동시 query, 승인 기간/페이지·row/byte, statement/deadline, 권한 필터 후 제한 cursor; 응답/캐시 상한. | 페이지 초과 거절, 시간 초과/취소 시 JDBC statement 취소·rollback·풀 반환 후에만 슬롯 반환. 결과 미확인과 0건 구별. 관리 요청이 업무 DB 풀을 빌려오지 않음. |
| Excel·이관·대량 내보내기 | 동시 job, 파일 압축/해제 byte·행·셀·시트·임시 파일·출력 byte/시간·cursor 상한; bounded streaming 처리; DB transaction은 승인된 실제 원자 후보 저장 경계에만. | 입력 제한 위반/취소는 전건 미저장. commit 이후 취소는 저장 결과를 되돌린 것으로 표시하지 않고 동일 요청 조회. 임시 파일 close/delete 확인 전 디스크 예약 반환 금지. 부족 시 새 작업 차단; 기존 승인된 후보/권위 기록 삭제 금지. |
| 설정 컴파일/동기화 | active/candidate/retiring 세대 동시 heap·pool, 준비 작업 동시 수 및 queue/timeout·참조 closure 상한. 실행기와 다른 bounded loader. | peak 예산 초과·권위 미확정이면 준비 거절/기존 정상 세대 유지. 진행 참조가 남은 이전 세대는 강제 해제 금지. 동기화 오류와 실제 ACK 구분. |
| 필수 기록·선택 파일/DB 로그 | 필수 기록 전용 queue/pool/영속 여유 및 안전 오류 계약, 선택 로그 별도 유한 큐/bytes, appender/FD/파일 수, FL03/04 및 Q3/Q4. | 디스크 고수위/쓰기 실패에서 선택 기록의 승인된 축소·집계/새 대량 작업 중단. 필수 영속화 불가하면 해당 신규 권위 업무를 안전 차단; 유실/성공 위장·다른 sink에 무한 재귀 기록 금지. |
| 정리·보존·백업 협조 | cursor+유한 batch/transaction, 배치 DB 예산, WAL/복제 lag·disk free·hold 확인. 백업은 외부 DBA 책임. | 피크/권위 pool 포화 시 감속 또는 다음 안전 시점까지 정지. 필수 보존/UNKNOWN/열린 파일은 강제 삭제 금지. 취소는 commit된 배치와 잔여를 구분. |
| Health/권한 회수/운영 제어 | 기존 bounded schedule/공통 관측 snapshot 및 권위·제어용 보호 예약, DB 명령과 외부 I/O 분리 | 상태 확인 실패는 미관측/권위 불명; 반복 제한 및 안전 거절. 관리 작업이 포화돼도 필수 차단/회수 경로를 우회하거나 사라지게 하지 않음. |

관리 UI는 기존 인스턴스/Adapter/작업/로그 진단에서 자원 축, 실효 예산·사용량·대기·거절 원인 및 시각/coverage를 공통 표출한다. 실제 권위 사용량과 관측을 구분하고 조회마다 DB/fan-out 하지 않는다. P09의 동시 부하 시험은 정상 HTTP+메시징 기준선 대비 위 7개 클래스를 함께 가동·포화·취소·disk full로 자극하여 예약 침범 여부, CAP-Q 처리/지연·거절, 필수 기록/UNKNOWN, 실제 풀/FD/임시 파일/heap 회수, 관리자 응답을 비교한다. P05는 물리 DB 예산/잠금, P11은 장애 복구, D12는 전수 회귀. 승인 수치·실측은 후속 인수이며 설계상 신규 DB, job 엔진, 거래 또는 메뉴를 추가하지 않는다.

권장 기본 경로는 **현재 승인된 단일 WAR + PostgreSQL 권위 + 노드 메모리 캐시 + 제한된 비동기 자원**이다. OP01~16은 별도 16개 엔진이 아니라 기존 기능의 상세 계약이다. 검토 시안은 대표 화면의 설정/조회 및 계산 동선이며 실제 운영 서버 명령·신규 권한/schema/정식 성능 증거가 아니다.

## 6. 개발 연결 및 인수

| 단계 | 인수 책임 |
|---|---|
| D01/D02 | 승인 노드/환경 예산·schema/typed policy·상속 및 migration/후보·활성·롤백/권한·비밀 보호 |
| D03 | SRC listener/물리 연결·stream/TGT pool, local bulkhead, timeout·cancel·단회 반환, 다른 연결/stream 격리 |
| D06 | 거래/Client/Adapter/그룹 참조 closure, 실효 상한 및 재승인 적용 |
| D07 | rate/quota/rolling/queue/permit·전역 경합·UNKNOWN·권위 DB 실패·정책 축소, P05/P10/P11 |
| D08/D09 | 영속 비동기 queue/Callback 동일 경계, attempt/trace/로그 OFF/결과 불명·보호·재실행 금지 |
| D10/D11 | 자동/수동/Health/CB 상태, 운영 예산/알림·화면 연결/조작·권한·공통 기능 및 실제 ACK |
| D12 | 실제 1/2/3/N 노드, 폭주·slow I/O·DB 장애·재시도·다른 그룹 격리, CPU/heap/native/FD/DB·저널/관리 응답 및 정상 기능 회귀; 운영 수치/성능 합격은 승인 기준으로만 판정 |

현행 설계 검산은 [시나리오 원장](../artifacts/r108-capacity-cases.json)에 기록한다. 수치는 검토 예시이며 운영 권위값이 아니다. 이 보완편은 실제 제품/검토 React의 신규 조작 완료나 전체 G04~G12 종결 증거가 아니다.

**C234 전체 시스템 DB 최소화:** [통합 표준 §3.3](development-standards.md#33-전체-실행-평면-db-최소화-및-기능별-동기화-계약-c234)의 Q0~Q5 분류, 노드군 DB 예산·관측 수집 비용, 모듈별 UI 연결 및 인수 조건을 적용한다.

**C246~C248 공통 연계:** [메뉴별 승인·개별 Adapter 제어](operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248)의 AP01~LC02 및 D246을 적용한다. 기존 승인·동기화·검증·감사 공통 기능 재사용, 서버별 상태/정책은 파생 표출, 거래별 추가 DB 접근 금지.

# JAG 설계·UI 통합 검수 결과서

- 기준일: 2026-12-19 · 단계 A(설계·UI 완성) · 설계 문서 v7.2-r147 + 04 U54~U65
- 범위: 설계 문서 검토·현행화(01~04, REQUIREMENTS, AGENTS, docs), 제품 React UI(`admin-ui/src`), 로컬 실행 HTML(`admin-ui/index.html`), 역할·권한별 업무 시뮬레이션, QA 원장 재고정
- 제외(지시대로 착수하지 않음): Java·Backend·DB·Gateway 엔진, 실제 인증·외부 송신, ZIP 생성, Git 작업
- 판정 원칙:
  - 브라우저 조작 결과는 모두 **Mock 통과**다. 실제 서버 저장·인가·승인 digest·동기화 ACK의 합격이 아니다.
  - 기술 PoC(P01~P07)는 모두 **실행 전**이다.
  - 원장 진행률은 이번 작업으로 올리지 않았다. PASS로 바꾼 항목은 0이다.
- 사용자 결정 원천: 04 §16.8 U01~U65. 이 문서는 결정을 복제하지 않고 ID로만 가리킨다.

## 1. 결론

| 항목 | 결과 |
|---|---|
| 사용자 결정 반영 | U01~U65 전부 정본·React·검토 HTML에 반영. 이번 회차 신규: U54~U65(§3, §3.1) |
| 기술 선정 | [실행 아키텍처 정본](../reference/runtime-architecture.md)에서 확정. 후보별 채택·보완·유지·제외 판정은 §2·§10·§10.1. 개발 단계에서 기술을 다시 고르지 않도록 기능 그룹 G1~G12 구현 골격(§7)과 PoC 반증 조건(§9)을 함께 둠 |
| 역할별 권한 시뮬레이션 | 기본 그룹 3종으로 각자 보이는 메뉴의 버튼 전수 + 교차 업무 흐름 + 권한 상승 차단 **151/151 PASS(Mock)** |
| 목록 머리글·값 정렬 | 전 메뉴 실측 불일치 **0** |
| 화면 순회 | 34개 화면, 콘솔 오류 0, 가로 넘침 0 |
| 업무·검색·등록 흐름 | 아래 모두 Mock: <br>• 업무 흐름 14/14 · 검색·동기화 14/14 <br>• 도움말·정렬 210/210 · 통계 63/63 · 저널 설정 13/13 <br>• 등록 70 · 계정 16 · 생애주기 12 · 검색 영역 48 · 알림 종·거래 로그 32 · TLS·가상 응답 20: FAIL 0 <br>• 입력 항목 도움말 156건: 중복·빈 설명 0 |
| 운영 번들 격리 | 검토 비밀번호·Mock·fixture·검토 모듈 문자열 **29종 모두 0** |
| 설계 문서 | 01 docx 80쪽 · 02 docx 580쪽(운영자 매뉴얼 그림 74장, 최종 화면으로 재촬영) · 03 docx 85쪽. 공용 그림 10장은 생성기 하나(`docs/tools/build-diagrams.py`)로 관리 |
| 원장 검사 | `verify-qa-closure.py` **통과**: 387단위, PASS 14, 잔여 373, 부정 시험 22종 거절. 해시 재고정 내역은 §5 |

## 2. 실행 방법

```powershell
cd admin-ui
npm ci
npx tsc --noEmit -p .                                   # 형식 검사
npm run build                                           # 운영 번들 → admin-ui/dist (검토 코드 미포함)
npx vite build --config tools/review-html.config.ts     # 검토 번들 → .jag-local/rebuild-ui
node tools/standalone-preview.cjs                       # 로컬 실행 HTML → admin-ui/index.html
cd ..
node docs/tools/ui-walkthrough.cjs
node docs/tools/ui-search-sync-check.cjs .jag-local/ui-search-sync-check.json
node docs/tools/ui-business-flows.cjs .jag-local/ui-business-flows.json
node docs/tools/ui-scenario-sim.cjs
$env:NODE_PATH='admin-ui/node_modules'; node docs/tools/verify-ui-boundaries.cjs
node .jag-local/qa-runtime/rbac-flow.cjs                # 역할·권한 → .jag-local/rbac-matrix.json
node .jag-local/qa-runtime/align-scan.cjs               # 전 메뉴 머리글·값 정렬 실측
node .jag-local/qa-runtime/stats-flow.cjs               # API 사용 통계(U55)
node .jag-local/qa-runtime/journal-flow.cjs             # 거래 기록 적재 설정·인스턴스 표시(U59)
node .jag-local/qa-runtime/record-flow.cjs              # account/lifecycle/help-align-flow도 같은 위치
$env:PYTHONUTF8='1'; python docs/tools/verify-qa-closure.py
python docs/tools/verify-db-trace.py; python docs/tools/verify-rolling-design.py
```

- React 원천: `admin-ui/src`(제품), `admin-ui/review`(검토 Mock 포트·검토 화면, Git 제외)
- 실행 HTML: `admin-ui/index.html`을 브라우저로 직접 연다.
  - 검토 계정: admin(시스템 관리자) · ops01(운영자) · dev01(개발자).
  - 비밀번호는 검토 Mock에만 있다.

## 3. 이번 회차 결정과 반영 (04 U54~U59)

| U | 내용 | 반영 위치 |
|---|---|---|
| U54 | 즉시 승인: 승인 권한자는 등록·수정·사용 중지·삭제 화면에서 바로 승인하고, 이력에 '즉시 승인'으로 남는다. 일반 사용자는 [후보 저장] 한 번으로 승인 신청까지 한다 | 등록·조치 명세, 승인 흐름, 업무 흐름 시험 F09b |
| U55 | API 사용 통계(최상위 메뉴). 건수·성공·실패, IN(SRC)·OUT(TGT)·응답 코드별, 일·월·연별. 집계 테이블 `api_usage_*`. 수집을 끄면 메뉴를 숨긴다. 시스템 성능 통계는 로그·대시보드와 중복이라 만들지 않는다 | 01 §2.5.1, 03 §6.3.1, `features/statistics`, 쪽 넘김 15건 |
| U56 | 거래 로그 24시간 초과 조회 차단: UI는 즉시 오류 + [조회] 비활성. 서버 2차 검증: 인증 → 권한 키 → 값 → 부하 상한 → 실행 직전 재확인 → 감사 | 개발 표준 §3.4, `history-query.ts`, AGENTS §3.4 |
| U57 | 통계 범위·관리 통신(관리 포트 분리·Push/Pull)·동기화(저장/적용 분리, 인스턴스별 버전, 부분 실패·롤백) 판정 | 핵심 엔진 '관리 통신' 절, 인스턴스 상세 '관리 통신·동기화' |
| U58 | 정본·요청도 검토 대상이다. 설계 최우선 원칙은 안정성·성능(S1~S10) | AGENTS §1-6·§3.0, 핵심 엔진 §0 |
| U59 | 기술 선정·실행 아키텍처 확정(사용자 검토 5건 반영). 상세는 아래 표 | [runtime-architecture.md](../reference/runtime-architecture.md), 01 §2.1.2, 03 §6.3.2, AGENTS §1-7, REQUIREMENTS I0·I2·I7·P02 |

U59 핵심 판정(근거·공식 출처·반증 조건은 정본 §2·§3.1·§10.1):

| 영역 | 판정 |
|---|---|
| HTTP 중계 | **채택**: Spring Cloud Gateway Server Web MVC(외장 Tomcat 11, 단일 WAR, 가상 스레드).<br>• 노선 조회: 스냅샷 기반 `RouterFunction`.<br>• JAG 단계: `HandlerFilterFunction`.<br>• 상태를 가진 SCG 필터(CB·Retry·RateLimiter·LB): 쓰지 않음.<br>• 자체 엔진: 송신 처리기에 한해, P02 반증 시에만 허용 |
| 송신 HTTP | **채택**: HC5 classic + Spring RestClient(Adapter·TLS 신원별 풀). HC5 Async는 제외 |
| 호출량·동시성 | **보완**: Bucket4j(인스턴스 로컬), Resilience4j Bulkhead·CircuitBreaker.<br>**유지**: 엄격 이동 구간·quota·전역 lease는 PostgreSQL(의미 완화 없음) |
| 메시징 | **채택**: Spring for Apache Kafka · Spring AMQP container |
| 거래 기록 무손실 | **채택**: 내장 Apache ActiveMQ Artemis 저널(in-VM, 동기 영속 송신) → DB 적재기(멱등 upsert, DB commit 후 메시지 확인).<br>• 대체안: 자체 FileChannel 저널(P07 반증 시).<br>• 장애 유형별 내구 범위: 정본 §5.6 |
| 제외 | Spring Cloud LoadBalancer, Quartz, ShedLock, picocli, springdoc, Spring Batch, pg_partman, Chronicle Queue, SQLite, 외부 브로커, SCG WebFlux |
| 통제 | Gradle dependency locking·verification, CycloneDX SBOM·SCA·라이선스 허용 목록, ArchUnit 구조 규칙을 CI 필수 단계로 둔다. 변경 8단계(AGENTS §1-7) |

UI 반영(U59):
- **로그 설정 관리 > DB 공통 정책**에 '거래 기록 DB 적재(저널)' 5개 항목을 추가했다. 각 항목은 범위·조합으로 검증한다.
  - DB 적재 주기: 1~60초, 기본 5
  - 최대 건수: 100~10000, 기본 1000
  - 적재 지연 경보: 30~3600초, 기본 60, 적재 주기의 3배 이상
  - 저널 경고 임계: 50~80%, 기본 70
  - 저널 위험 임계: 60~95%, 기본 85, 경고 임계 + 5%p 이상
- **인스턴스 상세**에 '거래 기록 적재' 구역(미적재 기록·가장 오래된 미적재·마지막 적재·저널 저장소)을 추가했다. 관리 전용 인스턴스에서는 감춘다.
- 도움말 3개 화면과 열 도움말(통계 열 8개)을 갱신했다.

### 3.1 이어서 반영한 결정 (04 U60~U65)

| U | 내용 | 반영 위치 |
|---|---|---|
| U60 | 통계 빠른 기간·시간대별 분포, 차트 색, 로그인 화면 새 디자인 | `features/statistics`, `LoginPage.tsx`, `theme.css` |
| U61 | 상단 알림 종, 거래 로그 검색(API 이름 기본·포함 검색), 검색 조건 = 목록 열, 선택 값은 공통 코드에서만(그룹 108개) | `shared/codes/code-book.ts`, 개발 표준 §2.3, `verify-select-codes.cjs` |
| U62 | 문서를 보기 좋게: 공용 그림, README 화면 사진, 실제 목차 | `docs/images/`, `.github/readme/`, 01·02·03 docx |
| U63 | 제품 문서는 완성된 제품 기준 현재형. 개발이 끝나면(I8) 실제 빌드와 전수 대조 | AGENTS §1.3, 제품 문서 24종 |
| U64 | 기본 권한 그룹을 시스템 관리자·운영자·개발자 3종으로 축소. 자기보다 넓은 권한의 그룹 부여·계정 조치 차단. Client 목록·검색에 사용 여부 | 권한 시드, `admin-account-contract.ts`, `catalog.ts`, 01 권한 절, 02 §3·A.09·A.26·A.27, AP01 표 |
| U65 | 설계·UI 단계 마감. 착수 조건은 사용자의 착수 지시, 잔여 검수는 개발 묶음에서 종결, 잔여 0은 출시 조건 | REQUIREMENTS §0, 04 §15.4, 개발 시작 안내 §5, 원장 `closure_rule` |

### 3.2 마무리 검수에서 찾아 고친 결함

| 결함 | 조치 |
|---|---|
| 등록 화면 도움말에 같은 항목이 두 번 나오거나(5건) 설명이 "값을 입력합니다."뿐(43건) | `shared/help/field-help.ts`로 조립을 한 곳에 모음. 숫자 범위·기본값은 입력 명세에서 계산. 검사 `help-form-shot.cjs` 추가 |
| 운영 대시보드 코드에 검토용 분기와 예시 Adapter ID 3개가 들어 있었음(AGENTS §1.2 위반) | 포트 `readDashboardDefaults`로 옮김. 설정 목록의 등록 버튼을 검토 모드에서만 켜던 조건도 제거 |
| 02 본문이 화면과 다른 옛 메뉴 이름을 사용(약 250곳) | 화면 표시 이름으로 통일. 메뉴 수 34개, 거래 로그 기본 숨김 열도 실제와 일치 |
| Word가 저장하면서 붙어 있던 표를 합쳐 머리글이 어긋남(02 96곳, 03 12곳) | 표 사이에 간격 문단을 넣어 분리. 합쳐진 표 0 확인 |
| 검토 대역이 미사용 설정도 '사용 중'으로 다루고, 사용 중지를 동기화해도 목록의 사용 여부가 그대로였음 | 목록 값에서 상태를 읽고 동기화 결과를 목록에 반영. 검사 `clients-shot.cjs` 추가 |
| 권한 그룹 저장을 화면만 막고 서버 역할을 하는 대역은 다시 확인하지 않았음 | 저장 직전 `role-groups:edit`와 '내게 없는 권한은 줄 수 없음'을 확인 |
| 권한 그룹 상세에 실제 권한 표와 다른 고정 예시 표가 함께 나왔음 | 고정 표 삭제 |
| 검토용 비밀번호가 추적 중인 검사 스크립트 21개에 있었음 | 환경 변수 `JAG_REVIEW_PASSWORD`로 교체. **Git 이력에는 남아 있음**(§6-8) |

## 4. 설계 문서 현행화 (이번 회차)

| 문서 | 변경 |
|---|---|
| `docs/reference/runtime-architecture.md`(신규) | 기술 선정·실행 아키텍처 권위 정본. 문서 권위 지도, 선정 기준, 판정표, SCG MVC 공식 사실·흐름·구현 골격, 실행 평면·풀·DB 연결 예산, 기록 계층 A~D와 Artemis 저널·적재기·장애별 내구 범위, 기능 그룹 카드 G1~G12, 변경 절차·CI 통제, PoC, 검토 판정 |
| 04 `JAG-04-Decisions.md` | §16.8 U54~U59 |
| `core-engine-design.md` | A05·§7.4 실행 모델, 통계 수집(적재기 집계) |
| `development-standards.md` | Q3 기록 내구성, §3.5 기술 사용 통제 |
| `adapter-capacity-contract.md` · `architecture.md` · `configuration.md` | MF-06 송신 전 필수 내구화, 권위 정본 링크, '거래 기록 저널' 설정 절 |
| AGENTS · REQUIREMENTS | AGENTS §1-7(기술 선정 순서·금지·8단계·자동 강제), 버전 줄.<br>REQUIREMENTS 원칙 7(기술 재논의 금지), I0·I2·I7·P02 |
| 01 docx | §2.1.2 신설(원칙·판정표·G1~G12·내구 범위·통제), §2.5.1 통계 문구.<br>이전 기준 문단 29곳에 파란 U59 주석(HC5 Async·가상 스레드·spool·kafka-clients·토큰 버킷) |
| 03 docx | §6.3.2 신설(`journal_gap`, trace `node_id`·`boot_id`·`result_loaded_at`, UQ(node_id, boot_id, record_seq), `api_usage_gap` 사유). 체크포인트 테이블은 두지 않음 |
| 02 docx | 전체 재생성(580쪽, 186개 항목, 그림 74장). 표지 "설계 정본" |

## 5. 정리·도구·원장

| 구분 | 내용 |
|---|---|
| 삭제 | `docs/tools/verify-ui-sync.py`(구 필터 형식 전제, 폐기). 참조 4곳은 현행 도구로 교체.<br>그 밖에 `.jag-local`의 낡은 실행 로그, `regress.log`, `record-flow.txt`, `qa-runtime/nav-dump.cjs` |
| 수리 | `verify-db-trace.py`: 표 번호 대신 머리글 내용으로 찾도록 재작성. HEAD에서도 이미 실패했다(Word가 매핑 표를 합침).<br>결과: 물리 53, 논리 79, 추적 96/42 |
| 시험 갱신 | `ui-business-flows.cjs` F09b: U54 버튼명 '후보 저장' 반영.<br>`rbac-flow.cjs`: 메뉴 34개.<br>신규 `journal-flow.cjs` |
| 원장 재고정 (설계 단계 전권 위임에 따름) | `qa-closure.json`·`qa-feature-conditions.json`·`qa-area-conditions.json`·`qa-pass-evidence.json`.<br>• 기능 조건 220개 중 206개는 문구가 그대로라 문단 번호만 이동했다.<br>• 14개는 U55/U59 주석·개정으로 문구가 바뀌어 현행 문구로 재고정했다(API-002 ×2, API-010, TGT-001, VAL-002, LOG-002, LOG-003, OPS-002, TGT-008, MTR-002, OPS-009, SCP-007 ×2, MSG-11).<br>• 02 셸 표 6행(QA-SHELL-T177/T183)은 같은 행을 찾아 표·행 번호를 옮겼다.<br>• 원천 해시를 갱신한 파일: 01·02 docx, C260·C261 계약.<br>• 현행 증거 파일 `r139-protocol-scope-result.json`: 문단 번호만 갱신했다.<br>• **판정 상태 변경 0건.**<br>• 백업: 세션 임시 폴더 |
| 마무리 재고정 | 01 문서 앞부분에 목차·그림이 들어가 조건 220개가 모두 뒤로 밀렸고, 7개는 같은 문장의 표현만 바뀌어 현행 문구로 고정했다(API-010, OPS-002, MTR-002, OPS-009, SCP-007 ×2, MSG-11).<br>• 02 행위 16개: 메뉴 이름 변경 10개, 합쳐진 표 분리 6개. 같은 행을 찾아 위치와 문구를 옮겼다.<br>• Quick Start 시드 계약의 표 위치·해시를 새 02에 맞췄다.<br>• **판정 상태 변경 0건**(변경 전후 2,213개 상태 값 대조) |

## 6. 승인·결정 필요 사항

1. **개발 착수 조건**: 확정했다(04 U65). 사용자의 착수 지시로 시작하고, 잔여 373개는 개발 묶음 I1~I8에서 닫는다. 잔여 0은 출시 조건이다.
2. **원장 고정 캡처 303장**: 과거 캡처에 옛 ID 표기가 남아 있다. 재촬영 여부를 결정해야 한다.
3. **U 번호 → 정식 C 번호 부여**(04 §16.8은 추적용 U 번호).
4. **권한 그룹 시작값·Client 사용 여부 열**: 사용자 결정으로 확정했다(04 U64). 계정에는 그룹 하나를 지정한다. 저장 구조와 서버 계산은 여러 그룹을 지원한다(C249).
5. **사용자 결정이 남은 2건**: 메시징·비동기·파일 중계의 가상 응답 의미, 마지막 관리 경로의 원격 재시작. 둘 다 꺼진 상태가 기본이라 착수를 막지 않는다. 확인 시점은 [개발 시작 안내 §5](../guide/00-development-start.md#5-남은-검수-항목을-닫는-곳).
6. **Git 추적 규칙 충돌**: 정본 docx·`docs/`가 추적 중이다. 반면 AGENTS §1.1은 이들을 로컬 전용으로 정한다. `.gitignore`는 바꾸지 않았다.
7. **PoC 결과에 따른 분기**: P02(SCG 송신 연결점·Body 스트리밍), P07(Artemis 저널 장애 주입)이 반증되면 정본에 정해 둔 대체안으로 간다. 대체안 밖의 선택은 사용자 확인 대상이다.
8. **저장소 공개 전 이력 정리**: 정본·내부 문서와 검토용 비밀번호가 이미 비공개 원격 저장소 이력에 있다. 공개로 바꾸기 전에 이력 정리(또는 새 저장소)가 필요하다. 이 비밀번호는 검토 대역 전용이며 제품에는 쓰지 않는다.

## 7. 잔여 작업 (정직한 현황)

| 잔여 | 영향 |
|---|---|
| Adapter·API 편집, TLS, 가상 응답, 승인·동기화 화면은 완성됐지만 `admin-ui/review`에 있음 | 어느 묶음(I2~I7)에서 `src/features`로 옮길지 [개발 시작 안내](../guide/00-development-start.md)에 정해 둠 |
| 기술 PoC P01~P07(SCG MVC 연결점·가상 스레드 pinning·HC5 풀·Artemis 저널 kill -9/전원 차단/디스크 가득·DB 30분 단절 등) | 실행하지 않음. 정본에는 수용·반증 조건만 있다 |
| `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py` | Java 골격이 없어 실패한다(단계 C) |
| 검토 HTML Python 검사 9종 | Python playwright가 없어 실행하지 못함(환경 제약). 같은 범위는 Node 흐름 시험으로 확인 |
| 엑셀 업로드 서버 권한 재검사, 실제 서버·인가·XLSX·TLS·부하 시험, 확대 200%·스크린리더 | 실행하지 않음 |
| README·제품 문서 | U63에 따라 완성된 제품 기준으로 작성됨. 실제 빌드와 대조하기 전에는 공개하지 않는다(I8) |

## 8. 검수 근거 (2026-12-19 최종)

| 검사 | 결과 |
|---|---|
| `npx tsc --noEmit -p .` · `npm run build` · 검토 번들 · `standalone-preview.cjs` | 통과 |
| `leak-scan.sh`(운영 번들에서 검토 비밀번호·Mock·예시 ID 29종 검색) | 모두 0 |
| `run-all.sh` 19개(최종 빌드에서 한 번에 실행) | 전부 종료 코드 0, FAIL 0 (Mock) |
| ├ `rbac-flow` · `stats-flow` · `journal-flow` | 151 · 63 · 13 |
| ├ `record-flow` · `account-flow` · `lifecycle-flow` | 70 · 16 · 12 |
| ├ `help-align-flow` · `align-scan` · `search-column-scan` | 210/210 · 불일치 0 · 불일치 0 |
| ├ `search-panel-shots` · `guard-flow` · `txlog-bell-flow` · `tls-virtual-flow` | 48 · 10 · 32 · 20 |
| ├ `ui-walkthrough` · `ui-business-flows` · `ui-search-sync-check` | 34개 화면 오류 0 · 14/14 · 14/14 |
| └ `ui-scenario-sim` | 확인 2건(대시보드 20행, 승인 정책 관리 16행은 고정 표라 유지) |
| `help-form-shot.cjs` | 34개 메뉴 입력 항목 156건, 중복·빈 설명 0 |
| `clients-shot.cjs` | 6/6(사용 여부 열·검색·상세·동기화 후 목록 반영) |
| `login-size-shots.cjs` | 1024·768·420·360 폭 잘림 0(권한 그룹 변경 전 빌드에서 실행, 로그인 화면은 그 뒤 바뀌지 않음) |
| `verify-select-codes.cjs` · `verify-ui-boundaries.cjs` | 그룹 108개 문제 0 · 위반 0 |
| `verify-doc-links.py` | 문서 24종, 링크 432개, 문제 0 |
| `verify-db-trace.py` · `verify-rolling-design.py` | 통과(물리 53 · 논리 79) · 통과 |
| `verify-qa-closure.py` | 통과(387단위, PASS 14, 잔여 373) |
| `verify-design-contract.py` · `verify-memory-first-design.py` · `verify-module-blueprints.py` | **실패**: Java 소스 폴더가 아직 없어 실행할 수 없다. I0 이후 실행 |
| docx 렌더(Word) | 01 80쪽 · 02 580쪽 · 03 85쪽. 대표 쪽을 육안으로 확인(전 쪽 확인은 아님) |

대표 화면 증거: `.jag-local/manual/`(메뉴별 list/detail/form, 권한 표). 권한 행렬 원자료: `.jag-local/rbac-matrix.json`.

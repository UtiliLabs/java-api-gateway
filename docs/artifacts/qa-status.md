# 현행 정본 검수 상태 (r144)

**범위:** 설계/요구 정본과 UI 디자인 시안. Java/BE/DB 및 실제 제품 개발을 수행하지 않는다. 실제 제품 시험은 별도 D/P/S/QS 인수. 과거 검수 원본은 r112 입력 ZIP에 남으며 개발 전달본에는 현행 원장과 재현 가능한 증거만 유지한다.

## 관문 및 차단

- **설계 단계 마감(04 U65, 2026-12-19):** 개발 착수 조건은 사용자의 착수 지시다. 잔여 373개는 [개발 시작 안내 §5](../guide/00-development-start.md#5-남은-검수-항목을-닫는-곳)의 묶음에서 실제 증거로 닫고, 잔여 0·관문 11/11은 출시 조건으로 유지한다. 판정은 바꾸지 않았다.

- 04 §15: G01/G03 통과, 전체 2/11(18.2%). 기존 G04 12/32(37.5%)는 과거 기준선, 현행 완전 업무 조작 0/32(이전 부분 증거 보존). G02 외부 원문 미확보 제외. 신규 전수 관문 종결을 선언하지 않는다.
- 04 §15.3/15.5: 32개 업무의 미결, 96개 기능의 기존 본문 대조, 정책/승인/P10 차단을 단일 관리한다. C246의 9개 결정 확정; ADM 원격 재시작 범위 1건 확인 대기. 정확 schema/action·실물 인수는 별도.
- 01/03의 36곳 및 02의 110곳 직접 정정 이후에도 01/02/03 전체 본문과 최신 보완편의 통합 및 전체 업무·시각·의미 검수는 여전히 잔여다. UI 디자인 시안 검증은 제품 저장·인가·성능의 증거가 아니다.

## r144 현행 검수

- [98개/475행위 최신 원문 추적](r144-independent-review.json). 신규 모델 반례 81조건, 영향 모델 회귀 438조건, 최종 W03 브라우저 126조건 통과. 잘못된 보호 상태/타입, 적용 범위, 신규 의존성 합성 및 노드 상태 수정. DB 예외 논리 제거 및 실제 만료 정리 권위 잔여. 전체 관문·세부 종결 수 변경 없음.

## r143 이전 검수

- 최종 CSS 및 캐시 수정 후 [브라우저 117조건](r143-ui-integrity-result.json) 통과, [캐시 모델 10조건](r143-preference-model-result.json) 통과. 손상된 캐시 및 prototype 키 처리 보완. 실제 HTTP origin 탐색은 ERR_BLOCKED_BY_ADMINISTRATOR로 차단되어 새로고침 영속 검수 미완료. 전체 관문 및 세부 종결 수 변경 없음.

## r142 이전 검수 — 공통 입력/목록/설정 적용 증거

- 관문 2/11, 세부 14/387(잔여 373), G07 13/125, W 0/9, R123 4/24. 신규 완전 PASS/재개방 0. [92건/475행위 현행 추적](r142-independent-review.json). 475개 원장 ID 완전 일치; r139 판정은 역사적 기준선이며 r142 전수 실행 합격 아님.
- [모델 106조건](r142-integrity-result.json), [브라우저 117조건](r142-ui-integrity-result.json), [설정 세대 104조건](r142-generation-result.json), [수명주기 56조건](r142-lifecycle-model-result.json). 컬럼/페이지 크기 동일 세션 32개 화면 확인. 브라우저 새로고침·재로그인, 실제 서버 저장, 전체 권한·분기 및 Word 확대/시각 검수 잔여. 실제 서버 적용 결과 대신 명시적 예시를 별도 사용. 01~03 Word 원문 바이트 보존; Java/BE/Git 미실행. 117조건은 최종 상세 화면 여백 CSS 조정 직전의 합격 증거이며, CSS 이후 재실행은 시간 제한으로 중단되어 최종 전체 브라우저 회귀 미종결.

## r141 이전 검수 — 승인 UI 복원 및 공통 계약 정정

- 관문 2/11, 세부 14/387(잔여 373), G07 13/125, W 0/9, R123 4/24. 신규 완전 PASS/재개방 0. 기존 437개 행위 및 C259/C260의 18개 추가 계약 보존; C261은 기존 보강.
- [독립 요청 47건 추적](r141-independent-ui-review.md). r141 당시 추가 원문 미확보 (r142에서 92건 통합 원문 확보); 신규 완전 합격으로 계산하지 않는다.
- [승인 6차트/조회 팝업 45조건](r141-approved-dashboard-result.json), [관리 감사 컬럼 34조건](r141-audit-columns-result.json), [기록 저장 시각 34조건](r141-log-time-result.json). r141 초기 3차트 shell 결과 및 해당 캡처는 현재 차트 합격 증거에서 제외.
- [보호 모델 127조건](r141-isolation-model-result.json), [TLS UI](r141-tls-ui-result.json), [가상 응답 UI](r141-virtual-ui-result.json), [메시징 운영 UI](r141-messaging-operations-result.json), [자동 통제 UI](r141-isolation-ui-result.json). 실제 제품 권위·TLS·broker·JVM 시험 아님. 02 및 03 원문 직접 수정, 원본 이미지/기존 행위 해시 유지. 현재 단계 전체 업무·시각·Word 및 권위 연동 미종결. Java/Backend/Git 미착수.

## r140 이전 검수 — 메시징 완료 경계 및 운영 UI

- 관문 2/11, 세부 14/387(잔여 373), G07 13/125, W 0/9, R123 4/24. 신규 PASS·재개방·범위 증가 0. r139의 SCP-006/MSG-01 합격 증거 유지. 변경 전 소유 문서 해시는 `prior-evidence/r139/`에 보존.
- MSG-02/03/04/06/08/09/10 부분 보완. [완료 모델 63조건](r140-messaging-completion-result.json), [운영 UI 19조건](r140-messaging-operations-result.json). 실제 브로커/DB/관리 API·실행·성능 검증은 아님. 일반 오프라인 UI는 QA 제어 숨김과 미연결 안전 차단만 완성; 실제 조회/명령 포트 및 전체 상태/시각 검수 잔여.
- 원문 01~03 바이트 유지. 공통 실행기, DB/API 논리 및 운영 UI 소유 문서 직접 수정. 신규 물리 테이블·관리 메뉴 없음. 제품 개발/Git 미실행.

## r137 이전 검수 — C261 기존 보호 계약 강화

- C261은 기존 MTR-003/004, CAP/F/OP 및 HA/OPS/ERR 보강이며 신규 검수 분모 없음. 전체 관문 2/11, 세부 12/387(잔여 375), G07 11/125, W 0/9, R123 4/24. 기존 완전 PASS 및 원문 해시 보존; 신규 PASS/재개방 0. 기존 G07 6개 단위를 구체화하여 PARTIAL로 관리.
- [정적 모델 120조건](r137-isolation-model-result.json), [오프라인 운영 UI 34조건](r137-isolation-ui-result.json), JS 오류 0. 최소 scope 통제, 독립 수동/보안/fence, fresh/threshold/probe/ramp, 자원 상한·정리/UNKNOWN 및 오류 분류 모델. 기존 4개 업무군의 조회/9개 scope 필터/상세·이력/접기 및 표적 viewport 확인. [W03 126조건](r137-w03-unified-result.json), [TLS UI 12조건](r137-tls-ui-result.json), [가상 응답 UI 20조건](r137-virtual-ui-result.json) 영향 회귀 통과(최종 3개 scope 표본 추가 직전). 제품 권위/동시성/물리 자원 예약의 실행 증거가 아님.
- 기존 01~03 Word 바이트 유지. 현행 상세 소유 정본과 기능/DB/API/아키텍처/UI/운영·설치/개발 및 원장에 연결. 정확 임계/예산 승인 및 운영 profile, 공정 허가/복수 자원 원자 처리, 실제 wire/권한·Adapter 개별 운영 상세 및 전체 시각/빌드, 실물 단일 JVM 장애/부하/정합성 검수는 잔여. Java/Backend 및 Git 작업 없음.

## r136 이전 검수 — C260 직접 승인 추가

- 1차 수신 mTLS/양방향 TLS 승인: 기존 369 단위 + VR 8 + TLS 10 = 387, 기존 완전 종결 12, 잔여 375, G07 11/125. 관문 2/11, W 0/9, R123 4/24. 신규 PASS/재개방 0. C260은 10/10 미종결(부분). 기존 PASS는 이전 범위의 근거이며 변경된 문서 원문 해시 보존과 새 계약의 수용은 별개다.
- 기존 7개 소유 MD(공통 실행기/아키텍처/DB 매핑/운영/관리 UI/통합 표준/배포 설정)에 통합. SRC/TGT 및 API 오프라인 후보 폼·저장·적용 모델·상세 연결. [모델 50조건](r136-tls-model-result.json), [브라우저 12조건](r136-tls-ui-result.json), JS 오류 0. 원장 부정 19조건 및 정본 구조 부정 15조건. W03 126, VR UI 20, 메시징 62, 수명주기 UI 20, 설정 모델 104, 수명주기 모델 56, VR 모델 3130 회귀 통과. UI 3개 표적 캡처(전체 육안 아님).
- A 잔여: 기존 01~03 Word 원문 및 전체 시각, Client 다중 인증서/키·인증서/운영 UI와 정본 exact API·권한·물리 관계·DDL, typed 참조/승인 digest, 실제 운영 포트 및 빌드. TGT는 송신 후보 저장까지, SRC/API는 로컬 후보 승인·동기화까지. 자산 ID의 형식 검사이며 실제 자산/CA/키 또는 인가 권위 확인 아님. 별도 승인 외부 proxy/RFC 8705 미지원; 실제 TLS·회전·폐기·부하·우회 시험 P02/P11/D12 미실행. Java/Backend/Git 변경 없음.

## r135 이전 검수 — C259 직접 승인 추가

- [VR-01~08](../reference/virtual-response-contract.md) 및 `qa-closure.json`의 승인 확장. 8개 수용 단위 추가, 전체 12/377 (잔여 365), G07 11/115. 관문 2/11, W 0/9, R123 4/24; 신규 PASS/재개방 0. 기존 369 기준선 보존.
- [모델](r135-virtual-model-result.json) 3,130조건, [브라우저](r135-virtual-ui-result.json) 20조건. 변경 영향 W03 126, 설정 104, 수명주기 모델 56 및 브라우저 20, 메시징 62 통과. 원장 부정 17개 및 구조 부정 15개 통과. 실제 권위/전송/DB/캐시·스케줄러 미실행. 전체 Client/로그/이관 UI와 Word 원문 통합, 전체 시각·운영 포트, 비동기/파일/메시징 원천 의미 미종결. 현재 A 단계.

## r134 이전 검수

- W03 일반 오프라인 SRC/TGT/API 단일 목록·후보 모델: 기존 70행 표시값, 활성/후보 분리, 신규 저장·승인·동기화 후 동일 ID 재조회, 환경 격리, 검색/페이지/컬럼·복귀, Excel 미연결 차단. [126조건](r134-w03-unified-result.json), JS 오류 0. 4개 viewport 가로 범위 표적 확인; 전체 육안·접근성 아님.
- 영향 회귀 [generation 104](r134-generation-result.json), [수명주기 모델 56](r134-lifecycle-model-result.json), [브라우저 20](r134-lifecycle-browser-result.json), [메시징 62](r134-messaging-route-result.json). 이전 QA 경로에서 실행, 기존 증거 별도 보존.
- 원천 부족 기존 객체 수정/복사 차단. 전체 typed 참조/승인 digest·실제 권위, Excel 서비스, 운영 entry/승인 스택 build 및 다른 업무의 이중 구조 미종결. 신규 세부 PASS 0, 재개방 0, 12/369(잔여 357), W 0/9, R123 4/24, 관문 2/11 유지. 최종 인계 불가.

## r133 이전 검수

- 04 §15.6: 제품 계승 React UI·W01~09 통합 종결, 실제 Backend/Java 금지. r131 독립 지적 12개는 원장 별도 연결. 107 기능/220 원문 문단, 기존 437 행위/38 추가 위치, 32 업무, 369 수용 단위 및 R123 24건을 동일 원장으로 연결. 기존 12/369와 4/24 유지; 의미/시각 자동 승격 없음.
- 제품 화면 통합, 전체 typed 원천/승인 digest, 문서 전수와 실물 인수는 별도 상태로 관리한다. W 종결 0/9.
- [원장 자동 검증](r133-qa-closure-result.json): 369 수용 단위와 24 요청 집계 일치, 부정 검사 12개 통과. 현행 보존 PASS 기준선 확인용이며 신규 PASS 전이 검증과 전체 하위 조건별 의미 판정은 잔여.
- [React 표적 검수](r133-product-ui-result.json): 30 메뉴 기본 진입, 업무 조작 진입/복귀, API 원본 다중 SRC 상세와 동일 ID 연결, 중복 경로 차단 및 QA 조작 분리 108조건 통과. 목록과 변경 후보의 데이터 권위 통합, 전체 업무 및 육안·접근성, 운영 build는 미종결. 기존 제품 행위 보존 여부의 전체 회귀는 미실행.
- [정본 구조 검수](r133-design-contract-result.json) 및 UI 원천 재생성·HTML/CSP 구조 기준선 일치. 신규 세부 PASS 0, 재개방 0; 현행 잔여 357/369. 개발 인계 불가.

## r132 이전 검수

- [DB 교차 검수](r132-db-cross-review.json): 48개 물리 원천, 79 논리 매핑, 96 기능/42 조회 추적 및 M01~09의 현재 원천 위치와 잔여 연결. Flyway 단일 권위 정적 설계 1개 종결(G11 1/57, 잔여 56). 실제 migration/운영 UI 시험 NOT_RUN.
- [03 직접 정정](r132-db-source-corrections.json): 17개 행의 OAuth 후속 범위, 메시징 멱등/복구·관측 및 선택 로그 권위 일치; 4개 Word 구조 검사, 03 61쪽 렌더링. 전체 확대 육안·의미 검수 미완료. G10 0/5, G07 11/107, 전체 2/11 유지.
- 신규 제품 기능/사용자 승인 없음. 기존 Java·React 소스 불변. 현행 [구조 검사](r132-design-contract-result.json).

## r131 이전 검수

- [HA-004 정적 계약](r131-ha-recovery-result.json) 종결, G07 11/107(잔여 96), 전체 2/11 및 R123 4/24 유지. 19개 원문/결정표 추적 확인; P11/D12 실제 전환/복구 NOT_RUN.
- API-007 부분 보완: 알려진 직접/간접 참조의 영향 API 승인 후보 동시 포함 검사 및 확인창 표출. 전체 권위 참조와 승인 digest 결박 잔여. [generation 104](r131-generation-result.json), [수명주기 56](r131-lifecycle-model-result.json), [브라우저 20](r131-lifecycle-browser-result.json), [경로 브라우저 62](r131-messaging-route-result.json). 전체 업무/보안·시각 미종결.
- [현행 구조](r131-design-contract-result.json), 01~03 Word 및 Java 불변.

## r130 이전 검수

- [정적 설계 ARC-001/002](r130-architecture-contract-result.json) 종결, G07 10/107(잔여 97), 전체 2/11 및 R123 4/24 유지. [Memory-First](r130-memory-first-result.json) 19 모듈/Q0~Q5/산술 및 5개 부정 검사. 기존 원문 보존, 제품 성능/JDBC/분산 시험 NOT_RUN.
- [안전 수명주기 모델](r130-lifecycle-model-result.json) 및 [브라우저](r130-lifecycle-browser-result.json): 승인 유형, 폐기 후 재활성화 방지, 명시 선택 전건/메뉴 전체 적격 후보와 제외 공개, revision·boot 확인, 최신 정상 노드 재적재 제한. [generation](r130-generation-result.json), [메시징 경로](r130-messaging-route-result.json), [정책 연결](r130-linkage-result.json) 영향 회귀. 전체 업무 조작/권한·시각·실제 권위 미종결.
- [현행 구조](r130-design-contract-result.json) 및 동기화 기준선 갱신. 새 기능/제품 소스 변경 없음.

## r129 이전 검수

- [HTTP-004 정적 계약](r129-transfer-contract-result.json) 신규 종결. G07 8/107(잔여 99), 전체 2/11, R123 4/24. 실제 파일 스트리밍/로그/DB 등 제품 시험 NOT_RUN.
- [최종 generation 모델](r129-generation-result.json) 95조건: 16개 영역 원본 ID, batch 최종 참조·경로·타입/방향, 파일/동기/비동기 조합. [브라우저](r129-ui-integration-result.json) 24조건 및 [카탈로그 기존 업무](ui-review/catalog-management-r129-result.json) 37조건. 공통 코드/메시지 Excel 기존 목록 진입·복귀, 파일/ASYNC 차단, 오류 행 위치/수 정정.
- [공통 Excel](r129-excel-review-result.json) 150조건, [경로](r129-messaging-route-result.json) 59조건, [메시징 Excel](r129-messaging-excel-result.json) 206조건. 현재 검토 시안·구조에 한정, 전체 관문 합격 아님. 01~03 Word 변경 없음, 기존 Java/DB 제품 개발 미착수.
- [현행 구조](r129-design-contract-result.json). 다른 화면 이중화·전체 데이터/행위/시각·권위 계약은 미종결. R123-11 부분 보완.

## r128 이전 검수

- [정적 범위 계약](r128-scope-review-result.json): SCP-001/005 신규 종결, G07 7/107·잔여 100. 전체 2/11, R123 4/24 유지.
- [03 원문 정정](r128-db-route-corrections.json): 15개 위치, HTTP leg/메시징 leg 분리, 원천 route와 대상 분기, 조회/범위 추적. DB/UI 및 실행기 소유 문서 동시 정정. 실제 물리 schema/DB 및 전체 G11 미종결.
- [경로](r128-messaging-route-result.json) 59/59, [메시징 Excel](r128-messaging-excel-result.json) 206/206, [공통 Excel](r128-excel-review-result.json) 150/150. 공통 검증기 보호 조건명 공백·우선순위 누락 차단. 브라우저 JS 오류 0. 실제 XLSX/API/broker/제품 실행 아님.
- [현행 구조](r128-design-contract-result.json), 03 최종 렌더 60쪽(전체 100% 확대 육안 미완료). 01/02 원본 유지. 기존 목록/최신 시안 이중화·전체 업무 종결 잔여. 공유 URL 미열람.

## r127 이전 검수

- [정적 계약 검토](r127-scope-review-result.json): SCP-002/003/004/007 신규 종결, G07 5/107·잔여 102. 제품 시험 NOT_RUN, R123 4/24 및 전체 2/11 유지.
- 03 §6.1 PROTOCOL에 승인된 Kafka/RabbitMQ 추가 및 source_system 조건부 필드 정정. 공통 코드 검토 seed·표본 동기화; [카탈로그 경계](r127-catalog-edge-result.json) 34/34, [브라우저](r127-catalog-browser-result.json) 23/23. 58쪽 렌더링, 전체 확대 시각 검수는 별도.
- Client/서비스 통제는 기존 목록 툴바에서 Excel 진입·목록 복귀. [Excel 영향 회귀](r127-excel-review-result.json) 150/150. 전체 업무/권한/실제 XLSX 및 다른 화면 이중화 미종결. 기존 증거 보존, 01/02 및 Java 소스 미변경.

## r126 이전 검수

- 고정 범위 유지. [현행 원장](qa-closure.json): R123-20/24 A 설계 종결(기존 02/13 보존), 4/24·잔여 20. G07 MSG-11 정적 설계 1/107(잔여 106); 전체 2/11 유지. 실제 P01/P02/P05/P09/P11/D12 시험은 별도. 신규 요구사항 없음.
- [메시징 Excel 시안](r126-messaging-excel-result.json) 182/182, 15 protocol 조합/30 신규·수정 상태의 핵심 필드 검증 및 후보/취소/미확인. 기존 공통 Excel 150/150 회귀. 실제 전체 원천 열·권위 schema 및 XLSX/DB 미실행; R123-14 부분. UI 단일화 미종결.
- OP02/03/09의 관리·정리·로그 동시 물리 자원 보호, MSG-11/P01/P02/P11 공식 client·선택 기동 및 배포 호환 설계를 소유 문서에 직접 보완. 03 trace/attempt의 필수 권위와 step 선택 진단 분리 및 M04/M09·실행기 대조, 58쪽 렌더링 및 변경 페이지 확인; G10 전체 확대 검수 미종결. 01/02 원본 불변. 기존 ADM 미결과 외부 자료/실물 실행 경계 유지.

## r125 이전 검수

- C257~258: 04 §15.4와 [단일 세부 종결 원장](qa-closure.json). 승인 범위 동결, 이전 업무별 증거 및 변경 영향 재개방 구분, 9개 관문의 고정 수용 단위와 24개 독립 검토 출처의 27개 기존 원인 그룹 연결. 제품 시험/외부 원문은 별도 유지. 현재 전체 관문 신규 종결 0. R123-02/13의 A단계 조건 2개 종결; 다른 22개 요청은 부분/미종결. 51 출처를 독립 결함 수로 계산하지 않음.
- [메시징 route/Topic 실제 UI 조작](r125-messaging-route-result.json) 54조건. 잘못된 Topic 9가지 확인창 전 차단·오류 포커스, 다중 Topic, 기본/조건부 경로 공존, 중복 조건 차단, 기존 9조합 및 참조 보호. 검토용 React만; 실제 서버 권위/Excel·복사/이관 전체/운영 build 미실행. 이전 r123 증거는 당시 baseline 유지.
- 공통 실행기 §2.2.1의 9개 장애 경계, source identity/소유·버퍼·인가·외부 broker 정책, 통합 표준 §3.3.3의 DB 장애/초기 P05, M01/M02 정적 Topic/조건 route 계약 및 운영 가이드를 직접 보완. 승인 기능 추가 없음. Word 01~03 변경 없음(기존 MSG 원문 유지), 전수 Word·React 의미/시각·단일 UX는 미종결. 최신 React 전체 승인 전.

## r124 현행 변경 검수

- [메시징 운영 React 검토 50조건](r124-messaging-operations-result.json): 등록 24조건, 신규 운영 24조건, 모바일/JS 2조건. 권한 분리, 결과 불명, 재처리·원천 완료 구분, 팝업 취소, 최신 boot ACK 및 제어 영향 확인. 실제 broker/DB/API/제품 빌드 아님. 기존 9조합 증거와 중복 합산 금지.
- R121-07 최소 PoC 실패 대응표(REQUIREMENTS §2), R121-08/16 DB 왕복·기록·WAL·보존 산식(통합 표준 §3.3.5), MSG-07/09/10 M09 및 공통 실행기 결과/원천 상태표. 실제 수치/P 및 전체 DB/UI/보안 의미 검수 별도. Word 01~03 r123 원문 유지; 본 회차 변경은 기존 상세 소유 문서와 React 시안이다. 기존 2/11·12/32 기준선 유지, 신규 범위 전체 합격 없음.

## r123 현행 변경 검수

- C253~256과 독립 검토 R121-01~27의 현행 판정은 04 통합 원장에 둔다. r122 ZIP + 확인 가능한 r123 Word/MD 변경본을 복원·병합했다. 이전 중간 React 수정 소스 및 전체 시각 캡처는 미복원; 현재 결과만 새 증거로 기록한다.
- 메시징 11개 계약 원문(01 SCP-006), M01~08(03 참조), 공통 실행기 §2.2.1, 기술·배포/사용자 가이드·REQUIREMENTS/AGENTS/04를 연결했다. 실제 BE/Java/DB/broker 개발 없음.
- [신규 UI 검토 40조건](r123-messaging-review-result.json), 기존 영향 회귀 312조건(77+64+21+150), JS 오류 0. 9조합은 입력 전환을 검증했고 실제 broker 간 연계가 아니다. 신규 UI 작업 전체/정확 schema 및 전수 검수는 미종결.
- [현행 설계 구조 검사](r123-design-contract-result.json), 기존 96/48/19, 11개 MSG 원문 조회, 32 route/437 기존 action/303 이미지 및 오프라인 소스 재생성 대조 통과. 전체 설계·UI 관문 승격 없음. 기존 2/11·12/32는 이전 승인 범위 기준선, 신규 영향 검수 필요.
- 최종 React 디자인 사용자 승인 전. Word 재렌더/전체 화면 확대 검수 미완료. 마지막 ADM 관리 포트 재시작 미결과 별도 이전 메시징 상세 원문 미확보는 해당 범위만 차단.

## 현행 증거 찾아보기

| 범위 | 근거 및 판정 범위 |
|---|---|
| 기본 정본 구조 | [기존 r112 설계 구조](r112-design-contract-result.json): 기능 96/DB 48/모듈 19, 부정 검사. 현재 개정 검사 결과는 아래 변경 검수 참조. |
| 모듈 추천 | [19개 모듈·12 단계](r112-module-blueprints-result.json), [핵심 엔진](../reference/core-engine-design.md). 구조 증거, 제품 성능 아님. |
| DB 최소화 | [Q0~Q5·DB 예산 산술](r110-memory-first-design-result.json), [통합 표준](../reference/development-standards.md). 실제 경합/DB·네트워크 비용은 미실행. |
| 다중 노드·용량 | [설계 검산](r111-node-capacity-result.json), [초기 용량 계약 검산](r108-capacity-cases.json), [용량 계약](../reference/adapter-capacity-contract.md). 순차/산술 모델만. |
| 최신 UI 디자인 시안 | [조작 시안](../reference/adapter-capacity-preview.html), [r112 브라우저 49/49](r112-capacity-preview-result.json), 재현 `../tools/verify-capacity-preview-r112.py`, 최신 r112 캡처. 0대·노드 증감·공유 한도·파일 로그 등 독립 HTML 시안. |
| 32개 화면 구조/표본 | [동기화 기준선](ui-sync-baseline.json), [표본 범위](ui-review/sample-coverage.md), [7개 화면 조회 419조건](ui-review/source-search-r107-result.json), [DB 논리/기능/읽기 추적](r107-db-trace.json). 전체 의미·업무/보안 합격 아님. |
| 공통 코드/메시지 | [02 보완편](../reference/catalog-ui-design-r106.docx), [최종 r105 조작](ui-review/catalog-management-r105-result.json), [경계](ui-review/catalog-edge-r105-result.json), [전체 표본](ui-review/full-list-simulation-r105-result.json). 기존 Word/UI 전체 통합은 별도. |
| 계정·메뉴·운영·DB 로그 | [현행 UI 적용표](../reference/ui-coverage.md), [공통 운영](../reference/operational-ui-contract.md), [메뉴·이력](../reference/menu-history-contract.md). 해당 업무의 현행 스크립트·결과만 참조. 이전 개정의 증거는 원본 ZIP에서 필요 시 확인. |
| 시각 | 현행 01 55p/02 406p(기존 유지)/03 56p = 517p, 02 303장. 전체 확대 육안·시안 통합 미종결. 원본 이미지 및 색인 유지. |

## 변경 검수 (r113)

[정리 및 보존 검증](r113-cleanup-result.json). 04의 과거 개정별 보고와 중복 시안 색인은 제거하고 현행 결정·지적/정책·업무 원장과 원본 시안 색인을 유지한다. 기존 사용자 요구 및 기능/DB/모듈 범위는 삭제하지 않는다. 실제 코드 및 UI 소스는 변경하지 않는다. 과거 증거/구형 파일은 r112 입력 ZIP에서 필요 시 재확인한다.

## 변경 검수 (r114)

[인계 원문 조회 검증](r114-handoff-validation.json): 기능 ID 접두사 동치 96개, 물리 원천 정확 행 48개, A.20~A.24 행위 ID 89개, 잘못된 조회 거절 3개. C245 사전 점검·사용자 컨펌·큰 업무 단위 통합 시험을 REQUIREMENTS §4·§6에 통합; AGENTS 및 권장 엔진 설계의 기존 대안 채택 규칙 정정. 정책 5개 영역의 고유 의미와 원천 연결은 04 §11.10. [현행 구조 검사](r114-design-contract-result.json). 전체 의미·시각·조작 종결 및 실제 Codex 실행은 아직 미검증이며 관문 수는 변경하지 않는다.

## 변경 검수 (r115)

- [AP01~03/LC01~02/D246](../reference/operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248): 9개 사용자 결정 확정 및 원문 충돌 정정 위치 명시, 메뉴별 승인 정책 및 권한 그룹/포트 제어를 연결. 이전 9개 보류 원인 중 기존 해소 4·정책 결정 확정 5(04 §15.1). 정확 schema/action 및 전체 의미 관문은 별도.
- [독립 UI 조작 결과](r115-approval-port-preview-result.json): 255개 조건 통과, 32개 영역 표출, 25개 승인 후보 유형 × DEV/PROD 흐름, 권한 그룹 추가/복사/수정/삭제·범위/DENY, 안전 제어 및 390/768/1400px 경계. 재현 `python docs/tools/verify-approval-port-preview.py`. 검토용 HTML만 수정. 전체 React·원본 Word 통합이나 제품 보안/권위 검증이 아니다.
- 원문 직접 대조: 01 API-007/OAU-002/SEC-001/002/005/ASY-005/LOG-001/OPS-001/MTR-002; 02 A.27; 03 admin_role/admin_role_permission/admin_user_role/config_version/approval_request/operation_job/operational_override. 원문 대조와 상세 계약을 AP01~03/D246에 집중. 승인 생략/즉시 회수/권위 적용 분리 및 구 그룹 범위 교차 합성 금지.
- G01/G03 2/11 유지. G04 12/32 유지(신규 공통 흐름 시안 검증은 각 업무 전체 조작 통과 아님). G07의 정책 보류 해소와 G04의 공통 신규 시안 검수는 개별 종결 실적. 다음 실제 종결 대상은 G04의 개별 메뉴 전체 필드/행위/오류/복귀, G07/G11의 의미·정확 설계, G05의 원천 누락, G06/G10의 시각/Word 통합. 현재 불가능한 실제 개발·운영 시험은 §15.0 인수로 제외. 추가 설계 검수는 계속 필요.

## 변경 검수 (r116)

- C250 사용자 지시를 04 §1·§16에 통합하고, [통합 표준 §3.1.1](../reference/development-standards.md#311-공통-설정-동기화-및-안전-폐기-c250)에 SD01~09 및 32개 영역 적용표를 연결했다. 기존 원천의 권한과 보안 즉시 회수, 불변 이력 보호를 유지한다. 진행 거래 때문에 신규 유입 중지까지 막지 않으며 삭제는 안전 종료 확인 이후만 허용한다.
- [공통 수명주기 UI 시안](../reference/configuration-lifecycle-preview.html) [검수 결과](r116-lifecycle-preview-result.json): 284/284 조건(17 release 영역, 3 보안/탐색 영역, 12 공통 변경 비대상 영역; 독립 HTML). 단건·선택·메뉴·시스템 범위 구분, 미승인·0대·부분 ACK·응답 유실·재합류·권한/참조 경합·진행 거래 안전 종료 후 폐기, 390/768/1400px 가로 경계. 재현 `python docs/tools/verify-configuration-lifecycle-preview.py`.
- 기존 r115 그룹 삭제 증거 중 직접 삭제 1건은 C250으로 대체한다. 영향 시안에서 신규 사용자 정의 그룹의 직접 삭제 차단·공통 시안 링크·그룹 데이터 보존 3조건을 Chromium HTML 로드로 재검수했다. 환경에서 file:// 직접 탐색은 차단되어 실제 파일 링크 탐색 대신 href와 대상 파일 존재를 확인했다. 수정된 전체 r115 하네스의 전체 회귀는 이번 회차 재실행하지 않았다.
- 현재 범위는 설계 계약·독립 UI 시안이다. 기존 Word 및 React 전체 통합, 모든 메뉴의 실제 상세 동선, 전체 관문은 미종결. G01/G03 2/11 및 G04 12/32 유지; C250 공통 시안 세부 검수만 종결. ADM 마지막 관리 포트 재시작 범위는 컨펌 대기.

## 현행 변경 검수 (r117)

- [원문 정정 및 행위 조회](r117-source-corrections.json): 01/03 Word 본문 36곳 직접 정정, 행위 조회 27개 확인. 로그명·승인·재승인·로그 OFF 운영·거래 ID 버전·인증 등 승인된 결정의 상충 문구를 원문에서 교체. 02는 r118에서 후속 직접 정정했다.
- [DB 물리 원천별 의미 검토](r117-db-review.json): 48개 원천별 계약/잔여 기록. [DB/UI 상세 계약](../reference/db-ui-mapping.md)에 기존 48개 원천을 사용하는 9개 상세 설계 영역을 연결했다. 신규 필드명은 권장 구현안이며 실제 DDL과 동시성 검증은 개발 단계다. 전체 컬럼 의미 검수 통과로 간주하지 않는다.
- [현행 구조 검증](r117-design-contract-result.json): 96 기능, 48 DB 원천, 19 모듈, 13 부정 검사. 최종 01/03 각각 55/56쪽 렌더링 성공. 전 페이지 100% 확대 육안 검수는 미종결.
- G01/G03 2/11 및 G04 12/32 유지. 02 전체 통합, 전체 화면의 실제 조작/의미/시각 검수와 ADM 마지막 관리 포트 재시작 결정은 잔여. 실제 제품 개발 및 제품 시험은 수행하지 않았다.

## 현행 변경 검수 (r118)

- [02 원문 정정](r118-ui-corrections.json): 110개 위치. 승인·권한·폐기·동기화·용량·로그 및 OFF 운영의 상충 문구 정정. 이미지 303개 및 표 430개, Quick Start 원천 6표 보존. 갤러리에서 최신 독립 시안 3개를 직접 탐색 가능.
- [현행 구조 검증](r118-design-contract-result.json) 및 [UI 동기화 기준선](ui-sync-baseline.json): 구조·표본·원천 재생성 확인, 제품 구현 및 전체 업무 의미 합격 아님. 02 1차 수정본 406쪽 렌더 성공, 최종 수정본 재렌더 시간 제한으로 미완료. G10 시각 검수 및 기존 이미지/검토 UI 전체 의미 검수는 미종결.

## 현행 변경 검수 (r119)

- [React 조작 증거](r119-react-design-result.json): 오프라인 검토 React에서 77개 조건 통과. 20개 지원 route 중 대표 흐름을 직접 검증: 0대 설정, 폼 복귀, 용량 및 파일 로그, 승인 정책, 일부 적용, 최신 boot ACK, 참조·진행·제외 증거에 따른 삭제 제한, 역할 및 포트 예시. 제품 API/DB/권한 실행 아님. 390/768/1440px 표적 렌더 검사와 캡처 9장. 실제 환경의 file:// 탐색 차단으로 Chromium set_content로 동일 HTML/CSP를 확인했다. React19/AntD6 운영 빌드는 미검증. 전체 32개 업무 및 기존 Word 시각 검수는 별도이며 G01/G03 2/11, G04 12/32 유지.

- C252 표적 추가: 중지/재개/승인 신청/삭제 확인, 구체 대상·범위·사유, ESC·Tab·배경 잠금·포커스 복귀, 취소 무변경, 잘못된 한도 입력 및 그룹 중복/편집 덮어쓰기 차단, 부분 적용 경고를 실제 Chromium에서 검사했다. 437개 전체 행위 및 모든 팝업의 개별 조작 완료로 판정하지 않는다.

- 최종 r119 공통 확인창 변경 영향 회귀: [브라우저 기본](ui-review/browser-smoke-result.json) 147, [계정](ui-review/account-acceptance-result.json) 33, [메뉴](ui-review/menu-acceptance-result.json) 43, [카탈로그](ui-review/catalog-management-result.json) 23, [DB 공통](ui-review/db-log-acceptance-result.json) 21, [DB 예외](ui-review/db-exception-acceptance-result.json) 19조건 통과(합계 286; 겹치는 검수 조건 포함). 신규 77조건과 별도. 전수 업무 합격으로 합산하지 않는다.

## 현행 변경 검수 (r120)

- [정책 시안 실행](r120-policy-review-result.json): 정책 5개 메뉴 6개 객체 유형의 64조건 통과. 입력·조건·순서·가상 결과·확인/취소·후보/활성 분리·승인/동기화 및 3개 폭의 경계 확인. 실제 제품 실행 및 정책 컴파일 미검증. U17~21 부분 검수이며 원문 전체 필드/행위, Excel 및 권한/참조/예외 종결은 잔여. 기존 활성 Adapter 설정과 후보를 분리하고 ACK 표출 기준도 통일했다.
- 최종 변경 영향 회귀: 기존 React 조작 77/77 재실행, 브라우저 오류 0. UI 정적 경계 검사 133개 import edge 위반 0; [현행 구조 검수](r120-design-contract-result.json) 및 [동기화 기준선](ui-sync-baseline.json) 갱신. 원본 Word와 Java/BE/DB 소스 미변경.

## 현행 변경 검수 (r121)

- [React 신규 연계](r121-linkage-result.json) 21/21, 정책 64/64 및 공통 77/77 회귀. 보호값 가상 결과 차단, 후보/활성 참조와 삭제, 실효 용량, 최초 ACK, 등록 확인 및 취소. 제품 실행 아님.
- [03 원문 정정](r121-db-corrections.json): 기존 물리 원천을 유지하고 최신 승인·설정·노드·메뉴·OAuth 계약의 상충 문구를 직접 정정. P10 정확 물리 필드 및 실제 DB 시험은 별도. 전체 의미/업무 관문 승격 없음.

## 변경 검수 (r122)

[18종 Excel 공통 React 검토 150조건](r122-excel-review-result.json), [01 원문 6곳 정정](r122-source-corrections.json). 01 55쪽 렌더링 성공. 실제 XLSX/제품 권위 저장 및 전체 필드·권한·시각 검수 미종결. 전체 관문 및 UI 업무 종결률 유지.

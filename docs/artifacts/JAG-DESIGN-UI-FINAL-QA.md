# JAG 설계·UI 통합 검수 결과서

- 기준일: 2026-12-19 · 단계 A(설계·UI 완성) · 설계 문서 v7.2-r147
- 범위: 설계 문서 검토·현행화(01~04, REQUIREMENTS, docs), 제품 React UI(`admin-ui/src`), 로컬 실행 HTML(`admin-ui/index.html`), 역할·권한별 업무 시뮬레이션
- 제외(지시대로 미착수): Java·Backend·DB·Gateway 엔진, 실제 인증·외부 송신, ZIP 생성, Git 작업
- 판정 원칙: 브라우저 조작 결과는 모두 **Mock 통과**다. 실제 서버 저장·인가·승인 digest·동기화 ACK 합격이 아니다. 원장 진행률은 이번 작업으로 올리지 않는다.
- 사용자 결정 원천: 04 §16.8 U01~U53(이 문서는 결정을 복제하지 않고 ID로만 가리킨다)

## 1. 결론

| 항목 | 결과 |
|---|---|
| 사용자 결정 반영 | U01~U53 전부 React·검토 HTML·정본에 반영. 이번 회차 신규 U52(메뉴·버튼 권한), U53(도움말·검색 시각·정렬·환경 표시) |
| 역할별 권한 시뮬레이션 | 5개 역할 × 33개 메뉴 버튼 전수 + 교차 업무 흐름 **208/208 PASS(Mock)** |
| 목록 머리글·값 정렬 | 전 메뉴 실측 불일치 **0** |
| 화면 순회 | 33개 화면, 콘솔 오류 0, 가로 넘침 0 |
| 업무·검색·등록 흐름 | 업무 흐름 14/14, 검색·동기화 14/14, 등록·조치 70/70, 계정 16/16, 생애주기 12/12, 도움말·정렬 204/204 (모두 Mock) |
| 운영 번들 격리 | 검토 비밀번호·Mock·fixture·검토 모듈·권한 시작값(`permission-store`, `seedGrants`) 문자열 18종 모두 0 |
| 설계 문서 | 01·02·03 docx 최종본(머리말·꼬리말 개정 번호 정리, 표지 r147, 목차 갱신). 02는 실제 화면 73장을 넣은 운영자 매뉴얼 571쪽 |
| 원장 검사 | `verify-qa-closure.py` 실패: 기능 원문 해시 불일치 — 정본 개정에 따른 해시 재고정이 필요하다(§6-1, 사용자 승인 대상) |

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
node .jag-local/qa-runtime/rbac-flow.cjs                # 역할·권한 시뮬레이션 → .jag-local/rbac-matrix.json
node .jag-local/qa-runtime/align-scan.cjs               # 전 메뉴 머리글·값 정렬 실측
node .jag-local/qa-runtime/record-flow.cjs              # 등록·조치 흐름 (account/lifecycle/help-align-flow 동일 위치)
node .jag-local/qa-runtime/manual-shots.cjs             # 02 매뉴얼용 실제 화면 캡처 → .jag-local/manual
python docs/tools/verify-qa-closure.py                  # PYTHONUTF8=1
```

- React 원천: `admin-ui/src`(제품), `admin-ui/review`(검토 Mock 포트·검토 화면, Git 제외)
- 실행 HTML: `admin-ui/index.html`을 브라우저로 직접 연다. 검토 계정: admin(시스템 관리자) · ops01(운영자) · dev01(API 개발자) · ops05(승인 담당자) · audit01(감사 담당자), 비밀번호는 검토 Mock에만 있다.

## 3. 이번 회차 UI 변경 (04 U52·U53)

### 3.1 메뉴·버튼 권한 — 하드코딩 없이 설정에서 (U52)
- 권한 키 `메뉴 ID:행위`, 행위 11종(조회·등록·수정·사용 중지·삭제·승인 신청·승인·동기화·운영 조치·엑셀 다운로드·엑셀 업로드·민감 정보). 메뉴별 가능한 행위는 등록·조치 명세에서 자동 도출한다(`app/router/permissions.ts`). 화면 코드에 역할 이름 판정이 없다.
- [권한 그룹 관리] 상세의 **메뉴·버튼 권한 표**: 칸을 눌러 없음 → 허용 → 거부, 행·열 머리로 일괄 허용, 변경 칸 강조, 변경 사유 필수, [되돌리기]. **그룹 비교** 탭은 행위 하나를 골라 메뉴 × 그룹으로 누가 할 수 있는지 보여 주고, 아무도 못 하는 메뉴는 경고한다.
- 규칙(04 AP01·AP03 정합): 기본 거부, 거부 우선, 여러 그룹의 합집합, 조회 없는 행위 저장 거절, 시스템 관리자 그룹은 잠금(항상 전체). 승인·동기화는 **대상 메뉴**의 권한으로 판정. 본인 신청은 시스템 관리자만 자체 승인.
- 화면 적용: 조회 권한 없는 메뉴·빈 묶음은 숨김, 직접 주소로 들어오면 안내 화면. 권한 없는 버튼은 비활성 + 사유(`'메뉴 > 행위' 권한이 필요합니다. [권한 그룹 관리]에서 부여합니다.`). 대상: 신규 등록·수정·복사등록·사용 중지·삭제·승인 신청·신청 취소·승인·반려·동기화·재적재·엑셀 업로드/다운로드·민감 정보 보기·승인 정책 변경·알림 등록.
- 검토 Mock 서버도 같은 키로 저장·조치·승인을 다시 검사한다(UI 숨김은 인가가 아니라는 원칙). DB 매핑은 03 §6.3 `admin_menu_action` + `admin_role_permission`(effect ALLOW/DENY)이며 DB 변경은 없다.
- 시뮬레이션 중 발견·수정한 결함: 감사 담당자에게 [알림 설정 관리 ＋ 신규 등록]이 활성으로 보임 / 표본 API [사용 중지]가 저장 단계에서 조용히 실패(가짜 활성) → 비활성 + 사유 / '본인 신청 승인 불가' 문구가 AP01(시스템 관리자 자체 승인)과 반대 → 3곳 정정.

### 3.2 도움말·검색·표시 (U53)
- 본문에 펼쳐 둔 안내 블록 제거(예: 설정 동기화 관리 '어떤 범위로 동기화하나요?'). 같은 내용은 공통 [? 도움말] 패널의 '이럴 때는 이렇게'로 옮겼다.
- 거래 내역 검색 시각은 초 단위까지만 입력, 종료 시각은 그 초 끝까지 포함. 기간 레이블 '요청 일시'(도움말: 거래일자·요청시간 기준, 등록일시 아님).
- 처리 결과(거래 로그)·결과(인증 이력)·행위(관리자 작업 이력)를 고정 칸에서 표준 검색 조건(선택형)으로 통일.
- 거래 표 머리글이 왼쪽으로 몰리던 문제: 정렬 버튼 폭을 칸 전체로 → 전 메뉴 실측 불일치 0.
- '로그인 · 개발' 배지 → '개발 환경'(운영은 빨간 경고색). 운영 화면에서 실수를 막는 용도라 유지했다.
- 로그인 제목 아래 1rem, 설명 아래 2rem으로 간격 차등.

## 4. 설계 문서 현행화

| 문서 | 변경 |
|---|---|
| 04 `JAG-04-Decisions.md` | §16.8 U52·U53 신설. U21의 '권한 그룹/메뉴·행위 권한' 탭은 U52로 대체됨을 표기 |
| `docs/reference/admin-ui-architecture.md` | U52 권한 카탈로그·판정 규칙 절 추가 |
| 02 `JAG-02-Admin-UI-Manual.docx` | 운영자 매뉴얼 장 재생성: 1 시작하기, 2 ID 체계, **3 권한(신규: 규칙·행위 11종·설정 방법·화면 그림·기본 그룹 시작값 표)**, 4 화면 색, 5 메뉴 구성, 6~8 메뉴별(위치·용도·목록/상세/등록 화면·권한 행위·주요 기능·이럴 때는 이렇게·열 의미·검색·엑셀·연결 화면·알아 두기). 571쪽, 그림 73장, 목차 쪽 번호 갱신 |
| 01·02·03 docx 공통 | 머리말·꼬리말의 낡은 개정 번호(r117/r118/r128) → 문서 이름. 표지 v7.2-r147 · 2026-12-19. Word로 목차 갱신·PDF 렌더 확인 |

- 02 렌더 검사로 고친 것: 단독 화면 그림이 칸보다 넓어 오른쪽이 잘림 → 칸 폭 조정, 쪽 끝에 소제목·메뉴 제목만 남는 문제 → 다음 내용과 묶음(잔존 0).

## 5. 정리 내역

| 구분 | 내용 |
|---|---|
| 이번 회차 삭제 | `.jag-local` 일회성 캡처 58장(12.2 MB), 덤프·로그 12개(61 KB), 디버그·탐색 스크립트 27개(`dbg*.cjs`, `explore*.cjs`, `*-shots.cjs` 일부, `button-audit.cjs` 등). 원장·도구 참조 없음 확인 |
| 전환 | `dbg-align.cjs` → `align-scan.cjs`(정렬 실측 QA 도구로 유지) |
| 보존 | `rebuild-ui/`(검토 번들, 빌드 도구 참조), `ui-preview/`(read-contract.py 참조), `walkthrough/`, `manual/`(02 그림 원천), 현행 QA 흐름 7종, `theme-shots.cjs`(U51 증거) |
| 이전 회차 | 391개 파일 22.1 MB, 구 WORKING docx 3종과 r147~r152 검토 결과 → 새 이름 docx로 대체 |
| 지시서 | ROOT `JAG-Claude-설계검증-React-HTML-통합스티어링.md` — §1~§11 항목을 이 결과서(판정·근거·정리·잔여)와 04 §16.8로 종결한 뒤 삭제 |

## 6. 승인·결정 필요 사항

1. **원장 해시 재고정** — 정본 개정(04 U01~U53, REQUIREMENTS, docx 이름 변경)으로 `qa-closure.json` 등 고정 해시가 실제 파일과 다르다. 해시만 바꾸는 것은 검수 우회 방지 규칙상 승인이 필요하다. 승인 전까지 `verify-qa-closure.py`는 실패한다.
2. **권한 그룹 시작값은 제안이다** — 운영자: 승인 제외 전체, API 개발자: API 연계 메뉴 등록·사용 중지·승인 신청·엑셀(민감 정보 거부), 승인 담당자: 조회·승인·엑셀 다운로드, 감사 담당자: 조회·엑셀 다운로드·민감 정보. 02 §3 표 기준으로 확정 필요.
3. **원장 고정 캡처 303장** — 해시로 고정된 과거 캡처에는 옛 ID 표기(예: TAH-AUD)가 남아 있다. 재촬영은 해시 재고정과 함께 해야 한다.
4. **U 번호 → 정식 C 번호 부여**(04 §16.8은 추적용 U 번호).
5. **Client 목록 '사용 여부' 열 부재** — 02 기본 조건이지만 열이 없어 '시스템'으로 대체 중.
6. **C259 미확정 의미** — 메시징 SRC ACK, HTTP 비동기 접수/최종 결과, 파일 가상 응답.
7. **Git 추적 규칙 충돌** — 구 WORKING docx 3종은 추적 중이라 삭제로 보이고, 새 이름 docx 3종은 미추적(`??`)이다. `.gitignore`(89~93행)는 md·docx·`docs/`를 "Git 관리 허용"으로 열어 두었지만 AGENTS §1.1은 REQUIREMENTS·정본·`docs/`를 로컬 전용으로 정한다. `.gitignore`는 승인 없이 바꾸지 않았다. 어느 쪽을 따를지 결정이 필요하다(정본이 실수로 커밋될 수 있음).

## 7. 잔여 작업 (정직한 현황)

| 잔여 | 영향 |
|---|---|
| Adapter·API 등록/수정, 정책 편집기, 변경·적용 처리, 설정 동기화 화면이 `admin-ui/review`(DesignWorkspace)에만 있음 | 제품 `src`로 이관해야 개발에 계승된다(최대 잔여) |
| 엑셀 업로드의 서버 측 권한 재검사 | 검토 Mock은 UI 비활성만. 제품 서버에서 `메뉴:import` 검사 필요 |
| 검토 Mock 로그아웃 시 데이터 유지 | 역할을 바꿔 가며 교차 업무를 시험하기 위한 의도적 변경(DB 영속과 같음). 새로고침하면 초기화 |
| `verify-ui-sync.py` | 구 필터 형식 전제라 폐기 대상(사용 안 함) |
| `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py` | Java 골격 부재로 실패(단계 C) |
| README | 개발 완료 시점 기준으로 작성됨(현재 기능은 설계 단계) |
| 실제 서버·인가·XLSX·TLS·부하 시험, 확대 200%·스크린리더 | 미실행 |

## 8. 검수 근거 (2026-12-19 최종 빌드)

| 검사 | 결과 |
|---|---|
| `npx tsc --noEmit -p .` | 통과 |
| `npm run build` / 검토 번들 / `standalone-preview.cjs` | 통과(index.html 985 KB) |
| 운영 번들 문자열 18종(검토 비밀번호, createReviewPort, mock-port, DesignWorkspace, record-store, approval-store, permission-store, seedGrants 등) | 모두 0 |
| `rbac-flow.cjs` | 208/208 PASS(Mock): 역할별 메뉴 노출, 변경 버튼 비활성 사유 전수, 감사 담당자 변경 버튼 0, 개발자 사용 중지·신청 → 승인 담당자 승인(동기화 불가) → 운영자 동기화(승인 불가) → 시스템 관리자 자체 승인, 권한 표 거부 → 메뉴 숨김 → 복구 |
| `align-scan.cjs` | 전 메뉴 불일치 0 |
| `record-flow.cjs` / `account-flow.cjs` / `lifecycle-flow.cjs` / `help-align-flow.cjs` | 70/70 · 16/16 · 12/12 · 204/204 |
| `ui-walkthrough.cjs` | 33개 화면, 콘솔 오류 0, 가로 넘침 0 |
| `ui-business-flows.cjs` / `ui-search-sync-check.cjs` | 14/14 · 14/14 PASS(Mock) |
| `ui-scenario-sim.cjs` | 33개 메뉴, 확인 2건: 대시보드 20행·승인 정책 관리 16행(페이지 목록이 아닌 고정 표, 유지) |
| `long-text-scan.cjs` | 60자 초과 안내 2건(Client 인증서 교체, 알림 등록 안내) — 의미 손실 없이 줄일 수 없어 유지 |
| 02 docx 렌더(Word → PDF) | 571쪽, 머리말·꼬리말·표지·목차 확인, 잘린 그림 0, 쪽 끝 고립 제목 0 |
| `verify-qa-closure.py` | 실패: 기능 원문 해시 불일치(§6-1) |

대표 화면 증거: `.jag-local/manual/`(perm-matrix.jpg, perm-compare.jpg, 00-login.jpg, 메뉴별 list/detail/form), 권한 행렬 원자료 `.jag-local/rbac-matrix.json`.

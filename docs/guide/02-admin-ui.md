# 관리자 UI 재사용·BE 연동 가이드 (Codex)

현재 UI는 정본의 승인된 React 선행 개발 소스이며 재작성용 참고 이미지가 아니다. 단, 업무별 완성 상태가 아닌 초기 실행 기반이다. `admin-ui/src/app/App.tsx`는 세션 및 조립, `app/shell/Shell.tsx`는 메뉴와 사용자 식별, `app/router/catalog.ts`는 화면 카탈로그, `app/router/ScreenPage.tsx`는 조회·독립 상세/입력 페이지 조합, `shared/ui/tables/RecordsTable.tsx`는 검색·정렬·페이지·컬럼, `shared/ui/pages/RecordPage.tsx`는 초기 표시 필드/검토 후보, `styles/theme.css`는 정본 색상과 레이아웃을 관리한다. `features`의 dashboard/session/my-account와 향후 도메인별 page/model/api/components를 확장한다.

## 구현 순서

1. B1: React 19·Ant Design 6·승인 도구의 설치/lock/peer·라이선스·typecheck/lint/build 및 실브라우저 실행을 확정한다. 현재 기본 요소는 native DOM/CSS 기반이며 Ant Design Provider만 진입점에 준비되어 있다. 필요한 UI 부품을 승인된 공통 Ant Design wrapper로 전환하되 색/간격/탐색/입력·복귀 UX는 검증 후 유지한다. 오프라인 레거시 런타임은 생산 소스에 도입하지 않는다.
2. B2: SRC/TGT Adapter 및 API의 실제 정본 필드 사전, 조건부 필수, 선택, 참조, 상태, 저장 확인, 권한, 오류/복귀를 feature 단위로 완성한다. 현재 표 표시 필드를 저장 DTO로 사용하지 않는다. 복사 시 보호 필드·권한·승인 이력·ID를 제외한다.
3. B3: 나머지 28개 승인 메뉴/내부 탭/계정과 303개 시안·437개 행위의 전체 연결. 메뉴 이름, 버튼, 상세 후속 화면, Excel, 실제 조회 사전, 대시보드, 승인·로그·OAuth/설정 조건을 02 원천대로 구현한다. 현재 단일 통합 검색은 업무별 서버 검색을 대체하지 않는다. URL/복귀·필터 보존, 접근성, 실제 역할별 UI, 취소·결과 불명 및 데이터 갱신 실패를 구현한다.
4. C: `src/shared/api/ui-port.ts`에 정의된 주입 경계를 유지하고 실제 feature별 typed client/DTO mapper와 approved API 계약으로 확장한다. `unconnectedPort`는 안전한 거절만 수행하며 Mock 성공을 구현으로 인정하지 않는다. 서버 권위·인증/CSRF·인가·데이터 범위·오류·취소·revision·원자성·감사를 실제 연결한다.
5. D11/D12: 전체 실브라우저/실제 서버/DB/보안·WAR 회귀. 실제 API 주소와 DTO가 확정되기 전 임의 endpoint, 상태, 권한 코드를 만들지 않는다.

## 유지할 디자인과 소스

공통 `theme.css`의 navy #182D46, primary #2761AD, text #24384B, background #F1F4F7, 상태색, 읽기 쉬운 밀도, 메뉴 구조 및 다이얼로그를 기준으로 보완한다. 변경은 기존 화면과 동일 조건에서 비교하고 누락 또는 정본 충돌은 PM에게 근거로 반영한다. 테이블 내부 세로 스크롤 금지, 긴 값은 가로 스크롤/안전한 줄바꿈, 필수 표시, 모달 포커스·ESC, 오류·상태 텍스트, 키보드 동작을 검증한다. `App.tsx`를 업무별 거대 구현으로 확장하지 않는다.

## 분리·보호

`review/`와 `index.html`, `.jag-local/`, `docs/`는 내부 검토용이며 Git/WAR/운영 npm 빌드 제외. 실제 entry `src/app/main.tsx`에서 검토 모듈을 import하지 않는다. fixture는 실제 데이터가 아닌 표본이다. 레거시 검토본은 현 작업 환경의 제약으로만 제공; 파일 열기 및 React19 전체 조작은 미검증. 생산 배포 전 의존성·번들·실행 증거가 필수다. 정본 및 사용자가 승인한 변경 없이 화면을 폐기하거나 독립 템플릿으로 재작성하지 않는다.

## 실제 DB 인증 전환 시 필수 정리

고정 검토 자격증명은 운영 기본 계정으로 사용하지 않는다. 실제 인증·세션·인가 API를 연동한 뒤 `review/mock-port.ts`, `review/fixtures.ts`, `index.html`, `.jag-local/admin-ui-review/`의 인증 및 모의 실행 경로를 운영 배포에서 제외/정리한다. WAR와 JS 번들·소스맵에 임시 인증이나 표본이 남지 않았는지 실물 검증한다. 사용자 표시 디자인은 유지하되 임시 로그인 성공 경로는 제거한다. 현재 공통 `RecordPage`는 독립 페이지이며 목록 복귀 상태 및 미저장 확인을 유지한다.

## r95 본인 계정 재사용 및 인수

02 §4.32의 기존 본인 프로필·비밀번호·세션·로그아웃 조작은 `features/my-account`와 `shared/api/account-contract.ts`/`ui-port.ts`를 재사용한다. 신규 endpoint·권한을 임의 확정하지 않는다. 선택 연락처 유지/변경/삭제, 마스킹 값 미복사, 확인/재인증/보호 입력 제거, 변경 후 다시 조회, 세션 폐기 후 화면 제거, 실패 시 잠금과 재시도 동작을 보존한다. 실제 서버가 인증 주체·허용 필드·권한·MFA·정책·세션 fence 및 감사/보호 저장을 권위 있게 결정한다. MFA/강제 변경, 다중 탭·노드, 실제 데이터 및 React19/AntD6 실물 인수는 남아 있다.

내부 회귀: `python docs/artifacts/ui-review/browser-smoke.py`, `python docs/artifacts/ui-review/account-acceptance.py`, `node docs/artifacts/ui-review/account-port-test.cjs` (TypeScript module resolution, Python Playwright 및 Chromium 필요). 로컬 검토 HTML 생성 절차는 아래 「정본–React–HTML 동시 검수」 2단계를 따른다. 라이선스 고지 보존, 운영 빌드와 분리.

## 정본–React–HTML 동시 검수 (r96)

1. 02의 업무별 필드·행위·권한·오류와 01/03 변경 영향을 확인하고 해당 feature와 공통 UI를 수정한다. Word의 그림이 바뀌면 `.jag-local/ui-preview/manifest.json`, 이미지, index의 색인도 같은 Word에서 다시 만든다.
2. `admin-ui`에서 의존성을 lockfile로 설치한 뒤 아래 명령으로 형식 검사·운영 번들·로컬 검토 HTML을 만든다. 생성 HTML을 직접 편집해 화면 동작을 고치지 않는다.

```powershell
cd admin-ui
npm ci                                                  # package-lock.json 기준
npx tsc --noEmit -p .                                   # 형식 검사
npx vite build                                          # 운영 번들(product.html → dist/index.html, 검토 코드 미포함)
npx vite build --config tools/review-html.config.ts     # 검토 번들(review.html → .jag-local/rebuild-ui)
node tools/standalone-preview.cjs                       # 단일 실행 HTML(admin-ui/index.html, CSP 해시·제3자 고지 포함)
cd ..
node docs/tools/ui-walkthrough.cjs .jag-local/walkthrough 1280x720,1366x768,1440x900,1920x1080 --shots
node docs/tools/ui-search-sync-check.cjs .jag-local/ui-search-sync-check.json
```

   Windows 애플리케이션 제어가 서명되지 않은 rollup 네이티브 모듈(`.node`)을 차단하면 `@rollup/wasm-node`를 `--no-save`로 설치하고 `node_modules/rollup/dist/native.js`가 WASM 구현을 불러오도록 로컬에서만 바꾼다(lockfile·소스 변경 없음). 운영 번들에서 검토 자격증명·`createReviewPort`·`mock-port`·fixture 문자열이 0건인지 확인한다.
3. (현재 갱신 필요) `verify-ui-sync.py`는 r146 이전 검색 필터 형식·검토 HTML 구조를 전제로 하므로 공통 검색 재설계 이후 실패한다. 갱신 전까지 검색 기본 조건은 `ui-search-sync-check.cjs`와 02 표 424 대조로 확인한다. `python-docx`가 설치된 로컬 검수 환경에서 검사한다. 의도된 변경은 구조 검사가 실패할 수 있다. 변경 화면·원천과 브라우저 수용시험의 근거를 먼저 기록한 뒤 `python docs/tools/verify-ui-sync.py --record "구체적인 변경 및 검수 근거"`로 갱신한다. 기존 원천표 및 A절 위치가 바뀌면 도구의 연결도 원문으로 검수한다. 검수 사유만 입력했다고 의미 합격이 되는 것은 아니다.
4. 기존 브라우저 회귀와 변경된 업무 조건, 실제 승인 React 스택의 빌드/시험을 별도로 진행한다. 현재 도구는 로컬 검수 전용이며 비공개 파일을 공개 제품 CI에 강제하지 않는다.

## 화면 업무 시뮬레이션 (r97, C216)

실제 담당자 입장에서 각 화면의 기본/추가 열, 모든 페이지와 행, 조회 결과 0건, 상세의 값/단위/상태, 검색 AND, 컬럼 설정, 목록/포커스 복귀를 먼저 확인한다. 이후 업무별 등록/편집/복사·권한/상태에 따른 조작·오류/취소/승인/동기화 및 복구를 전수 검수한다. 각 항목은 해당 정본 A절과 B표, 기능/DB 원천에 근거해야 한다. 공통 렌더 성공과 업무 전체 수용을 구분한다. 실제 운영 권한 없는 참조는 서버에서 차단하고 화면의 숨은 검색에도 제공하지 않는다.

`review/api-references.ts`는 정본의 읽기 표본 2표를 API ID로 연결한다. `UiPort.listApiReferences()`는 인가된 조회 모델의 주입 경계이며 권위 저장/인가로 사용하지 않는다. 후보 복사/등록에 참조값을 임의 복제하지 않는다. 실제 BE에서는 화면의 허용 필드·권한·검색 범위와 일관된 조회 세대를 검증한다. 운영 번들에서 모든 review 표본 제거 조건을 적용한다.

```bash
python docs/artifacts/ui-review/full-list-simulation.py
python docs/artifacts/ui-review/api-reference-acceptance.py
```

결과 JSON 및 실행 해시는 `docs/artifacts/ui-review/`에 저장한다. r97의 1,024/132개 조건은 현재 조회 범위의 실행 증거이고 02 전체 입력·버튼·권한과 실제 React19/AntD6 인수를 대체하지 않는다.

### 원본 표본 누락 검증 (r98)

현재 fixture 자체의 행 수를 기대 건수로 사용하지 않는다. 02 B 표 423(0-based)과 원본 시안의 값을 별도로 검토한 기준을 `docs/artifacts/ui-review/policy-list-source.json`에 연결하고, `verify-ui-sync.py` 및 `policy-list-acceptance.py`로 실행한다. 전체 8개 대상의 기본 검색·목록·표시값 상세/복귀만 수용 완료. 실제 운영값 및 저장/승인 계약은 아니다. 상세 범위는 `docs/artifacts/ui-review/sample-coverage.md` 참조.

### r99 메뉴 및 이력

메뉴 관리에서 검토 그룹을 신규 등록하거나 복사·수정·숨김·복원·삭제하고 설정 검증 뒤 저장하면 사이드바가 변경된다. 보호 메뉴와 참조/하위 그룹이 존재하는 삭제는 제한된다. 이력 3개 화면은 시작/종료 시각을 입력하고 조회한다. 관리자 작업 이력은 초기 19건, 12-12 18:00으로 확장하면 30건이다. 변경은 검토 메모리에만 유지된다. [개발 연동 계약](../reference/menu-history-contract.md).

### r100 운영 화면

알림 설정은 수신 대상과 발송 규칙을 내부 탭에서 조회한다. DB 로그 환경 공통 LOG-DEFAULT 상세에서 공통 정책 수정, 실효값 미리보기, 검증, 확인 및 후보 저장을 검토할 수 있다. 활성값은 변경하지 않는다. [운영 UI 연동 계약](../reference/operational-ui-contract.md) 참조.


### r101 공통 UI 및 로그 예외

DB 로그 상세의 공통 정책은 읽기 전용 실효 비교를 유지한다. 예외 신규/수정/복사에서 허용된 방향별 저장/수집·보존·상한 및 상속을 편집하고 후보만 저장한다. 기존 활성 설정이나 과거 기록은 변경하지 않는다. 화면 조립과 표시 공통 컴포넌트의 책임 및 디자인 토큰은 [관리자 UI 공통 설계](../reference/admin-ui-architecture.md)를 따른다. 구조 검사 `node docs/tools/verify-ui-boundaries.cjs`와 동기화·업무 회귀 검수는 함께 수행한다.

## 공통 코드·메시지 및 설정 동기화

시스템 관리 → 공통 설정 관리에서 공통 코드/메시지를 조회·편집·후보 저장·적용 검토한다. 검토 HTML은 로컬 활성 카탈로그만 바꾸며 실제 서버/DB/다중 노드와 무관하다. 변경형 업무의 공통 동기화 상태 진입점은 설정 적용 이력·인스턴스에 연결한다. 실제 권한/승인/노드 ACK/실패 복구는 [통합 표준](../reference/development-standards.md) 및 [DB–UI 연결](../reference/db-ui-mapping.md)에 따라 구현한다. 계정·권한은 일반 설정 release와 분리한다.

공통 코드·메시지 관리의 현행 시각 원천은 [02 보완편 CAT-01~05](../reference/catalog-ui-design-r106.docx), 단일 필드·행위·권위 계약은 [통합 표준 §2.1.1](../reference/development-standards.md)이다. 기존 303개 시안과 437개 행위를 대체하지 않는다.


**r108 용량 보호 및 다중 노드 보완:** [현행 설계 계약](../reference/adapter-capacity-contract.md)의 연결/처리 한도, 실효값, 군·노드 상태/동기화, 안전 차단·종료·복구와 운영 비용 기준을 관련 업무에 적용한다. 독립 HTML 원천과 r119 React의 대표 연결 시안을 함께 참조한다. 전체 업무 조작은 미종결.


인스턴스 관리 → 기존 예산 검증 → 호출량 정책/Adapter 설정 → 운영 상태를 연결한다. 한 대 기준 입력값과 등록 수 자동 산출을 구별하고 후보/현재/실제 노드 ACK를 확인한다. 상세: [용량 보호 §5.6](../reference/adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237).

**Adapter 등록·수정 중심 연계:** 용량 보호 §5.6.5의 입력 소유권, 인스턴스 자동 참조, 장애 가정 미리보기, 서버 재검증 및 기존 정책 복귀를 적용한다. 산출값은 저장하지 않으며 공통 UI/계산 구조를 재사용한다.

**C238 등록 UX:** [용량 계약](../reference/adapter-capacity-contract.md)의 §5.6.6을 적용한다. 기본 입력/자동 산출/선택 고급 설정을 구분하고 기존 폼 및 검증·권한·복귀 흐름을 재사용한다.

### 용량·장애·파일 로그 설정 (설계 목표)

Adapter 등록은 한 대 기준 상속/직접 입력과 업무 정책 선택, 실효 한도/등록·가동 수·공유 상한을 자동 표시한다. 0대 사전 구성과 계획 대수 가정, 부족 안내, 인스턴스/호출량 정책/파일 로그 원천 이동 및 입력 보존은 [용량 계약](../reference/adapter-capacity-contract.md) 참조. 파일 레벨 변경은 기존 FLC, 실제 파일은 서버에서 확인하며 UI 원격 수집 없음. [보완 시안](../reference/adapter-capacity-preview.html).

파일 로그 위치는 [FL06](../reference/operational-ui-contract.md#fl06-파일명식별자시각-계약-c242) 기준의 고정 노드 코드/Adapter 코드/`<name>_yyyyMMdd.log` 읽기 전용 예시이며, 표시명 변경이나 서버 0대의 사전 설정으로 파일 경로를 생성/변경하지 않는다.

## 환경·메뉴 승인 정책 및 Adapter 운영 (설계 목표)

메뉴 관리의 승인 정책에서 환경 기본값과 메뉴별 상속/필수/생략을 선택한다. 필수 메뉴는 신청 후 승인, 생략 메뉴는 검증 후 시스템 결정 및 별도 적용. API 변경은 항상 새 재승인 근거가 필요하다. Adapter 상세 또는 인스턴스에서 노드별 유입/송신 통제와 연결 상태를 확인하고 잔존 용량·공유 영향·진행건을 검토 후 조치한다. 권한 그룹 관리에서는 그룹 등록·복사·수정 및 사용자 배정 후 메뉴/행위/환경·업무 범위별 실효 권한을 확인한다. 승인 생략과 권한 부여는 독립이다. ADM 원격 제어 범위는 확인 대기. [상세 설계·조작 시안](../reference/operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248). 제품 구현 전 목표 절차이다.

**공통 설정 동기화와 삭제(C250):** [설계 계약](../reference/development-standards.md#311-공통-설정-동기화-및-안전-폐기-c250). 일반 설정 목록에는 동기화 실행이 없다(r145). 승인 완료된 단건 후보는 상세에서 시스템 관리자가 동기화하고, 메뉴 전체·시스템 전체 및 복수 후보 선택은 시스템 관리 → 변경 관리 → 설정 동기화 관리에서 실행한다. 미사용/중지 저장 후 승인 및 적용 결과가 모든 대상에 확인되고 사용처·진행 거래가 없을 때 삭제할 수 있다. 권한·보호 예외는 해당 업무 기준 적용. [디자인 검토 시안](../reference/configuration-lifecycle-preview.html).

### 최신 설계 시안 (r121)

`admin-ui/index.html`에서 로그인한 뒤 업무 목록의 직접 조작 또는 상세의 `변경·적용 관리`를 사용한다. 해당 업무에 따라 서버 운영 관리, 승인 처리, 권한 설정 등 실제 용도별 진입을 제공하며, Excel 대상 메뉴에는 목록 직접 진입을 연결했다. API의 기존 등록 정보·다중 SRC 참조는 원문 그대로 표시한다. 전체 경로·정책 버전을 확인하지 못한 항목의 승인/적용은 차단한다. `?qa=1`은 별도 시험 제어 진입점이며 장애·재기동 가정/시험 상태 주입을 제공한다. 운영 기능과 가상 제어를 혼동하지 않는다. 현재 기존 업무 목록과 변경 후보 모델은 별도 상태이므로 단일 데이터 계약 완결 및 전체 업무 조작은 잔여이다. 실제 API 연결 전에는 운영 진입점이 기본 거부한다. 재현: `python docs/tools/verify-product-ui-r133.py`. 전체 계약은 [용량](../reference/adapter-capacity-contract.md), [운영](../reference/operational-ui-contract.md), [통합 표준](../reference/development-standards.md)을 적용한다. ADM 마지막 포트 재시작은 승인 대기 상태를 유지한다.

정책 5개 메뉴의 `최신 설계 시안`에서 신규 등록·수정·복사 및 조건부 입력, 규칙 순서 변경, 가상 결과, 후보 저장을 확인할 수 있다. 실제 CEL 실행, HTTP 송신, DB 저장, 운영 승인 검증은 수행하지 않는다. 상세 계약은 02 원문 A.20~24 및 04 §11.10을 적용한다. 재현 `python docs/tools/verify-policy-review-r120.py`.

실제 적용된 호출량 정책을 Adapter에서 선택하면 용량 예시에 반영된다. 보호 Header/추출 값은 가상 미리보기에서도 차단하고, 후보 및 활성 사용처가 존재하는 정책은 중지·폐기할 수 없다. 재현 `python docs/tools/verify-design-linkage-r121.py`.


C259 가상 응답은 기존 서버 운영 관리와 API 관리에서 설정한다. 운영 환경 강제 차단 및 실제 연결 경로 보존. [업무 계약](../reference/virtual-response-contract.md#vr-07-관리자-업무-및-표시). 현재 제품 구현 미착수.

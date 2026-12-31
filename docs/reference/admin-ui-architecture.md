# 관리자 UI 공통 설계 및 유지보수 계약 (r101)

이 문서는 02 §3.6·공통 UI 계약 및 REQUIREMENTS §2.2/2.4의 구현 지도다. 30개 업무 화면을 획일화하는 것이 목표가 아니다. 기존 승인 업무·권한·데이터·조작을 보존하고, 화면 표현/입력 보조/업무 전이를 분리해 기능 추가와 수정 비용을 줄인다. 실제 운영 거래 및 React19/Ant Design 6 제품 빌드 인수는 별도다.

## 1. 책임과 의존 방향

```text
app/App + app/shell             세션·탐색·이탈 보호·권위 포트 주입
       ↓
app/router                     route 조립, 업무별 화면과 공통 UI 결합
       ↓             ↓
features/<업무>/                shared/ui/
model / api / components        표시·공통 조작·키보드·상태 표현
       ↓             ↓
shared/api 및 공통 타입           styles/theme.css (디자인 토큰)
```

`app/router/ScreenPage.tsx`와 `NotificationPage.tsx`는 라우트 조립에 속한다. 기존 ScreenPage에 있던 DB/이력/API 참조 분기를 공통 표시 UI의 책임으로 취급하지 않는다. 공통 UI는 feature나 app을 역참조하지 않는다. `shared/api/ui-port.ts`는 현행 주입 조립 계약이며 단일 업무 구현 저장소가 아니다. 업무별 port와 typed DTO mapper를 실제 거래 개발 시 feature에 배치하고 기존 계약을 근거 없이 변경하지 않는다. `review/`와 생성 검토본은 운영 소스/배포에 연결하지 않는다.

## 2. 공통화 대상과 업무 고유 영역

| 공통 영역 (현행) | 실제 소유 파일 | 업무별로 남겨야 할 것 |
|---|---|---|
| 목록 조회/정렬/페이지/컬럼 | `shared/ui/tables/RecordsTable.tsx` | 검색 필드, 데이터 범위, 서버 조회·정렬/권한 계약 |
| 독립 상세/편집 골격 | `shared/ui/pages/RecordPage.tsx` | 필드별 입력/조건·DTO·저장 계약 (현행 범용 후보는 초기 검토 범위) |
| 상세 머리말·이동 | `shared/ui/pages/RecordHeader.tsx` | 제목, 설명, 노출 가능한 업무별 버튼 |
| 상세값 표현 | `shared/ui/pages/DetailFields.tsx` | 마스킹·필드 선택·단위·실제 값 |
| 목록 조작 영역 | `shared/ui/pages/SectionToolbar.tsx` | 신규·검증·승인 등 권한 및 상태 조건 |
| 오류/성공 메시지 | `shared/ui/feedback/Feedback.tsx` | 서버 오류의 안전한 사용자 표현, 재시도 여부 |
| 후보 편집 버튼/확인/복구 | `shared/ui/forms/CandidateActions.tsx` | 저장·검증·권한·revision·결과 불명 상태 전이 |
| 확인창 | `shared/ui/dialogs/ConfirmDialog.tsx` | 업무별 확인/사유 및 위험 조건 |
| 로그 전용 입력 공통화 | `features/log-settings/components/LogPolicyFields.tsx` | 공통/예외별 허용값·상속·정책 유효성 |

**버튼·링크 표시 규칙(04 U88):** 권한 키(`메뉴 ID:행위`)가 없으면 버튼·등록 선택지·엑셀 단계·조치 묶음·권한 표 편집 칸·다른 메뉴 링크를 그리지 않는다(`Permissions.can`으로 렌더 여부 결정, `RecordActions`의 `allowed`, `DetailSections` 링크 필터). 권한은 있으나 상태 때문에 지금 못 쓰는 경우(참조 있음·진행 중 후보·서버 미연결·본인 신청 승인 불가·조건 미충족)만 비활성+사유(마우스 올리면 표시, `blockedBy`·`disabledReason`)로 남긴다. 주소를 직접 입력하면 화면 가드가 필요한 권한을 안내한다(`Permissions.why`). 표시·숨김은 안내이며 서버가 매 요청 권한 키를 다시 판정한다. 메뉴 검색(`Shell` `menu-search`)은 볼 수 있는 메뉴·탭만 이름과 별칭(`catalog.ts` `menuAliases`)으로 찾는다.

공통 코드는 독립적인 재사용 이유와 실제 사용처가 있어야 한다. 모든 업무를 거대 CRUD 또는 만능 폼/테이블로 변환하거나 단일 파일에 상태·권한·조건문을 계속 추가하지 않는다. 권위 상태, 상속, 거래 참조, OAuth 비밀, 메뉴 트리, 승인/동기화, 상세 운영 이력·전문 보호 조회는 각각의 소유 모듈에서 유지한다. 실제 입력이 없는 기존 범용 폼을 운영 저장 DTO로 복사하지 않는다. 공통 기능 확대(Excel, 신규/복사, 승인 등)는 02 공통 적용표의 적용/제외 범위를 먼저 확인한 뒤 실제 서로 다른 적용 업무로 검증한다. 불필요한 공통 계층과 화면별 중복 구현 모두 금지한다.

W03 일반 오프라인 목록은 `features/configuration-management`의 목록/표시 projection 및 workbook port를 재사용한다. 검토 후보와 승인/적용은 동일 `review` 모델에서 수행하며 원본 표의 표시값을 유지한다. 원천 부족 기존 객체는 변경·복사를 차단한다. 일반 Excel 화면의 미연결 포트는 실패를 표시하며 가정 성공을 생성하지 않는다. QA 가정 제어 및 fixture는 운영 entry와 분리한다. 상세 계약은 typed 모델로, 서버 연결은 `UiPort` 계열 포트로만 한다. 검토 모델을 서버 권위로 복제하지 않는다.

## 3. 디자인 및 사용성 수용 기준

`src/styles/theme.css`의 색상·간격·표면·테두리·입력 높이·radius·focus token을 원천으로 유지한다. 표준 밀도, 정보 계층, 버튼 우선순위, 제목·필드·단위의 정렬, 검색/빈 결과/오류/로딩, 읽기 전용·비활성·미적용 상태를 일관되게 표현한다. 단순 장식이나 화면별 임의 색상/여백을 추가하지 않는다. 사용자 작업을 화면 상단의 설명만으로 대신하지 않는다. 모바일에서는 탐색과 조작·필드가 가려지지 않아야 하며 큰 데이터 표는 자체 가로 스크롤을 사용한다. 포커스 표시, 키보드, 상태 메시지의 역할, 오류 회복을 보존한다. 정본과 검토 HTML의 색상/구조를 함께 검증하되 실제 Ant Design 제품 토큰 통합과 운영 접근성/시각 인수는 B1~B4에서 확인한다.


**제품 용도 표기:** 사이드바·로그인·브라우저 탭은 `JAG(용도)`(기본 `JAG(Gateway)`, 예 `JAG(MCI)`)를 공통 `ProductBrand`로 표시한다. 원천·검증은 [설정 참조](../config/configuration.md#제품-용도-표시-jag-ui-purpose).

## 4. 변경·기능 추가·검수 절차

1. 요구 ID·행위·표출 항목·업무 고유 입력 및 상태/권한을 정본과 대조한다.
2. 기존 shared UI·feature를 검색하여 재사용 가능 여부를 판단한다. 공통 개선은 적용 업무 전수 영향도를 확인한다. 신규 업무는 해당 feature와 route 조립을 확장한다. 업무 검증을 shared UI로 옮기지 않는다.
3. 화면/모델/검토 port/실제 port를 분리하며 입력 보존·실패·권한 회수·확인/취소·결과 불명 복구를 시험한다. 서버만 권위 있는 변경을 승인한다.
4. TSX/CSS에서 HTML을 재생성한다. 생성 HTML 직접 수정 금지. 정본·UI·가이드·시험을 함께 갱신한다. 기존 구조 및 의미/화면 회귀를 확인하고 같은 화면의 별도 구현을 만들지 않는다.
5. `node docs/tools/verify-ui-boundaries.cjs`와 `node docs/tools/ui-search-sync-check.cjs`를 실행한다. 전자는 내부 상대 import/export 및 문자열 dynamic import/require 경계, 후자는 검색 기본 조건과 02 표의 일치를 확인한다(구 `verify-ui-sync.py`는 폐기). 별칭이나 신규 로더를 도입하면 검사도 확장한다. 두 검사 모두 업무 의미·빌드·권한·운영 인수를 대체하지 않는다. 제품 빌드에는 실제 도입 AntD 컴포넌트와 동일 토큰, 접근성, bundle/mock 제외 및 사용성 시험을 적용한다.


## r102 공통 코드/메시지·동기화 구조

`features/catalog-management`, `shared/messages`, `shared/ui/feedback/SyncSummary`, `app/router/sync-routes`를 재사용한다. 코드/메시지 메뉴는 중계 응답 매핑과 독립이며 기존 version형 DB 설정에 연결한다. React·HTML은 활성 카탈로그만 사용하고 수정 후보를 실제 문구로 표시하지 않는다. 동기화 진입점·작업 결과·노드별 ACK는 공통 UI에서 표시하고 feature가 권한과 업무 경계를 결정한다. 적용 완료는 서버가 준 인스턴스별 ACK로만 표시한다. [통합 표준](development-standards.md), [DB–UI 연결](db-ui-mapping.md).


연결·처리 한도, 실효값, 노드 상태와 동기화, 안전 차단·종료·복구 기준은 [용량 계약](adapter-capacity-contract.md)을 따른다.

## 5. 기능 추가와 운영 비용을 줄이는 권장 구현 (C233)

기존 §1~4의 UI 계약과 02의 필드/행위/권한/디자인이 필수다. 아래는 승인된 React/Ant Design/TanStack Query/Router/ECharts를 활용하는 내부 구현 추천이며 기존 feature/route/공통 컴포넌트를 폐기하지 않는다. 신규 패키지나 외부 거래/화면은 확정하지 않는다.

| 문제 | 초기 추천 구조 | 실제 변경/검수 기준 |
|---|---|---|
| 업무 추가·화면 복제 | 소유 feature 안에 typed DTO mapper, field/action model, query/command hook, page를 필요한 만큼 조합. `RecordsTable`, `RecordPage`, `RecordHeader`, `CandidateActions`, `Feedback` 재사용 | 신규 승인 field/action의 입력/출력/단위/권한 및 예외만 추가. 공통 Shell/다른 feature 수정 최소. 만능 JSON 폼 엔진 금지 |
| 단건·복사·엑셀·이관 | 화면 고유 form model과 서버 domain schema의 동일 필드/검증 의미, 신규/수정/복사 상태를 분리. 공유 Excel 표시/검증 결과; 서버 저장 권위 재사용 | 복사는 새 ID/승인 후보, 비밀 재사용 금지; 단건과 엑셀 동일 오류/원자 저장. 새 메뉴 권한 임의 부여 금지 |
| 목록·조회 성능 | 기존 승인 Query cache key에 환경/권한 epoch/업무/검색/정렬/페이지를 포함. 서버 페이지·허용 정렬, 검색 조건 정규화. 이전 응답이 최신 조건을 덮지 않도록 요청 취소/순서 확인 | 전체 DB 자료를 브라우저로 가져와 filtering 금지. 목록 상태/포커스 복원, 오류/빈 결과/권한 회수, 필드 검색·정렬 계약 준수 |
| 상세·저장·승인 | 서버 권위 DTO와 편집 draft를 분리. dirty/revision/중복 요청 방지 및 현재 요청 결과 확인을 공통 action 경계로 조합 | 검증 실패 입력 보존, 응답 유실 시 새 키 자동 재실행 금지, stale revision 재조회/사용자 비교. 저장·승인·활성·노드 ACK 별도 표시 |
| 실시간 상태 | 기존 운영 조회 모델을 query cache에서 공유. 관측 주기와 차트/상태 갱신을 분리하고 비활성/이탈 화면의 polling 중지, 중첩 fetch 제한. 데이터량은 승인된 관측창/서버 페이지로 제한 | node+boot+generation+시각/coverage, stale/누락/0 구분; UI refresh로 DB/노드 fan-out 유발 금지. 표/차트/파일 로그 동일 관측 기준 |
| 권한/보호 데이터 | 세션·환경·권한 변경 시 이전 보호 캐시·in-flight 요청·draft 제거, 공통 오류/인가 UX. 브라우저 저장소에 token/비밀/보호 데이터 영속 금지 | UI 미표시와 서버 인가 독립. 보호 원문을 복사/Excel/검증 오류에서 노출하지 않음 |
| 등록 편의성 | 기존 기본/상속/실효값·조건부 입력·참조 검색·검증/미리보기 구성과 도움말을 같은 컴포넌트로 조합. 위험 명령은 대상/영향/결과/복구를 승인 계약 범위 내 표시 | 실제 업무 순서대로 필수 입력, 미적용/상속의 출처 및 오류 위치 확인. 불필요한 새 메뉴·반복 입력·팝업으로 기존 흐름을 분리하지 않음 |
| 디자인 유지 | 기존 중앙 theme token과 UI primitive, 업무별 의미 있는 표/폼/차트 레이아웃. 표시·상태·행위를 구분하되 동일 언어/단위/오류를 재사용 | 화면 폭/표 스크롤/가독성/키보드·focus·빈/오류/로딩 상태, 변경 대상 전체 캡처 및 조작 회귀 |

**운영 기능 추가 시 권장 흐름:** 요구 ID→기존 feature와 공통 적용표→서버 owner/권위 상태→기존 UI route/표시/입력/권한→mock port 및 실제 거래 mapper→정상/오류/취소/복귀 및 동일 기능을 쓰는 전체 화면의 회귀. 신규 데이터나 정책이 추가될 때 기존 목록/등록·수정·복사/Excel/참조/실효값/동기화/상세/로그/알림/권한/설치·이관 중 해당하는 곳만 연결하고, 비해당 이유도 확인한다. 검토 시안과 실제 React/HTML 수정이 필요한 경우 같은 변경에서 처리한다. 단순 내부 알고리즘 변경은 사용자 계약 영향 없음의 근거를 기록하고 UI 재작성/시안 추가를 강제하지 않는다. 이번 절은 내부 추천 설계만 보완하며 신규 UI 조작 완료의 증거가 아니다.

**C234 실제 화면 갱신/캐시 연결:** [통합 표준 §3.3](development-standards.md#33-전체-실행-평면-db-최소화-및-기능별-동기화-계약-c234)의 기능별 실행 메모리/권위 및 §3.3.4를 적용한다. 설정 목록 staleTime 30초/gcTime 5분 시작값, 모니터링 자동 갱신 OFF(ON 30초 후보), 활성 작업 polling 2초 시작→최대 15초 backoff의 01 원천 계약을 서로 구별한다. 수동 새로고침은 관측 cache만 소비하며 노드 재동기화/DB reload가 아니다. 선택/필터/차트와 상태의 갱신을 독립 유지한다. 기존 인스턴스 진단/적용 이력·권한 화면과 연결하고 새 캐시 전용 메뉴는 만들지 않는다. 관측값과 권위 ACK/회수 상태는 별도. 이 조항은 설계이며 신규 UI의 실제 검토 조작을 합격 처리하지 않는다.


**C235~C237 인스턴스–Adapter–정책 UX:** [용량 보호 §5.6](adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237) §5.6.4의 기존 UI-36-07 용량 검증 및 공통 실효값/후보/ACK 컴포넌트를 사용. 등록 수 수동 중복 입력 및 화면별 계산 금지. 권한/원래 폼/실제 동기화 복귀 유지.

**Adapter 등록·수정 중심 연계:** 용량 보호 §5.6.5의 입력 소유권, 인스턴스 자동 참조, 장애 가정 미리보기, 서버 재검증 및 기존 정책 복귀를 적용한다. 산출값은 저장하지 않으며 공통 UI/계산 구조를 재사용한다.

**C238 등록 UX:** [용량 계약](adapter-capacity-contract.md)의 §5.6.6을 적용한다. 기본 입력/자동 산출/선택 고급 설정을 구분하고 기존 폼 및 검증·권한·복귀 흐름을 재사용한다.

### 운영 UX 공통 확장 (C239~C241)

[OP01~16 및 0대 구성](adapter-capacity-contract.md)과 [파일 로그 FL01~05](operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241)를 기존 feature의 공통 입력/요약/상태/검증 컴포넌트에 적용한다. 최초 구성과 운영 메뉴를 별도 신규 route로 늘리지 않는다. 실제 membership과 계획 가정/결측, 물리 연결과 업무 동시 처리/TPS, 활성과 후보, 위험 경고와 저장 차단을 명시적으로 구분한다. Adapter 기본 폼은 연결 한도 상속/업무 정책 선택 중심, 추천·공유 그룹·파일 로그 상태는 해당 권한에서 읽기/선택/원천 링크, 고급 입력은 접힘. 기존 입력을 보존하고 변경 전 서버 권위 검증을 재사용한다. [조작 가능한 보완 시안](adapter-capacity-preview.html)은 0대·공유 한도·파일 로그를 검토하는 예시이며 React 전체 통합을 대신하지 않는다.

파일 로그의 경로·파일명 안내는 [FL06](operational-ui-contract.md#fl06-파일명식별자시각-계약-c242) 공통 읽기 전용 표현으로 재사용하고 0대/결측과 실제 적용을 분리한다.

**C246~C249 공통 연계:** [메뉴별 승인·개별 Adapter 제어](operational-ui-contract.md#메뉴별-승인-및-서버별-adapter-운영-제어-c246c248)의 AP01~03·LC01~02 및 D246을 적용한다. 기존 승인·동기화·검증·감사 공통 기능 재사용, 서버별 상태/정책은 파생 표출, 거래별 추가 DB 접근 금지.

**C250 공통 수명주기 UI:** [통합 표준 §3.1.1](development-standards.md#311-공통-설정-동기화-및-안전-폐기-c250)의 SD01~09 및 32개 영역 적용표를 기존 SyncSummary/확인·오류·사용처 이동에 연결한다. 기존 r115 그룹 삭제 조작의 미사용 확인만으로는 불충분하며 최신 권위 확인까지 필요하다.

**r119 검토 경계:** `review/DesignWorkspace.tsx`와 `review/design-model.ts`는 승인·동기화·용량의 조작 예시이며 실제 제품의 권위 모델이 아니다. `App.tsx`의 선택적 review slot은 검토 entry에서만 주입되며 정상 제품 entry는 이 모듈을 import하지 않는다. 기존 목록/상세와 시안의 중복 마운트를 방지하고 기존 Shell과 디자인 토큰을 재사용한다. 실제 기능은 기존 feature·shared 계약·권위 거래와 통합하고 별도 운영용 시안 엔진을 개발하지 않는다.

### 화면별 세부 행위·팝업·완료 메시지 계약 (C252)

02 A.01~31의 437개 행위 및 §4.32/4.33, 카탈로그 보완편의 고유 권한·조건·입력·결과를 단일 원천으로 사용한다. 개발/시안 검수 시 `python docs/tools/read-contract.py 02 --action <행위ID>`로 해당 원문만 확인한다. 아래 공통 유형을 해당 행위에 연결하고 비해당 항목은 이유를 남긴다. 화면 단위로 묶어 구현·검수하며 별도의 범용 팝업 엔진을 만들지 않는다.

| 행위 유형 | 클릭 전·팝업 내용 | 실행 후 및 취소/실패 |
|---|---|---|
| 조회·필터·컬럼·상세·복귀 | 권한·검색 조건·선택/기간/정렬; 정상 조회에 불필요한 확인 없음 | 로딩/빈 결과/오류·재조회, 목록 조건 및 스크롤 복원 |
| 등록·수정·복사 | 필수/조건부 필드·중복·참조·단위·기본/실효값; 복사는 ID 및 비밀 초기화; 변경 입력 이탈 확인 | 필드 오류 위치와 입력 보존, 후보 저장 결과 및 승인/동기화 다음 단계, 취소는 원래 목록/상세 복귀 |
| 검증·시험 | 대상/정책/입력·권한, 실제 호출 여부 구별; 실호출은 승인 범위와 별도 확인 | 성공/실패 및 안전한 진단, 테스트를 저장/적용 완료로 표시 금지 |
| 사용 중지·재개·삭제 | 객체 ID/환경/현재→후보, 신규 유입/진행 거래·참조·최신 ACK; 폐기 조건 미충족 시 버튼 제한 및 원인/해결 경로 | 후보와 실효 상태 분리, 취소 무변경, 조건 경쟁·부분 ACK 시 삭제 금지, 기록 보존 |
| 승인·반려·철회 | 실제 대상·변경 차이·현행 승인 정책·권한·필수 사유; 거래 변경 전부 재승인 | 수동/시스템 결정 분리, 승인과 적용 분리, 결과 불명은 동일 요청 조회 |
| 단건·선택·메뉴·전체 동기화/롤백 | 범위/대상 건수·환경·세대·노드·영향 및 승인 상태 확인; 롤백은 기존 보호 계약 | 0대/부분 적용/미확인/전체 완료 각각 표시, 실패 노드와 재확인 이동, 무조건 새 요청 재전송 금지 |
| 포트·연결·운영 제어 | 노드+대상 Adapter+제어 종류·사유·공유 자원 및 잔존 용량, 실제 동작 영향 확인 | 진행/완료/실패/결과 불명, 관리 경로 보전 및 상태 재조회, ADM 미확정 차단 유지 |
| 권한·인증·보호 조회 | 대상 계정/그룹/범위/실효권한, 고위험 사유 및 재인증 계약, 보호 객체 차단 | 권한 캐시 회수/적용 결과 구분, 비밀 노출 금지, 변경 오류 후 안전 복귀 |
| Excel·파일·설정 이관 | 필터/선택 범위, 양식·파일 형식·크기·권한, 행별 검증·차이와 적용 대상 확인 | 전건 미저장/후보 생성·다운로드/실패 및 재시도 명시, 비밀 제외, 원래 작업 상태 유지 |

확인창은 기존 `ConfirmDialog`, 결과 표시는 `Feedback`/공통 메시지 카탈로그, 상세 오류는 기존 업무 컴포넌트를 우선 재사용한다. 위험 동작은 구체적인 확인 버튼 이름 및 취소 기본 포커스, 배경 조작 잠금, Tab 순환, ESC 취소, 종료 후 가능한 경우 호출 버튼 포커스 복귀를 지원한다. 실행 중 중복 클릭/이탈을 제한하고 busy 해제 이후 최종 결과를 표시한다. 오류/경고/성공 색상과 문구를 구분하며 후보 저장·승인·실효 적용·부분 적용·결과 미확인을 같은 성공으로 표현하지 않는다. 모든 화면의 전체 행위·팝업·완료/오류/취소·권한·후속 복귀는 04 §15.3의 기존 원장에서 종결 여부를 판정한다. r119는 대표 React 흐름 및 공통 확인창 회귀 증거이며 437개 행위 전수 조작 합격은 아니다.

- 정책·Adapter 연계 시안: 저장과 가상 시험은 동일한 보호 Header/선택자·값 검증을 재사용한다. 실제 적용된 같은 방향의 추출 항목 및 호출량 정책만 선택하고, 후보와 활성의 참조를 분리한다. 중지/폐기는 현재 및 후보 사용처를 재검증한다. 최초 미적용 revision의 ACK 위조 금지. 시험 입력 길이 제한은 시안 전용이며 제품 계약은 01/03 및 승인된 구현 기준을 따른다. [조작 증거](../artifacts/r121-linkage-result.json).

**엑셀 내려받기·올리기 정책(04 U30):** 메뉴별 허용 범위는 `shared/config/excel-policy.ts` 한 곳에서 정한다. 사람이 입력하는 설정 18개 메뉴는 [엑셀 다운로드]와 [엑셀 업로드]를 함께 두고 내려받은 파일(DATA·GUIDE 시트)이 곧 올리기 양식이다. 시스템이 만드는 기록(거래·인증·작업·적용 이력, 토큰, 인스턴스, 신청·승인 내역)과 전용 보안 흐름이 있는 설정(키·인증서, 계정, 권한 그룹, 수신 그룹, 메뉴)은 내려받기만 둔다. 거래 로그·인증 이력·작업 이력·계정 내려받기는 사유 1~500자를 받는다. 다운로드는 `ExcelPort.exportList`(서버가 식별자로 다시 조회·권한 적용), 미연결이면 버튼 비활성+사유.

**설정 적용 결과 추적(04 U47):** 동기화 1회는 설정 적용 이력 1건이다. 상세 '변경·적용 처리'는 최근 적용(적용 ID·버전·시각·결과)과 인스턴스별 적용 상태를 보여 주고 설정 적용 이력·인스턴스 관리로 이어진다.

**화면 도움말·표 정렬·안내 문구 (04 U49):** 모든 화면 상단 [도움말]은 현재 화면 형태(목록·상세·등록/수정)에 맞는 탭으로 열리는 오른쪽 패널이다. 내용은 `shared/help/screen-help.ts`(용도·기능·순서·앞뒤 연결·알아 두기)와 `shared/help/column-help.ts`(열 의미), `record-specs`(조치·입력 항목), `id-standards`(ID 규칙)에서 만들며 02 운영자 매뉴얼도 같은 원천을 쓴다. 새 화면·열을 추가하면 이 두 파일에 설명을 함께 넣는다(누락 시 검수 스크립트가 실패). 표 정렬은 `shared/ui/tables/column-align.ts` 한 규칙을 목록·상세·대시보드 표의 머리글과 값에 똑같이 적용한다. 입력 칸 아래 안내는 형식 한 줄, 화면 설명은 한 문장으로 쓰고 긴 설명은 도움말로 옮긴다. 비활성 버튼 사유는 버튼 title과 접힌 한 줄(`BlockedHints`)로 보인다.

**의미 있는 ID 체계 (04 U50):** 운영자가 발급하는 ID는 "유형 코드 3자-시스템(업무) 코드-번호"로 통일하고 `shared/config/id-standards.ts` 한 곳에서 형식·예시·뜻 풀이(`explain`)·다음 번호 규칙을 정의한다. 유형 코드가 다른 입력으로 정해지는 화면은 `FieldSpec.typeCode`(명세 화면) 또는 `IdField typeCode`로 앞 세 글자를 고정 표시하고, 서버 저장 검증도 같은 유형 코드로 다시 확인한다. 감사 이력의 대상 ID 링크는 유형 코드로 원천 메뉴를 찾는다. Adapter ID는 예외적으로 시스템 코드 없이 `AD` + 프로토콜 코드(H·T·K·R·S·L·J) + `-` + 번호 4자리(예 `ADH-0001`)이며, 프로토콜을 고르면 앞 세 글자가 정해진다. 이전 형식(`SAH-`·`TAH-` 등)은 '이전 형식 ID'로 계속 유효하다(04 U79).

**브랜드 색 (04 U51):** 화면 색은 `--brand`·`--brand-nav` 두 변수에서만 나오고 나머지는 `color-mix`로 계산한다. `shared/config/ui-theme.ts`가 기동 설정 값을 검증·보정해 CSS 변수와 Ant Design 토큰에 같이 적용한다. 화면별로 새 색을 정의하지 않는다(새 강조 색이 필요하면 두 변수에서 파생).

**운영 화면 톤·명암 (04 U90):** 바깥 `--bg`(회청색) → 패널 `--surface`(연한 파랑) → 등록 머리 띠 → 상세 섹션 머리 `--section-head` → 표 머리 `--head` 순으로 농도를 올려 층을 나눈다. 본문 글자 `--ink`, 보조 글자 `--muted`(패널 대비 약 8:1), 작은 항목 이름은 굵게 쓴다. 마우스 올린 행 `--row-hover`는 왼쪽 파란 막대로 표 머리와 구분하고, 사용할 수 없는 입력·버튼은 `--disabled-bg`(회색)로 구분한다. 버튼·입력 칸·검색 조건은 흰 바탕과 연한 가장자리 선(`--control-border`·`--control-divider`·`--control-label`)을 유지한다(진한 선은 패널·섹션·표 구조에만). 반투명 상단 바·옅은 회색 글자처럼 흐리게 보이는 표현은 쓰지 않는다. 왼쪽 메뉴 묶음 제목은 12px·굵게·연한 파랑(`--nav-group-ink`)에 앞쪽 작은 네모 표식을 붙여 누르는 메뉴(흰색 13.5px)와 구분한다. 본문(`.content`)과 등록 화면(`.record-page`)에는 폭 상한이 없어 넓은 화면을 채운다. 토큰 정의는 `theme.css` 첫 `:root`, 적용 규칙은 마지막 기준 묶음 '운영 화면 톤·명암(04 U90)'에 있다.

**메뉴·버튼 권한 (04 U52 · AP01 · AP03):** 메뉴별 행위 목록과 상세 조치→행위 매핑은 `app/router/permissions.ts` 한 곳(03 `admin_menu_action` 카탈로그와 같은 의미)에서 정한다. 권한 키는 `메뉴 ID:행위`이고 로그인 세션의 실효 권한 목록(`Session.permissions`, 서버가 `admin_role_permission` ALLOW/DENY·복수 그룹·거부 우선으로 계산)을 `Permissions` 판정기가 읽는다. 메뉴 표시(Shell)·화면 진입·목록 도구(신규 등록·엑셀)·상세 조치(RecordActions `deniedBy`)·승인·동기화·운영 조치 버튼이 모두 이 판정기만 쓰며 역할 이름으로 판단하지 않는다. 승인·동기화 권한은 대상 메뉴 키로 판단하고, 본인 신청 승인은 `Session.selfApproval`(시스템 관리자 자격, AP01)일 때만 허용한다. 권한 편집은 [권한 그룹 관리] 상세의 `PermissionMatrix`(features/admin-accounts)와 `RoleGrantPort`로 하며 저장은 보안 즉시 반영 경로(DB 저장 → 보안 세대 → 전 인스턴스 세션 검사)를 탄다. 새 메뉴·버튼을 추가하면 이 카탈로그에 행위가 자동 포함되는지(명세 조치는 자동, 전용 화면 버튼은 `extraActions`) 확인하고 `rbac-flow` 시뮬레이션을 돌린다.

**기본 그룹과 권한 상승 차단 (04 U64):** 기본 그룹은 시스템 관리자·운영자·개발자 3종이며 시작 권한은 설치 시드로 들어간다. 계정 화면은 서버가 계산한 값만 쓴다. `RoleGroupOption.assignable`이 거짓인 그룹은 선택할 수 없고, `AccountSecurity.restricted`에 문구가 있는 계정은 조치 버튼이 모두 비활성이며 그 문구를 이유로 보여 준다. 서버는 저장·조치 직전에 `그룹 실효 권한 ⊆ 요청자 실효 권한`을 다시 확인하고 아니면 403으로 거절한다.

**Excel 검토 시안:** 02 표12의 16양식 및 카탈로그 2종을 `admin-ui/review/ExcelReview.tsx`와 `excel-contract.ts`에서 공통 검토한다. 단일 META NEW/EDIT, 권한별 내려받기, 검증 무저장, 확인·취소, 후보와 적용 분리, 결과 불명 동일 요청 조회를 [18종 실행 증거](../artifacts/r122-excel-review-result.json)로 연결한다. 표본 조작이며 실제 파일/권위 저장 및 업무별 전체 필드는 개발 계약과 별도 인수에 따른다. Client·서비스 통제·공통 코드·공통 메시지는 기존 목록의 Excel 조작으로 진입하며 복귀 시 목록 조건과 원래 버튼을 유지한다. 카탈로그 등록/수정/복사·후보/활성 비교·동기화는 기존 `CatalogPage`를 유지하고 일반 설정 시안의 중복 진입을 제거한다. 모든 업무 화면은 기존 목록의 Excel 조작 한 곳으로만 진입한다. 실제 권한과 파일 데이터는 기존 도메인 포트로 검증한다. [r129 조작 근거](../artifacts/r129-ui-integration-result.json).

### 단일 디자인 기준 및 메시징 (C253~256)

최종 사용자 승인된 React 실행 시안만 디자인/UX 기준이다. Word 및 과거 이미지는 기능 계약과 검토 이력이며 재개발 템플릿이 아니다. 기존 Shell, 토큰, 공통 확인·오류·입력·목록을 계승하고 운영자는 하나의 업무 흐름만 사용한다. 새 Adapter 유형은 기존 SRC/TGT 폼 내 조건부 필드, 목록 protocol, 상세 현재/후보, 동일 공통 승인/동기화/삭제를 사용한다. Kafka/RabbitMQ 운영 상태는 기존 상세/인스턴스/거래 상세의 타입별 관측 및 안전 제어로 연결한다. 시안의 예제·가정·미관측은 실제 접속/권위 결과가 아니다. 실제 BE 연결은 승인된 개발 단계에서만 진행하며 검토 전용 상태를 운영 번들에 포함하지 않는다. 01 MSG-01~11, 02 4.02~05/4.13~14, DB–UI M01~08 참조.

**메시징 운영 시안 재사용 지도:** `review/MessagingOperations.tsx`의 상태 요약, 유형별 상태명, 목록/상세, 제어 조건, 공통 `ConfirmDialog`/`Feedback`을 Adapter feature에 계승한다. 가정 상태/권한 스위치와 DEMO 행은 review에만 둔다. 실제 UiPort는 M09의 조회/결과 확인/재처리/원천 완료/제어 결과를 typed projection으로 제공한다. 운영 제품은 인스턴스/거래 상세와 같은 권위 결과를 공유하고 독립 Mock 화면을 두 번째 제품 UI로 만들지 않는다. 사용자 승인 전 UI 전체 통합·최종 디자인 인수는 보류한다.

**동기화 확인 시안(r130):** 단건/명시 선택은 전건 검증; 메뉴/시스템 전체는 승인 후보만 포함하고 미승인·미검증 제외 건수를 확인 및 결과에 표시한다. 적용 전 변경 후 참조 검증, 확인한 대상/revision/노드 boot/환경/정책 불일치 시 재확인, 논리 폐기 전용 승인 유형, 정상 최신 노드 재적재 차단을 [공통 조작 증거](../artifacts/r130-lifecycle-browser-result.json)와 [모델 증거](../artifacts/r130-lifecycle-model-result.json)에 연결한다. 시안의 상태 비교는 실제 서버 manifest digest·권한·CAS·ACK를 대체하지 않는다. 실제 개발은 통합 표준 SD01~09 및 D02/D10/D11/D12를 적용한다.


## C259 가상 응답·운영 모드 화면 확장 (VR-07)

별도 Mock 메뉴·Mock Adapter를 만들지 않고 기존 화면을 확장한다. 기능·보안 규칙의 원천은 [VR-01~08](virtual-response-contract.md)이며 아래 표는 화면별 배치다. 위치 열의 `review/` 파일은 해당 묶음(I2~I7)에서 `src/features/`로 옮긴다([개발 시작 안내 §2](../guide/00-development-start.md#2-이미-준비된-것)).

| 화면 | 표시·입력 | 조작 제약 | 화면 소스 |
|---|---|---|---|
| 인스턴스(서버 운영) 관리 | 환경, 등록/실행 모드(읽기 전용), 모드 검증 상태, 서버군 가상 응답 허용(기본 OFF), 후보/적용 상태, 노드별 ACK, 차단 사유 | PROD·모드 미확인/불일치면 허용 조작 비활성 + 사유 표시. 허용 변경은 기존 승인·동기화·감사 | `review/DesignWorkspace.tsx`(nodesView) |
| 거래 목록 | `가상 응답` 열(가상 사용/미사용/후보 사용/미확인), 동일 값 선택형 검색 | 활성값과 후보 분리 표시 | `features/configuration-management`(ConfigurationList) |
| 거래 등록·수정·상세 | 가상 응답 섹션: 사용 여부(기본 미사용), 상태 코드, 응답 Header, Content-Type·인코딩, 고정 응답, 조건별 복수 응답, 요청값 binding 동적 응답, 지연, Timeout 모의, 미리보기·검증 | 실제 TGT·라우팅 보존, 예약 식별 Header 편집 불가, 변경 시 적용 환경·대상 거래·허용 Client·영향 확인 | `review/VirtualResponseEditor.tsx` |
| Client 관리 | 등록·수정의 '가상 응답 이용'(사용 안 함 기본/허용), 상세의 접근 허용 | 개발·테스트 환경에서만 적용, 운영은 항상 차단 | `app/router/record-specs.ts` |
| 거래 로그 | '거래 구분'(실제·가상·미확인) 열(기본 숨김, [컬럼 설정]에서 켬)과 검색 항목, 목록 소요시간은 단위 없는 초 값(단위는 열 도움말, 3 이상 강조), 응답 코드는 프로토콜 접두 없이 코드만(HTTP 상태 또는 TCP 응답 전문 코드, 무응답 '—' + 상세에 응답 없음 표시)이고 프로토콜은 '프로토콜' 열이 따로 보인다([프로토콜 공통 표시 U68](#프로토콜-공통-표시와-연관-조회-u68)), 상세의 가상 응답 표시 | TGT 응답 코드는 '미호출', 원본 응답 구간 없음 | `features/history-query` |

공통: 복사·Excel·이관·승인·동기화 재사용, 운영 환경 이관 시 활성 설정 거절, 일반 업무 화면에 QA 토글·가짜 성공 표시 금지.

## 프로토콜 공통 표시와 연관 조회 (U68)

HTTP·TCP·Kafka·RabbitMQ 거래와 설정은 같은 목록·상세 틀에서 같은 규칙으로 보인다. 프로토콜마다 화면을 따로 만들지 않고, 프로토콜별 중요 정보는 상세의 프로토콜 구역에서 보인다.

| 대상 | 규칙 | 소스 |
|---|---|---|
| 거래 흐름 용어(04 U80) | 목록·검색·상세는 **SRC · SRC Endpoint · TGT · TGT Endpoint**(요약 열 'SRC → TGT')로 쓴다. '수신 경로'·'송신 경로'·'연계 경로'는 쓰지 않는다. HTTP 입력 칸은 '수신 URI'·'대상 URI' | `catalog.ts`·`column-help.ts` |
| SRC Endpoint(목록 열·검색 항목) | 거래를 찾는 값을 프로토콜 뜻 그대로 쓴다. HTTP `POST /v1/orders`, TCP `전문 0101`(전문 코드), Kafka `토픽 <이름>`, RabbitMQ `큐 <이름>`, 배치 `경로 <수집 대상>`·`DB <테이블>` | `shared/ui/protocol-label.ts` `routeKeyLabel` |
| TGT Endpoint(목록 열·검색 항목) | 보내는 곳. HTTP 대상 URI(없으면 '기본 경로'), TCP 대상 서버(여럿이면 '첫 서버 외 N대'), Kafka `토픽`, RabbitMQ `Exchange · routing key`, 배치 `파일 <이름>`·`DB <테이블>`. 알 수 없으면 '—' | `protocol-label.ts` `targetEndpointLabel` |
| 통신 설정 ID 표시(04 U80) | 목록 칸의 'Adapter ID · 설정명' 참조는 통신 설정 ID(`ADH-0001-IN01`)만 보이고 설정명은 마우스를 올리면 보인다. 검색은 ID·참조 모두, 정렬·내보내기는 원래 값. 상세·편집은 ID와 설정명을 함께 보인다. ID 사전은 로그인 후 서버의 통신 설정 목록으로 채운다 | `adapter-channels.ts` `registerChannelIds`·`compactChannelRefs`, `RecordsTable.tsx`, `search-conditions.ts` |
| 목록 기본 열(04 U80·U82) | 무엇을·어디서 어디로·어떤 방식·사용 여부와 등록일시·수정일시를 기본으로 보인다(이력 목록도 등록일시 기본). 확인용 열(변경 후보·응답 제한 시간·등록자)은 [컬럼 설정]에서 켠다. 인스턴스 적용·가상 응답 열은 일부 적용·적용 실패·가상 응답 사용 거래가 있으면 기본으로 켜진다. 거래 등록 관리는 '처리 방식'(실시간·배치) 열을 둔다. 표 설정 형식 버전 2가 예전 기본 숨김(등록일시)만 옮긴다 | `ConfigurationList.tsx`·`RecordsTable.tsx` `defaultHidden`·`table-preferences.ts` |
| 연관 이동(04 U82) | '대상 상세' = 한 건(openId) · '관련 N건' = 같은 조건 목록 · '메뉴 열기'만 전체 목록. 기간은 '기간' 조건으로 넘기고 24시간을 넘으면 원래 기간을 유지하고 그 안의 24시간 구간을 고르게 한다(기본 마지막 24시간, U83). 받는 화면에 없는 조건은 '적용하지 않았습니다'로 알린다. 모든 진입은 같은 상세 로더(요청 순번)를 쓴다 | `record-spec.ts` `RouteTarget`·`ScreenPage.tsx` `loadDetail`·`linkedPeriod`·`droppedConditions` |
| 엑셀 내려받기 범위(04 U82·U83) | [엑셀 다운로드 ▾] = 목록 / 설정 전체 / 신규 등록 양식. 목록 파일 열 = 목록에 보이는 열, 파일 행 = 검색 결과 전체(조회·보고용, 올리기 양식 아님). 서버는 식별자로 다시 조회해 같은 열로 만든다. [엑셀 업로드]에서 고른 파일은 작업창이 이어받는다 | `excel-port.ts`·`RecordsTable.tsx` `onExport`·`ConfigurationWorkbook.tsx` `initialFile` |
| 설정 전체 엑셀(04 U83) | 17개 양방향 메뉴. META·GUIDE·DATA(EDIT은 기준 revision)·1:N 시트(부모 ID·순서·동작). 올리기 → 서버 검증(시트·행·열·원인·해결) → 변경 미리보기(전·후·하위 증감·영향) → 파일 공통 변경 사유 → 전건 원자 저장(변경 후보 → 승인 → 동기화). 충돌·권한·저장 실패는 전건 미저장, 응답 유실은 요청 ID로 결과 조회. 화면은 파일을 해석하지 않고 포트 결과만 보인다 | `settings-workbook-port.ts`·`SettingsWorkbook.tsx`·`RecordsTable.tsx` `exportOptions`
| 목록 위험 표시·참조 선택(04 U83) | 가상 응답·부분 적용·적용 미확인·적용 실패는 '사용 상태' 칸 배지(열을 바꾸지 않음). 등록 대상 참조 선택은 검색형 선택기(50건 표시·키보드·다중 칩). 통계 → 로그 24시간 초과 기간은 원래 기간 안 24시간 구간 선택 | `RecordsTable.tsx` `cellFlags`·`ReferencePicker.tsx`·`LinkedRangePicker.tsx`
| 상태 어휘(04 U81) | 통신 설정·Adapter 상태 = 정상 · 일부 장애 · 장애 · 사용 중지 · 설정 없음 · 미관측 · 적용 실패(공통 코드 `CHANNEL_STATE`). 관측 보고가 없으면 '미확인'이 아니라 '미관측'. 요약 규칙은 `adapterHealth` 하나 | `adapter-channels.ts`, `RecordsTable.tsx` 상태 배지, `display-labels.ts` 색 |
| 목록 건수 우선순위(04 U78·U81) | 서버 페이지 상한(모든 목록·이력 API 100건) > 사용자가 고른 건수 > 공통 기본값(`LIST_PAGE_DEFAULT`, 20 — 04 U90). `LIST_PAGE_SIZE` 값은 5~100만 저장되고 상한 밖 선택지는 보이지 않는다. 사용자 선택이 폐지되면 기본값, 기본값이 상한 밖이면 상한 안 가장 가까운 값 | `table-preferences.ts` `serverPageCap`·`applyListPaging`, `catalog-contract.ts` |
| 프로토콜 열 | 거래 로그에 기본 표시(HTTP·HTTPS·TCP·Kafka·RabbitMQ, 공통 코드 `PROTOCOL` 선택 검색). 다른 열 값에 프로토콜 글자를 붙이지 않는다 | `transaction-display.ts` |
| 응답 코드 | 코드만 표시(`200`, `0000`, 무응답 `—`). 4xx·5xx 강조는 HTTP 거래에만 적용(TCP 응답 코드의 숫자 모양은 상대 시스템이 정하므로 강조하지 않는다) | `transactionCellClass` |
| 거래 상세 | 기본 정보(연계 방식·SRC Endpoint·처리 방식) → 수신 SRC(프로토콜별: HTTP Method·URI / TCP 전문 코드 위치·허용 CIDR·연결 상한·오류 응답 전문 / Kafka·RabbitMQ 토픽·큐·소비 그룹) → 송신 TGT(프로토콜별 TGT Endpoint·응답 매핑·접수 확인) → 인증·인가 → 연관 조회. 변경 후보가 있으면 '달라지는 값' 표를 함께 보인다 | `review/protocol-detail.ts` `apiView` |
| Adapter 상세 | 기본 정보 → 운영 상태(통신 설정 ID·설정명·기능·연결 위치·상태·사용 거래) → 통신 설정마다 한 구역(제목 '통신 설정 ID · 설정명', 프로토콜 세부 값: HTTP 요청 한도·접근 통제·연결 풀·상태 확인·송신 인증·연결 보안 / TCP 전문 처리·연결 유지·보안 / Kafka·RabbitMQ 연결·전달 보장) → 보호·운영 → 연관 조회(설정별 '통신 설정 ID 사용 거래 N건' 링크 = [거래 등록 관리] SRC/TGT 조건, 거래 목록 복제 없음, 04 U81) → 통신 설정 운영 | `adapterView` |
| 연관 조회 | 상세 하단 '연관 조회' 줄에서 관련 레코드로 바로 이동한다. 거래 상세 → 거래 상세·SRC/TGT Adapter 상세·같은 거래 코드의 로그; 거래 상세 → 이 거래의 로그·SRC/TGT 상세·Client 관리; Adapter 상세 → 이 Adapter 거래 로그·거래 상세(1건일 때)·키·인증서·인스턴스. 이동은 대상 레코드 상세를 열거나(`openId`) 대상 목록에 검색 조건을 채워(`conditions`) 연다. 대상 메뉴 조회 권한이 없으면 링크를 숨기거나 일반 글자로 보이고(04 U88), 도착 화면도 권한을 다시 판정한다(화면 표시는 인가가 아니며 서버가 최종 판정) | `detail-view.ts` `DetailLink` · `DetailSections.tsx` |

열 이름이 바뀌어 저장된 열 설정과 맞지 않으면 화면 기본값으로 돌아간다(설정 저장 키 판 올림). 검사: `.jag-local/qa-runtime/txlog-bell-flow.cjs`(프로토콜 열·코드만 표시·HTTP만 강조), `tcp-flow.cjs` 8b(연관 조회 이동).

## C260 기존 업무 UI 확장

수신 mTLS·양방향 TLS를 별도 유사 메뉴 없이 기존 화면에 결합한다. 규칙 원천은 [TLS-01~10](core-engine-design.md#수신송신-tls-및-client-신원-통합-계약-c260), 운영 표시는 [C260 인증서·TLS 운영](operational-ui-contract.md#c260-인증서tls-운영). 실제 인가·권위는 서버 포트이며 미확인 원천은 실패 사유로 표시하고 성공을 가정하지 않는다.

| 화면 | 표시·입력 | 조작 제약 | 화면 소스 |
|---|---|---|---|
| Adapter Server 설정 등록·수정·상세 | 수신 TLS 방식(HTTP/HTTPS/MTLS), listener 정책(NONE/OPTIONAL/REQUIRED, shared/dedicated), 서버 인증서, 신뢰 CA, 검증 정책(체인·유효기간·KU/EKU·폐기), 리스너·접속 주소, 설정 검증 | HTTP에 TLS 자산 지정 불가, REQUIRED 리스너에 일반 HTTPS 혼용 불가, 상위 정책을 거래로 완화 불가 | `review/TlsPolicyFields.tsx` |
| Adapter Client 설정 등록·수정 | 송신 TLS(HTTPS/MTLS), 서버 검증 CA, 송신 Client 인증서 | Endpoint scheme과 방식 일치, 기존 송신 mTLS 유지 | `review/TlsPolicyFields.tsx` |
| 거래 등록·수정·상세 | mTLS 필수 여부, OAuth와 mTLS 조합, 실효 인증 정책 표시, SRC 정책과 충돌 검증 | OPTIONAL 리스너 + mTLS 필수 거래는 인증서 미제공 시 차단, 상위 OR 규칙 | `review/TlsPolicyFields.tsx`(ApiSecurityFields) |
| Client 관리 | 인증서 기반 식별(연결 인증서, 발급기관, 일련번호, SHA-256 지문, Subject/SAN, 유효기간, 사용 여부), 접근 허용 거래, 교체·사용 중지, 변경 이력 | CN·표시명만으로 매핑 금지, 중복·모호 매핑 거절, 교체 시 Client ID·권한 유지 | `app/router/record-specs.ts` · 상세 |
| 키·인증서 관리 | TLS 용도 5종: TLS 서버(INBOUND_SERVER_KEY) · 호출자 신뢰 CA(INBOUND_CLIENT_CA) · 호출자 인증서(INBOUND_CLIENT_CERT) · 대상 신뢰 CA(OUTBOUND_SERVER_CA) · TLS Client(OUTBOUND_CLIENT_KEY), 그리고 JWT 서명, 유효기간·만료 예정, 참조 Adapter/Client, 교체·폐기 영향, 노드별 적용, 검증 결과 | 개인키·비밀번호 비노출(화면·로그·Excel·복사), SRC 개인키 등록 금지, 삭제 전 영향 확인 | `app/router/record-specs.ts` · 상세 |
| 운영·거래 조회 | TLS/mTLS 성공·실패 현황, 만료·적용 실패 알림, 미등록 인증서 차단 현황, 실패 원인·관련 거래 | handshake 실패는 거래 ID가 없을 수 있어 독립 correlation으로 조회 | `features/history-query`(인증 이력 'TLS 연결') · 대시보드 |

공통: 기존 등록·수정·조회·삭제·복사등록·검색·Excel·권한·승인·감사·이관·동기화 재사용, 비밀 값은 복사·Excel 대상에서 제외. 실제 TLS 연결·교체·장애·부하·우회 시험은 D12 독립 QA.

## C261 공통 자동 통제 업무 표시

[C261 단일 컨테이너 보호 계약](adapter-capacity-contract.md#31-단일-컨테이너-장애-전파-방지-강화-c261-cap-0112f0112op)과 기존 [운영 계약](operational-ui-contract.md#c261-자동-통제-조회-및-운영자-복구-경계)을 적용한다. 공통 read-only 컴포넌트 `features/traffic-control/components/ProtectionPanel.tsx`와 모델 `protection-observation.ts`를 기존 4개 업무군에 연결한다. 대시보드의 기존 요약/차트를 앞에 유지하고 통제 현황을 이어서 표시한다. 설정 화면에서는 접기/펼치기 및 목록 원위치 복귀, 범위·상태·대상 검색, 상세·복구 이력 및 미관측/오류/로딩을 표시한다. 운영 임계 수정·수동 통제 권한 및 승인 흐름은 기존 업무에 남긴다. `review/protection-fixture.ts`와 `review/protection-model.ts`는 오프라인 전용, 운영 UiPort 미연결은 오류 처리.

## 업무 화면 공통 규칙 (2026-12-18, U01~U28)

결정 원문·추적은 04 §16.8. 아래는 모든 메뉴에 공통 적용하는 화면 규칙이며 공통 컴포넌트가 단일 원천이다.

| 영역 | 규칙 | 단일 원천 |
|---|---|---|
| 화면 구조 | 제목 옆 모드 전환 버튼 금지. 한 화면 안의 하위 업무는 업무 탭(`role=tablist`). 목록 도구 줄: 검색 → ＋ 신규 등록·엑셀. 상세: 요약 → 섹션 → 관련 화면 링크 → **변경·적용 처리**(수정·복사등록·승인 신청·승인·동기화·삭제 조건) → 등록·수정 정보 | `RecordPage`(operations 슬롯), `ScreenPage`(onCreate/detailOperations), `App` workTabs |
| 수정 흐름 | 상세 [수정] → 양식 → 후보 저장 시 상세로 복귀, 취소 시 상세/목록 복귀. 신규 등록·복사등록 저장 후 해당 항목 처리 영역 | `DesignWorkspace` intent/onExit(검토), 제품은 같은 경로로 서버 연결 |
| 적용(동기화) | 목록 적용 없음. 상세 단건(+영향 거래 묶음), 설정 적용 관리 [적용 대기](선택/메뉴/시스템, 적용 후 [적용 결과 보기]) · [적용 이력](인스턴스별 결과·조치 가능 여부·실패 인스턴스만 재적용(현재 운영 버전의 최근 적용만)·롤백 요청·예약 취소), 인스턴스 재적재(현재 적용본). 업무 용어는 '적용', 내부 식별자 `sync`는 유지(04 U85) | development-standards SD01, `deployment-display.ts` |
| 변경 흐름 띠 | 승인 관리·설정 적용 관리 상단 한 줄: ① 변경 후보 저장 → ② 승인 → ③ 설정 적용 → ④ 적용 결과, 현재 단계 강조·건수·권한 있는 단계만 이동, 즉시 반영 메뉴 한 줄 안내. 승인 관리 [거래 신청 승인 \| 설정 변경 승인] 탭(04 U85) | `ChangeFlow`, `ScreenTabs` `counts` |
| 사람 표시 | 목록·상세의 사람 값은 '이름 (ID)', 시스템은 '시스템 자동 (SYSTEM)'. 권한 그룹은 '이름 (ID)'(04 U85) | 서버 응답 표시값(검토: `mock-port` `personLabel`) |
| 권한 연결 | 권한 그룹 상세 [메뉴·버튼 권한] 표를 조치보다 위, 계정 상세 '쓸 수 있는 메뉴·버튼'(그룹 합산·거부 우선), 두 목록 상단 '권한 설정 순서' 안내(04 U85) | `PermissionMatrix`, `detail-store` `grantSection` |
| 영향 거래 재승인 | 상세에 예정 목록, 신청 확인창에 건수·목록, 승인·동기화·신청 취소는 묶음 단위 | operational-ui-contract AP |
| 목록 | 기본 20건(10/15/20/50/100, 04 U90), 페이지 번호 10개 단위, 한 줄 행, 열 정렬(수치 오른쪽·상태/일시 가운데·문자 왼쪽), 다중 식별자 "첫 값 외 N개", 감사 4열 맨 뒤, 새로고침 버튼 없음, 체크박스는 일괄 작업 목록만(헤더 전체 선택·선택 건수) | `RecordsTable`, `table-preferences`, `column-align` |
| 상세 | `DetailView`/`DetailSections` 공통 섹션, 수신·송신·결과 강조색, 값이 없을 때 이유 표기(`—` 단독 금지, 서버 미수신 시 '미확인') | `shared/ui/pages` |
| 승인 정책 | 메뉴×환경 표(현재 환경 강조, 메뉴 지정/환경 기본 구분) + 단계 표시(변경 후보 저장 → 검증·승인 → 적용) | 검토 `policyView` |
| 디자인 | Pretendard, 디자인 토큰(theme.css 첫 `:root` + 04 U90 톤 묶음): 주색 #2f5fe3, 네이비 사이드바, 연한 파랑 패널·층별 머리 농도, 상태 칩 점, 카드 반경 14px, 포커스 링 | `src/styles/theme.css` |
| 용어 | '실효' 미사용 → 적용값/적용 상태. 내부 코드와 표시명 분리(공통 코드 표시 내용 한국어) | 용어 지침 · 공통 코드 |

## 즉시 승인·통계·서버 재검증 화면 규칙 (04 U54~U57)

| 영역 | 규칙 | 단일 원천 |
|---|---|---|
| 즉시 승인(U54) | 승인 필요 메뉴의 양식 하단은 [변경 후보 저장] + 권한별 주 버튼 하나: 시스템 관리자 [저장 후 즉시 승인], 승인 신청 권한자 [저장 후 승인 신청], 승인 생략 메뉴 [저장 후 검증]. 사용 중지·재사용·폐기 확인창도 같은 규칙('사용 중지 즉시 승인' 등). 승인 대기 상세에 [즉시 승인]. 결정 주체 표기 `즉시 승인 · 처리자` | `App.tsx` followUp · `SpecForm` · `RecordPort.save(followUp)` · 검토 `advanceCandidate`·`decisionText` |
| 거래 통계(U55) | 최상위 메뉴(보호 아님). 검색은 공통 규격(검색 조건 패널: [집계 단위 시간별·일별·월별·연별 + 기간 + 빠른 기간 목록(시간 오늘·어제·3·7일(최근 35일 안 최대 7일, 기준일 항상 오늘) / 일 7·10·14일·1개월 / 월 1·2·3·6·12개월 / 연 1·2·3·5·10년, 기준일 = 오늘 집계가 있으면 오늘·없으면 어제(`StatOptions.latestDay`))] · [나눠 볼 기준 7종] · [+ 조건 추가 6종] · 조회/초기화 · 적용 조건 줄, 엑셀·페이지당 건수는 결과 머리), 단위·조건 변경은 [조회]에서 적용, 합계 카드 5종(총 거래·성공·실패·차단·제한·응답시간), 추이(`TrendChart`: 거래 건수·실패 건수 두 작은 차트가 같은 칸 공유·각자 눈금(이중 축 없음), 완료 칸 평균 점선, 진행 중 칸 빗금, 최대 칸 직접 표시, 칸별 값 카드·키보드 초점), 시간대별 분포(`HourProfile`: 시간별·일별 조회에서 0~23시 하루 평균 막대 + 가장 바쁜 시간(평균 TPS)·한가한 시간 요약, `UsageResult.hours`는 35일 안의 기간에만 서버가 준다, 하루만 본 시간별 조회는 요약 문장만 추이 패널에), 응답 코드 분포(추이 아래 전체 폭: 2xx·4xx·5xx 합계 + 비중 막대 + 코드별 칩), 기준별 표(전체 폭, 거래·SRC·TGT·인스턴스 행 → 같은 조건 거래 로그), 서버 재집계 엑셀. `UiPort.statistics.enabled()`가 false면 메뉴 숨김 | `features/statistics` · `catalog.ts` 'statistics' |
| 서버 재검증 UI(U56) | 범위·형식 오류는 입력 즉시 표시하고 실행 버튼을 비활성화(사유 툴팁). 화면 검증 함수는 서버 규칙과 같은 정의를 쓰되 서버가 최종 판단. 거래 로그 기간 24시간, 날짜 선택기 상·하한 | `history-query.ts` `HISTORY_MAX_SPAN_MS`·`shiftKst` · `statistics.ts` `usageProblem` |
| 화면 간 조건 전달 | 통계 행 → 거래 로그는 `ScreenPage.initialConditions`(검색 항목 표시 이름) 로만 전달하고 기간은 거래 로그 기본(최대 24시간)을 유지 | `App.openLogs` |
| 검색 항목–목록 열 일치(U61) | 검색 조건(기본·+ 조건 추가)의 모든 항목은 그 목록의 열(기본 표시 또는 [컬럼 설정]으로 켜는 숨김 열)과 **같은 이름**으로 짝을 이룬다. 묶음 열('SRC Endpoint', 'TGT / 송신 경로')은 구성 이름으로, '메뉴 ID/이름'은 두 열을 함께 찾는다. 예외는 상세의 참조 관계(Client·Scope·정책)를 찾는 '참조 관계' 하나. 거래 로그 기본 조건은 거래 이름·처리 결과이며 모든 이력 화면도 같은 공통 검색 칸을 쓴다(첫 칸에서 검색 항목 전체를 고를 수 있음). 프로토콜·SRC Endpoint는 기본 표시, 거래 코드·인스턴스 ID·응답시간·거래 구분은 숨김 열로 켤 수 있다. 거래 ID 열은 34자까지 잘림 없이(더 긴 값은 말줄임 + 마우스 올리면 전체), 거래 이름 열은 최소 180px을 지키고 좁으면 거래 ID를 고정한 채 가로 이동. 검사: `.jag-local/qa-runtime/search-column-scan.cjs` | `catalog.ts` filters · `history-search-fields.ts` · `transaction-display.ts` · `deployment-search.ts` |
| 선택 값(U61) | 선택 상자의 값은 공통 코드 그룹 또는 등록 목록에서만 온다. 검색 항목·양식 명세는 `codeGroup`, 개별 화면은 `<CodeOptions group=…>`. 상대가 정하는 값(응답 코드)은 입력 칸 + 제안. 그룹이 비면 비활성 + 이유. 공통 코드를 바꿔 적용하면 모든 선택 상자의 이름이 함께 바뀐다. 검사: `docs/tools/verify-select-codes.cjs` | [개발 표준 §2.3](development-standards.md#23-선택-값-계약--하드코딩-금지-04-u61) · `shared/codes/code-book.ts`·`CodeOptions.tsx` |
| 내 기본 검색 항목(U61) | 사용자·화면별로 자주 쓰는 검색 항목을 기본으로 둔다. 검색 칸 구성이 화면 기본과 다르면 [이 항목을 기본으로], 저장해 두었으면 [처음 구성으로]가 보인다. **항목 이름만** 최대 5개 저장하고 입력한 값은 저장하지 않는다(거래 ID·호출자 등 업무 값이 개인 설정에 남지 않게). 저장 위치는 컬럼 설정과 같은 `admin_ui_preference`. 저장된 항목이 화면에서 없어졌으면 조용히 건너뛴다 | `shared/ui/tables/table-preferences.ts` `searchDefaults`·`SearchConditions.defaults` |
| 알림 종(U61) | 상단 바 [도움말] 왼쪽. 서버가 세션·권한 그룹으로 계산한 '처리할 일'(`UiPort.work.list()`): 승인 대기(`api-requests:approve`, 본인 신청 제외·시스템 관리자 자격 예외), 내 신청 반려됨, 설정 적용 일부 실패·결과 미확인(`*:sync` 권한). 배지 = 전체 건수(99+), 종류별 최대 20건, 60초 주기(탭이 가려지면 건너뜀)·화면 이동·저장 후·열 때 다시 읽음. 항목의 [검토하기]·[사유 확인]·[결과 확인]은 해당 메뉴로 이동해 상세를 바로 연다(`route(…, openId)` → `ScreenPage.openId`, 없으면 '이미 처리되었을 수 있음' 안내). 목록은 조회 전용이며 처리는 각 화면의 기존 조치·서버 2차 검증을 그대로 거친다. 포트 미연결이면 종 비활성 + 사유, 조회 실패는 목록 안에 오류 표시 | `app/shell/WorkBell.tsx` · `shared/api/work-port.ts` |
| 관리 통신(U57) | 인스턴스 상세 '관리 통신·동기화' 섹션: 통신 방식(DB 중개)·마지막 상태 보고·변경 신호·마지막 대조·최근 적용 결과·운영 명령 | 인스턴스 상세 읽기 모델 |

## 거래 실행 화면 (U69·U89)

**거래 정의 하나(U76·U89):** 모든 거래는 [거래 등록 관리] **한 목록·한 [＋ 신규 등록]·한 등록 흐름**에서 관리한다(탭·유형 선택 없음). 거래는 SRC → (처리 단계) → TGT 정의 하나다. 등록 화면에서 SRC를 고르면 입력이 이어진다: 요청·메시지를 받는 SRC(HTTP·TCP Server·Kafka·RabbitMQ)는 같은 화면에서 SRC Endpoint·TGT·정책을, 파일·DB를 읽어 오는 SRC와 TCP Polling(TCP Client) SRC는 SRC 선택의 두 번째 묶음에서 고르면 같은 메뉴의 처리 단계 입력(`jobs` 명세)으로 이어진다(`ApiRouteReview` `processOptions` → `catalog.openCreateWith({src, id, name})` → `App.route` `createRequest` → `SpecForm` 기본값). 처리 단계 유형(`JOB_TYPE`)은 SRC·TGT로 계산되는 읽기 전용 값(`FieldSpec.derive`·`applyDerived`, 서버·대역 저장 때 재계산)이다. 목록 '처리 방식'(`TRADE_KIND`) = 동기 요청·응답 / 비동기 / 메시지 수신 / 처리 단계, 프로토콜 열은 'SRC 연결 방식 → TGT 연결 방식'으로 모든 거래가 같다(검토 대역 `review/batch-trade-rows.ts`). 거래 코드는 `TRX-시스템-번호` 하나이며 중복·다음 번호는 모든 거래 코드를 함께 본다(`id-standards.ts` `jobs` = `apis`). 행을 누르면 그 거래의 상세가 열리고 닫기·저장·취소 후 [거래 등록 관리] 목록으로 돌아온다(`tabParent`). 처리 단계 거래 코드로 [거래 등록 관리] 링크가 오면 그 거래 상세를 연다. 실행은 등록·적용된 거래에만 일어나고(대상 = 등록 거래 목록, 비면 '먼저 등록' 안내 — `SpecFields` 빈 등록 목록 안내), **모든 실행은 [거래 로그 조회]에 실행 계기·실행 주체와 함께 남는다**(건너뜀 제외).

메뉴 그룹 **[거래 실행 관리]**(거래 연계 관리 아래, [거래 관리] 다음)는 **스케줄 관리 → 실행 현황 조회 → 영업일 캘린더 관리** 순서(`menuOrder`)의 세 화면이고, 처리 단계 거래 입력·상세(`jobs`)는 메뉴에 따로 두지 않고 [거래 등록 관리]의 위치·권한을 쓴다(`navOwner`·`permissionOwner`). 등록·조치는 공통 레코드 명세(`record-specs.ts`)와 공통 상세(`DetailSections`)를 그대로 쓰고 화면 전용 CRUD를 만들지 않는다.

| 화면 | 역할 | 주요 조치(권한 키) | 소스 |
|---|---|---|---|
| [거래 등록 관리] 처리 단계 거래 `jobs`(메뉴 없음) | SRC(파일·DB 읽기·TCP Polling, `processSources`)와 SRC에 맞는 TGT(`processTargets`)를 고르면 처리 단계 유형(`JOB_TYPE`, `processType`)이 정해지고 그 유형의 입력만 보인다. 실행 계기는 거래 정의에 두지 않는다(목록 '실행 계기'는 실행 허용 설정·스케줄에서 계산한 대표 값). SQL 단계는 켠 단계만 입력하고, 저장 전에 문장 검사(`shared/config/job-sql.ts` `sqlIssue`: 한 문장·DML/SELECT만·문자열 치환 거절·예약 바인드) | 사전 점검, 수동 실행(재인증), 연결 진단, 실행 현황 이동 — 권한 키는 `jobs:*`이며 권한 표에서는 [거래 등록 관리] 행의 조치 칸으로 부여 | `record-specs.ts` `jobs`, `review/execution-store.ts` |
| [스케줄 관리] `schedules` | 대상 = 등록된 모든 거래(한 거래 복수 스케줄, 대상 구분 코드 없음), Cron, 캘린더 정책(모든 날·영업일만·이전/다음 영업일·첫/마지막 영업일·월말). 요청을 받는 거래는 요청 Header·파라미터·Body(대상 SRC 종류 `targetSource`로 칸 결정, 변수 `{bizDate}`·`{runAt}`·`{runId}`·`{scheduleId}`, 비밀은 `{secret:SEC-…}` 참조만 — `secretLiteral`). 외부 기관 전용 수신 거래는 `internalRunBlock` 사유로 저장 거절. 다음 실행 10회 미리보기 | 다음 실행 미리보기·요청 미리보기(`view`), 시험 실행(`execute`, 재인증), 지금 실행(`execute`), 일시 정지·재개(`status`) | `schedules`, `review/execution-store.ts` `requestPlan` |
| [영업일 캘린더 관리] `calendars` | 연도별 초안 생성 → 비교 → 확정(재인증). 확정 연도만 스케줄이 쓴다. 공휴일 원천은 공통 코드 `HOLIDAY_SOURCE`. 상세는 월 달력(`MonthGrid`: 휴일·주말·추가 영업일·직접 지정 표시) | 초안 생성·날짜 지정(`edit`), 연도 확정(`approve`), 비교(`view`) | `calendars`, `DetailSections` `months` |
| [실행 현황 조회] `executions` | 실행 건 목록(열 '실행 계기', 기본 숨김: 거래 코드·실행 인스턴스). 상세는 단계 흐름(`flow`) → 실행 정보(거래 ID·실행 계기·실행 주체·스케줄 ID·원 실행 ID) → 원인 분석·조치 → 레코드별·파일별 결과 → 재처리 이력 | 중지·취소·재처리(`execute`, 범위 `RETRY_SCOPE`, 재인증), 결과 불명 확정(`operate`) | `executions`, `review/execution-detail.ts` |

- **재처리 문구:** 'SRC 갱신만'은 "TGT는 다시 보내지 않습니다"를 확인 창에 보인다. 결과 불명 건은 재처리 대신 대사(결과 확인) 범위만 고를 수 있다.
- **SRC 선택이 입력을 정한다:** 파일·JDBC Adapter(`ADS`·`ADL`·`ADJ`, FTP 없음 U72)의 통신 설정은 요청·메시지 거래의 SRC·TGT가 될 수 없고, SRC 선택의 '파일·DB를 읽어 오거나 Polling으로 받아 오는 SRC' 묶음에만 나온다(처리 단계 거래 등록 권한과 `JOB` 모듈이 있을 때). 이 묶음과 TGT 후보는 켜진 기능 모듈로 거른 공통 코드 `JOB_TYPE`으로 만들 수 있는 조합만 보인다(예: `TCP`·`JOB`만 켜면 TCP Polling SRC만, U71). 실시간·배치를 먼저 고르는 단계는 없다(U89).
- **목록:** 모든 목록은 목록 패널 맨 위 검색 줄 하나에 검색 조건·[초기화]·[조회]를 둔다. 기간 필수 이력 화면(거래 로그 조회·인증 이력·관리자 작업 이력)도 `HistorySearch`를 `RecordsTable`의 `searchControls`로 넣어 같은 구조로 보이며 별도 검색 패널을 만들지 않는다(U90). 공통 목록 기본 20건(공통 코드 `LIST_PAGE_DEFAULT`, U78·U90), 마지막 열은 수정자→수정일시→등록자→등록일시(`managedAuditScreens`). 엑셀은 처리 단계 거래·스케줄·캘린더·실행 현황 모두 내려받기만(`excel-policy.ts` `downloadOnly`) — SQL·소유권·선점 설정은 화면 검사와 승인을 거쳐야 하기 때문이다.
- **연관 이동:** 처리 단계 거래 상세 → 실행 현황(그 거래로 거른 목록, `initialConditions`)·SRC/TGT Adapter, 실행 상세 → 거래 상세·원 실행·거래 로그, 스케줄 상세 → 대상 거래·영업일 캘린더·실행 현황(스케줄 상세는 요청 값 절을 함께 보인다). 이동한 목록은 공통 검색 칸에 조건이 채워진 채로 열린다(`ScreenPage.listConditions`).

- **반복 실행(15분 간격 등):** 회차마다 실행 건이 하나씩 생긴다(회차별 재처리·거래 추적 단위). 실행 현황 목록은 최신 시작일시가 먼저다. 처리 단계 거래·스케줄 상세는 상단에 '최근 실행'(실행 중 건 우선, 인스턴스 표시)·'오늘 실행 N회 · 성공 · 실행 중 · 확인 필요'와 최근 실행 표(최근 10회, 스케줄 상세는 그 스케줄 회차만)를 보이고, 표의 실행 ID를 누르면 실행 건 상세(단계·레코드별·파일별 결과)가 열린다(공통 상세 표 `table.open`). 실행 상세에서 스케줄로 돌아가는 링크가 있다.
- **처리 흐름 순서:** 처리 단계 거래 상세의 처리 흐름은 실제 실행 순서다 — 파일·TCP Polling이 SRC면 수집(요청) → 완료 확인 → SQL 단계 → 원본 처리 → 종료 처리 SQL, DB가 SRC면 SQL 단계 → 파일 생성 → 파일 전송 → CHK 생성 → 종료 처리 SQL. 정책 항목(같은 파일 재처리 등)은 단계로 그리지 않는다.
- **실행 상태 배지:** 실행 중·대기·부분 성공·재처리 대기·중지 요청은 주의 색, 건너뜀·중지·취소는 중립 색, 실패·결과 불명은 위험 색(`display-labels.ts` `stateTone` 하나에서 정함). 목록 열 '실패·미확인 건수' = 실패 + 결과 불명.
- **업무일자와 시작일시:** 업무일자 = 실행이 처리하는 데이터의 기준 날짜(스케줄 시간대·거래 설정 기준, 예: 12-13 00:10 시작한 전일 주문 적재 = 12-12), 시작일시 = 실제 시작 시각. 열 도움말(`column-help.ts`)에 같은 설명을 둔다.
- **다중 인스턴스 실행 권위(U74):** 실행 상세는 실행 인스턴스·소유 세대(장애 인계 횟수)·마지막 Heartbeat와 '실행 소유권·인계 이력'(생성·Heartbeat 실패·자기 정지·임대 만료·인계·세대 불일치 거절)을 보인다. 이미 실행 중이라 막힌 요청은 상태 '건너뜀' 실행 건(막은 실행 ID)으로 남는다 — 이것이 중복 실행 방지 내역이다. 수동 실행·지금 실행·재처리는 같은 판정을 받고, 막히면 `409 JOB_ALREADY_RUNNING` 안내(실행 중인 실행 ID·인스턴스)가 보인다. 화면에 이 검사를 건너뛰는 옵션은 없다. '이전 실행 미완료 시'는 거래 설정 하나만 쓰고 스케줄에 따로 두지 않는다([핵심 엔진 §8.2.1](core-engine-design.md#821-다중-인스턴스-실행-권위--같은-업무는-한-곳에서만-04-u74)).

**메뉴 간 설정·사용 흐름(설계 시뮬레이션):** 한 기능을 쓰려면 아래 메뉴를 순서대로 거친다. 각 메뉴는 앞 메뉴에서 등록한 대상을 서버 목록으로만 고른다(선택 값 하드코딩 없음, 04 U61).

| 기능 | 흐름 |
|---|---|
| DB → DB | [키·인증서 관리] DB 접속 계정(`SEC`) → [Adapter 관리] JDBC Adapter(`ADJ`)의 데이터 조회·데이터 반영 통신 설정 → [거래 등록 관리 > ＋ 신규 등록] SRC로 JDBC 데이터 조회 설정 선택(처리 단계 DB → DB) → [스케줄 관리] → [영업일 캘린더 관리] 확정 → [실행 현황 조회] → [알림 설정 관리] 'TGT 성공 후 SRC 갱신 실패' → [로그 설정 관리] 거래 진단 DEBUG |
| 파일 수신 → DB | [키·인증서 관리] SSH 키 → SFTP Adapter 수신 설정(`ADS`, 호스트 키) → JDBC Adapter 송신 설정(`ADJ`) → [거래 등록 관리 > ＋ 신규 등록] SRC로 SFTP 수신 설정 선택(처리 단계 파일 → DB, 수집 완료 확인 필수) → 스케줄 → 실행 현황(파일별 결과) |
| TCP Polling | TCP Adapter(`ADT`) Client 설정 → [거래 등록 관리 > ＋ 신규 등록] SRC로 그 TCP Client 설정 선택(TCP Polling) → 스케줄 → 실행 현황, 실패 알림 'TCP Polling 실패' |
| 요청을 받는 거래 예약 실행 | [거래 등록 관리] 거래(HTTP·TCP·Kafka·RabbitMQ SRC) → [스케줄 관리] 대상 거래 + 요청 값(Header·파라미터·Body, 변수·비밀 참조) → [요청 미리보기]·[시험 실행] → 승인·적용 → [거래 로그 조회](실행 계기 '스케줄', 실행 주체 `SCHEDULER · 스케줄 ID`) |
| 외부 On-Demand | [Client 관리] Client → [거래 등록 관리] 처리 단계 거래의 On-Demand 허용 Client → 외부 `POST /jag/run/v1/jobs/{jobId}/runs` → 실행 현황(실행 계기 On-Demand) |

검사: `.jag-local/qa-runtime/batch-flow.cjs`(위 흐름의 메뉴 배치·연관 이동·유형별 입력·SQL 거절·재처리 문구·영업일 계산·권한 행위·기능 모듈 숨김), `execution-model.cjs`(실행 엔진 모델).

## 기능 모듈별 메뉴·선택지 (U71)

설치에서 켠 기능 모듈만 보인다. 기준 표는 `shared/config/feature-modules.ts` 하나이며 서버 `FeatureModule`과 같은 값을 쓴다([핵심 엔진 §1.2](core-engine-design.md#12-기능-모듈과-단계별-조립--쓰지-않는-기능은-없는-것처럼-04-u71)).

- **메뉴:** `App.featureOn`이 `menuEnabled(route, effectiveModules(session.modules))`로 메뉴·라우트·권한 화면 표시 범위를 거른다. `JOB`이 꺼지면 거래 실행 관리 세 화면과 [거래 등록 관리]의 처리 단계 거래 행·SRC 선택의 파일·DB·Polling 묶음이 없다.
- **선택지:** App이 공통 코드를 `codesForModules`로 걸러 `CodeBookContext`에 넣는다. 그래서 모든 `CodeOptions`·명세 `codeGroup`·검색 칸이 같은 결과를 본다. 프로토콜(`ADAPTER_PROTOCOL`·`PROTOCOL`)은 모듈 소유 프로토콜로, 그 밖(`JOB_TYPE`·`ALERT_EVENT`·`KEY_USAGE`·`LOG_TARGET_KIND`·`FILE_FORMAT`·`EDI_STANDARD`)은 모듈의 코드 표로 거른다. 여러 모듈에 걸친 값(DB → 파일 = JDBC·FILE)은 모두 켜져 있어야 남는다.
- **선행 모듈:** `FILE`·`JDBC`는 `JOB`이, `EDI`는 `FILE`이 있어야 켜진다. `effectiveModules`가 선행 규칙을 고정점까지 반복 적용하므로 `EDI`만 남는 조합은 없다. 세션에 모듈 목록이 없으면 서버 기본값과 같이 `GATEWAY`만 켠다(미확인 기능을 열지 않음, 04 U87).
- **금지:** 화면 코드에서 모듈 이름으로 분기, 숨김을 인가로 쓰기. 거절은 서버(`MODULE_DISABLED`)가 한다.
- **검토 HTML:** 주소에 `?modules=GATEWAY`(게이트웨이 단독), `?modules=GATEWAY,TCP,JOB`처럼 주면 그 설치를 흉내 낸다. 값이 없으면 검토 대역이 전체 모듈을 세션에 넣는다(제품 기본값 `GATEWAY`와 별개).

## 통합 Adapter 관리 화면 (04 U79)

[SRC Adapter 관리]·[TGT Adapter 관리]를 '거래 연계 관리' 바로 아래 업무 화면 **[Adapter 관리]**(메뉴 ID `adapters`, 탭 없음) 하나로 합쳤다. 화면 원천과 공통화 경계는 다음과 같다.

| 영역 | 계약 | 원천 |
|---|---|---|
| 목록·검색 | 열 = Adapter ID · Adapter 이름 · 통신 설정(기능별 개수) · 운영 상태 + 공통 열. 검색 = 같은 열(프로토콜 `ADAPTER_PROTOCOL`·지원 기능 `CHANNEL_FUNCTION`(목록 값 'Server 2 · Client 1'을 `countList` 투영으로 비교)·사용 여부·운영 상태 `ADAPTER_HEALTH`) | `catalog.ts` `adapters`, `search-conditions.ts` |
| 등록·수정 | 프로토콜 → ID·이름·설명 → 통신 설정 카드(설정명·사용·연결 주소·대상 서버·세부 설정·[접속 테스트]·설정 삭제). 프로토콜을 바꾸면 설정을 비운다. 거래가 쓰는 설정은 끄기·삭제 비활성(사유 표시). 저장 확인 창에 설정 수와 '바뀐 설정만 다시 만들고 다른 설정은 재시작하지 않음'을 보인다 | 검토 `AdapterChannelEditor.tsx`·`design-model.ts` `validateChannels`·`bindConflictWith` (제품 서버가 같은 규칙으로 재검증) |
| 접속 테스트 | Server 외 설정에서 저장 전 입력값으로 대상 서버마다 주소 확인 → 연결 → 보안·인증 → 응답 지연. 입력 오류면 접속하지 않음. 결과 미저장·실행 사실만 감사. 권한 `adapters:edit`(상세 운영 표에서는 `adapters:operate`도 허용) | `connection-test.ts`(검토 대역), 권한 `adapters:connection-test` |
| 상세 | 기본 정보(이전 형식 ID) · 운영 상태(설정별, 상태 7종·사용 거래 건수) · 대상 서버 상태 · 설정별 세부 · 보호·운영. 사용 거래는 목록을 복제하지 않고 설정별 건수 링크로 [거래 등록 관리]를 `SRC`/`TGT` = 통신 설정 ID 조건으로 연다(04 U81). 연관 조회 '수신 거래 로그'·'송신 거래 로그'는 거래 로그 조건 'SRC 통신 설정'·'TGT 통신 설정'에 Adapter ID를 앞부분 일치로 넘긴다 | `protocol-detail.ts` `adapterView` |
| 통신 설정 운영 | 대상 인스턴스(하나·전체 순차)·사유(2자 이상) → 설정별 [접속 테스트]·운영 명령. 명령은 프로토콜별 실제 연결 자원 표(`channelOperation`): [재구동] = TCP Server·Kafka/RabbitMQ Consumer, [재접속] = HTTP/TCP Client·Producer·SFTP·JDBC, HTTP Server·로컬 디렉터리 = '운영 명령 없음'(사유는 마우스를 올리면 보임, 04 U81). 확인 창에 drain·다른 설정 무재시작·전체 순차 시 정상 인스턴스 확인·진행 중 명령/반영 충돌 거절 안내, 운영 기록 표. 승인 없는 운영 명령(`CHANNEL_COMMAND`), 권한 `adapters:operate` | `DesignWorkspace.tsx` `channelOps`, `permissions.ts` |
| 거래 등록 | SRC: Adapter → 통신 설정(수신 계열만), TGT: Adapter → 통신 설정(송신 계열만). 같은 Adapter의 다른 설정을 SRC·TGT로 고를 수 있고 같은 설정은 거절(04 U81). Adapter를 고르기 전 설정 칸 비활성, 자동 선택 없음. 처리 단계 거래 SRC·TGT 선택지는 'adapter-channels' 목록을 방향·프로토콜로 거른 'Adapter ID · 설정명'(TCP Polling SRC = TCP Client 예외) | `ApiRouteReview.tsx`, `record-specs.ts` `channels()` |
| 대시보드·로그·통계 | 대시보드 상태 표 역할 기준/Adapter 기준 전환(`statusByAdapter`: 일부만 장애 = '주의'), 차트 대상 = 송신 통신 설정. 거래 로그 열·검색 'SRC 통신 설정'·'TGT 통신 설정'(앞부분 일치). 통계 기준 SRC·TGT 통신 설정·Adapter(역할 무관), 선택지는 'Adapter ID · 설정명'을 보이고 서버에는 통신 설정 ID(ADH-0001-IN01)를 보낸다. 목록·대시보드 상태 표의 통신 설정 칸은 ID만 보이고 설정명은 마우스를 올리면 보인다(04 U80) | `DashboardPage.tsx`·`dashboard-contract.ts`, `history-search-fields.ts`·`transaction-display.ts`, `StatisticsPage.tsx`·`statistics.ts` |
| 편집 화면 묶음(04 U80) | 통신 설정 카드는 **수신 계열 묶음(위)**·**송신 계열 묶음(아래)**으로 모으고 묶음마다 개수·[＋ 추가]·빈 상태 안내를 둔다. 카드에 통신 설정 ID 배지. HTTP는 Server '요청 한도·접근 통제', Client '제한 시간·연결 풀과 분배·상태 확인·송신 인증' 세부 설정과 연결 보안(인증서·CA는 용도별 자산 선택) | `AdapterChannelEditor.tsx`·`HttpFields.tsx`·`http-model.ts`·`TlsPolicyFields.tsx` |
| 메뉴 영향 | 권한 표·메뉴 관리(2단계 업무 화면)·이관 대상 코드 `ADAPTER`·동기화 경로·엑셀 정책·감사 열·도움말·자동 통제 패널의 `adapters-tgt` 참조를 모두 제거했다. 호출량·서비스 통제·알림의 대상은 송신 통신 설정 참조, Callback은 HTTP Client 설정 | `permissions.ts`·`menu-store.ts`·`sync-routes.ts`·`excel-policy.ts`·`audit-columns.ts`·`record-specs.ts` |

## 화면–서버 연결 계약 보완 (04 U87, 의견서 §06)

검토 대역은 지금의 `UiPort`로 동작하지만 실제 서버에 붙일 때 아래 계약을 같은 포트에 더한다. 화면 코드는 포트만 부르고, 서버는 같은 규칙으로 다시 검증한다(04 U56).

| 영역 | 계약 | 개발 인수 시험 |
|---|---|---|
| 목록·참조 검색 | `list(screen, query)`의 `query` = 확정 검색 조건(검색 칸 [조회]로 적용한 값만), 정렬(열 이름 + 방향, 마지막에 행 ID로 안정 정렬), 페이지 크기(공통 코드 `PAGE_SIZE`), 커서(이력·대량) 또는 페이지 번호(설정 목록). 엑셀 내려받기는 같은 `query`를 서버로 넘겨 서버가 다시 조회한다(화면에 보이는 행으로 만들지 않음). 참조 선택(`ReferencePicker`)도 같은 `query` 형식으로 서버 검색 | 101번째 이후 행 검색, 같은 조건 엑셀 건수 일치, 정렬 동률 행의 페이지 경계 중복·누락 0 |
| 저장·조치 | 일반 저장의 `revision`에 더해 `act(screen, action, ids, input)`에도 `requestId`(화면이 만든 UUID, 재시도 때 같은 값)와 `expectedRevision`(대상별)을 싣는다. 서버는 같은 `requestId`를 한 번만 실행하고 결과를 돌려주며, revision이 다르면 `409 STALE_REVISION` | 응답 유실 후 재시도 → 결과 조회로 1회 실행 확인, 동시 조치 2건 중 1건 409 |
| 인증 | `signIn` 결과는 `{state: 'DONE', session} \| {state: 'PASSWORD_CHANGE_REQUIRED'} \| {state: 'MFA_ENROLL_REQUIRED'} \| {state: 'MFA_REQUIRED'}`. `DONE` 전에는 업무 포트 호출을 서버가 거절(`401 AUTH_INCOMPLETE`)하고, 완료 시 세션 ID를 새로 발급한다(세션 고정 방지) | 각 상태에서 업무 API 직접 호출 거절, 완료 후 이전 세션 ID 무효 |
| 거래 상세 | 거래 로그 상세는 내부 `tx_id`(UUID)로 찾는다. 화면의 거래 ID(표시 ID)는 비유일 검색값이다. 상세는 처리 당시 기록한 Endpoint·통신 설정·Client·설정 버전을 그대로 보이고, 현재 거래 설정으로 조합하지 않는다 | 같은 표시 ID 두 건 구분, 설정 변경 전후 거래의 당시 값 유지 |
| 기능 모듈 | 세션의 `modules`가 없으면 `GATEWAY`만(서버 기본과 같음), 선행 규칙(`FILE`·`JDBC` ← `JOB`, `EDI` ← `FILE`) 적용 | 설치 조합별 메뉴·선택지·입력·직접 API 거절(`MODULE_DISABLED`) |
| HTTP 수신 Connector | Adapter 편집의 HTTP Server '수신 Connector' 선택지는 서버가 인스턴스 보고값으로 준 업무 Connector 목록(`host:port`·전송 방식·인증서 요청 정책)이다. 화면은 포트를 입력받지 않는다(04 U87 BE-05) | 목록 밖 포트·관리 Connector 포트·TLS 정책 불일치·같은 Connector의 다른 인증서를 저장·엑셀·이관·적용에서 모두 거절 |

**편집 화면 이관:** 지금 Adapter·거래 등록 편집기와 설정 적용 관리 화면은 `admin-ui/review/`(검토 대역)에 있다. 해당 개발 묶음(Adapter·거래 편집 I2, 승인·적용 I3 등)에서 업무 컴포넌트를 `src/features/<기능>`으로 옮기고 `review/`에는 fixture·Mock 저장소·검토 진입점만 남긴다([개발 시작 안내 §2](../guide/00-development-start.md#2-이미-준비된-것)). 두 진입점(운영 번들·검토 HTML)은 같은 업무 컴포넌트를 쓰고, 운영 번들에 Mock·검토 계정·fixture가 0건인지 빌드 후 검사한다. 설계 단계에서 옮기지 않는 이유: 옮길 때 서버 포트 계약(위 표)을 함께 연결해야 같은 일을 두 번 하지 않는다.

**복귀 경로(의견서 UI-14):** 화면 안의 링크(상세 열기·조건 조회)로 다른 메뉴에 가면 제목 아래에 '← 출발 화면으로 복귀'가 보인다. 출발 탭·넘겨받은 조건·스크롤 위치를 되살린다. 메뉴로 이동하거나 로그인 세션이 바뀌면 지운다(`App.returnTo`). 대시보드의 장애 설정 팝업은 그 Adapter 상세로 바로 간다.

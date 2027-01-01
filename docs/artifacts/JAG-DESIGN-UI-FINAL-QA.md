# JAG 설계·UI 통합 검수 결과서

- 기준일: 2027-01-01 · 단계 A(설계·UI 완성) · 설계 문서 v7.2-r159 + 04 U54~U102 (이번 회차 변경은 '마감 회차(r159)', 앞 회차는 '마감 회차(r158)', 같은 날 앞 회차는 '마감 회차(r157)'·'마감 회차(r156)'·§0·§0.0~§0.5, 직전 회차는 §0.6)
- 범위: 설계 문서 검토·현행화(01~04, REQUIREMENTS, AGENTS, docs), 제품 React UI(`admin-ui/src`), 로컬 실행 HTML(`admin-ui/index.html`), 역할·권한별 업무 시뮬레이션, QA 원장 재고정
- 제외(지시대로 착수하지 않음): Java·Backend·DB·Gateway 엔진, 실제 인증·외부 송신, ZIP 생성, Git 작업
- 판정 원칙:
  - 브라우저 조작 결과는 모두 **Mock 통과**다. 실제 서버 저장·인가·승인 digest·동기화 ACK의 합격이 아니다.
  - 기술 PoC(P01~P07)는 모두 **실행 전**이다.
  - 원장 진행률은 이번 작업으로 올리지 않았다. PASS로 바꾼 항목은 0이다.
- 사용자 결정 원천: 04 §16.8 U01~U102. 이 문서는 결정을 복제하지 않고 ID로만 가리킨다.

## 마감 회차(r159) — 폐쇄망 캘린더(U101)·메뉴 사용 대상과 승인 단순화(U102)

사용자 지시는 아래와 같다. 결정은 04 U101·U102에 남겼다.

1. 「날짜 지정 버튼이 필요해?」, 「공휴일 자료 대조도? 어디 자료와 대조할 건데?」, 「인터넷이 안 되는 환경 … 엑셀 업로드 다운로드」, 「확정됨 글자 … 지워」, 「높이 좀 맞추고 달력도 그룹핑」 → U101. 외부 공휴일 연동·[공휴일 자료 대조]·[날짜 지정] 버튼·'확정됨'을 없애고, 연도 달력 엑셀 내려받기·올리기를 두었다. 달은 카드로 묶고 칸 높이를 고정했다.
2. 「그냥 캘린더 관리로 하자 … 영업일이라는 표현은 쓰지 말자」 → 메뉴명 '캘린더 관리', 시스템 표기 '영업일' → '근무일'(코드 값은 그대로).
3. 「달력 초안 확정 이런 기능은 없애 … 관리자만 관리할 수 있는 메뉴야 … 메뉴 위치」 → U102 ⑥. 초안·확정 단계를 없앴고, 메뉴를 시스템 관리 › 공통 설정 관리로 옮겼다(운영 관리는 지금 도는 것을 통제하는 곳이고, 캘린더는 관리자가 미리 정해 두는 기준 자료다).
4. 「메뉴 자체를 일반 사용자는 접근도 못 하게 … 관리자인데 본인이 뭘 승인을 해」, 「일반 개발자는 거래 등록 신청 시 필히 승인 … 관리자가 등록 시는 자동 승인 등 버튼으로 대체」, 「시스템적인 걸 관리자가 할 때는 그냥 되는 거야」, 「권한에 따라 설정할 수 있게」 → U102 ①~⑤.

상태 표기는 r157과 같다(UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 · 실서버 검증 완료). 이번 회차 실서버 검증은 0건이다.

### 반영 항목

| 항목 | 내용 | 위치 | 상태 |
|---|---|---|---|
| 메뉴 사용 대상 | 업무 메뉴 10개(대시보드·거래 로그 조회·거래 통계·거래 등록 관리·거래 신청 내역·실행 현황 조회·값 추출·검증·설정·응답 코드 관리)와 관리 메뉴 24개. [메뉴 관리] 목록 '사용 대상' 열, 공통 코드 `MENU_AUDIENCE` | `catalog.ts`(`userMenus`·`menuAudience`), `menu-contract.ts`, `code-book.ts` | UI 구현 완료 · Mock 검증 완료 |
| 승인 대상 | 거래 등록 관리(처리 단계 거래 포함)·값 설정 4개 메뉴만. `approve` 권한이 없으면 항상 승인 신청, 있으면 [저장 후 즉시 승인](본인 변경 승인 금지·시스템 관리자 자격 조건 폐기) | `catalog.ts`(`approvalTarget`), `permissions.ts`, `App.tsx`·`SpecForm`, 검토 `DesignWorkspace`·`record-store`·`approval-store`·`work-store` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 |
| 관리 메뉴 즉시 반영 | [저장] 하나 → 모든 인스턴스에 바로 반영(적용 이력 1건·인스턴스별 결과, 결정 주체 '시스템 승인(관리 메뉴)'). 저장 확인창에 반영 범위·수신 중단(TCP 수신 포트 변경 시)·실패 시 처리. 사용 중지·삭제 확인창 문구도 바로 반영으로. 서버군 가상 응답 허용·차단도 확인 한 번(허용 직전 재판정 유지) | 검토 `DesignWorkspace`(`applySystem`·`confirmSave`·`whenText`·가상 응답 섹션) | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 |
| 승인 정책 관리 폐기 | 메뉴·화면·도움말·공통 코드 `APPROVAL_MODE` 삭제. 메뉴 35 → 34 | `catalog.ts`, `permissions.ts`, 화면 도움말, `code-book.ts` | UI 구현 완료 · Mock 검증 완료 |
| 기본 권한 그룹 | ADMIN 전체 · OPS 전체(인스턴스·권한 그룹 조회만) · DEV 업무 메뉴만 | 검토 `permission-store.ts` | UI 구현 완료 · Mock 검증 완료 |
| 캘린더 | 초안·확정 없음, [연도 생성]·[엑셀 내려받기]·[엑셀 올리기], 날짜 눌러 고침, 목록 '등록 연도', 등록되지 않은 연도 회차는 실행하지 않고 스케줄 상세에 경고. XLSX만·수식·매크로·외부 링크 거절 | `record-specs.ts`, `DetailSections`(`YearMonths`), `execution-store.ts`·`execution-model.ts`·`execution-detail.ts`, `theme.css` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 |
| 폐쇄망 원칙 | 관리 UI 단일 번들(외부 글꼴·CDN 없음), 공휴일은 계산값 + 엑셀, Slack은 선택(메일·사내 메신저 Webhook 대안 안내) | 04 U101, `record-specs.ts` 힌트 | 문서·UI 반영 |

### 이번 회차에 찾아 고친 결함

| 결함 | 원인 | 수정 · 재시험 |
|---|---|---|
| 관리 메뉴 저장 확인창이 "운영 반영은 승인·적용 후입니다"라고 안내 | 확인창 문구가 승인 흐름 하나만 가정 | 메뉴 종류별 문구 + 반영 범위·수신 중단·실패 시 처리 표 · r156-probe 10/10 |
| 관리 메뉴의 사용 중지·삭제 확인창에 "승인·적용한 뒤" | 같은 원인 | `whenText` · lifecycle-flow 14/14 |
| 가상 응답 허용에 저장→검증→적용 3단계가 남음 | U102 이전 흐름 | 확인 한 번으로 반영 · r159-flow 19/19 |
| 본인 신청 승인 금지(selfApproval) 판정이 승인 관리·설정 변경 승인·롤백 승인·알림 종 작업 목록에 남음 | AP01 옛 규칙 | 세션 필드·판정·오류 코드 `SELF_APPROVAL` 삭제, 도움말 두 곳·관리 UI 아키텍처 두 곳 정정 · 전체 회귀 재실행 |
| `proc.validate` 권한이 폐기된 `log-settings:request`를 가리켜 [검증] 버튼이 사라짐 | 관리 메뉴에서 request 행위 제거 | `log-settings:edit` · journal-flow 13/13 |
| Adapter 관리가 승인 대상 목록에 들어감 | 분류 실수 | 제외 · tcp-flow 41/41 |
| 회귀 중 소스를 고쳐 verify-select-codes가 거짓 실패 | 실행 중 편집 | 재실행 PASS, 실행 중 편집 금지 |

### 문서 현행화

- **04:** U101·U102 행, U52·U54·U64·U99·U101에 U102 개정 주석, 01 해시 재고정.
- **01 Word:** 승인 문구 9종(자체 승인·메뉴 정책별 승인·DEV/OPS 권한)을 U102로 정정, '영업일 캘린더' → '캘린더'. validate PASS(문단 1,894 → 1,894).
- **02(md):** 메뉴 표(캘린더 위치·승인 정책 관리 삭제·설정 적용 이력 탭), 메뉴 수·사용 대상 문단, 자체 승인 문구 13곳.
- **docs:** `reference/operational-ui-contract.md` AP01 재작성·역할 표, `reference/admin-ui-architecture.md` 메뉴 사용 대상·승인 표·캘린더 행, `reference/development-standards.md` 코드 그룹 수(163 = 업무 15 + 보호 148, `MENU_AUDIENCE`), `reference/db-ui-mapping.md`, `reference/core-engine-design.md`, `reference/ui-coverage.md`, `guide/03-operations.md`(권한 그룹 표·업무/관리 메뉴 안내), `guide/00-development-start.md`, REQUIREMENTS 완료 조건.
- **QA 원장:** 01 문단 5개(모두 PARTIAL/OPEN 단위)와 02 행위 줄 458개 위치 재고정. 판정 변경 0.

### 이번 회차 시험 (최종 소스 기준 · 모두 Mock)

| 구분 | 결과 |
|---|---|
| 전체 회귀 `run-par.sh` (selfApproval 삭제 후 최종 빌드 1598 KB) | 31개 묶음 모두 exit 0·실패 0. account 16 · admin-review 23 · batch-flow 98/98 · clients-shot 6 · execution-model 80 · guard 8 · help-align 210/210 · journal 13 · lifecycle 14 · protocol-16-model 85 · r156-model 8 · r156-probe 10 · r156-probe2 3 · r159-flow 19 · rbac 119 · record 74 · search-panel-shots 48 · stats 67 · tcp 41 · tls-virtual 20 · txlog-bell 37 · u79 50 · u89 30 · ui-business-flows 14 · ui-scenario-sim 34 · ui-search-sync-check 14 · align-scan·long-text-scan·search-column-scan·ui-walkthrough 문제 0 · verify-select-codes 그룹 163·문제 0 |
| 화면 확인 | 관리자 메뉴 34개, 캘린더 관리 = 시스템 관리 › 공통 설정 관리(공통 메시지 관리 다음). 개발자(dev01) 메뉴 10개 = 업무 메뉴만. 메뉴 관리 '사용 대상' 열. 연간 달력 칸 높이 38px 일정, 휴일 목록 높이 = 달력 높이(913px). 콘솔 오류 0 |
| 정적 검사 | tsc 0 · leak-scan hits 0 · verify-doc-links 문서 24·링크 548·문제 0 · verify-design-contract `--design-only` PASS · verify-qa-closure 구조 PASS(387단위 · PASS 14 · 잔여 373) |
| 실행 못 함 | 실서버 저장·인가·적용(Java·DB 착수 전). verify-design-contract 등 3종의 Java 골격 검사(설계 단계라 `--design-only`만). Word 시각 검수(렌더러 없음, 구조 validate만) |


## 마감 회차(r158) — 운영 화면 톤·명암·Gateway 표기·목록 기본 20건·검색 줄 통일(U90)

사용자 지시는 아래와 같다. 화면 결정은 04 U90, 작업 기록 규칙은 U91에 남겼다.

1. 「컨텐츠 배경이 하얀색이라서 부담되는데 … 화면들이 경계가 잘 안보이는거 같아」, 「난 경계나 글자 명암 확실하고 시각적으로 잘 보이는게 좋아」 → 견본을 보고 고른 톤(F)을 전체 적용했다. 표 머리는 파란 톤(「이전 푸른색톤이 더 좋았는데」)으로 두었다. 버튼·입력 칸·검색 조건의 가장자리 선은 원래의 연한 색으로 되돌렸다(「버튼 검색조건 경계 색등은 지금 색을 유지해줘」).
2. 「GateWay 소대문자 표준 이렇게 쓰는거 맞아?」 → 모든 코드·문서를 `Gateway`로 고쳤다.
3. 「호출 정보, 송신정보 해더가 색이 구분이 잘 안되」, 「좌우 여백이 왜이리 많이 남지」, 「목록형은 디펄트가 20개」 → 섹션 머리를 구분하고, 폭 상한을 없애고, 기본 20건으로 바꿨다.
4. 「왜 거래로그 목록 화면면 검색조건 구조랑이 틀려?」 → 이력 화면도 다른 목록과 같은 검색 줄을 쓴다.
5. 「좌측메뉴에서 거래관리, 거래 실행 관리 … 좀 잘보이게」, 「1폰트정도 작아도 … 앞에 무슨 표식」, 「앞에 기호는 살짝 더 작아도 되겠어」 → 묶음 제목을 12px·굵게·연한 파랑으로 바꾸고 앞에 5px 네모 표식을 붙였다.
6. 「AGENTS.md 파일에 … 개발 구간별 세세하게 작업 진행상태등 항상 먼저 작성 관리하면서 … 그 문서만 보고 이어서 바로 작업 진행하도록」 → U91. AGENTS §5.1.1(작업 구간 기록: 착수 전·단계마다·멈추기 전·완료 때 기록, 맨 위 '지금 상태', 이어받기·인계 규칙, 기록 형식)을 새로 두고 REQUIREMENTS §0 표와 개발 시작 안내 §6을 맞췄다. 개발 착수 전이라 `DEVELOPMENT-STATUS.md`는 만들지 않았다.

상태 표기는 r157과 같다(UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 · 실서버 검증 완료). 이번 회차 실서버 검증은 0건이다. 화면 톤은 서버와 무관하다.

### 반영 항목

| 항목 | 내용 | 위치 | 상태 | 재시험 |
|---|---|---|---|---|
| 표기 | 제품 용도 기본 표기 `JAG(Gateway)`(`DEFAULT_PURPOSE = 'Gateway'`). 소스·검토 자산에 `GateWay` 0건 | `product-identity.ts`·`ProductBrand.tsx`·`Shell.tsx`·`ui-port.ts`, `configuration.md`, README | UI 구현 완료 · Mock 검증 완료 | ui-scenario-sim 브랜드 `JAG(Gateway)Console` |
| 화면 톤 | 바깥 회청색 → 패널 연한 파랑(브랜드 5%) → 등록 머리 띠 10% → 상세 섹션 머리 14% → 표 머리 18% 순으로 진해진다. 글자는 남색, 보조 글자는 진하게. 흰색·회색 고정 배경과 흐린 글자 56곳을 토큰으로 바꿨다. 상단 바는 불투명 | `theme.css` 첫 `:root` 토큰, 마지막 묶음 '운영 화면 톤·명암(04 U90)' | UI 구현 완료 · Mock 검증 완료(화면 확인) | 화면 확인(목록·상세·등록·거래 로그·대시보드, 1440·2560) |
| 유지 항목 | 버튼·입력 칸·검색 조건은 흰 바탕과 연한 가장자리 선(`--control-border`·`--control-divider`·`--control-label`) 그대로. 상태 색, 왼쪽 메뉴 남색도 그대로 | `theme.css` | UI 구현 완료 | 화면 확인 |
| 브랜드 파생 | 새 톤 토큰은 모두 `--brand`·`--brand-nav`에서 color-mix로 계산(U51 유지). 대시보드 눈금선 고정 색을 className으로 바꿈 | `theme.css`, `DashboardPage.tsx` | UI 구현 완료 | tsc 0 |
| 넓은 화면 | 본문 폭 상한 1900px와 등록 화면 상한 1160px를 없앰 | `theme.css` `.content`·`.record-page` | UI 구현 완료 · Mock 검증 완료 | 해상도 표 2560×1440 정상 |
| 목록 기본 20건 | 공통 코드 `LIST_PAGE_DEFAULT` DEFAULT=20, 안전 기본값 20, 선택지 10·15·20·50·100 유지 | `code-groups-seed.ts`·`table-preferences.ts`·`screen-help.ts` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기(서버 기본값) | ui-search-sync-check S09 · batch-flow · ui-scenario-sim |
| 검색 줄 통일 | 거래 로그 조회·인증 이력·관리자 작업 이력도 목록 패널 맨 위 검색 줄에 기간·조건·[초기화]·[조회]를 둔다. 적용 기간·Asia/Seoul (KST)·최대 24시간 안내는 그 아래 한 줄 | `ScreenPage.tsx`(`searchControls`)·`HistorySearch.tsx` | UI 구현 완료 · Mock 검증 완료 | txlog-bell-flow 37/37 · search-panel-shots 48/48 · guard-flow 8/8 |
| 메뉴 묶음 제목 | 12px·굵게·연한 파랑(`--nav-group-ink`, 남색 배경 대비 약 11:1)에 앞쪽 5px 네모 표식. 선택 메뉴의 세로 막대와 모양이 겹치지 않음 | `theme.css` `.sidebar .nav-sub` | UI 구현 완료 · Mock 검증 완료(화면 확인) | 사이드바 전후 비교 그림 · 해상도 표 |

### 이번 회차에 찾아 고친 결함

| 결함 | 원인 | 수정 · 재시험 |
|---|---|---|
| 견본 단계에서 표 머리 색을 바꿔도 일부 표의 머리가 그대로였음 | 앞 묶음의 더 구체적인 `thead th` 규칙이 이김 | 마지막 기준 묶음에서 같은 구체성 이상으로 지정 · 화면 확인 |
| 거래 로그 조회 등 이력 화면만 별도 '검색 조건' 패널 구조(사용자 지적) | `HistorySearch`가 표 밖 패널로 그려짐 | 표의 검색 줄(`searchControls`)에 넣음 · txlog-bell-flow 37/37 |
| 대시보드 차트 눈금선이 고정 색 `#dce4ed`(AGENTS §1.2 고정 색 금지) | TSX 속성에 색 직접 지정 | `mon-grid-line` 클래스 + `stroke: var(--line)` |
| Quick Start 표본 계약이 02의 이전 표 위치(582~586)·이전 ID(SAH-·TAH-)·이전 열 이름('API ID')·이전 표 해시를 가리킴. r157 기록의 '표 위치 다시 고정'은 실제 표를 가리키지 않았음 | U79~U81에서 표본 ID와 표 순서가 바뀐 뒤 계약을 내용으로 대조하지 않음 | 02 실제 표 617~621(0부터)에서 ID 열·ID 목록·표 내용 해시를 다시 만들고 원문 해시 고정. 대조 표 622는 내용이 같음을 확인 |
| 문서 5곳에 목록 기본 15건 잔존 | U90 반영 중 누락 | `admin-ui-architecture.md` 목록 표, `development-standards.md` 이력 조회 표, `ui-coverage.md`, REQUIREMENTS 최신 결정 줄, 03 관리 조회 부하 보호 문단을 20건으로 고침 |

### 접근성 주의(사용자 결정)

입력 칸·버튼의 연한 가장자리 선은 흰 바탕 대비 약 1.39:1, 패널 대비 약 1.29:1이다(토큰 값으로 계산). WCAG 1.4.11(비텍스트 3:1)에 못 미친다. 진하게 하면 투박해 보인다는 사용자 판단(U90 ③)에 따라 유지한다. 대신 칸마다 레이블이 있고, 흰 바탕이 패널과 구분되며, 초점 표시는 패널 대비 약 3.48:1, 흰 바탕 대비 약 3.73:1이다. 02 §3.6 디자인 시스템 문단에 같은 내용을 적었다.

### 문서 현행화

- **02 Word:** 운영자 매뉴얼 1~8장을 같은 원천과 새 톤의 화면 그림 99장(39개 화면, 촬영 오류 0)으로 다시 만들었다. §3.6 디자인 시스템 문단(면 층·글자 대비·연한 입력 칸 선·메뉴 묶음 제목·브랜드 파생), 목록 기본 20건(화면별 표본 '기본 20건 · 1~20건', 16~20건이나 40건 넘는 표본은 없어 페이지 수 변화 없음), 제품 용도 기본 표기 `JAG(Gateway)`, 표지 v7.2-r158. validate PASS(문단 16,201 → 16,203).
- **03 Word:** 표지 v7.2-r158, 페이지 조회 기본 20건(세 곳). validate PASS(문단 1,661 → 1,661).
- **01 Word:** 바뀐 내용 없음(`GateWay`·15건 표현 0건 확인). 해시 그대로.
- **04:** U90 행, U01·U77(현행 표기)·U78(기본 건수 대체) 주석, 현행 Word SHA-256(r158 변경 기록과 표본 계약 정정 기록). **REQUIREMENTS:** 최신 결정 U90, 목록 기본 20건 두 곳, 최신 결정 줄의 U78 표현, 개발 수용 시험 UA-45.
- **docs·README:** `config/configuration.md`(Gateway), `reference/admin-ui-architecture.md`(운영 화면 톤·명암 문단, 목록 규칙·검색 줄, 기본 20건), `reference/menu-history-contract.md`(이력 검색 위치), `reference/development-standards.md`·`reference/ui-coverage.md`(기본 20건), `examples/quickstart-seed-contract.json`(위 결함), README(`purpose: Gateway`, 대시보드 그림 재촬영 2160×1350). AGENTS는 U90 때문에 바꿀 곳이 없고(브랜드 두 값 파생·공통 컴포넌트 규칙 충족), U91로 §1 작업 시작 1번·§5.1·§5.1.1(신설)·§6 체크리스트를 고쳤다. `docs/guide/00-development-start.md` §6에 '작업 기록 먼저'를 넣었다.
- **QA 원장:** 02 행위 15개의 원문 앵커를 다시 고정했다(기본 건수 문구가 바뀐 곳). 판정 변경 0, 387단위 · PASS 14 · 잔여 373.

### 이번 회차 시험

| 구분 | 결과 |
|---|---|
| 전체 회귀 `run-all.sh` (메뉴 묶음 표식 직전 빌드: U90의 톤·표기·20건·검색 줄 포함) | stats 67/67 · journal 13/13 · rbac 155/155 · record 75/75 · account 16/16 · lifecycle 12/12 · help-align 216/216 · align-scan 불일치 0 · long-text 60자 초과 보조 문구 29건(정보용 목록, 합격 기준 아님) · search-panel 48/48 · guard 8/8 · txlog-bell 37/37 · search-column 불일치 0(32개 메뉴) · tls-virtual 20/20 · clients 6/6 · tcp 41/41 · protocol-16 85/85 · execution 76/76 · batch 84/84 · u79 50/50 · admin-review 22/22 · r156-model 8/8 · r156-probe 10/10 · r156-probe2 3/3 · u89 24/24 · verify-select-codes 문제 0 · ui-walkthrough 35개 화면 콘솔 오류 0·가로 넘침 0 · ui-business-flows 통과 · ui-search-sync-check 통과 · ui-scenario-sim 35개 메뉴 문제 0 |
| 최종 빌드(메뉴 묶음 표식 포함) | 이후 바뀐 것은 `theme.css`의 `.sidebar .nav-sub` 규칙뿐이다. 이 빌드에서 해상도·확대·키보드 표와 매뉴얼 촬영(39개 화면 오류 0)을 다시 돌렸다. 전체 회귀는 다시 돌리지 않았다 |
| 실제 브라우저 해상도·확대·키보드(최종 빌드) | 1280×720 · 1366×768 · 1440×900 · 1920×1080 · 1440×900 125% · 150% · 2560×1440의 12개 주요 화면에서 가로 넘침·영역 밖 요소·제목 누락 0. 키보드: 로그인 Enter, Tab 3회에 메뉴 영역 도달, 포커스 링 표시, 탭 Enter 이동 정상. 조치 버튼 Enter 실행은 표본 첫 행에 재적용 대상이 없어 확인하지 못함(NOT RUN) |
| 정적 검사 | tsc 0 · verify-select-codes 그룹 164·문제 0 · verify-doc-links 문서 24·링크 510·문제 0 · verify-ui-boundaries 위반 0 · verify-db-trace PASS · verify-qa-closure 구조 PASS(387단위 · PASS 14 · 잔여 373) · `npm run build` 성공 · 운영 번들 누출 검사 0 · `*.md` 검토 계정 비밀번호 0 · Word validate 3/3(02 1건, 03 2건) |
| 실행 못 함 | verify-design-contract·verify-memory-first-design·verify-module-blueprints — Java 소스가 없어 실행 불가(설계 단계). Word 시각 검수 — 이 환경에 렌더러가 없음(구조 validate만 통과). 서버 기본 페이지 크기 — 서버 연동 대기 |

## 마감 회차(r157) — 버튼 표시·보안 보강(U88)·거래 등록 통합(U89)·문서 동결 해제

사용자 지시는 셋이다. 결정은 04 U88·U89에 남겼다.

1. 「약점 보안 보강하고 기타 다른것도 있으면 보완하고 권한이 없으면 버튼도 보여주지마」 → U88.
2. 「왜 거래 등록을 실시간 거래와 배치 거래를 구분해서 등록해? …」와 선택 답변 ■1~■5 → U89.
3. 「문서도 작업 끝나면 모두 현행화해 이제 동결 없어」 → ■6(문서 변경 제한)을 해제하고 01·02·03 Word, 04, REQUIREMENTS, AGENTS, README, docs를 현행화했다.

상태 표기는 r156과 같다(UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 · 실서버 검증 완료). 이번 회차 실서버 검증은 0건이다.

### 반영 항목

| 항목 | 내용 | 화면 · 위치 | 상태 | 재시험(최종 소스) |
|---|---|---|---|---|
| U88 권한 없는 기능 숨김 | 메뉴·행위 권한이 없으면 버튼·등록 선택지·엑셀 단계·조치 묶음·권한 표 편집 칸·다른 메뉴 링크를 그리지 않음. 주소 직접 입력은 필요한 권한 안내 | `permissions.ts`·`RecordActions.tsx`·`ScreenPage.tsx`·`App.tsx` 외(04 U88 구현 목록) | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기(서버 2차 인가) | rbac-flow 155/155 |
| U88 상태 사유 | 권한은 있으나 지금 못 쓰는 버튼은 비활성+사유(마우스 올리면 표시) 유지 | 공통 조치 묶음 | UI 구현 완료 · Mock 검증 완료 | rbac-flow · record-flow 75/75 |
| U88 A | 인스턴스 상세 '이 인스턴스 설정 맞추기'([재적재]·[적용 대기 보기]·[적용 이력 보기]) | 인스턴스 관리 · `record-specs.ts` | UI 구현 완료 · Mock 검증 완료 | u89-flow U88-A1 |
| U88 B | 메뉴 검색(이름·관련어, 볼 수 있는 메뉴만, Enter·↓·Esc) | 셸 · `Shell.tsx`, `catalog.ts menuAliases` | UI 구현 완료 · Mock 검증 완료 | u89-flow U88-B1~B4 |
| U88 C | [설정 적용 관리] '하려는 일' 줄 | `DesignWorkspace.tsx` | UI 구현 완료 · Mock 검증 완료 | u89-flow U88-C1 |
| U89 한 등록 흐름 | [＋ 신규 등록] 하나, 유형 선택 없음. SRC 선택 두 묶음(요청·메시지 / 파일·DB·Polling). 두 번째 묶음을 고르면 같은 메뉴에서 처리 단계 입력으로 이어지고 거래 코드·이름 유지 | 거래 등록 관리 · `ApiRouteReview.tsx`, `catalog.ts openCreateWith`, `App.tsx` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 | batch-flow 84/84 · u89-flow U89-01~02 |
| U89 거래 코드 하나 | TRX-시스템-4자리, JOB- 채번 없음(표본 JOB-XX-00NN → TRX-XX-01NN) | `id-standards.ts`, 표본 | UI 구현 완료 · Mock 검증 완료 | batch-flow(목록 TRX-만) |
| U89 처리 방식·처리 단계 유형 | 목록 '처리 방식'(TRADE_KIND 4값), '처리 단계 유형'(JOB_TYPE)은 SRC·TGT로 계산(고르는 칸 없음) | `record-specs.ts processType`, `configuration-projection.ts`, `batch-trade-rows.ts` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기(서버 재계산) | batch-flow · admin-review-flow R09 |
| U89 실행 계기·주체 | TRIGGER_TYPE 8값. 거래 로그 열·검색, 실행 현황, 거래 통계 조건·구분 | `transaction-display.ts`, `history-search-fields.ts`, `statistics.ts`, `execution-detail.ts` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기(기록 필드) | u89-flow U89-13~15 · stats-flow 67/67 · txlog-bell-flow 37/37 |
| U89 스케줄 요청 값 | 대상 = 모든 거래(대상 구분 폐지). 요청 Header·파라미터·Body(대상 SRC 종류별), TCP·Kafka·RabbitMQ Body 필수, 비밀 원문 거절·`{secret:SEC-…}` 참조, 외부 기관 전용 수신 거래 저장 거절 | 스케줄 관리 · `record-specs.ts`, `execution-store.ts` | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기(실행 직전 재검증) | u89-flow U89-03~08 |
| U89 요청 미리보기·시험 실행 | 변수 채움·내부 실행 가능 여부(실행 없음) / 재인증 후 한 번 실행(실행 계기 '수동'·실행 주체 본인) | 스케줄 상세 | UI 구현 완료 · Mock 검증 완료 | u89-flow U89-09~12 |
| U89 기능 모듈 | 처리 단계 SRC·TGT 후보는 켜진 모듈로 거른 JOB_TYPE 조합만 | `record-specs.ts processSources·processTargets`, `record-spec.ts options(codes)` | UI 구현 완료 · Mock 검증 완료 | batch-flow TCP+JOB 설치 |

### 이번 회차에 찾아 고친 결함

| 결함 | 원인 | 수정 · 재시험 |
|---|---|---|
| 조회 전용 메뉴(예: 개발자 · 호출량·부하 관리)에 [＋ 신규 등록]이 보임 | `App.tsx`가 ScreenPage에 넘기는 등록 대체 경로(설계 편집 화면·관리자 계정)에 권한 판정이 없음 | `perms.can(메뉴,'edit')`일 때만 넘김 · rbac-flow 155/155 |
| TCP·JOB만 켠 설치에서 SRC 선택에 JDBC·SFTP 처리 단계 SRC가 보임 | 통합 SRC 선택(U89)이 기능 모듈을 보지 않음(이전에는 유형 선택 JOB_TYPE이 모듈로 걸러짐) | `processSources`·`processTargets`가 모듈로 거른 JOB_TYPE으로 거름(FieldSpec `options`에 공통 코드 전달) · batch-flow TCP+JOB 설치 PASS |
| 처리 단계 양식의 계산 칸 이름('처리 방식')이 목록 열('처리 단계 유형')과 다름 | U89 개편 중 이름 불일치 | '처리 단계 유형'으로 통일 · batch-flow PASS |
| 메뉴 검색 '실시간 거래'로 [거래 등록 관리]를 못 찾음 | 관련어 누락 | `menuAliases`에 '실시간 거래'·'처리 단계' 추가 |
| 검색형 선택 칸(참조 선택)의 필수 표시 `*`가 보이지 않음(예: 처리 단계 거래 SRC·TGT) | 공통 필수 표시 CSS가 참조 선택 머리(`.ref-head[aria-required]`)를 대상으로 하지 않음 — 02 그림 촬영 중 발견, 모든 검색형 선택 칸 공통 | `theme.css` 공통 규칙에 추가(한 곳 수정) · 02 그림 jobs-form에서 확인 |
| 거래 등록 SRC 안내 문구가 라벨 굵기·색을 물려받아 본문처럼 보임 | `.msg-route label` 굵기 상속 | `.msg-route .id-hint` 보조 문구 서식 · 02 그림 apis-form에서 확인 |
| 알림 규칙 ID 분류 'JOB 배치 실행'이 U89 용어와 다름 | 이전 용어 | '처리 단계 실행'으로 표기(코드 JOB 유지) |
| 회귀 도구 8개가 이전 계약을 기대 | 의도한 변경(U88 숨김, U89 한 등록 흐름·TRX 코드·TRADE_KIND 값·대상 구분 폐지) | rbac·batch·tcp·u79·admin-review·guard·ui-business-flows·ui-scenario-sim 기대값 현행화 후 통과 |

§0.4 회차의 U76 기록('모든 거래를 한 목록에서')에 있는 공통 `CreateChoice`·'배치 거래 등록'은 U89로 대체되었다(기록은 그 회차 사실이라 고치지 않고 이 문장으로 알린다).

### 문서 현행화(동결 해제)

- **01 Word:** U89 거래 정의 하나·실행 계기 문단, U88 버튼 표시 문단, 최소 거래 이력 필드 '실행 계기·실행 주체', 02 참조 문구. validate PASS(문단 1,892 → 1,894).
- **02 Word:** 운영자 매뉴얼 1~8장을 화면 도움말·메뉴·권한·ID 표준 원천과 새 화면 그림 99장으로 다시 만들었다(처리 단계 거래 등록·상세 그림 추가). 5장 '거래 실행 관리 — 스케줄·영업일 캘린더·실행 현황 (04 U69·U89)' 절 문구, 부록 A.05 '현행 보완 — 거래 정의 하나·실행 계기(04 U89)'(5문단), A.29 하위 유형 표기, 표지 v7.2-r157. 이미 재생성된 문서에서 다시 돌릴 수 있게 생성 도구(`.jag-local/doc-tools`)의 문단 찾기를 보완했다(바뀐 문구 대체 허용). validate PASS(문단 16,153 → 16,201), 그림 401장·고아 그림 0. Quick Start 표본 계약의 원문 해시·대조 표 위치(622·582~586) 갱신(표 내용 해시 불변).
- **03 Word:** §6.3.3 제목(U89), 거래 정의 하나(`config_object` 유형 TRADE·typed 상세 분리·스케줄 `target`+`request`·`api_usage` 차원 `trigger_type`) 문단, `job_run.trigger_type`·`actor`, `job_id` 주석·`schedule_id`, 회차 생성·쓰기 문구. validate PASS(문단 1,660 → 1,661).
- **04:** U88·U89 행, 머리 v7.2-r157, 현행 Word SHA-256(r157 변경 기록). **REQUIREMENTS:** r157, 최신 결정 U89·U88, J3·P12 문구, 개발 수용 시험 UA-41~UA-44(서버 2차 인가·같은 TRX 채번 공간·서버 재계산·스케줄 내부 실행·실행 추적).
- **QA 원장:** 01 LOG-003 문단 1건의 원문을 새 문구로 고정, 02 행위 458개 원문 앵커 재고정(판정 변경 0, 387단위 · PASS 14 · 잔여 373).
- **AGENTS §1.2·§3.3, README, docs:** `config/configuration.md`(JOB 모듈), `reference/admin-ui-architecture.md`(U88 버튼·링크 표시 규칙, '거래 실행 화면 (U69·U89)', 모듈별 처리 단계 SRC), `reference/core-engine-design.md` §8(처리 단계·실행 계기·내부 실행 표), `reference/runtime-architecture.md`, `reference/db-ui-mapping.md`('거래 정의 하나·실행 계기 매핑').

### 이번 회차 시험(최종 소스 기준)

| 구분 | 결과 |
|---|---|
| 전체 회귀 `run-all.sh` | stats 67/67 · journal 13/13 · rbac 155/155 · record 75/75 · account 16/16 · lifecycle 12/12 · help-align 216/216 · align-scan 불일치 0 · long-text 60자 초과 보조 문구 29건(정보용 목록, 합격 기준 아님) · search-panel 48/48 · guard 8/8 · txlog-bell 37/37 · search-column 불일치 0 · tls-virtual 20/20 · clients 6/6 · tcp 41/41 · protocol-16 85/85 · execution 76/76 · batch 84/84 · u79 50/50 · admin-review 22/22 · r156-model 8/8 · r156-probe 10/10 · r156-probe2 3/3 · u89 24/24 · verify-select-codes 문제 0 · ui-walkthrough 35화면 콘솔 오류 0·가로 넘침 0 · ui-business-flows·ui-search-sync-check 통과 · ui-scenario-sim issues 0. 이 전체 실행 뒤 바꾼 것(알림 분류 표기·안내 문구·필수 표시 CSS·SRC 안내 서식)은 최종 빌드에서 help-align 216/216 · align-scan 0 · long-text 29 · u89 24/24 · batch 84/84 · record-flow 실패 0 · search-column 0 · ui-walkthrough 35화면 오류 0으로 다시 확인했다 |
| 새 시험 | u89-flow 24/24(회귀 묶음에 추가) · batch-flow에 U89 검사 7건 추가 |
| 실제 브라우저 해상도·확대·키보드 | 최종 빌드에서 1280×720 · 1366×768 · 1440×900 · 1920×1080 · 1440×900 125% · 150%의 12개 주요 화면(스케줄 관리·인스턴스 관리 추가) 가로 넘침·영역 밖 요소·제목 누락 0. 키보드: 로그인 Enter, Tab 3회에 메뉴 영역 도달(메뉴 검색 칸 다음), 포커스 링 표시, 탭 Enter 이동 정상. 조치 버튼 Enter 실행은 표본 첫 행에 재적용 대상이 없어 확인하지 못함(NOT RUN) |
| 정적 검사 | tsc 0 · verify-select-codes 그룹 164(SCHEDULE_TARGET 폐지)·문제 0 · verify-doc-links 문서 24·링크 510·문제 0 · verify-ui-boundaries 위반 0 · verify-db-trace PASS · verify-qa-closure 구조 PASS(387단위 · PASS 14 · 잔여 373) · `npm run build` 성공 · 운영 번들 누출 검사 0 · `*.md` 검토 계정 비밀번호 0 · Word validate 3/3 |
| 실행 못 함 | verify-design-contract·verify-memory-first-design·verify-module-blueprints — Java 소스가 없어 실행 불가(설계 단계). Word 시각 검수 — 이 환경에 렌더러가 없음(구조 validate만 통과). 서버 항목(실행 직전 재인가·내부 실행·기록 필드·서버 재계산) — 서버 연동 대기 |

## 마감 회차(r156) — 적용 방식(U86)·설계보완의견서 반영(U87)·전체 문서 현행화

사용자 지시: 「JAG-r155-Claude-설계보완의견서-20261231」을 참고해 타당한 것은 수용하고 이견은 의견으로 남길 것, 그리고 전체 요건 마무리 후 Admin 문서 등 전체 문서를 현행화해 개발을 시작할 수 있게 할 것. 결정은 04 U86·U87에 남겼다. **02 Admin UI Word 동결을 풀고 이번 회차에 반영했다**(아래 §문서).

상태 표기: **UI 구현 완료** · **Mock 검증 완료**(검토 대역 브라우저·모델 시험 통과) · **서버 연동 대기** · **실서버 검증 완료**(이번 회차 0건). 판정: **재현**(지적대로 문제가 있어 고침) · **기수정**(이미 고쳐져 있었음) · **설계 충돌**(지적과 다른 결정, 이유 아래) · **추가 결정 필요**.

### 의견서 항목별 판정

| ID | 판정 | 원인 → 조치 | 화면 · 위치 | 재시험(이번 회차, 최종 소스) | 잔여 위험 |
|---|---|---|---|---|---|
| UI-01 | 재현 | 검색 선택에서 후보를 고르지 않은 입력이 값으로 남을 수 있었음 → 미확정 입력 저장 차단, 의존 참조 초기화, 확인 창에 ID·이름 | 참조 선택 칸 전체 · `shared/ui/forms/ReferencePicker.tsx` | 전체 회귀 통과 · 개별 시나리오 NOT RUN | 서버 재검증(서버 연동 대기) |
| UI-02 | 재현 | 계정을 바꿔 로그인해도 이전 화면 상태가 남음 → 세션 범위 상태 초기화 | 셸 · `app/App.tsx` | r156-probe2 PASS(재로그인 시 대시보드부터) | — |
| UI-03 | 재현 | 엑셀 내려받기·검증·저장 권한 판정이 화면과 대역에서 달랐음 → 내려받기=내보내기, 검증=업로드, 저장=업로드+등록·수정 | 엑셀 17개 메뉴 · 검토 대역 | rbac-flow 155/155 · 3권한 조합 개별 시나리오 NOT RUN | 서버 가드 동일 판정(서버 연동 대기) |
| UI-04 | 재현 | 롤백이 신청 없이 기록만 만들었음 → 실제 신청 RB-… 생성 → 설정 변경 승인 → 적용 대기 | 설정 적용 관리 › 적용 이력 · `review/record-store.ts` | record-flow 75/75('롤백 신청 RB-…' 확인) | — |
| UI-05 | 재현 | 영업일 기준 일정에 캘린더 없이 저장 가능 → 첫·마지막·N번째 영업일은 캘린더 필수 | 스케줄 관리 · `record-specs.ts` | r156-model PASS | — |
| UI-06 | 재현 | 5필드 Cron이 엔진(6필드)과 달랐음 → 6필드만 허용·최소 10초·5필드는 보정 식 안내, 고정 주기 단위 초 | 스케줄 관리 · `record-specs.ts cronProblem`, `execution-model.ts` | r156-model PASS · execution-model 76/76 | — |
| UI-07~09 | 재현 | 기간 끝 시각 포함(…23:59:59)으로 경계 거래가 두 창에 걸림 → [시작, 끝) 반열림, 통계→거래 로그 끝 = 다음 날 00:00, 24시간 창 이동 | 거래 로그 · 거래 통계 | stats-flow 67/67 | — |
| UI-10 | 재현 | 재적용 대상이 원래 적용의 실패·미확인 인스턴스로 한정되지 않았음 → 그 인스턴스만 | 적용 이력 상세 | record-flow PASS(대상 인스턴스 명시) | — |
| UI-11 | 재현 | 검색으로 가려진 행의 선택이 남아 일괄 처리 대상이 됨 → 가려지면 선택 해제 | 목록 일괄 선택 화면 | 전체 회귀 통과 · 개별 시나리오 NOT RUN | — |
| UI-12 | 재현 | 거래 상세 Client가 현재 Client 정보로 보임 → 처리 당시 기록값 | 거래 로그 상세 | txlog-bell-flow 37/37 · 개별 시나리오 NOT RUN | 서버 기록 필드(서버 연동 대기) |
| UI-13 | 재현 | 무엇이 바뀌는지 모른 채 승인 → '변경 내용(전 → 후)' 열, 바뀌는 값 없는 후보 승인 차단 | 승인 관리 › 설정 변경 승인 | r156-probe2 PASS | — |
| UI-14 | 재현 | 링크로 간 상세에서 원래 화면으로 돌아갈 길이 없음, 대시보드 장애는 목록부터 다시 찾아야 함 → [← 원래 화면으로 복귀] (조건·스크롤 유지), 상태 팝업 [ADH-… 상세로 이동] | 전 화면 · `App.tsx`, `DashboardPage.tsx` | r156-probe PASS 3건 | — |
| UI-15 | 재현 | 거래 로그 열 순서가 업무 판단 순서와 다름 → 거래일자·요청시간·처리 결과·응답 코드·소요시간·거래 ID… | 거래 로그 조회 · `transaction-display.ts` | r156-probe PASS · txlog-bell-flow 37/37 | 개인 [컬럼 설정]은 이름 기준이라 유지 |
| UI-16 | 재현 | 대기 건수와 현재 운영 상태가 한 숫자로 섞임 → 분리 표시 | 설정 적용 관리 | 개별 시나리오 NOT RUN | — |
| UI-17 | 재현 | 같은 메뉴가 두 번 보이거나 내부 키가 드러남 → [메뉴 이름 · 하위 유형] | 승인 정책·승인 목록 | ui-business-flows F10 PASS | — |
| UI-18 | 재현 · 추가 확인 | 실행 현황 기간 상한 없음 → 시작일시 24시간 상한(시작·끝 필수). 표본 시각 불일치는 검토 대역 데이터 한계 | 실행 현황 조회 | 상한 개별 시나리오 NOT RUN | 표본 시각은 서버 연동 단계 확인 항목 |
| §06 연결 계약 | 재현(계약 공백) | 목록 query·`act` requestId/expectedRevision·`signIn` 상태·`tx_id` 상세·모듈 기본값 미정 → 정본 반영 | `docs/reference/admin-ui-architecture.md` | verify-ui-boundaries 0 · 문서 검사 | 서버 연동 대기 |
| BE-01 | 재현(정본 공백) | 같은 인스턴스 ID 다른 호스트 자동 인수 → 금지, `jag setup` 인수 | core-engine, 02 A.15 | NOT RUN(개발 인수 I2) | 개발 단계 |
| BE-02 | 재현 | 파티션 표 멱등 키에 `received_at` 없음 → UQ(received_at, node_id, boot_id, record_seq) | runtime §5.9, 03 | NOT RUN(I3) | 개발 단계 |
| BE-03 | 재현 | 상세 OFF 거래가 목록에서 빠질 수 있는 `history_visible` → 폐지, 최소 이력 전체 조회 | 03, REQUIREMENTS, 02 A.13 | NOT RUN(I3) | 개발 단계 |
| BE-04 | 재현 | 전환 단위 불명확 → 참조 closure 묶음, 하나라도 실패면 묶음 전체 이전 세대 | core-engine, development-standards §3.1-7 | NOT RUN(I2) | 개발 단계 |
| BE-05 | 재현 | HTTP Server가 Connector와 무관한 포트를 받음 → 서버가 알린 업무 Connector 선택, TLS 고정, 같은 Connector 같은 인증서, TCP Bind 충돌 금지 | Adapter 관리 · `tls-policy.ts`, `design-model.ts`, 02 A.02, 03 `business_connectors` | u79-flow 50/50 · tcp-flow 41/41 · r156-probe PASS · ui-business-flows·ui-search-sync PASS | 실제 Connector 목록은 서버 보고(서버 연동 대기) |
| BE-06 | 재현 | 임대 시각 판정·timeout 미정 → `clock_timestamp()`, lock 2초·statement 3초, 늦은 응답으로 연장 안 함 | core-engine | NOT RUN(I5) | 개발 단계 |
| BE-07 | 재현 | 스케줄 회차 거래 ID·파일 TGT 결과 불명 처리 미정 → 미리 채번·전환 의도 기록 | core-engine §8 | NOT RUN(I5) | 개발 단계 |
| BE-08 | 재현 | 저널 재전달·보류 정책 미정 → 무제한 재전달·DB 오류는 소비 중지·영구 실패만 `jag.journal.hold` | runtime §5.5 | NOT RUN(I3) | 개발 단계 |
| P1-1 | 재현 | 이미 굴린 날짜의 늦은 적재 누락 → 일·월 재굴림 | core-engine 통계 | NOT RUN(I3) | 개발 단계 |
| P1-2 | 재현 | 미리보기와 다른 값으로 보존 단축 저장 가능 → digest 대조, 다르면 409 | 로그 설정 관리 › DB 로그 · `db-log-store.ts`, `db-policy.ts` | r156-model PASS(409·정상 저장) | 서버 동일 판정(서버 연동 대기) |
| P1-3 | 재현 | 적용 확인 창에 무엇이 바뀌는지·실패 시 복구가 없음 → 변경 표(전 → 후)·수신 중단 가능성·실패하면 | 설정 적용 관리 · 상세 [적용] | r156-probe PASS 2건 | — |
| MFA 완화 | 설계 충돌 | 현행 유지(01 JAG-SEC-004·REQUIREMENTS D02). 사내 SSO MFA 동등성으로 OTP 생략은 SSO 연계가 확인되면 별도 승인 후보 | — | 변경 없음 | — |
| 편집 화면 src 이관 | 설계 충돌(시점) | 지금 옮기면 서버 포트 연결 때 다시 고친다 → 개발 묶음(I2·I3)에서 포트와 함께 이관 | `docs/guide/00-development-start.md` §2 | — | 개발 단계 |

### 이번 회차에 찾아 고친 결함

| 결함 | 원인 | 수정 · 재시험 |
|---|---|---|
| HTTP Connector로 돌아오는 자기 호출 거래가 저장됨 | BE-05 이후 자기 호출 판정이 TCP 리스너만 봄 | `channelPairError`가 업무 Connector 포트를 포함 · u79-flow F08 PASS |
| HTTP Adapter 수정에도 적용 확인 창에 TCP 수신 중단 경고가 뜰 수 있음 | 변경 항목 이름만으로 판정 | TCP Adapter로 한정 · r156-probe PASS |
| Adapter 도움말이 HTTP Server를 'IP:Port 입력'으로 설명 | BE-05 이전 문구 | 업무 Connector 선택·TCP 포트 충돌로 수정, 대시보드 도움말에 [ADH-… 상세로 이동]·복귀 추가 · help-align 216/216 |
| 회귀 도구 6개가 이전 계약을 기대 | 의도한 변경(반열림 기간, 롤백 신청, 6필드 Cron, Connector 선택, UI-17 제목) · ui-search-sync-check의 변수 TDZ | 기대값 현행화 후 모두 통과 |

### U86 적용 방식(사용자 답변 '1번 적용')

전체 동시 적용 기본 · 순차 적용 조건부(`APPLY_MODE`, 막는 사유 `rollingBlockers` = 서버 409 `ROLLING_NOT_ALLOWED`) · 한 인스턴스 영구 다른 버전·시험 적용 없음 · 재적재·실패 인스턴스 재적용·롤백 유지 · 처리 중 거래는 시작 버전으로 종료 · 순차 실패 시 다음 인스턴스 중단·부분 적용 · **재기동은 적용이 아님**(기동 시 현재 운영 버전 또는 순차 중 배정 버전 적재). 화면: [설정 적용 관리] [적용 대기 | 적용 이력], 새 메뉴 없음. 상태: UI 구현 완료 · Mock 검증 완료(record-flow 75/75, ui-business-flows, r156-probe) · 서버 연동 대기.

### 문서 현행화(02 Word 동결 해제)

- **02 Admin UI Word:** 운영자 매뉴얼 1~8장을 화면 도움말·메뉴·권한·ID 표준 원천(검토 HTML과 같은 원천)과 새 화면 그림 97장으로 다시 만들었다(1장 공통 규칙에 복귀·ID와 이름·키보드·재시작과 적용 추가, 2장 유형 코드 28·ID 표준 29, 3장 권한 설정 순서·행위 12종·시작 권한 표, 5장 메뉴 구성·탭 메뉴, 6~8장 39개 화면). 화면 설계 기준·부록 A는 화면 명칭('설정 동기화 관리'→'설정 적용 관리', [동기화]→[적용])을 맞추고 §3.2·A.02·A.13·A.15·A.17·A.26·A.27·A.29·A.30에 현행 보완을 넣었다. 목차는 새 제목으로 다시 만들고 열 때 필드를 갱신하도록 했다. validate PASS(문단 15,420 → 16,153), 고아 그림 0.
- **01·03 Word:** 01은 HTTP Connector·TCP Bind·전환 묶음·적용 방식·재기동 문단, 03은 `history_visible` 제거·`received_at` 멱등 키·`node_instance.business_connectors`. validate PASS, 표지 세 문서 v7.2-r156.
- **04:** U86·U87 행, 머리 v7.2-r156, 현행 Word SHA-256 갱신. **REQUIREMENTS:** r156, UA-32~UA-40, 02 동결 문구 정리.
- **docs:** core-engine-design, runtime-architecture, development-standards §3.1-7, admin-ui-architecture(화면–서버 연결 계약), guide 00·01.
- **QA 원장:** 02 표·문단 위치가 바뀐 행위 458개의 원문 앵커만 내용 해시로 다시 찾아 고정했다(판정 변경 0, 387단위 · PASS 14 · 잔여 373). Quick Start 표본 계약의 원문 해시·대조 표 위치(620) 갱신.

### 이번 회차 시험(최종 소스 기준)

| 구분 | 결과 |
|---|---|
| 전체 회귀 `run-all.sh` + 재실행 | stats 67/67 · journal 13/13 · rbac 155/155 · record 75/75 · account 16/16 · lifecycle 12/12 · help-align 216/216 · align·long-text 이상 0 · search-panel 48/48 · guard 8/8 · txlog-bell 37/37 · search-column 불일치 0 · tls-virtual 20/20 · clients 6/6 · tcp 41/41 · protocol-16 85/85 · execution 76/76 · batch 78/78 · u79 50/50 · admin-review 21/21 · ui-walkthrough 35화면 콘솔 오류 0·가로 넘침 0 · ui-business-flows 통과 · ui-search-sync-check 통과 · ui-scenario-sim issues 0 |
| 새 시험 | r156-probe 10/10 · r156-probe2 3/3 · r156-model 8/8(회귀 묶음에 추가) |
| 실제 브라우저 해상도·확대·키보드 | 1280×720 · 1366×768 · 1440×900 · 1920×1080 · 1440×900 125% · 150%에서 10개 주요 화면 가로 넘침·영역 밖 요소·제목 누락 0. 키보드: 로그인 Enter, Tab 2회에 메뉴 도달, 포커스 링 표시, 탭 이동 정상 |
| 정적 검사 | tsc 0 · verify-select-codes 그룹 165·문제 0 · verify-doc-links 문서 24·링크 509·문제 0 · verify-ui-boundaries 0 · verify-db-trace PASS · verify-qa-closure 구조 PASS · `npm run build` 성공 · 운영 번들 누출 검사 0 · `*.md` 검토 계정 비밀번호 0 |
| 실행 못 함 | verify-design-contract·verify-memory-first-design·verify-module-blueprints — Java 소스(`src/main/java/io/utililabs/jag`)가 없어 실행 불가(설계 단계, 개발 착수 후 실행). 02 Word를 Word·LibreOffice로 열어 보는 시각 검수 — 이 환경에 렌더러가 없음(구조 validate만 통과, 목차 쪽 번호는 열 때 갱신). 서버 항목(BE-01~08·P1-1) — 개발 인수 |

## 0. 2026-12-31 회차 — r155 보완(U83)·로그 보존(U84)·승인·적용 재구성(U85)·메뉴별 사용성 시뮬레이션

r155 스티어링(U83)과 이어진 사용자 지적(로그 보존, 알림 수신자, 설정 동기화 화면, 실패분 재적용, 승인·적용 메뉴, 권한 그룹 이름, 행위자 이름, 버튼·메뉴 권한 연결, 메뉴 최상위 등록)을 반영했다. 결정은 04 U83·U84·U85에 남겼다. 02 Admin UI Word는 이 회차에 동결했고 r156 마감 회차에 반영했다(아래 '02 반영 항목').

상태 표기: **UI 구현 완료**(화면·포트 계약 구현) · **Mock 검증 완료**(검토 대역 브라우저 조작 통과) · **서버 연동 대기**(백엔드 단계) · **실서버 검증 완료**(이번 회차 해당 없음, 0건).

| 사용자 지적 / 항목 | 반영 | 상태 |
|---|---|---|
| 파일 로그 보존 기간이 안 보임 | 파일 로그 '환경 공통' 행에 보존 일수·전체 용량 상한·압축·정리 시각, 목록 위 현재 보존 요약 + [보존 설정 보기] | UI 구현 완료 · Mock 검증 완료 · 서버 연동 대기 |
| DB 로그 무기한 옵션·편의 기능 없음 | 최소 거래 이력/상세 로그 보존 분리, 무기한은 최소 거래 이력에만(기본값 아님, 용량·개인정보 경고), 단축 시 삭제 기간·예상 건수 미리보기 + 확인 체크, 보존 정리 작업(최근·다음, 1대만 실행, 분할 삭제, 지우지 않는 데이터, 감사·알림 링크), 상세 만료 거래 '보존 기간 만료' 표시 | 같음 |
| 알림이 어느 부서·누구에게 가는지 모름 | 수신 그룹 목록에 담당 부서·수신자(관리자 계정)·전달 채널, 그룹 상세(누가 받나·받는 알림·최근 발송), 발송 규칙 상세(언제·누구에게·어떻게·복구·변경 적용 경로) | 같음 |
| 설정 동기화 관리가 비어 있고 의미를 모름 | '설정 적용 관리'로 이름 변경, 흐름 띠(① 변경 후보 저장 → ② 승인 → ③ 설정 적용 → ④ 적용 결과, 단계별 건수), 표본 후보 6건(저장·승인 대기·승인 완료·시스템 승인), 행을 누르면 그 설정 상세 | 같음 |
| 실패한 것만 다시 적용 | 적용 이력 상세 [실패 인스턴스만 재적용] + '조치 가능 여부' 표. 상태 8종(전체 적용 완료·부분 적용·적용 실패·진행 중·예약·예약 취소·롤백 완료·상태 미확인) | 같음 |
| 승인·적용 메뉴 순서·이름이 직관적이지 않음 | 승인 관리 [거래 신청 승인 \| 설정 변경 승인], 설정 적용 관리 [적용 대기 \| 적용 이력], 설정 이관 관리, 승인 정책 관리. 업무 용어 '동기화'→'적용'(내부 식별자 유지). 적용 직후 [적용 결과 보기]. 이력 조회 권한만 있으면 적용 이력 탭으로 바로 진입 | 같음 |
| 관리자 계정 목록 권한 그룹이 코드만 | '운영자 (OPS)' 형식 | 같음 |
| 행위자 이름이 ID만 | 공통 규칙 '이름 (ID)': 관리자 작업 이력·승인 신청자·적용 요청자·설정 변경 승인 신청자, 시스템은 '시스템 자동 (SYSTEM)' | 같음 |
| 버튼·메뉴 권한을 사용자·그룹과 어디서 맞추나 | 권한 그룹 상세 [메뉴·버튼 권한] 표를 조치보다 위로, 계정 상세 '쓸 수 있는 메뉴·버튼'(그룹 합산·거부 우선), 두 목록 위 '권한 설정 순서' 안내, 도움말 단계 | 같음 |
| 메뉴 신규 등록 때 최상위를 못 고름 | 탐색 그룹은 '최상위(1단계)' 선택·사용자 1단계 그룹 수정 가능, 업무 화면은 그룹 아래만 | 같음 |
| 17개 메뉴 설정 전체 엑셀(U83 ①) | 목록·설정 전체·신규 양식 분리, 미리보기·파일 공통 사유·전건 원자 저장. 실제 XLSX 해석·DB 트랜잭션은 서버 | UI 구현 완료 · Mock 검증 완료(17개 메뉴 왕복) · 서버 연동 대기 |

**동의하지 않았거나 다르게 반영한 요건(이유·대안):**
- **지난 버전의 실패 재적용:** 막았다. 그 뒤에 새 버전이 적용됐다면 지난 버전을 다시 보내면 최신 변경을 덮어쓴다. 실패 인스턴스는 [인스턴스 관리] [재적재]로 최신 버전에 맞추도록 이유와 함께 안내한다. 현재 운영 버전의 가장 최근 적용에서만 [실패 인스턴스만 재적용]을 쓸 수 있다.
- **상세 로그 무기한 보존:** 두지 않았다. Header·Body는 개인정보·용량 위험이 커서 최소 거래 이력에만 무기한을 허용하고, 상세는 최소 거래 이력보다 길 수 없다.
- **업무 화면을 메뉴 최상위에:** 두지 않았다. 메뉴 탐색 구조와 권한 상속 기준이 무너진다. 탐색 그룹만 최상위에 만든다.
- **예약 적용:** 예약보다 새 적용이 먼저 실행되면 예약을 자동 취소한다(지난 내용으로 덮어쓰지 않도록).
- **설정 변경 승인 탭:** 승인 대기만 보이면 U54(관리자 즉시 승인 이력은 승인 관리에서 보인다)를 어긴다. 승인 대기를 위에, 결정된 변경은 '결정' 열(즉시 승인·승인·시스템 승인·반려 + 처리자)과 함께 아래에 둔다.

**메뉴별 사용성 시뮬레이션(사용자 요청 '각 메뉴 연관성·사용성·기능 시뮬레이션'):** 35개 메뉴와 메뉴 안 탭 5개를 자동 조작했다 — 목록 → 첫 행 상세 → 상세 안 연결 링크(최대 6개) 이동 → 신규 등록 양식(필수 표시·선택지) → 비활성 버튼 사유 → 콘솔 오류. 찾아 고친 결함:

| 결함 | 원인 | 수정 |
|---|---|---|
| 호출량·부하/응답 코드 상세의 [수정]·[복사등록]이 이유 없이 흐림 | 진행 중 후보·보호 항목일 때 title 없음 | 권한 → 진행 중 후보 → 보호 → 조회 실패 순으로 이유 표시 |
| 공통 코드·공통 메시지 신규 등록에 필수(*) 표시 없음 | 네이티브 required만 사용 | `aria-required`(공통 CSS *)로 통일, 공용 RecordPage도 같이 |
| 인스턴스 관리 › 운영 조치의 [가상 응답 허용/차단]·[리스너 재시작 검토] 이유 없음 | title 없음 | 상태별 이유 표시 |
| 검색형 선택기를 Esc로 닫은 뒤 다시 눌러도 목록이 안 열림 | 포커스가 남아 focus 이벤트가 다시 오지 않음 | 클릭 시에도 열기 |
| 설정 적용 관리 행을 누르면 메뉴 목록만 열림 | 메뉴 이동만 함 | 그 설정의 상세로 이동 |
| 인스턴스 상세 '운영 기준 버전 25' 고정 | 하드코딩 | 적용 이력의 실제 최신 적용 버전으로 계산 |
| 적용 이력 상세 인스턴스 상태 배지 색 없음 | 정의되지 않은 class(bad/pending) | 공통 상태 색(stateTone) |
| 같은 Adapter 신규 파일을 두 번 올리면 포트 충돌 검사 통과 | 후보만 있는 Adapter를 충돌 검사에서 뺌 | 후보 Adapter 포함 |
| 탭에서 ←·→ 이동 불가 | 키 처리 없음 | WAI-ARIA 탭 관례대로 화살표 이동 |
| 설정 적용 관리 화면의 검토 세션 '적용 이력' 표가 적용 이력 탭과 중복 | 이전 시안 잔존 | 제거(적용 결과는 [적용 결과 보기]·적용 이력 탭) |

이 회차의 시험 결과는 같은 소스를 다시 돌린 '마감 회차(r156)'의 시험 표에 합쳤다.

**02 반영 항목(r156 마감 회차에 Word 반영 완료):**
- 02 로그 설정 관리 절: 최소 거래 이력/상세 로그 보존 분리·무기한(이력만)·단축 미리보기·보존 정리 작업·파일 로그 보존 항목·상세 만료 표시.
- 02 알림 설정 관리 절: 수신 그룹 담당 부서·수신자·채널, 그룹·규칙 상세 구성, 이벤트 'DB 저장 용량 임계'·'로그 보존 정리 실패'.
- 02 메뉴 구성표·승인 관리·설정 적용 관리 절: 탭 구조, 흐름 띠, 설정 변경 승인(선택 승인·반려·결정 열), 적용 결과 바로가기, 적용 이력 상태 8종·조치 가능 여부·실패 인스턴스만 재적용·예약 자동 취소, '동기화'→'적용' 용어.
- 02 공통 표시 규격: 사람 값 '이름 (ID)', 권한 그룹 '이름 (ID)'.
- 02 권한 그룹·관리자 계정 절: 권한 설정 순서 안내, 계정 상세 '쓸 수 있는 메뉴·버튼'.
- 02 메뉴 관리 절: 최상위 그룹 등록·수정.
- 02 공통 컴포넌트: 검색형 선택기 클릭 시 열기, 탭 화살표 이동, 비활성 버튼 이유(수정·복사등록·운영 조치).

## 0.0 2026-12-31 회차 — 관리자 UI 통합 검토 반영(U82)

검토서 'JAG 관리자 UI 통합 검토 및 수정 스티어링'의 P1 9건과 일부 P2를 반영했다. 결정은 04 U82에 남겼다. 사용자 지시로 02 Admin UI Word를 동결했다가 r156 마감 회차에 한 번에 반영했다(아래 '02 반영 항목').

| 검토 번호 | 화면 / 문제 | 수정 | 확인 근거 |
|---|---|---|---|
| P1·01 | 거래 로그: 목록의 ADH-0001-IN01로 검색하면 0건, 거래 ID 'X'면 43건 | 검색이 저장 값과 화면 값(통신 설정 ID)을 모두 비교한다. 로그 행은 처리 때 기록한 '통신 설정 ID · 당시 설정명'을 보관한다. 끝의 x는 숫자 뒤에서만 자리표시다 | R01: ID 검색 → ORD202612130001 포함, 부모 ID ≥ 설정 ID 건수, 'X' 0건 |
| P1·02 | 같은 건인데 진입점에 따라 상세가 행 요약으로 바뀜 | 목록·알림·연관 링크·재조회가 같은 상세 로더(요청 순번)를 쓴다. 로딩·오류(다시 읽기)·삭제 안내를 보인다. 실행 상세에 [해당 거래 로그] | R02: 거래 상세가 '거래 요약' 대신 전문 상세 |
| P1·03 | 승인 상세·감사 대상·Client·인증·통제·계정·인스턴스·권한 그룹 링크가 전체 목록 | 이동 대상(메뉴·openId·조건)을 넘긴다. 계정은 '한 작업'/'받은 작업'으로 나눴다. 받는 화면에 없는 조건은 알린다 | R03 REQ-006·REQ-001 단건, R04 Client ID 조건·43건 미만 |
| P1·04 | 통계 → 로그에서 기간·조건 소실, 거래 이름 의존 | 거래 코드·모든 조건·기간을 넘긴다. 24시간 초과는 마지막 24시간 + 안내. 거래 로그에 Client ID 선택 열·조건 추가 | R10, stats-flow 'drill' 2건 |
| P1·05 | 스케줄 실시간 대상에 TRX-COR-0001 없음 | 등록 거래 원천 하나로 맞췄다(스케줄·Scope·통제·로그 예외 선택지) | R05 |
| P1·06 | 공통 코드 808건 → 파일 131행, 거래 로그 파일 7열, 업로드 파일을 다시 골라야 함 | 파일 열 = 목록 열, 파일 행 = 검색 결과 전체. 업로드 파일을 작업창이 이어받는다 | R06 파일 810행 = 목록 810건(새 공통 코드 2건 포함) |
| P1·07 | ADH-0000 저장, ALT-JOB/SCH 실패, 'ADH-시스템 코드-번호' 안내, 순번 재사용·100 | 0 거절, 알림 분류 JOB·SCH, 'ADH-번호 4자리' 안내와 빈 칸 제안, 미지원 프로토콜 발급 거절, 지운 순번 재사용 금지·99 상한 | ID 표준 검사 569/569, R07 |
| P1·08 | 등록일시 기본 숨김·복원 때 사라짐, 요청시간 정렬이 날짜 무시 | 등록일시 기본 표시(설정·이력), 표 설정 버전 2 이전, 날짜 열과 합친 시각 정렬·식별 키 동률, Adapter·실시간 거래 상세에 등록 및 수정 정보 | R08·R09 |
| P1·09 | 처리 방식이 목록에 없고 가상 응답·부분 적용이 숨음 | '처리 방식' 열(`TRADE_KIND`), 위험 상태가 있으면 인스턴스 적용·가상 응답 열을 기본으로 켠다 | R09 |
| P2 | 발송 규칙 검색 '설정 ID·이름' ≠ 목록 '규칙 ID·규칙 이름', 정책 편집 복귀 버튼 중복, 거래 상세 '이 거래의 로그'가 이름으로 조회 | 검색 이름 일치, 위쪽 복귀 하나만, 거래 코드로 조회 | search-column-scan |

검토서에 동의하지 않았거나 보류한 항목(04 U82 ⑨):
- **40개 화면 열 순서 일괄 재배치·Endpoint 2줄 배치:** U80에서 사용자가 정한 거래 목록 기본 열(SRC · SRC Endpoint · TGT · TGT Endpoint)과 겹친다. 사용자 확인 후 정한다.
- **'컬럼 설정 → 열 설정' 등 표시명 일괄 교체:** 검토서도 '사용자 승인을 거쳐'로 둔 권고다. 이번에는 바꾸지 않았다.
- **17종 상세·자식 시트 무손실 왕복:** 02 UI-48 계약은 이미 있다. 파일 해석·revision·부분 저장 방지는 서버 책임이라 검토 대역으로 합격을 만들지 않는다. D 단계 인수 시험(검토서 T11~T13)으로 둔다(**NOT RUN**).

이번 회차 시험(모두 Mock·정적 검사다. 실제 서버·DB 시험이 아니다):

| 검사 | 결과 |
|---|---|
| 새 회귀 `admin-review-flow.cjs`(검토서 재현 사례) | R01~R10 21건 PASS, 콘솔 오류 0(R06 파일 810행 = 목록 810건) |
| 전체 회귀 `run-all.sh` | 의도한 변경으로 2건 실패 후 시험 현행화: stats-flow drill 조건(거래 이름→거래 코드) → 65/65, ui-scenario-sim 감사 열 규칙(U80→U82) → issues 0. 그 밖 journal 13/13·rbac 159/159·record-flow 70/70·help-align 222/222·tcp-flow 41/41·protocol-16 85/85·execution 76/76·batch 78/78·u79 49/49·txlog-bell 37/37·tls-virtual 20/0, ui-walkthrough 36화면 콘솔 오류 0·가로 넘침 0, search-column-scan 불일치 0 |
| 정적 검사 | tsc 0, verify-select-codes 그룹 164·문제 0, verify-doc-links 0, verify-ui-boundaries 0, verify-db-trace PASS, verify-qa-closure 구조 PASS, `npm run build` 성공·운영 번들 누출 검사 0. 미실행: 17종 엑셀 왕복(T11~T13), 실제 브라우저 해상도·확대·키보드 매트릭스, Java 필요 구조 검사 |

**02 반영 항목(r156 마감 회차에 Word 반영 완료):**
- 02 거래 로그 조회 절: 목록 기본 열에 등록일시, 선택 열 Client ID, SRC·TGT 통신 설정 = '기록 당시 통신 설정 ID'(마우스를 올리면 당시 설정명), 요청시간 정렬은 날짜 포함.
- 02 거래 등록 관리 절: '처리 방식' 열, 등록일시 기본 열, 인스턴스 적용·가상 응답 열의 위험 시 기본 표시.
- 02 공통 목록 규격(UI-공통): 등록일시·수정일시 기본 표시, 등록자 기본 숨김, 표 설정 버전 2 이전, 동률 정렬 = 행 식별 키.
- 02 공통 이동 규격: 대상 상세 = 한 건 / 관련 N건 = 같은 조건 / 메뉴 열기 = 전체, 기간 전달·24시간 초과 안내, 받는 화면에 없는 조건 안내, 단일 상세 로더(로딩·오류·다시 읽기).
- 02 UI-48 엑셀: 파일 열 = 목록 열, 파일 행 = 검색 결과 전체, 업로드 파일 이어받기, GUIDE 시트 '범위·참고 열'.
- 02 ID 표준 부록: 0 거절, ALT-JOB·ALT-SCH, 통신 설정 순번 99 상한·재사용 금지, Adapter ID 안내 'ADH-번호 4자리'.
- 02 관련 화면 링크 표: Client·인증 이력·서비스 통제·관리자 계정·권한 그룹·인스턴스·통계의 연관 이동 대상과 조건.
- 02 알림 설정 관리 발송 규칙 검색 항목 이름(규칙 ID·규칙 이름).

## 0.1 2026-12-31 회차 — r152 아키텍처 정합성(U81)

스티어링 'r152 추가 아키텍처 및 설계 정합성 개선'(1~13절)을 반영했다. 결정은 04 U81(①~⑪)에 남겼다. 상세 로그 정책은 사용자가 권장안('최소 이력과 상세 분리')을 골랐다. 이미 동작하는 기능은 다시 만들지 않고, U75~U79가 세부 계약·DB·화면·도움말·시험에 실제로 반영됐는지를 다시 대조했다.

| 스티어링 절 | 반영 |
|---|---|
| 1. U75~U79 실제 반영 재확인 | 01·02·03 Word에 남아 있던 고정 역할 문장('SRC Adapter·TGT Adapter' 77곳), 예전 예시 ID(172곳 → 통신 설정 ID), 로그 OFF = 기록 없음 문장, '소속 거래' 문장을 고쳤다(01 17 · 02 40 · 03 24곳 직접 수정, 누락 0). 남은 'SRC Adapter'·'TGT Adapter'는 3개 문서 모두 0건이다. |
| 2. 통합 Adapter 역할·참조 | Adapter에 역할을 두지 않는다. 역할은 거래가 정한다. 같은 Adapter의 수신 설정을 SRC로, 송신 설정을 TGT로 한 거래에 함께 쓸 수 있다. 같은 통신 설정을 SRC·TGT로 함께 쓰는 것은 막는다(화면 검증 `channelPairError` 추가). 서버 검증 `TradeLinkValidator`의 순서(존재·환경·사용·리비전 → 기능↔역할(TCP Polling 예외) → 같은 설정 거절 → 자기 호출 → 순환 그래프 깊이 8, `TRADE_LINK_CYCLE`)를 core-engine §2.2.0에 정하고, 단건·복사·엑셀·이관·승인·동기화가 같은 검증기를 쓰도록 했다. |
| 3. Adapter ID | 새 ID는 `AD?-0001`~`9999`(접두어별)다. 동시 채번 충돌은 3회 재시도 후 409, 소진은 `ADAPTER_ID_EXHAUSTED`다. 예전 ID는 조회·수정·참조만 되고 이관은 원래 ID를 유지한다. 재번호는 없다. 화면 채번 함수도 소진 시 번호를 만들지 않는다(`nextId` → null). |
| 4. DB 무결성 | 새 테이블 없음. `config_reference.detail_key` = channel_key, `UQ(from_version_id, relation_kind, slot)`, 역방향 색인. 거래 저장은 Adapter 행 `FOR SHARE`, Adapter 변경은 `FOR UPDATE`로 참조 중 설정 삭제를 막는다. `endpoint_health`·`transaction_attempt`·`api_usage_*`에 channel_key 열, `operation_job`에 `UQ(kind, idempotency_key)`. 03 Word 표와 db-ui-mapping을 함께 고쳤다. |
| 5. 실시간·배치 통합 | 등록·적용된 거래 버전이 없으면 어떤 실행도 시작하지 않는다(실행 이력에 거절 사유). 공통 엔진과 실행 종류별 책임을 core-engine §8.2에 나눴다. 하나의 범용 상태 기계는 만들지 않는다. |
| 6. 로그 정책 | 최소 거래 이력(거래 ID·결과·시각·SRC·TGT·실행 ID 등)은 항상 기록한다. OFF·PLAIN·ENCRYPTED는 상세 로그에만 적용된다. 화면 이름은 '상세 로그 저장 방식'이다. 로그 설정 화면에 '최소 거래 이력: 항상 기록' 읽기 칸과 목록 안내를 넣었다. core-engine §2.9·A15, operational-ui-contract T01, 01 LOG-003/004, 02 로그 절을 고쳤다. |
| 7. 부분 무중단 반영 | 변경 분류 5종(표시 전용·정책·단일 설정·인증서·키·중단 불가피)과 분류별 반영·drain·이전 설정 보호를 core-engine §2.2.3에 정했다. 같은 설정의 운영 명령과 반영은 설정 단위 잠금으로 직렬화한다(명령은 거절, 반영은 최대 60초 대기 후 적용 실패). 중단이 불가피한 변경은 영향 거래 수를 미리 보인다. development-standards SD10. |
| 8. 상태 어휘 | 정상 · 일부 장애 · 장애 · 사용 중지 · 설정 없음 · 미관측 · 적용 실패 7종으로 통일했다('미확인' 폐지). 공통 코드 `CHANNEL_STATE`, 상태 배지, 도움말, 사용자 안내 용어를 맞췄다. Adapter 상태는 설정 상태에서 계산한다. |
| 9. 접속 테스트·운영 명령 | 접속 테스트는 Health를 바꾸지 않는다. 운영 명령은 기능별로 정한다: 재구동 = TCP Server·Kafka/RabbitMQ Consumer, 재접속 = HTTP/TCP Client·Producer·SFTP·JDBC, 명령 없음 = HTTP Server·로컬 파일(화면에 '운영 명령 없음'과 이유). 멱등 키·리비전 확인·충돌 거절·drain·인스턴스별 부분 결과·'전체'는 정상 인스턴스를 차례로 처리한다. |
| 10. 거래 ID 장기 DB 장애 | 부팅 세대 1자리 + 순번 4자리. 세대별 HWM을 DB와 로컬 fsync 파일에 함께 둔다. DB 장애 중에는 로컬 예약으로 계속 채번하고 둘 다 없으면 `TXID_HWM_UNAVAILABLE`로 새 거래를 거절한다. 급사·시계 역행(`TXID_CLOCK_SKEW`·`TXID_CLOCK_BEHIND`)·같은 인스턴스 ID 다른 호스트(`NODE_ID_IN_USE`)·DB 복구(`jag setup verify`)·돌아온 옛 노드·다중 인스턴스 재기동을 core-engine §8.3.1 표에 행으로 정했다. |
| 11. 관리 UI | Adapter 상세의 중복 거래 목록을 없애고 설정별 '사용 거래 N건' 링크로 바꿨다. 링크는 [거래 등록 관리]를 SRC/TGT 조건이 걸린 상태로 연다. 목록 건수는 서버 상한(100) > 개인 선택 > 공통 기본값(15) 순서다(`serverPageCap`, `LIST_PAGE_SIZE` 5~100). |
| 12. 승인 기술 | 기술·라이브러리 변경 없음. |
| 13. 전체 현행화 | 04 v7.2-r154(U81 행·Word 해시 줄), REQUIREMENTS r154(최신 결정 위치·D03 UA-19~UA-31), core-engine, development-standards, db-ui-mapping, admin-ui-architecture, operational-ui-contract, adapter-capacity, user-guide 용어(운영 상태·재접속·재구동·최소 거래 이력), guide 01 점검 목록, Quick Start 시드 계약 02 해시. 별도 원장은 만들지 않았다. |

이번 검수에서 고친 결함:
- **링크 조건 미적용:** 다른 화면에서 조건을 걸고 [거래 등록 관리]·[Adapter 관리]로 이동하면 조건이 무시되고 전체 목록(38행)이 보였다. 업무 화면 경로(App → DesignView → ConfigurationList → RecordsTable)가 링크 조건을 전달하지 않았다. 전달 경로를 이어 조건이 검색 칸에 채워진 채 열린다.
- Adapter 상세의 '이 Adapter를 쓰는 거래' 표가 [거래 등록 관리] 목록과 중복됐다. 설정별 사용 거래 링크로 바꿨다.
- HTTP Server·로컬 파일 설정에 연결 자원이 없는데 재구동·재접속 버튼이 있었다. 명령 없음과 이유를 보인다.
- 로그 설정 목록에 최소 이력이 계속 남는다는 안내가 없었다.
- Adapter 편집 안내의 'Server(수신)과' 조사와 '설정을 이름으로 골라 씀' 문구를 고쳤다(참조는 통신 설정 ID).

이번 회차 시험(모두 Mock·모델·정적 검사다. 실제 서버·DB 시험이 아니다):

| 검사 | 결과 |
|---|---|
| u79-flow(통합 Adapter·U81 화면) | 49/49. 새 항목 G01~G06: 중복 거래 표 없음·사용 거래 링크, 링크가 TGT 조건과 같은 건수로 [거래 등록 관리]를 엶, HTTP Server '운영 명령 없음', TCP Server 재구동·Client 재접속 각 1, 로컬 파일 명령 없음, 로그 설정 '최소 거래 이력'·'상세 로그 저장' |
| 전체 회귀 `run-all.sh`(25개) | 25개 모두 통과(첫 실행). stats-flow 64/64, journal 13/13, rbac 159/159, record-flow 70/70, account 16/0, lifecycle 12/0, help-align 222/222, align-scan 불일치 0, long-text-scan 19(검토 목록 — 늘어난 1건은 로그 설정 목록의 최소 이력 안내), search-panel-shots 48/0, guard 8/8, txlog-bell 37/37, search-column-scan 불일치 0, tls-virtual 20/0, clients-shot 6/0, tcp-flow 41/41, protocol-16-model 85/85, execution-model 76/76, batch-flow 78/78, u79-flow 49/49, verify-select-codes 문제 0, ui-walkthrough 화면 36·콘솔 오류 0·가로 넘침 0, ui-business-flows FAIL 0, ui-search-sync-check FAIL 0, ui-scenario-sim 메뉴 36·issues 0. 편집 안내 문구 수정 후 HTML을 다시 만들고 u79-flow를 다시 돌려 49/49 |
| 정적 검사 | `tsc --noEmit` 오류 0, `npm run build` 성공, leak-scan 0, verify-ui-boundaries 위반 0, verify-doc-links 문서 24 · 링크 507 · 문제 0, verify-select-codes 그룹 163 · 문제 0, verify-db-trace PASS, verify-qa-closure PASS(exit 0), Word validate 3/3(문단 수 01 1,892 · 02 15,420 · 03 1,660 불변), `*.md` 검토 계정 비밀번호 0건 |
| 원장 | 01·02·03 Word 문구가 바뀐 기능 조건 15개(LOG-003·LOG-004·API-011·TGT-008·OPS-002 등)와 02 행위 5개(ADP-08·ADP-09·AHI-05·LOG-06·LGC-10)의 원문·해시를 재고정했다. **판정 변경은 0건**이다(387단위, PASS 14, 잔여 373). |

미실행·개발 인수 대상(**NOT RUN**): `TradeLinkValidator` 순환·동시 저장 잠금, Adapter ID 동시 채번·소진, `config_reference` 제약, 부분 반영 직렬화·drain, 운영 명령 멱등·부분 결과, 거래 ID HWM·장기 DB 장애·시계 역행·DB 복구는 서버·DB가 있어야 확인된다. REQUIREMENTS D03 UA-19~UA-31로 개발 인수한다. `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py`는 Java 소스 트리가 있어야 돈다. Word 렌더링 확인은 LibreOffice가 없어 하지 않았다.

## 0.2 2026-12-31 회차 — 통신 설정 ID(U80)·표준 용어·목록 정리

사용자 지적: Server/Client 설정이 섞여 보임, 프로토콜별 옵션이 안 보임, 거래 목록에서 어디서 받아 어디로 보내는지가 안 보임(URI '미확인'), 목록에 통신 설정 이름이 길게 보임, '수신 경로·송신 경로'는 표준 용어가 아님, 화면이 복잡함. 결정은 04 U80에 남겼다.

| 구분 | 반영 |
|---|---|
| 통신 설정 묶음 | Adapter 편집 화면이 수신 계열(Server 등)을 위, 송신 계열(Client 등)을 아래에 모은다. 묶음마다 개수·[＋ 추가]·빈 상태 안내를 둔다. 나중에 Server를 추가해도 위 묶음에 들어간다. 상세·운영 표도 같은 순서다. |
| HTTP 세부 값 | 그동안 HTTP 설정은 연결 보안만 있었다. Server에 요청 한도(본문·헤더·유휴 종료·HTTP 버전)와 접근 통제(허용 IP/CIDR, 값 추출 항목으로 정하는 요청 허용 조건)를 추가했다. Client에는 연결·읽기 제한 시간, 대상 서버별 연결 풀·분배, 상태 확인(연결·HTTP 경로·정상 코드), 송신 인증(헤더 전달·API Key·Basic·OAuth)을 추가했다. 검증 규칙: HTTP/2·API Key·Basic·OAuth는 HTTPS에서만, 상태 확인 주기 > 제한 시간, 허용 조건 8개 이하·중복 금지, 비밀 참조 필수. 인증서·CA·브로커 계정은 텍스트 입력 대신 키·인증서 관리의 용도별 자산을 고른다. 공통 코드 `HTTP_VERSION`·`HTTP_HEALTH`·`SEND_AUTH`. TCP·Kafka·RabbitMQ·파일·JDBC 세부 값은 기존 설정이 보이는 것을 확인했다(TCP 중복 '응답 대기' 칸은 하나로 정리). |
| 통신 설정 ID | 설정마다 `ADH-0001-IN01`·`ADH-0010-OUT01` 형식의 ID를 붙인다. 방향별로 한 번 배정하고 다시 쓰지 않는다. 목록·대시보드 상태 표는 ID만 보이고 설정명은 마우스를 올리면 보인다. ID로도 검색된다. 상세·편집 카드·통신 설정 운영 표는 ID와 설정명을 함께 보인다. 거래 통계는 내부 키(`ADH-0001#c-1`) 대신 ID로 집계·표시한다. |
| 표준 용어 | '수신 경로'·'송신 경로'·'연계 경로'를 모든 화면·도움말·02/03 Word·안내서에서 없앴다. 목록은 SRC · SRC Endpoint · TGT · TGT Endpoint, 요약 열은 'SRC → TGT', HTTP 입력 칸은 '수신 URI'·'대상 URI'다. |
| 거래 등록 관리 목록 | 기본 열 = 거래 코드 · 거래 이름 · SRC · SRC Endpoint · TGT · TGT Endpoint · 프로토콜 · 사용 상태 · 수정일시. 실시간은 `POST /v1/orders → /orders/create`, TCP는 `전문 0101 → 대상 서버`, 배치는 `DB erp_order → DB dw_order`처럼 보인다. 값이 없으면 '미확인' 대신 '—'다. 응답 제한 시간은 TGT 설정 값(없으면 '공통 정책')이다. 변경 후보·인스턴스 적용·가상 응답·수정자·등록자·등록일시는 [컬럼 설정]에서 켠다. |
| 정리(불필요 정보) | 모든 목록의 등록자·등록일시, 이력 목록의 등록일시(발생 시각과 중복)를 기본 숨김으로 바꿨다. 스케줄 목록의 캘린더·수정자도 기본 숨김이다(다음 실행이 캘린더를 반영). Adapter 목록은 '통신 설정 ID·주소' 열로 바꿨다. '일부 장애'가 상태 배지로 보인다. Adapter 상세의 설정별 구역 2개(예: '요청 한도'·'연결 보안')를 설정당 1개로 합치고 부제에 묶음 이름을 보인다. |
| 이번 검수에서 고친 결함 | <br>• Adapter 상세 '이 Adapter를 쓰는 거래'가 0개였다(사용 거래 수는 24). 표본·배치 거래를 빠뜨렸다. <br>• 거래 목록의 수신 경로·응답 제한 시간이 '미확인'이었다. <br>• 다른 사람의 거래 신청을 누구나 [신청 취소]할 수 있었다. 서버(검토 대역)가 신청자를 확인해 거절하고 반려를 안내한다. <br>• 거래 로그의 배치 행 SRC Endpoint가 '배치 · 스케줄'이었다. 거래 목록과 같은 값으로 맞췄다. <br>• 목록 검색 투영 `routeTarget`(TGT 열 첫 토큰)이 TGT 열 분리로 쓸모없어져 지웠다. |
| 권한별 조치 점검 | 관리자·운영자·개발자로 승인/반려, 신청 취소, 접속 테스트, 재접속, 수정·복사등록·사용 중지를 눌러 봤다(`role-actions.cjs`). 개발자는 승인·반려·운영 조치·Adapter 수정이 비활성이며 이유가 보인다. 관리자·운영자는 활성이다. 재접속은 사유 2자 이상을 쓰기 전까지 비활성이며 이유가 보인다. 사용 중인 Adapter의 사용 중지는 참조 건수와 함께 비활성이다. |
| REQUIREMENTS 개발 준비도 | 'REQUIREMENTS.md 참조해서 진행' 한 줄로 순서가 흔들리지 않게 고쳤다. <br>• §2에 우선순위 규칙을 넣었다: §0.1 단계 0~7이 단일 순서이고 단계 A/B는 끝나 다시 개발하지 않는다. <br>• 정본 전달 기준의 'ROOT ZIP' 문구가 현재 방식(로컬 ROOT, ZIP 금지)과 어긋나 고쳤다. <br>• 최신 결정 위치 목록에 빠졌던 U68을 넣고 U80(D03·I2·I7·DB·UI)을 넣었다. <br>• D03 제목에 TCP를 넣고, 수용 시험 UA-15~UA-18을 더했다. |
| 정본 | 04 U80 신설, v7.2-r153. REQUIREMENTS, core-engine §2.2.0(통신 설정 ID·HTTP 세부 값), admin-ui-architecture(용어·ID 표시·목록 기본 열·편집 묶음), db-ui-mapping(`seq`·방향별 최대 순번, 새 테이블 없음), user-guide 용어, guide 04, 화면·열 도움말. 02 Word 33곳·03 Word 1곳 용어 교체(문단 수 불변, validate 2/2). |
| 원장 | 02·03 원천 해시, C259~C261 계약 해시, Quick Start 시드 계약의 02 해시를 재고정했다. 조건 이동·문구 변경은 0건이고 **판정 변경도 0건**이다(387단위, PASS 14, 잔여 373). |

이번 회차 시험(모두 Mock·정적 검사다. 실제 서버·DB 시험이 아니다):

| 검사 | 결과 |
|---|---|
| 전체 회귀 `run-all.sh`(25개) 첫 실행 | 20개 통과, 5개 실패(stats-flow 62/63, record-flow 중단, tcp-flow 40/41, batch-flow 1건, u79-flow 44/45, ui-scenario-sim CHECK 22). 모두 이번 변경으로 기대값이 바뀐 시험이다(통계 행 = ID, 다른 사람 신청 취소 거절, 대시보드 ID 표시, 상세 구역 합침, 등록자·등록일시 기본 숨김). 상세 구역 합침으로 묶음 이름이 사라진 점은 화면 결함으로 보고 부제에 되살렸다. |
| 수정 후 재실행 | stats-flow 64/64, record-flow 70/70, tcp-flow 41/41, batch-flow 78/78, u79-flow 45/45, ui-scenario-sim issues 0, ui-walkthrough 화면 36·콘솔 오류 0·가로 넘침 0, ui-business-flows 전부 PASS, ui-search-sync-check 전부 PASS, help-align 222/222, txlog-bell 37/37, search-column-scan 불일치 0, verify-select-codes 문제 0 |
| 첫 실행부터 통과 | journal 13/13, rbac 159/159, account 16/0, lifecycle 12/0, align-scan 0, long-text-scan 18(검토 목록), search-panel-shots 48/0, guard 8/8, tls-virtual 20/0, clients-shot 6/0, protocol-16-model 85/85, execution-model 76/76 |
| 화면 점검 | 36개 화면 스크린숏(`sweep.cjs`): 콘솔 오류 0, 목록 '미확인' 칸 1(인증 이력의 실제 미확인 결과 값). 가로 스크롤: 거래 로그(열이 많아 설계상 스크롤, 거래 ID 고정 열), 거래 등록 관리 0(수정자 기본 숨김 후). 스케줄은 캘린더·수정자 기본 숨김으로 정리했다. |
| 정적 검사 | `tsc --noEmit` 오류 0, `npm run build` 성공, leak-scan 0, verify-ui-boundaries 위반 0, verify-doc-links 문서 24 · 링크 504 · 문제 0, verify-db-trace PASS, verify-qa-closure PASS(exit 0), Word validate 2/2 |

미실행: `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py`는 Java 소스 트리가 있어야 돈다(**NOT RUN**). Word 렌더링 확인 NOT RUN(LibreOffice 없음). 신청 취소 버튼은 목록 행에 신청자 로그인 ID가 없어 화면에서 미리 비활성으로 만들지 못하고 서버 거절로 막는다. 실제 제품은 신청 목록 응답에 신청자 ID를 넣어 버튼도 비활성으로 보이게 하는 것을 D06에서 확인한다. HTTP 세부 값·통신 설정 ID 배정·순번 재사용 금지의 서버 검증은 UA-15~UA-18 개발 인수 대상이다.

## 0.3 2026-12-31 회차 — 통합 Adapter(U79)

| 구분 | 반영 |
|---|---|
| 메뉴 (U79 ①) | [SRC Adapter 관리]·[TGT Adapter 관리]를 '거래 연계 관리' 바로 아래 업무 화면 **[Adapter 관리]**(메뉴 ID `adapters`, 탭 없음) 하나로 합쳤다. 메뉴는 36개가 됐다. `adapters-tgt` 참조를 권한 표·메뉴 관리(2단계)·이관 대상 코드(`ADAPTER`)·동기화 경로·엑셀 정책·감사 열·도움말·자동 통제 패널·검토 Mock에서 모두 지웠다. |
| 모델 (U79 ②~④) | Adapter 하나는 프로토콜 계열 하나다. 기능별 **통신 설정**(Server·Client·Consumer·Producer·데이터 조회·데이터 반영 등)을 0..N개 가진다. 송신 설정은 대상 서버 1:N이다. 설정마다 바꿀 수 없는 내부 키와 운영자가 보는 설정명이 있다. 참조는 'Adapter ID · 설정명'이다. 새 ID는 `AD`+프로토콜 문자+`-0001`이다(ADH·ADT·ADK·ADR·ADS·ADF·ADJ). 기존 ID는 그대로 유효하다. |
| 거래 선택 (U79 ⑤) | 거래는 SRC Adapter → SRC 통신 설정(수신 계열), TGT Adapter → TGT 통신 설정(송신 계열)을 명시해서 고른다. 자동 선택은 없다. 설정을 고르지 않으면 저장할 수 없다. 배치 거래 SRC·TGT 선택지도 방향·프로토콜로 거른 통신 설정이다. TCP Polling의 SRC가 TCP Client인 것은 예외로 둔다. 같은 SRC 설정의 경로 충돌, 수신 포트 충돌, 설정명 중복, 자기 호출을 막는다. |
| 접속 테스트 | Client 설정에 **[접속 테스트]**를 두었다. 승인 신청 전에 설정 형식을 검사한 뒤 대상 서버마다 연결을 시험한다. 형식이 틀리면 연결하지 않는다. 서버별 실패는 따로 표시한다. 결과는 기록만 하고 설정을 바꾸지 않는다. |
| 재접속·재구동 | Adapter 상세에 [통신 설정 운영] 패널을 두었다. Server 설정은 **재구동**, 나머지는 **재접속**이다. 대상 인스턴스(전체 = 차례로 전달)를 고르고 사유를 쓰면 바로 전달한다. 승인 없는 운영 명령이며 설정값은 바뀌지 않는다. 권한은 `adapters:operate`, 접속 테스트는 `adapters:connection-test`(edit)다. 사용 중인 설정은 사용 중지할 수 없다. |
| 관측 (U79 ⑦) | 거래 로그·검색은 'SRC 통신 설정'·'TGT 통신 설정'(앞부분 일치)이다. 거래 통계는 SRC·TGT 통신 설정과 **Adapter(역할 무관)** 기준이 있다. 대시보드 상태 표에는 **역할 기준 / Adapter 기준** 전환이 있다(Adapter 기준: 모두 장애 = 장애, 일부 장애 = 주의). 송신 통신 설정별 TPS가 있다. 호출량·서비스 통제·알림의 대상은 송신 통신 설정이다. Callback은 HTTP Client 설정이다. |
| 도움말 | 화면 도움말(Adapter 관리 전면 개정, 거래 로그·통계·거래 등록·배치 거래·대시보드·통신 정책)을 고쳤다. 열 도움말(통신 설정·SRC/TGT 통신 설정·설정명·'설정명·연결 주소'·운영 상태·대시보드 역할/상태)과 TLS 키 안내, 사용자 매뉴얼(용어·첫 거래·운영·장애 대응), README·AGENTS도 고쳤다. |
| 이번 검수에서 고친 결함 | <br>• 거래 로그 표 CSS가 예전 열 이름('API 이름'·'API ID'·'SRC Adapter')을 가리켜 거래 이름 열이 96px로 줄었다. 열 이름을 현행으로 맞추고 SRC·TGT 통신 설정 열을 150px로 넓혔다. <br>• Adapter 목록에 목록 열이 없는 검색 조건('설정명·연결 주소')이 있었다. 같은 이름의 선택 열(기본 숨김)을 추가해 '검색 조건 = 목록 열' 규칙을 지켰다. <br>• 운영 명령 대상 선택 상자에 하드코딩 선택지가 있어 '전체'(안내 항목)로 바꿨다. <br>• 문서 입력 중 통신 설정 펼침이 접히던 문제를 고쳤다. <br>• 수신 포트 충돌 문구의 조사를 고쳤다. |
| 정본 | <br>• 04 U79 신설(①~⑪), v7.2-r152, Word 해시 줄 <br>• REQUIREMENTS(최신 결정 위치, D03 UA-01~UA-14) <br>• 01·02·03에 각 1문단을 삽입했다(01 1,892 · 02 15,420 · 03 1,660 문단). 02의 메뉴·경로·제목도 바꿨다. `validate.py` 3/3 통과 <br>• Quick Start 시드 계약(02 해시, `adapterModel`) <br>• core-engine §2.2.0, runtime §2.6, db-ui-mapping(통신 설정 원천 매핑, 새 테이블 없음), admin-ui-architecture(통합 Adapter 화면), development-standards, adapter-capacity, configuration, ui-coverage, guide 00·01·03·04, user-guide |
| 원장 | 01 문단 삽입으로 밀린 기능 조건 74개, 문구가 바뀐 1개(TGT-008, 'SRC/TGT 통신 설정 검색'), 02 행위 16개(MON-02 표 문구 포함), C260·C261 계약 해시, `r140-protocol-scope-result.json` 조건 3개의 원문·해시를 재고정했다. **판정 상태 변경은 0건**이다(387단위, PASS 14, 잔여 373). |

이번 회차 시험(모두 Mock·모델·정적 검사다. 실제 서버·DB 시험이 아니다):

| 검사 | 결과 |
|---|---|
| 전체 회귀 `run-all.sh`(25개) | 첫 실행에서 7개가 실패했다. stats-flow 61/63, rbac-flow 157/159, txlog-bell-flow 34/37, search-column-scan 불일치 1, verify-select-codes 12, ui-search-sync-check 시간 초과, ui-scenario-sim CHECK 1. 원인은 메뉴 수 변경, 라벨 변경, 거래 로그 CSS 결함, 검색 = 목록 열 위반, countList 검사 미지원, 시험 포트가 ADH-0001과 충돌(포트 충돌 검사가 정상 동작함), 거래 신규 등록 유형 선택 메뉴 미처리였다. 고친 뒤 재실행 결과: stats-flow 63/63, rbac-flow 159/159, txlog-bell-flow 37/37, search-column-scan 불일치 0, verify-select-codes 0, ui-search-sync-check 14/14, ui-scenario-sim 문제 0(메뉴 36) |
| 첫 실행 통과 | journal 13/13, record 70/0, account 16/0, lifecycle 12/0, align-scan 0, search-panel-shots 48/0, guard 8/8, tls-virtual 20/0, clients-shot 6/0, tcp-flow 41/0, protocol-16-model 85/85, execution-model 76/76, batch-flow 78/78 |
| 마지막 수정 후 재실행 | u79-flow 45/45, help-align-flow 222/222, align-scan 0, ui-walkthrough 화면 36 · 콘솔 오류 0 · 가로 넘침 0, ui-business-flows 전부 PASS(F01~F12·F99), long-text-scan 목록 18(검토용 목록이며 실패가 아님) |
| 정적 검사 | `tsc --noEmit` 오류 0, `npm run build` 성공, leak-scan 0, verify-ui-boundaries 위반 0, verify-doc-links 문서 24 · 링크 504 · 문제 0, verify-db-trace PASS, verify-qa-closure PASS, Word validate 3/3 |

미실행: `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py`는 Java 소스 트리(`src/main/java/io/utililabs/jag`)가 있어야 돈다. 설계 단계라 아직 없어 **NOT RUN**이다. Word 렌더링 확인도 NOT RUN이다(LibreOffice 없음). Word 그림은 아직 예전 SRC/TGT 화면이다. 접속 테스트·재접속·재구동은 화면과 Mock 계약만 있다. 실제 연결·명령 전달과 UA-01~UA-14는 D03 개발 인수 대상이다.

## 0.4 2026-12-31 회차 — 거래 단일 모델(U76)·제품명 Java Application Gateway(U77)·목록 기본 건수(U78)

| 구분 | 반영 |
|---|---|
| 'API' → '거래' (U76 ①③) | 메뉴·화면·도움말·문서의 업무 대상 표기를 '거래'로 바꿨다: 거래 통계, 거래 연계 관리, 거래 관리, 거래 등록 관리, 거래 신청 내역, 거래 정책 관리, 승인 관리 '거래 신청 승인'. 등록 항목 라벨은 **거래 코드**다('거래 ID'는 거래 로그의 건 ID라 분리). ID는 `TRX-시스템-4자리`이고 배치 거래는 `JOB-`를 유지한다. 내부 계약은 바꾸지 않았다: 라우트 `apis`·`jobs`, 코드 값 `API`·`JOB`, 권한 메뉴 ID, DB `api_*`·`job_*`, 오류 코드 `API.*`, 기능 ID `JAG-API-*`. HTTP 인터페이스를 뜻하는 API(관리 API·Run API·API Key·API Gateway 모듈)도 그대로 둔다. 기계 치환 뒤 문맥을 검토했고, 잘못 바뀐 식별자(`OBJECT_KIND.API` 등)는 되돌렸다. |
| 모든 거래를 한 목록에서 (U76 ②) | [거래 등록 관리]에 탭이 없다. 실시간 거래와 배치 거래가 한 목록에 보인다(처리 방식 '배치 · 실행 방식'). [＋ 신규 등록]은 거래 종류 선택 메뉴다(공통 `CreateChoice`). 행을 누르면 그 종류의 상세가 열리고, 닫기·저장·취소 뒤 목록으로 돌아온다. 배치 거래 입력은 메뉴·메뉴 관리·권한 표에 따로 나오지 않는다. [거래 등록 관리]의 위치와 권한을 쓴다. 배치 거래 입력 창이 예전 '설정 및 적용 상태' 운영 화면으로 열리던 결함을 고쳤다(`App.route`가 하위 화면에서 운영 화면 상태를 물려받지 않음). 창 제목은 '배치 거래 등록'이다('거래 등록 등록' 중복 제거). |
| 거래 우선·거래 로그 (U76 ⑤) | 실행은 등록·적용된 거래에만 일어난다. 스케줄 대상 선택지는 등록 거래 목록이고, 비어 있으면 '먼저 등록' 안내가 보인다(공통 `SpecFields`, 등록 목록을 참조하는 모든 선택 상자에 적용). 배치 거래의 각 실행(스케줄·수동·On-Demand·Polling·재처리)은 거래 ID로 [거래 로그 조회]에 실시간 거래와 한 목록으로 남는다. 요청 일시 역순(최신 먼저)이다. 건너뜀 회차는 거래가 아니어서 실행 현황에만 남는다. 계약: core-engine §8 '거래와 배치 거래의 구분', admin-ui-architecture '배치 거래 실행 화면', REQUIREMENTS J3. |
| 메뉴 순서·용어 (U76) | 거래 실행 관리 = 스케줄 관리 → 실행 현황 조회 → 영업일 캘린더 관리. 배치 관련 도움말·확인 문구·열 이름에 남은 '업무 ID/업무 이름/이 업무'를 '거래 코드/거래 이름/이 거래'로 정리했다. '업무일자'(데이터 기준일)는 뜻이 달라 유지한다. 배치 Adapter 설명에 남아 있던 FTP(U72에서 제외)도 지웠다. |
| 목록 기본 15건 (U78) | 모든 목록(공통 표·거래 통계 표)이 15건 선택 상태로 열린다. 기본값과 선택지는 공통 코드 `LIST_PAGE_DEFAULT`(DEFAULT 표시 이름 = 15)·`LIST_PAGE_SIZE`(10·15·20·50·100)가 정한다. [공통 코드 관리]에서 바꾸고 [적용]하면 이후 여는 모든 목록에 적용된다. 검증은 5~500 정수, 선택지 안의 값, DEFAULT 미사용 불가다. 사용자가 직접 고른 건수만 개인 선호로 남는다. 고른 적 없는 목록은 0('기본값 따름')으로 저장한다. 예전 저장값은 화면을 열기만 해도 건수가 저장돼 '직접 고름'과 구분되지 않았다(사용자 화면이 10건으로 열린 원인). 그래서 검토 저장 키를 v4로 올려 한 번 비웠다. |
| 제품명 (U77) | Java Application Gateway(자바 애플리케이션 게이트웨이, 기업용 통합 연계 미들웨어)를 README 대문·소개, 대문 그림(`build-diagrams.py` 재생성), 로그인·화면 바닥글, 01~03 표지·본문, AGENTS·REQUIREMENTS·docs에 적용했다. README 콘솔 화면 4장(대시보드·거래 로그 상세·거래 통계·설정 적용 이력)은 현재 화면으로 다시 찍었다. 바꾸지 않은 것: `io.utililabs.jag`, `admin-ui/`, `jag.war`, 요구 ID, DB 테이블·컬럼, 관리 API 경로, `jag.*`, 권한 코드, 거래 ID 체계, main/develop, 기능 모듈 ID, 시스템 표시명 `JAG(GateWay)`. |
| 저장소 (U77 후속) | 사용자가 GitHub 저장소 이름을 `UtiliLabs/java-application-gateway`로 바꿨다. 확인한 것(읽기 전용): 이름, 공개 범위 PUBLIC, 기본 브랜치 main, 원격 main `4a9b71e`·develop `c1fbc2c`(바꾸기 전 기록과 같음), Actions는 GitHub 관리형 Dependency Graph 1개. 로컬 origin은 이미 새 주소여서 바꾸지 않았다. 로컬 폴더명 `java-api-gateway`는 지시대로 유지했다. 파일 안에 하드코딩된 저장소 URL은 없다. Commit·Push·브랜치 작업은 하지 않았다. |
| Word 01~03 | 표지·본문을 다시 치환했다. 앞선 치환은 run 단위라서 'API'가 서식 run으로 쪼개진 곳(02에서 약 1,200곳)을 놓쳤다. 이번에는 서식이 같은 run을 병합(`merge_runs.py`)한 뒤 치환했다. 그 결과 02의 업무 대상 'API'가 약 1,200곳에서 보호 표기(관리 API·API Key·`JAG-API-*`·`→API` 추적·코드 값) 중심으로 줄었다. 탭 시절 표기('[거래 등록 관리 > 배치 거래]')와 '기본 10건'·화면별 표본 페이지 수도 고쳤다. 문단 수는 그대로다(01 1,891 · 02 15,419 · 03 1,659). 세 문서 모두 `validate.py` 통과다. 렌더링 확인은 이 환경에 LibreOffice가 없어 **NOT RUN**이다. |
| 정본 | <br>• 04 U76(단일 목록·거래 우선·거래 로그로 개정)·U77(저장소·로컬 폴더 후속 반영)·U78 신설, Word 해시 줄(01 `21738155…` · 02 `fd3ddcf8…` · 03 `4d9f7186…`), Quick Start 시드 계약 해시 <br>• REQUIREMENTS v7.2-r151(제품 줄, 최신 결정 위치 U76~U78, J3 수용 조건, 목록 15건) <br>• core-engine §8, admin-ui-architecture, development-standards, README·AGENTS |

시험: 이 회차 변경은 같은 날 §0(U79) 반영 후 최종 소스에서 함께 다시 시험했다. 결과는 §0 표가 대신한다.

미실행: `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py`는 Java 소스 트리(`src/main/java/io/utililabs/jag`)가 있어야 돈다. 설계 단계라 아직 없어 **NOT RUN**이다. Word 렌더링 확인도 NOT RUN이다(LibreOffice 없음). MI-01~17의 실제 다중 노드·DB 장애 주입 시험은 단계 3 개발 후 실행한다.

## 0.5 2026-12-31 회차 — 연계 업무 확장(U69~U73)·다중 인스턴스 실행 권위(U74)·r149 아키텍처 재검토(U75)

| 구분 | 반영 |
|---|---|
| 연계 업무·기능 모듈 (U69·U71) | 파일(SFTP·로컬)·JDBC DB to DB·EDI·TCP Polling·스케줄·영업일 캘린더·수동/On-Demand·선행/후행·재처리를 같은 공통 실행 엔진 하나로 설계했다([핵심 엔진 §8](../reference/core-engine-design.md#8-거래-실행-계약--처리-단계파일db스케줄재처리-04-u69u89)). 새 메뉴는 [연계 업무 관리]·[스케줄 관리]·[영업일 캘린더 관리]·[실행 현황 조회]다. 설치에서 켜지 않은 기능 모듈은 Bean·스레드·메뉴·입력이 0이다. |
| 거래 ID·FTP·Camel (U70·U72·U73) | 거래 ID 형식을 하나로 정했다(U70). FTP는 범위에서 뺐고 SFTP만 둔다(U72). HTTP가 아닌 송수신(TCP·Kafka·RabbitMQ·SFTP·로컬 파일)은 Apache Camel 공식 Component로 바꿨다(B안, U73). U59 표의 '메시징 Spring Kafka·AMQP 직접'은 U73이 대체한다. |
| 다중 인스턴스 실행 권위 (U74) | 모든 인스턴스가 스케줄러를 돌린다. 같은 회차·같은 업무는 PostgreSQL `job_run` 한 행이 소유한다. 장치는 다음과 같다. <br>• 실행 키 `UQ(job_id, run_key)`, 동시 실행 슬롯 부분 고유 색인 <br>• 임대 30초, Heartbeat 10초(노드별 한 문장) <br>• 세대 번호(fence), 인계는 임대 + 5초 뒤 CAS(이전 boot 확인)로만 <br>• 체크포인트부터 재개하고 처음부터 다시 하지 않는다 <br>• 겹침 정책(건너뜀 기본·대기 1건·병렬 2~8)은 업무에만 둔다. 수동·On-Demand·재처리도 같은 검사를 받고 409로 막힌다. <br>Quartz 클러스터·ShedLock·Camel 클러스터 정책·Redis/etcd는 제외했다. 세대 번호가 외부 부작용을 막지 못하는 한계는 송신 의도·송신 관문·결과 불명으로 정직하게 적었다([§8.2.1](../reference/core-engine-design.md#821-다중-인스턴스-실행-권위--같은-업무는-한-곳에서만-04-u74), 03 §6.3.3, 검증 시나리오 MI-01~17). |
| r149 재검토 (U75) | A01~A16 지적을 모두 반영했다(04 U75 행에 지적별로 기록). OAuth Code+PKCE 1차 인수 조건, Heartbeat 만료 소유자 소생 차단, 생성 SAVEPOINT·CHECK, 거래 ID 미래 구간 예약(`TXID_CLOCK_BEHIND`), 16개 조합 문구, PoC 11관문 + P12·P13 별도, 목록 10건, 저널 키 단일화, Camel readLock 한계·IdempotentRepository 확정 시점, API 대상 스케줄 송신 의도, 무중단·무유실 표현 정정, 자원 표 Camel·Netty 행, Spring Cloud 2025.1.2 이상. 실시간 무결성(§4)은 이미 반영되어 있어 고치지 않았다. |
| 독립 재검수 추가 종결 | <br>• On-Demand 멱등 표 `run_request_idem`은 `job_run.run_key`·`request_digest`와 같은 사실을 두 번 저장하는 이중 권위라 폐지했다(core-engine §8.15, runtime migration 대역, U69 ⑩ 주석). <br>• DB 추적 도구가 03 §6.3.3의 문단형 신규 표를 세지 못하던 문제를 고쳤다. 물리 원천이 53 → 59가 되었다(`job_run`·`job_run_event`·`schedule_fire`·`job_run_record`·`job_run_file`·`job_record_key`). |
| 실행 현황 사용성 | <br>• 실행 상태 배지: 실행 중·대기·부분 성공·재처리 대기·중지 요청·건너뜀. <br>• 목록은 시작일시 역순이다. 업무일자(그 실행이 처리하는 업무 기준일)와 시작일시(실제 시작 시각)를 열 도움말로 구분한다. 실패 열 이름은 '실패·미확인 건수'다. <br>• 15분 반복 같은 스케줄 상세: '오늘 실행 N회 · 성공 a · 실행 중 b · 확인 필요 c' 요약과 최근 실행 10건 표. 실행 ID를 누르면 그 실행의 레코드·파일 결과로 간다. <br>• 업무 상세: 처리 흐름을 원천 순서로 보이고, 최근 상태는 실행 중인 건을 먼저 보인다. <br>• 실행 상세: '실행 소유권·인계 이력'(소유 세대·장애 인계 횟수·마지막 Heartbeat·막은 실행). 내부 용어 epoch는 화면에 남기지 않았다. |
| 정본 | <br>• 04 U74·U75 행, Word 해시 줄(01 `06977b48…` · 02 `77feca9d…` · 03 `76dddf16…`), Quick Start 시드 계약 해시 <br>• REQUIREMENTS v7.2-r150(J3·D05·PoC·목록 10건) <br>• 01 MSG-11·메뉴 수 문구, 02 U74·반복 실행·업무일자 설명, 03 §6.3.3·SCP-006·저널 키·`txid_reserved_until`(세 docx `validate.py` 통과) <br>• core-engine·runtime·admin-ui-architecture·README·AGENTS |

이번 회차 시험(모두 Mock·모델·정적 검사다. 실제 DB·노드·브로커·서버 시험이 아니다):

이 회차 변경은 같은 날 §0.3(U76~U78)·§0.2(U79) 반영 후 최종 소스에서 함께 다시 시험했다. 결과는 §0.2 표가 대신한다(이 회차만 따로 측정한 값은 적지 않는다).

미실행(설계 단계라 대상이 없다): `verify-design-contract.py`·`verify-memory-first-design.py`·`verify-module-blueprints.py`는 Java 소스 트리(`src/main/java/io/utililabs/jag`)를 읽는다. 아직 없어 **NOT RUN**이다. MI-01~17의 실제 다중 노드·DB 장애 주입 시험은 단계 3 개발 후 실행한다.

## 0.6 2026-12-30 회차 — 1차 통합 범위(U66)·명령코드별 값 검증(U67)·프로토콜 공통 표시(U68)

| 구분 | 반영 |
|---|---|
| 1차 단일 범위 (U66) | 2차·후속 항목을 쪼개지 않고 1차로 편입했다: HTTP/HTTPS·TCP·Kafka·RabbitMQ **16개 조합**, TCP SRC/TGT(Netty 4.2 NIO), OAuth Authorization Code+PKCE·Refresh 회전·PUBLIC Client·업무 IdP, 서버 파일 로그 원격 내려받기. 기간 통계는 API 사용 통계로 이미 1차다. UDP·자체 브로커·금융기관 전용 프로토콜·범용 전문 변환·스크립트·자체 TLS/CA·TCP 터널링·부하 시험 도구는 범위 밖이다. |
| TCP 설계 | 별도 문서·엔진·메뉴 없이 기존 구조에 넣었다. [핵심 엔진 §2.2.1](../reference/core-engine-design.md#221-메시징-adapter-실행-계약-c255256) 16행 조합표, [§2.2.2](../reference/core-engine-design.md#222-tcp-adapter-실행-계약-04-u66) TCP 계약(전문 경계·최대 길이 선검사·연결당 1건·거래 ID 매핑·연결 세대 fence·결과 불명·재연결·Heartbeat·CIDR·TLS·오류 응답 전문), [런타임 §3.6](../reference/runtime-architecture.md#36-tcp-업무-중계--camel-nettynetty-42-nio-04-u66u73) 기술 비교. DB는 기존 typed 설정을 그대로 쓴다. |
| TCP 화면 | Adapter 관리의 TCP 통신 설정(`review/TcpFields.tsx`·`tcp-model.ts`), API 등록의 전문 코드, 거래 로그 상세의 연결 ID·16진수/문자 보기, 엑셀 열, 도움말. 조합 검증은 `validateCombination` 하나로 저장·적용에 공통 적용한다. |
| 명령코드별 값 검증 (U67) | [값 검증 관리] 하나로 4개 프로토콜을 검증한다. 명령코드 항목(값 추출 항목) → 규칙마다 적용 명령코드, 검사 유형 8종(필수·허용값·데이터 타입·정확한 길이·길이 범위·정규식 RE2·복합 AND/OR·CEL 고급), 길이 단위 문자/byte, 적용 조건. CEL은 자동 생성되어 읽기 전용이다. [샘플 시험]은 같은 추출 정의로 규칙별 통과·실패·해당 없음과 첫 실패의 프로토콜별 처리를 보인다. 실패하면 TGT로 보내지 않는다: HTTP 400 · TCP 오류 응답 전문(`{CODE}`) · Kafka DLT · RabbitMQ DLQ. 계약은 [핵심 엔진 §2.6.1](../reference/core-engine-design.md#261-명령코드별-값-검증--4개-프로토콜-공통-04-u67), 저장은 03의 기존 `cel_script`·`cel_rule` 논리 문서다. |
| 거래 로그 조회 | 소요시간은 단위 없는 초 값(예: 0.043)이다. 거래 구분은 기본 숨김이며 컬럼 설정에서 켠다. 열 이름이 바뀌어 열 설정 저장 키를 v3로 올렸다. 예전에 저장된 열 설정은 한 번 초기화된다. |
| 프로토콜 공통 표시·연관 조회 (U68) | 거래 로그에 '프로토콜' 열을 기본으로 두고 다른 열 값에서 'TCP' 같은 접두를 뺐다. 응답 코드는 코드만 보인다(200·0000·무응답 —). 4xx·5xx 강조는 HTTP 거래에만 적용한다. 'Method / 수신 URI'는 '수신 경로'로 바꿨다. API를 찾는 값을 프로토콜 뜻대로 보인다: HTTP `POST /v1/orders` · TCP `전문 0101` · Kafka `토픽 x` · RabbitMQ `큐 x`. TCP 거래가 '미확인'으로 보이던 문제를 없앴다. API·Adapter 상세는 공통 상세 틀로 통일했고, 프로토콜별 구역(TCP 전문 코드 위치·CIDR·연결 상한·오류 응답 전문 등)과 후보 '달라지는 값' 표를 둔다. 상세 하단 '연관 조회'로 거래 → API·SRC/TGT 상세·같은 API 거래, API → 이 API 거래·SRC/TGT 상세, Adapter → 이 Adapter 거래·API 상세로 바로 이동한다. 대상 메뉴 조회 권한이 없으면 링크는 비활성이고 사유가 보인다. 계약은 [관리 UI §U68](../reference/admin-ui-architecture.md#프로토콜-공통-표시-u68)에 있다. |
| 정본 | 04 U66·U67·U68 행, C257~C258 TCP 대체 주석, Word 해시 줄 갱신. REQUIREMENTS I4·I5·I6·최신 결정 위치. 01·02·03 docx 본문(검증 도구 `validate.py` 통과). core-engine·runtime·db-ui-mapping·adapter-capacity·development-standards·configuration·operational-ui-contract·guide 01/03/04·README. |
| 원장 재고정 | 세 docx와 계약 문서가 바뀌어 원문·해시를 재고정했다. 문구가 바뀐 기능 조건 21개(VAL-002~005, OAU-001~010, SCP-006, MSG-01 등), 행위 4개. SCP-006·MSG-01 근거는 `r140-protocol-scope-result.json`으로 바꿨다. **판정 상태 변경 0건.** |

이번 회차 시험(모두 Mock 또는 모델이다. 실제 소켓·브로커·서버 시험이 아니다):

| 검사 | 결과 |
|---|---|
| `protocol-16-model.cjs`(신규, `r140-protocol-16-result.json`) | 85/85: 16개 조합 저장 가능, TCP 부정 입력, 오류 응답 전문, VAL-COR-001 명령코드별 판정, 4개 원천 실패 처리, 문자/byte 길이, RE2 거절 |
| `tcp-flow.cjs` | 37/37: TCP SRC/TGT 등록·승인·동기화, TCP→TCP·HTTP→TCP, OAuth 확장 화면, 값 검증 샘플 시험(0102 금액 오류 → E-3003, 정상 통과, Kafka DLT) |
| `tcp-flow.cjs` 8b(U68) | 4건 추가, 합계 41/41: API-COR-0001 상세 열림, SRC 상세, SRC 거래 로그 → COR 거래 2건으로 좁혀짐, TGT 상세 |
| `txlog-bell-flow.cjs` | 37/37: 거래 구분 기본 숨김, 소요시간 단위 없음, 프로토콜 열 기본 표시, TCP 행은 `TCP`·`전문 0101`·`0000`·`—`, HTTPS 504만 강조 |
| 전체 회귀 `run-all.sh`(U68 반영 소스) | 22개 묶음 모두 exit 0, FAIL 0. 권한 151 · 도움말·정렬 210 · 화면 순회 34(콘솔 오류 0, 가로 넘침 0) · 검색–열 불일치 0 |
| 정적 검사 | `npm run build` 후 운영 번들 누출 0, 선택 값 problems 0(그룹 125), 문서 링크 456개 문제 0, UI 경계 위반 0, DB 추적 PASS, 원장 `verify-qa-closure.py` PASS(387/14/373, 판정 변경 0), 02 docx `validate.py` 통과 |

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

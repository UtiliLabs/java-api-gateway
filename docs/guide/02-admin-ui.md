# 운영 콘솔 개발 가이드

운영 콘솔(`admin-ui/`)은 React 19 · TypeScript · Ant Design 6으로 만들고 WAR에 포함해 배포합니다.
화면 명세는 JAG-02, 공통 규칙은 [관리 UI 아키텍처](../reference/admin-ui-architecture.md)가 기준입니다. 이 문서는 **실행하고, 고치고, 확인하는 방법**만 다룹니다.

## 구조

```text
admin-ui/
├── src/
│   ├── app/            조립: App, 왼쪽 메뉴(shell), 화면 카탈로그·명세·권한(router), 도움말
│   ├── features/       업무별 화면 (pages · components · model)
│   ├── shared/         공통 부품(ui), 서버 포트(api), 공통 코드(codes), 규칙(config), 도움말(help)
│   └── styles/         디자인 토큰 theme.css
├── review/             검토용 대역: 예시 데이터와 가짜 서버. 운영 빌드에 들어가지 않음
├── product.html        운영 진입점 → WAR
└── index.html          서버 없이 열어 보는 검토용 단일 파일(생성물, Git 제외)
```

## 실행

```bash
cd admin-ui
npm ci                # package-lock.json 기준으로 설치
npm run dev           # 개발 서버 (내 컴퓨터에서만 접속)
npm run typecheck     # 타입 검사
npm run build         # 운영 번들 → dist/
```

화면을 수정하면 기존 디자인 표준과 공통 컴포넌트를 유지하고 다음 명령으로 검토 파일도 함께 갱신합니다.

```bash
npm run review:html   # 서버 없이 여는 admin-ui/index.html 생성
```

`npm run review`도 서버 실행 전에 같은 파일을 갱신합니다. `index.html`은 브라우저로 바로 열 수 있습니다. 로그인 값은 화면에 채워져 있으며 예시 데이터만 보입니다. 새로고침하면 처음 상태로 돌아갑니다.

> 검토용 로그인 값은 `review/`에만 있습니다. 문서, 운영 소스, 로그에 적지 마세요.

## 화면을 고치거나 추가할 때

대부분의 화면은 새로 그리지 않고 **명세를 등록**하면 만들어집니다.

| 하려는 일 | 고칠 곳 |
|---|---|
| 메뉴 추가·순서 | `app/router/catalog.ts` |
| 등록·수정 양식, 상세 화면의 조치 버튼 | `app/router/record-specs.ts` |
| 메뉴·버튼 권한 | `app/router/permissions.ts` (권한 키 `메뉴 ID:행위`) |
| 선택 상자의 값 | `shared/codes/code-book.ts`에 그룹 등록 → 값은 공통 코드 관리 |
| ID 규칙 | `shared/config/id-standards.ts` |
| 도움말 | `shared/help/screen-help.ts` · `column-help.ts` |
| 색·간격 | `styles/theme.css` (색은 `--brand`, `--brand-nav`에서만 파생) |

지킬 것:

- **선택 값을 화면에 적지 않습니다.** [개발 표준 §2.3](../reference/development-standards.md#23-선택-값-계약--하드코딩-금지-04-u61)
- **검색 항목 이름은 목록 열 이름과 같게** 하고 공통 검색 칸(`SearchConditions`)을 씁니다.
- 쓸 수 없는 버튼은 숨기지 않고 비활성으로 두고 이유를 보여 줍니다.
- 표는 전체 높이로 펼치고, 긴 값은 줄바꿈하거나 가로로 넘깁니다. 세로 스크롤 상자를 표 안에 만들지 않습니다.
- 비밀값은 다시 보여 주지 않고, 브라우저 저장소에 남기지 않습니다.

## 서버와 연결

화면은 서버를 직접 부르지 않고 `shared/api`의 포트(`UiPort`)만 부릅니다. 검토용 대역과 실제 서버가 **같은 포트**를 구현하므로 화면 코드는 바뀌지 않습니다.

| 구현 | 위치 | 쓰이는 곳 |
|---|---|---|
| 검토용 대역 | `review/mock-port.ts` | 검토 파일, 화면 회귀 시험 |
| 서버 연결 | `shared/api` | 운영 번들 |

포트를 구현할 때 지킬 것:

- 권한·입력 값·조회 범위는 서버가 다시 판단합니다. 화면의 비활성은 안내일 뿐입니다.
- 연결 실패를 성공으로 보이지 않습니다. 결과를 모르면 '결과 미확인'으로 보여 줍니다.
- 저장은 읽을 때 받은 버전을 함께 보내고, 그 사이 다른 사람이 바꿨으면 알려 줍니다.

## 확인

```bash
node docs/tools/verify-select-codes.cjs                              # 선택 값 하드코딩 0건
node docs/tools/verify-ui-boundaries.cjs                             # 폴더 경계
node docs/tools/ui-walkthrough.cjs .jag-local/walkthrough.json       # 전체 화면 순회
node docs/tools/ui-business-flows.cjs .jag-local/business-flows.json # 업무 흐름
node docs/tools/ui-search-sync-check.cjs .jag-local/search-sync.json # 검색·동기화
```

운영 번들에는 검토용 로그인, 예시 데이터, 가짜 서버 코드가 **0건**이어야 합니다. 빌드한 뒤 `dist/`를 검색해 확인합니다.

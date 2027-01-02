# 화면과 소스 위치

운영 콘솔 34개 메뉴와 내 계정·로그인 화면이 어느 소스에 있는지 찾는 표입니다. 화면의 항목·버튼·메시지는 JAG-02가 정하고, 실제 모양은 `admin-ui/index.html`을 브라우저로 열어 확인합니다.

## 메뉴별 소스

소스 경로는 `admin-ui/src/` 기준이고, `review/`로 시작하면 `admin-ui/review/`입니다. `review/`의 화면을 제품 소스로 옮기는 순서는 [개발 시작 안내 §2](../guide/00-development-start.md#2-이미-준비된-것)에 있습니다.

| 메뉴 | route ID | 주요 기능 | 소스 |
|---|---|---|---|
| 대시보드 | `dashboard` | 현황판 | `features/dashboard` |
| 거래 로그 조회 | `transaction-logs` | 기간 조회 · 4구간 상세 · 조치 | `features/history-query` |
| 거래 통계 | `statistics` | 시간·일·월·연별 통계 | `features/statistics` |
| Adapter 관리 | `adapters` | 목록·등록·편집 · 통신 설정(수신·송신 계열 0..N) · 접속 테스트 · 통신 설정 운영(재접속·재구동) · TLS · TCP · 메시징 · 파일·DB | `features/configuration-management` + `review/DesignWorkspace, AdapterChannelEditor, connection-test, TlsPolicyFields, TcpFields, MessagingFields, BatchAdapterFields` |
| 거래 등록 관리 | `apis` | 목록·등록·편집 · 경로 · 가상 응답 | 위와 같음 + `review/ApiRouteReview, VirtualResponseEditor` |
| 거래 신청 내역 | `api-requests` | 목록·상세·취소·재신청 | `app/router/record-specs` |
| 호출량·부하 관리 | `traffic-control` | 정책 편집 · 예상 용량 | `review/PolicyReviewEditor` |
| 값 추출 관리 | `value-extraction` | 정책 편집 · 시험 | `review/PolicyReviewEditor` |
| 값 검증 관리 | `value-validation` | 정책 편집 · 시험 | `review/PolicyReviewEditor` |
| 값 설정 관리 | `value-assignment` | 정책 편집 | `review/PolicyReviewEditor` |
| 통신·비동기 관리 | `communication-policies` | 등록·조치 | `app/router/record-specs` |
| 응답 코드 관리 | `response-mapping` | 정책 편집 | `review/PolicyReviewEditor` |
| 키·인증서 관리 | `keys-certificates` | 등록·교체·폐기 | `app/router/record-specs` |
| 인증 정책 관리 | `auth-policies` | 등록·시험 | `app/router/record-specs` |
| Scope 관리 | `scopes` | 등록 | `app/router/record-specs` |
| Client 관리 | `clients` | 등록·Secret·차단 | `app/router/record-specs` |
| 토큰 관리 | `tokens` | 조회·폐기 | `app/router/record-specs` |
| 인증 이력 | `auth-history` | 기간 조회·상세 | `features/history-query` |
| 인스턴스 관리 | `instances` | 상태·기동 확인·재적재·적용 대기 연결·관리 대상 제외/복원·Drain·복귀·용량 | `features/deployment-history/components/InstanceSettingsPage`, `review/DesignWorkspace(nodesView)` |
| 서비스 통제 관리 | `service-controls` | 통제·해제 | `app/router/record-specs` |
| 알림 설정 관리 | `notifications` | 규칙·수신 그룹 탭 | `features/notifications` |
| 로그 설정 관리 | `log-settings` | DB 로그·파일 로그 탭 | `features/log-settings` |
| 승인 관리 | `approvals` | 승인·반려·묶음 | `features/api-approval` + `review/DesignWorkspace(approvalView)` |
| 설정 적용 관리 › 적용 대기 | `sync-management` | 대상 선택·적용 대기 취소·전체 동시/순차 적용·예약·결과 바로가기 | `features/deployment-history/components/usePendingDeployment`, `review/DesignWorkspace(syncView)` |
| 승인 관리 › 설정 변경 승인 | `change-approvals` | 메뉴별 승인 대기 후보 선택 승인·반려 | `review/DesignWorkspace(changeApprovalView)` |
| 설정 적용 이력 | `deployment-history` | 이력·예약 취소·재적용·롤백 | `features/deployment-history` |
| 설정 이관 관리 | `config-transfer` | 내보내기·가져오기 | `app/router/record-specs` |
| 사용자 관리 | `admin-accounts` | 계정·조치 | `features/admin-accounts` |
| 권한 그룹 관리 | `role-groups` | 메뉴·버튼 권한표 | `features/admin-accounts` |
| 메뉴 관리 | `menu-management` | 이름·순서·숨김 | `features/menu-management` |
| 관리자 작업 이력 | `admin-audit` | 기간 조회·상세 | `features/history-query` |
| 공통 코드 관리 | `common-codes` | 그룹·코드 | `features/catalog-management` |
| 공통 메시지 관리 | `common-messages` | 문구·변수 | `features/catalog-management` |

로그인은 `features/session`, 내 계정은 `features/my-account`입니다.

## 모든 화면이 함께 쓰는 것

| 기능 | 소스 | 규칙 |
|---|---|---|
| 검색 조건 · 내 기본 검색 항목 | `shared/ui/search` | 검색 항목 이름은 목록 열 이름과 같음(04 U61) |
| 목록 · 정렬 · 페이지 · 컬럼 설정 | `shared/ui/tables` | 기본 20건(04 U90) |
| 등록 양식 · 조치 | `shared/ui/forms` + `app/router/record-specs.ts` | 새 화면은 명세만 추가 |
| 선택 값 | `shared/codes/code-book.ts` | [개발 표준 §2.3](development-standards.md#23-선택-값-계약--하드코딩-금지-04-u61) |
| 메뉴·버튼 권한 | `app/router/permissions.ts` | 권한 키 `메뉴 ID:행위` |
| 도움말 | `shared/help/screen-help.ts` · `column-help.ts` | 화면이 바뀌면 함께 수정 |
| 메뉴 순서 | `app/router/catalog.ts`의 `menuOrder` | |
| 엑셀 | `review/ExcelReview.tsx` · `excel-contract.ts` | 설정 메뉴 18종 |

## 확인 방법

| 무엇을 | 명령 |
|---|---|
| 화면 구조와 import 경계 | `node docs/tools/verify-ui-boundaries.cjs` |
| 선택 값 하드코딩 | `node docs/tools/verify-select-codes.cjs` |
| 검색 조건과 JAG-02 일치 | `node docs/tools/ui-search-sync-check.cjs` |
| 전체 메뉴 이동·오류 | `node docs/tools/ui-walkthrough.cjs` |
| 등록부터 동기화까지 업무 흐름 | `node docs/tools/ui-business-flows.cjs` |

시험 결과는 [QA 상태](../artifacts/qa-status.md)에만 기록합니다.

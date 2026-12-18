# r145 React 공통 UI 변경 및 검증

- index.html: 기존 단일 Preview를 원천 TSX/CSS로 재생성. preview.html/review.html 삭제. product.html은 실제 인증용 Vite 입력으로 분리 유지(운영 Mock 혼입 방지). 제품 빌드 미실행.
- 검색: 공통 RecordsTable, rv-toolbar, history-fields, protection-filters의 레이블/입력을 가로 배치. 상세 편집 양식 유지.
- 일반 설정 목록의 동기화 범위/실행 제거. 상세 승인 후보의 단건 실행과 신규 설정 동기화 관리 메뉴의 단건/메뉴/전체 실행을 기존 모델에 연결. 검토 세션 시스템 관리자 확인 추가. 실제 서버 인가 미검증.
- ExcelToolbar 공통 버튼 및 직접 파일 선택. 실제 XLSX 포트가 미연결이므로 다운로드 비활성, 선택 파일 미저장 안내. 기존 QA 시뮬레이션 및 Workbook 검증 코드는 보존. 실제 파일 다운로드/파싱/저장은 미완료.
- Chromium HTML 주입 검증: 로그인, 대시보드, SRC Adapter 목록, 통합 검색 flex-direction row, 설정 동기화 관리 메뉴 진입, JS 오류 0. file URL은 환경 정책 차단. 전체 화면/권한/동기화 실행/파일 선택 및 실제 제품 React 19 빌드는 미검증.
- 기존 정본 DOCX 및 과거 검수 증거 보존. 이번 변경의 상세 정본 반영 및 기존 자동 검수 스크립트 경로 갱신은 잔여.

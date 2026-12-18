# 실행 예제

현재 사용 가능한 실제 예제는 [관리자 UI 검토](../../admin-ui/preview.html)이다. 검토 계정으로 로그인 → API 목록 → 기존 표본 상세 → 복사등록 → 새 ID 입력 → 저장 확인 및 저장 → 검색 → 로그아웃 순으로 확인할 수 있다. 실제 API 등록/승인/적용을 의미하지 않는다.

정식 제품 예제는 구현된 실제 API/설정과 실행 시험을 기준으로 추가한다. 예정 업무: SRC/TGT Adapter 설정, 동기 API 등록·승인·적용, OAuth 인증, 로그 조회, 비동기 결과 조회, 장애 복구. 현재 추정 URL/JSON/YAML/실행 명령은 제공하지 않는다.

시험 설치의 기본 데이터 원천과 기대 건수는 [Quick Start seed 계약](quickstart-seed-contract.json)을 사용한다. 실제 등록과 호출을 구분하며 이 JSON은 실행 가능한 DB seed 또는 실계정이 아니다. 제품 설치 이후 첫 실제 API 예제는 [Quick Start](../guide/01-getting-started.md#제품-quick-start--개발-완료-후-제공할-자동-설치-경로-c218)의 승인·적용·거래 로그 흐름을 사용한다. 실제 테스트 Target·curl/PowerShell·기대 응답·거래 UID 증거는 D11/D12 실행 후 이 문서에 추가한다.

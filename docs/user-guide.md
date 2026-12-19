# JAG 사용자·운영 가이드

> r102 관리 통합본. 현재 실행 가능한 것은 관리자 UI 검토 소스/미리보기이며 Gateway 제품, 운영 인증, DB와 WAR는 미구현이다. 구현 완료 후 동일 파일에 실제 실행 증거를 연결한다.

## 처음 시작

1. ROOT ZIP을 임시 디렉터리에 압축 해제한다. 저장소에 적용할 때 기존 파일과 비교한다.
2. `admin-ui/index.html`(로컬 검토용 단일 HTML)을 Chrome/Edge에서 직접 연다. 생성 방법은 [관리자 UI 가이드](guide/02-admin-ui.md)를 따른다. 브라우저 정책이 로컬 HTML을 차단하면 해당 조직의 승인된 로컬 검토 환경을 사용한다. 현재 작업 환경에서는 직접 파일 탐색 시험이 차단되었다.
3. [설치·실행 가이드](guide/01-getting-started.md)의 현재 검토 계정으로 로그인한다. 실계정이나 실제 비밀은 입력하지 않는다.
4. 대시보드, API 연계, 거래 로그, 시스템 관리 및 하위 메뉴를 탐색한다. SRC/TGT와 DB/파일 로그는 내부 탭이다. 목록 식별자를 선택하면 검토 상세가 열린다. 검토 후보는 API·SRC/TGT Adapter·DB 로그 공통/예외에서 제공되며 메뉴 변경도 검토 가능하다. 새로고침 시 초기화된다.
5. 우측 사용자 메뉴의 내 계정 또는 로그아웃을 선택한다. 실제 인증·권한·승인·배포·거래 처리는 미연결이다.

## 실제 제품 설치 (개발 예정)

[제품 Quick Start](guide/01-getting-started.md#제품-quick-start--개발-완료-후-제공할-자동-설치-경로-c218)는 DB 접속 설정·자동 스키마/필수 seed·최초 관리자·WAR 검증·첫 API 중계를 한 경로로 설명한다. 격리 시험 설치는 초기 관리자 및 원천 기반 시험 데이터를 실제 DB에 등록하도록 개발하며, 운영 설치와 구분한다. 명령 구현 전이므로 현재 UI 검토와 구별한다.

## 상세 가이드

- [설치·실행](guide/01-getting-started.md)
- [관리자 UI 사용 및 개발 인계](guide/02-admin-ui.md)
- [운영과 장애 대응](guide/03-operations.md)
- [문제 해결](guide/04-troubleshooting.md)
- [아키텍처·패키지 책임·디렉터리](reference/architecture.md)
- [핵심 엔진 설계 및 개발 인수 계약](reference/core-engine-design.md)
- [UI 적용 현황](reference/ui-coverage.md)
- [설정 및 배포 계약](config/configuration.md)
- [실행 예제](examples/README.md)
- [검수 증거와 인수 조건](artifacts/qa-status.md)

문서는 내부용이며 운영 배포 명령이나 미확정 API/설정 키를 예측해서 채우지 않는다. 공개 문서로 전환할 때 사용자 승인과 구현·라이선스·보안 검증을 거친다.

## 설계 및 개발 표준

[통합 설계·개발 표준](reference/development-standards.md), [DB–UI 전체 연결](reference/db-ui-mapping.md). 실제 설치·운영 가이드는 제품 개발 후 실행 증거에 맞게 현행화한다.

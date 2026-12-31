# 개발 시작 안내

JAG 서버 개발을 맡은 사람(또는 AI)이 **첫날 읽는 문서**입니다. 설계와 화면은 완성되어 있고, 개발은 사용자가 착수를 지시하면 시작합니다.

**착수 지시 문구:** `REQUIREMENTS.md 참조해서 작업 진행해.`

![개발 순서](../images/roadmap.svg)

## 1. 읽는 순서

| 순서 | 문서 | 여기서 얻는 것 |
|---|---|---|
| 1 | [AGENTS.md](../../AGENTS.md) | 지켜야 할 규칙, 완료 기준 |
| 2 | [REQUIREMENTS §0.1](../../REQUIREMENTS.md#01-개발-실행-계획--단계-07과-통합-시험-묶음-u71-2026-12-30) | 지금 단계, 다음 작업, 단계별 완료 조건 |
| 3 | [아키텍처](../reference/architecture.md) | 전체 그림과 패키지 위치 |
| 4 | [런타임 아키텍처](../reference/runtime-architecture.md) §2.1 · §2.2 · §3.5 · §5.10 · §7 | 쓸 라이브러리(좌표), 중복 금지, 만들 클래스 |
| 5 | [핵심 엔진 설계](../reference/core-engine-design.md) §0과 해당 모듈 | 안정성 원칙, 상태·오류·자원 |
| 6 | [개발 표준](../reference/development-standards.md) §2.3 · §3 | 코드 그룹, 동기화, 서버 재검증 |

기능의 뜻은 JAG-01, 화면은 JAG-02와 `admin-ui/index.html`, 테이블은 JAG-03에서 확인합니다. 문서끼리 다르면 04 §16.8의 최신 결정이 우선합니다.

## 2. 이미 준비된 것

> **프로젝트 폴더를 통째로 넘기세요.** `admin-ui/review/`, `admin-ui/index.html`, `.jag-local/`은 Git에 올라가지 않습니다. 저장소만 복제하면 옮길 화면과 시험 도구가 빠집니다.

| 준비물 | 위치 | 쓰임 |
|---|---|---|
| 운영 콘솔 화면(목록·검색·상세·등록·통계·로그) | `admin-ui/src/` | 다시 만들지 않고 포트만 서버에 연결 |
| 조작 화면(거래·Adapter 편집, TLS, 가상 응답, 승인, 동기화, 인스턴스 운영) | `admin-ui/review/*.tsx` | 화면은 완성, 위치만 검토 계층. 아래 표의 묶음에서 `src/features/`로 옮긴 뒤 연결 |
| 화면이 기대하는 서버 동작 | `admin-ui/review/*.ts` | 관리 API의 동작 예시(권한 거절, 버전 충돌, 승인 흐름) |
| 공통 코드 초기 값 | `admin-ui/review/code-groups-seed.ts` | 기본 자료 migration과 Java `enum`의 원본 |
| 권한 키 | `admin-ui/src/app/router/permissions.ts` | 서버 인가와 같은 키 |
| 화면 회귀 시험 | `.jag-local/qa-runtime/run-all.sh` · `docs/tools/ui-*.cjs` | 서버를 연결한 뒤에도 같은 흐름으로 확인 |
| PoC 실행 환경 | `.jag-local/poc/tools` | P01·P02·P07 실행 |

**검토 계층에서 옮길 화면.** 운영 번들에는 `review/`가 들어가지 않습니다. 화면을 새로 만들지 말고 표시와 입력 검사는 그대로 옮기고, 예시 상태(`*-store.ts`, `*-model.ts`의 가정 값)만 서버 포트로 바꿉니다.

| 묶음 | 옮길 파일 | 옮길 곳 |
|---|---|---|
| I2 | `DesignWorkspace.tsx`의 Adapter·거래 편집, `AdapterChannelEditor.tsx`·`HttpFields.tsx`·`TcpFields.tsx`·`BatchAdapterFields.tsx`, `ApiRouteReview.tsx` | `features/configuration-management` |
| I3 | `DesignWorkspace.tsx`의 설정 변경 승인·설정 적용(적용 방식·적용 계획·롤백)·승인 정책. 롤백 신청 예시(`rollback-store.ts`)와 적용 판정(`apply-plan.ts`는 이미 `src`)은 서버 포트로 | `features/api-approval`, `features/deployment-history` |
| I4 | `TlsPolicyFields.tsx`, `VirtualResponseEditor.tsx` | `features/configuration-management` |
| I5 | `PolicyReviewEditor.tsx`(추출·검증·값 설정·응답 코드·호출량) | `features/traffic-control`과 정책 feature |
| I6 | `MessagingFields.tsx`, `MessagingOperations.tsx` | `features/configuration-management` |
| I7 | `DesignWorkspace.tsx`의 인스턴스 운영 | `features/instances` |

옮긴 뒤에는 `docs/tools/verify-ui-boundaries.cjs`와 화면 회귀를 다시 돌립니다.

## 3. I0 — 첫 묶음에서 할 일

1. 버전을 고정합니다: Java 25, Spring Boot 4.1과 Spring Cloud 2025.1.x BOM, Tomcat 11, PostgreSQL 17, Gradle Wrapper.
2. 저장소 골격을 만듭니다: `src/main/java/io/utililabs/jag/`의 19개 패키지와 `package-info.java`(책임·경계 한국어 설명), `src/main/resources/db/migration/`.
3. 자동 검사를 켭니다: 의존성 잠금과 검증, SBOM·취약점·라이선스 검사, ArchUnit 기본 규칙.
4. `admin-ui` 운영 번들을 WAR에 포함하고 검토용 코드가 0건인지 빌드에서 검사합니다.
5. ROOT에 `LICENSE`(Apache-2.0)와 `NOTICE`를 둡니다.
6. P01을 실행합니다: 외부 Tomcat 11에서 WAR 기동·종료, 남는 스레드·파일 잠금 0.

**끝났다고 말할 수 있는 때:** 깨끗한 환경에서 명령 한 번으로 빌드되고, WAR가 기동·종료되며, 위 검사가 모두 통과했을 때.

## 4. 가장 중요한 고비 — I2

I2에서 중계, 설정 동기화, 거래 기록의 뼈대가 정해집니다. 아래를 **실제 장애를 일으켜** 확인하기 전에는 I3으로 가지 않습니다.

| 확인 | 기준 |
|---|---|
| P02 HTTP 중계 | [런타임 §3.4](../reference/runtime-architecture.md#34-p02-수용-기준과-반증-조건-poc-필요) |
| P07 기록 무손실 | [런타임 §5.11](../reference/runtime-architecture.md#511-무손실-검증p07-poc-필요) — 강제 종료, 전원 차단, DB 정지, 디스크 부족 |
| 격리 | 대상 한 곳이 느려져도 다른 대상의 처리량 유지 |
| 동기화 | 신호를 잃어도 스스로 최신 설정으로 맞춤 |

기준을 못 넘으면 다른 기술을 새로 고르지 않고, 런타임 아키텍처에 정해 둔 대안으로 바꿉니다.

## 5. 남은 검수 항목을 닫는 곳

설계 단계에서 확인할 수 있는 것은 확인했습니다. 실제 서버, DB, 메시지 브로커가 있어야 확인되는 항목은 개발하면서 닫습니다.
항목의 원본은 [검수 원장](../artifacts/qa-closure.json)입니다(전체 387개, 끝난 것 14개, 남은 것 373개).

| 묶음 | 닫을 업무(원장 ID) | 함께 닫을 계약 |
|---|---|---|
| I1 | 관리자 계정 U23 · 권한 그룹 U24 · 메뉴 U29 · 공통 화면과 내 계정 U30 · 공통 코드 U31 · 공통 메시지 U32 | 인증·인가·세션 공통 경계, 관리 테이블 |
| I2 | Adapter·통신 설정(SRC/TGT 역할) U02·U79 · 거래 U03의 중계 경로 | HTTP 중계, 동기화, 거래 기록 |
| I3 | 거래 U03의 등록·승인 · 거래 신청 U04 · 승인 U26 · 설정 적용 이력 U27 · 설정 이관 U28 | 설정 수명주기, 엑셀 |
| I4 | 인증 정책 U05 · 키·인증서 U06 · Client U07 · Scope U08 · 토큰 U09 · 인증 이력 U10 | 가상 응답 VR-01~08, TLS-01~10 |
| I5 | 값 추출 U17 · 값 검증 U18 · 값 설정 U19 · 응답 코드 U20 · 호출량·부하 U21 · 서비스 통제 U13 | 용량과 장애 격리 |
| I6 | 통신·비동기 U22 | 메시징 MSG-01~11, M01~M09 |
| I7 | 대시보드 U01 · 거래 로그 U11 · 인스턴스 U12 · DB 로그 U14 · 파일 로그 U15 · 알림 U16 · 관리자 이력 U25 | 로그·통계·관측 |
| I8 | 위에서 남은 조건 전부와 정본 문서(G10) | 전체 회귀, 출시 판정 |

- 기능(G07)과 테이블(G11)은 표의 업무를 구현하는 묶음에서 같은 증거로 함께 닫습니다.
- 실제로 실행한 증거가 있을 때만 원장을 '통과'로 바꿉니다. 검토용 화면에서 얻은 결과로는 바꾸지 않습니다.
- **남은 항목은 착수를 막지 않습니다. 출시하려면 모두 0이어야 합니다.**

### 사용자에게 확인할 것

아래 두 가지는 정해지지 않았습니다. 정해질 때까지 **꺼진 상태**로 만들면 되므로 착수에는 영향이 없습니다.

| 확인할 내용 | 정해질 때까지 | 확인 시점 |
|---|---|---|
| 메시징, 비동기, 파일 중계에서 가상 응답을 어떻게 돌려줄지 | 일반 HTTP 동기 거래에서만 허용하고 나머지는 거절 | I4 시작 전 |
| 마지막 남은 관리 접속 경로를 콘솔에서 재시작해도 되는지 | 명령을 막고 서버에서 직접 재시작하도록 안내 | I7 시작 전 |

## 6. 묶음마다 지킬 것

0. **작업 기록 먼저:** 소스를 고치기 전에 ROOT `DEVELOPMENT-STATUS.md`(로컬 전용)에 이 묶음의 작업 구간 기록(상태 '진행 중', 담당, 범위, 첫 단계)을 씁니다. 세부 단계가 끝날 때, 멈추기 전, 끝났을 때마다 '멈춘 지점'과 '다음에 할 일'을 갱신합니다. 다른 작업자(사람이나 AI)가 그 문서만 보고 바로 이어서 작업할 수 있어야 합니다([AGENTS §5.1.1](../../AGENTS.md#511-작업-구간-기록--먼저-쓰고-중간에-쓰고-멈추거나-끝나면-쓴다-모든-작업자-필수)).
1. **시작 전:** 그 묶음이 쓰는 테이블, 관리 API, 오류 코드, 권한 키를 정본과 맞춰 봅니다. 틀리거나 더 나은 방법이 있으면 사용자에게 확인하고 정본을 먼저 고칩니다.
2. **만들 때:** 공통 엔진에 명세를 등록해 끝냅니다. 메뉴마다 저장·승인 코드를 새로 만들지 않습니다.
3. **끝낼 때:** 실제 WAR, 실제 PostgreSQL, 실제 브라우저로 통합 시험합니다. 명령과 결과를 ROOT `DEVELOPMENT-STATUS.md`(로컬 전용)에 남깁니다.
4. **문서:** 코드와 다른 문서를 같은 변경에서 고칩니다.

## 7. 자주 하는 실수

| 하지 말 것 | 이유 |
|---|---|
| 거래 처리 중 설정을 DB에서 조회 | DB가 느려지면 모든 연계가 느려집니다. 메모리 스냅샷만 읽습니다 |
| 크기 제한 없는 큐·맵·스레드 | 과부하 때 서버 전체가 멈춥니다 |
| 화면에서 막았으니 서버 검사를 생략 | 요청은 화면을 거치지 않고도 들어옵니다 |
| 선택 값을 코드에 직접 작성 | 공통 코드와 어긋납니다. 코드 그룹을 씁니다 |
| 결과를 모르는 거래를 자동으로 다시 보냄 | 결제나 주문이 두 번 처리될 수 있습니다 |
| 예시 데이터로 얻은 결과를 '통과'로 기록 | 서버 시험이 아닙니다. 무엇으로 확인했는지 적습니다 |

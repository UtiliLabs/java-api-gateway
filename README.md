<!-- 제품 완성 시점 기준 소개 문서. 실제 명령·옵션·버전은 출시 빌드의 검증 결과와 일치시킨 뒤 공개한다. -->
# Java API Gateway (JAG)

업무 시스템 사이의 API 연계를 한곳에서 중계·보호·추적하는 경량 게이트웨이입니다. HTTP/HTTPS·Kafka·RabbitMQ 연계, 인증·인가, 호출량·부하 제어, 장애 격리, 거래 추적을 **WAR 하나와 운영 콘솔**로 제공합니다.

## 주요 기능

| 영역 | 내용 |
|---|---|
| 연계 중계 | 수신(SRC)·송신(TGT) Adapter와 API 기반 라우팅. HTTP/HTTPS·Kafka·RabbitMQ 사이 9개 조합. 원본 요청·응답 바이트와 인코딩 보존 |
| API 정책 | 호출량·부하 제어, 요청·응답 값 추출·검증·설정, 통신·비동기 정책(타임아웃·재시도·Callback), 응답 코드·메시지 변환 |
| 인증·보안 | 자체 OAuth 인증 서버(Client Credentials)와 외부 인증 연동, Client·Scope·토큰 관리, 수신 mTLS·송신 TLS, 키·인증서 교체 |
| 운영 | 인스턴스 상태·설정 일치·재적재·Drain/복귀, 점검 예약·긴급 차단, 알림(Slack·Mattermost), DB·파일 로그 정책 |
| 변경 관리 | 등록·수정·사용 중지·삭제를 변경 후보 → 승인 → 동기화로 반영. 한 건·여러 건·메뉴·시스템 전체 단위, **서버 재시작 없이** 인스턴스별 적용과 결과 확인 |
| 추적 | 거래 로그(수신·송신·원본 응답·최종 응답 4구간), 인증 이력, 관리자 작업 이력, 설정 적용 이력 |
| 엑셀 | 설정 메뉴는 내려받은 파일이 곧 올리기 양식. 기록 메뉴는 내려받기만 |

설정은 DB가 권위 원천이고 각 인스턴스는 불변 메모리 스냅샷으로 거래를 처리합니다. 변경은 변경분만 승인된 버전으로 적용하고 인스턴스별 적용 버전·시각을 기록합니다. Redis·별도 MQ 같은 필수 추가 인프라는 없으며, Kafka·RabbitMQ는 연계 대상일 때만 연결합니다.

## 요구 환경

| 항목 | 버전 |
|---|---|
| Java | JDK 25 LTS |
| WAS | 외부 Apache Tomcat 11 (Servlet 6.1) |
| DB | PostgreSQL 17 (UTF-8) |
| 브라우저 | 최신 Chrome · Edge |

운영 서버에 Node.js는 필요하지 않습니다(운영 콘솔은 WAR에 포함).

## 설치와 실행

```bash
# 1. 사전 점검(읽기 전용): Java·Tomcat·DB 연결·문자셋·권한·키 참조
jag setup check

# 2. 초기화: 스키마 생성, 필수 기본 데이터, 최초 관리자 등록
jag setup init

# 3. WAR 배포 후 기동 확인(업무·관리 접속, 스키마 버전, 노드 등록)
jag setup verify

# 상태 조회 / 버전 업그레이드
jag setup status
jag setup upgrade
```

1. 전용 PostgreSQL DB와 JDK·Tomcat을 준비합니다.
2. `jag setup init`이 안내하는 대로 DB 주소·계정·환경·키 참조를 등록합니다. 수동 DDL 실행은 필요 없습니다.
3. `jag.war`를 Tomcat에 배포하고 `jag setup verify`로 확인합니다.
4. 운영 콘솔에 최초 관리자로 로그인해 비밀번호 변경·MFA 등록 후, SRC/TGT Adapter → API 등록 → 승인 → 동기화 → 첫 호출 → 거래 로그 확인 순서로 시작합니다.

기존 DB를 자동으로 지우거나 덮어쓰지 않으며, 재실행해도 안전합니다. 평가용 시험 데이터 설치는 전용 시험 DB에서만 `--profile quickstart`로 실행합니다.

## 기본 설정

설정은 짧게 유지하고 나머지는 운영 콘솔에서 관리합니다.

```yaml
jag:
  node:
    roles: GATEWAY,ADMIN   # 겸용(기본) · GATEWAY(업무 전용) · ADMIN(운영 콘솔 전용)
  ui:
    purpose: GateWay       # 화면 상단 표기 JAG(GateWay), 예: MCI
```

- **실행 역할 분리:** 같은 WAR을 업무 처리 전용과 운영 콘솔 전용으로 나눠 실행할 수 있습니다. 운영 콘솔 작업이 업무 처리 인스턴스에 부하를 주지 않게 하려면 업무 서버는 `GATEWAY`, 관리 서버는 `ADMIN`으로 둡니다. 서버를 나눌 수 없는 환경은 기본값(겸용)을 씁니다.
- DB 접속 정보·비밀값은 외부 보호 설정으로 주입하며 저장소나 로그에 남기지 않습니다.
- 모든 설정·소스·로그 파일은 UTF-8입니다. 로그 파일은 `<name>_yyyyMMdd.log`, 본문 시각은 UTC ISO-8601입니다.

## 운영 콘솔 메뉴

| 메뉴 | 하는 일 |
|---|---|
| 대시보드 | 처리량·오류·응답 시간, 인스턴스·Adapter 상태 |
| 거래 로그 조회 | 거래 검색, 4구간 요청·응답 확인, 결과 미확인 처리, 재처리·Callback 재전송 |
| API 연계 관리 | Adapter(SRC·TGT) → API(목록·신청 내역) → API 정책 6종 → 인증·보안(키·인증서, 인증 정책, Scope, Client, 토큰, 인증 이력) |
| 시스템 관리 | 운영(인스턴스·서비스 통제·알림·로그 설정), 승인·적용(승인·동기화·적용 이력·이관·승인 정책), 권한(계정·권한 그룹·메뉴·작업 이력), 공통 설정(코드·메시지) |

화면별 버튼과 사용 방법은 운영자 매뉴얼에 있습니다.

## 보안

서버 기본 거부와 서버 측 인가, 입력 검증, 비밀 보호 저장(원문 재조회 금지), 외부 송신 주소·TLS 검증, 권한 회수 즉시 반영을 기본으로 합니다. 운영 빌드에는 시험용 계정·데이터·대역(Mock)이 포함되지 않습니다. 보안 문제는 공개 이슈가 아닌 비공개 경로로 알려 주세요.

## 문서

- [사용자 가이드](docs/user-guide.md) · [설치·실행](docs/guide/01-getting-started.md) · [운영·장애 대응](docs/guide/03-operations.md) · [문제 해결](docs/guide/04-troubleshooting.md)
- [설정 참조](docs/config/configuration.md) · [아키텍처](docs/reference/architecture.md)
- 개발 규칙: [AGENTS.md](AGENTS.md)

상세 문서는 배포 패키지에 함께 제공됩니다.

## 라이선스

Apache License 2.0. 배포 시 `LICENSE`와 `NOTICE` 의무를 따릅니다.

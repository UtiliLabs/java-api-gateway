<!-- 그림: docs/tools/build-diagrams.py가 만든다(직접 고치지 않음). 화면 사진: 예시 데이터. -->
<p align="center">
  <img src=".github/readme/hero.svg" alt="JAG Java Application Gateway — Every flow, in one view. Route, secure and trace enterprise integrations from a single console." width="100%">
</p>

<p align="center">
  <b>Java Application Gateway · 기업용 통합 연계 미들웨어 (Enterprise Integration Gateway)</b><br>
  WAR 하나와 PostgreSQL만으로 HTTP · TCP · Kafka · RabbitMQ · 파일 · DB · EDI 거래를 중계하고,<br>
  등록 · 승인 · 반영 · 추적까지 연계 운영의 모든 일을 콘솔 하나에서 끝냅니다.
</p>

<p align="center">
  <a href="#왜-jag인가">왜 JAG인가</a> ·
  <a href="#아키텍처">아키텍처</a> ·
  <a href="#운영-콘솔">운영 콘솔</a> ·
  <a href="#시작하기">시작하기</a> ·
  <a href="#기능">기능</a> ·
  <a href="#보안">보안</a> ·
  <a href="#자주-묻는-질문">FAQ</a>
</p>

---

## 왜 JAG인가

**JAG(Java Application Gateway)** 는 UtiliLabs의 기업용 통합 연계 미들웨어입니다. API Gateway는 JAG의 핵심 기능 모듈 중 하나이며, 같은 엔진과 콘솔로 대외 거래(FEP), 채널 통합(MCI), 기업 내부 연계(EAI) 용도까지 씁니다. 처리하는 모든 요청·메시지·파일·DB 연계를 **거래**로 등록하고 관리합니다.

업무 시스템이 늘수록 연계는 서로 얽히고, 장애가 나면 어디서 막혔는지 찾는 일부터가 어렵습니다.
JAG는 모든 연계를 한곳으로 모아 **중계하고, 지키고, 처음부터 끝까지 보여 줍니다.**

| 이런 일이 있었다면 | JAG에서는 |
|---|---|
| 게이트웨이 하나 쓰려고 캐시 서버, 메시지 서버, 관리 서버까지 설치했다 | **WAR 하나 + PostgreSQL.** 그 밖의 서버가 필요 없습니다 |
| 설정 하나 바꾸려고 서버를 내리고 올렸다 | **재시작 없이** 모든 서버에 반영하고, 서버마다 적용된 시각을 보여 줍니다 |
| 느려진 시스템 하나 때문에 전체 연계가 멈췄다 | 대상마다 연결과 한도를 나눠 **문제가 생긴 길만 닫습니다** |
| DB가 멈추자 거래도 멈추고 기록도 사라졌다 | **일반 중계는 계속되고 기록은 서버 디스크에 먼저 남습니다.** DB가 돌아오면 이어서 저장합니다(DB 확인이 꼭 필요한 거래는 안전하게 거절, FAQ 참고) |
| "보냈다", "못 받았다"로 부서끼리 다퉜다 | 거래 ID 하나로 **받은 요청 → 보낸 요청 → 받은 응답 → 돌려준 응답**을 모두 확인합니다 |
| 누가 언제 무엇을 바꿨는지 알 수 없었다 | 개발자가 바꾼 거래는 승인을 거치고, 모든 작업은 사람과 내용이 **이력으로** 남습니다 |
| 인터넷이 막힌 폐쇄망이라 쓸 수 있는 제품이 없었다 | 설치, 로그인, 운영에 **인터넷이 필요 없습니다** |

![운영 콘솔 대시보드](.github/readme/console-dashboard.jpg)

## 아키텍처

![전체 구성: 수신 시스템과 대상 시스템 사이에서 JAG가 거래를 처리하고, 운영 콘솔과 거래 기록 저널이 PostgreSQL을 사용한다](.github/readme/overview.svg)

거래를 처리하는 부분과 관리하는 부분이 나뉘어 있습니다. 거래는 **메모리에 올라온 설정만 보고** 처리하므로, 운영 콘솔이 바쁘거나 DB가 잠시 멈춰도 업무 중계는 계속됩니다.

### 거래 한 건이 지나가는 길

HTTP, TCP, Kafka, RabbitMQ 어디로 들어와도 같은 열 단계를 거칩니다. 어느 단계에서 왜 멈췄는지가 거래 로그에 그대로 남습니다.

![거래 처리 10단계: 수신, 거래 찾기, 인증·인가, 통제, 요청 정책, 송신 기록, 대상 호출, 응답 정책, 최종 기록, 응답](.github/readme/request-flow.svg)

### 장애를 가두는 구조

![장애 격리: 결제 시스템이 느려져도 주문과 배송 시스템으로 가는 길은 평소처럼 처리된다](.github/readme/isolation.svg)

### 재시작 없는 설정 반영

![설정 반영 6단계: 변경 후보 저장, 승인, 적용, 인스턴스별 준비, 한 번에 교체, 적용 결과 보고](.github/readme/config-sync.svg)

승인은 개발자가 거래나 값 설정을 바꿀 때만 필요합니다. 승인 권한이 있으면 저장하면서 바로 승인하고, Adapter·Client·보안 같은 관리 메뉴는 저장하는 즉시 모든 서버에 반영됩니다.

### 사라지지 않는 거래 기록

![거래 기록: 로컬 저널에 먼저 보존한 뒤 묶어서 PostgreSQL에 적재한다](.github/readme/journal.svg)

### 검증된 기술 위에

널리 쓰이는 오픈소스의 기본 기능을 먼저 쓰고, JAG는 그 사이를 잇는 정책과 운영에 집중합니다.

| 영역 | 기술 | 고른 이유 |
|---|---|---|
| 중계 | Spring Cloud Gateway Server Web MVC | 표준 확장 방식 그대로, 실행 중에 거래를 추가하고 교체 |
| 동시 처리 | Java 25 가상 스레드 · Tomcat 11 | 읽기 쉬운 순차 코드로 많은 동시 연결을 처리 |
| 송신 | Apache HttpClient 5 | 대상마다 연결 풀·TLS·제한 시간을 따로 관리 |
| HTTP 외 연결 | Apache Camel 공식 Component(Netty · Kafka · Spring RabbitMQ · SFTP · File) | TCP·메시징·파일의 연결·수신·확인을 검증된 구현으로. 켠 기능이 있을 때만 기동하고, HTTP 중계는 Camel을 거치지 않습니다 |
| 예약 실행 | Spring 스케줄러 + PostgreSQL 실행 권위 | 모든 서버에서 돌아도 같은 회차·같은 업무는 한 서버만 실행, 장애 시 다른 서버가 이어받음 |
| 장애 격리 | Resilience4j · Bucket4j | 자동 차단과 복구, 초·분 단위 호출량 제한 |
| 거래 기록 | 내장 ActiveMQ Artemis 저널 | 별도 서버 없이 디스크에 먼저 보존하고 DB로 묶음 저장 |
| 저장 | PostgreSQL 17 | 설정·승인·이력·통계의 단 하나의 기준이자 서버 간 신호 통로 |
| 콘솔 | React 19 · TypeScript · Ant Design 6 | WAR에 포함되어 별도 화면 서버가 없음 |

## 운영 콘솔

서버에 접속해 파일을 고치거나 로그를 뒤질 일이 없습니다. 화면마다 도움말이 있어 처음 맡은 사람도 따라 할 수 있습니다.

<table>
  <tr>
    <td width="50%"><img src=".github/readme/console-txlog.jpg" alt="거래 로그 상세 화면"><br><b>거래 추적</b><br>호출 주소부터 대상 시스템의 원본 응답까지 한 화면에서</td>
    <td width="50%"><img src=".github/readme/console-stats.jpg" alt="거래 통계 화면"><br><b>사용 통계</b><br>시간·일·월·연 추이와 가장 붐비는 시간대까지</td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/readme/console-sync.jpg" alt="설정 적용 관리의 적용 이력 상세 화면"><br><b>설정 반영 확인</b><br>서버마다 어떤 버전이 언제 적용됐는지, 되돌리기까지</td>
    <td width="50%" valign="middle">
      <b>그 밖에도</b>
      <ul>
        <li>처리를 기다리는 승인과 장애를 모아 보여 주는 알림 종</li>
        <li>엑셀로 내려받아 고친 뒤 그대로 올리기</li>
        <li>자주 쓰는 검색 항목을 내 기본값으로</li>
        <li>색 두 가지만 정하면 화면 전체가 우리 회사 색으로</li>
        <li>메뉴와 버튼 단위로 나누는 권한, 쓸 수 없는 메뉴는 아예 숨김</li>
        <li>우리 회사 휴무일과 근무일을 엑셀로 올리는 캘린더</li>
      </ul>
    </td>
  </tr>
</table>

## 시작하기

**준비물:** JDK 25 · Apache Tomcat 11 · PostgreSQL 17(UTF-8, JAG 전용 DB)

```bash
# 1. 미리 점검합니다. 아무것도 바꾸지 않습니다
jag setup check

# 2. 테이블, 기본 데이터, 최초 관리자를 만듭니다
jag setup init

# 3. jag.war를 Tomcat에 배포하고 기동한 뒤 확인합니다
jag setup verify
```

직접 실행할 SQL은 없습니다. 이미 있는 데이터를 지우거나 덮어쓰지 않으므로 다시 실행해도 안전합니다.
예시 데이터로 먼저 둘러보려면 시험용 DB에서 `jag setup init --profile quickstart`를 실행하세요. Adapter 40개, 거래 30개, Client 30개가 준비됩니다.
자세한 순서는 [설치와 실행](docs/guide/01-getting-started.md)에 있습니다.

**첫 거래 연결하기**

1. `https://<서버>:9443/jag/admin/ui/`에 최초 계정 `admin` / `admin`으로 로그인해 비밀번호를 바꾸고 MFA를 등록합니다. 이 과정을 마쳐야 다른 메뉴가 열립니다.
2. **Adapter 관리**에서 Adapter를 등록하고 받는 쪽 **Server 설정**과 보내는 쪽 **Client 설정**을 추가합니다. Client 설정은 **접속 테스트**로 대상 서버 연결을 먼저 확인합니다.
3. **거래 등록 관리**에서 받는 쪽과 보내는 쪽을 이어 거래를 등록하고 **저장 후 즉시 승인**을 누릅니다. 이어서 **설정 적용 관리**에서 **적용**합니다.
4. **Scope 관리**와 **Client 관리**에서 호출할 시스템을 등록하고 거래 사용 권한을 준 뒤, 토큰을 받아 호출합니다.

   ```bash
   curl -s https://<서버>:8443/oauth2/token -u "<Client ID>:<Secret>" \
     -d grant_type=client_credentials -d scope=ord.read

   curl -i https://<서버>:8443/v1/orders -H "Authorization: Bearer <토큰>"
   ```

5. **거래 로그 조회**에서 방금 보낸 거래를 확인합니다.

### 설정은 최소한으로

파일에는 기동에 꼭 필요한 값만 둡니다. `jag setup init`이 물어본 값을 `config/application.properties`에 저장하고, 나머지는 모두 운영 콘솔에서 바꿉니다.

```properties
# 환경: DEV · TEST · PROD
jag.environment=PROD
# 역할: GATEWAY,ADMIN(겸용, 기본) · GATEWAY(업무 전용) · ADMIN(콘솔 전용)
jag.node.roles=GATEWAY,ADMIN
# 서버 이름. 두 대 이상이면 서로 다르게 정합니다
jag.instance.id=JAG01
# 켤 기능. 기본은 API Gateway만
jag.modules.enabled=GATEWAY,TCP,KAFKA
# 회사 대표색과 왼쪽 메뉴 색
jag.ui.theme.primary=#2f5fe3
jag.ui.theme.nav=#0c1a33
```

DB 접속 정보와 비밀값은 환경 변수나 외부 보호 설정으로도 넣을 수 있습니다. 모든 항목은 [설정 참조](docs/config/configuration.md)에 있습니다.

### 한 대로 시작해서 필요한 만큼

![서버 배치: 한 서버에서 겸용하거나, 업무 전용 여러 대와 관리 전용으로 나눈다](.github/readme/node-roles.svg)

같은 WAR를 그대로 씁니다. 서버를 늘리면 콘솔에 자동으로 나타나고, 지금 쓰는 설정을 스스로 받아 갑니다.

## 기능

| 영역 | 제공 기능 |
|---|---|
| **연계** | HTTP/HTTPS · TCP · Kafka · RabbitMQ 사이 16가지 조합, TCP 전문 경계(길이 헤더·구분자·고정 길이) 처리, 동기·비동기 처리, Callback, 여러 대상 서버로 분산, 원본 바이트와 문자 인코딩 보존 |
| **처리 단계 거래** | 실시간·배치를 나눠 등록하지 않습니다. 거래 하나를 SRC → 처리 단계 → TGT로 정의하고 SRC를 고르면 입력이 이어집니다. DB → DB, DB → 송신, DB ↔ 파일, 파일 → 파일, TCP Polling. SFTP·로컬 디렉터리·JDBC·EDI, 레코드마다 대상 처리 결과를 원본에 되돌려 기록, 실패한 것만 골라 재처리, 수집 완료 확인과 CHK 파일 |
| **스케줄·실행** | 공통 스케줄러가 어떤 거래든 부릅니다(요청을 받는 거래는 저장한 요청 값으로 같은 처리 로직을 내부 실행, 요청 미리보기·시험 실행). 근무일 캘린더, 수동 실행, 외부 On-Demand 호출, 선행·후행 거래, 다중 서버에서 한 번만 실행, 실행 계기·실행 주체 추적, 실행 현황과 단계별 원인 분석 |
| **정책** | 호출량·동시 처리 제한, 값 추출·검증·설정, 응답 코드 변환, 제한 시간, 안전한 경우에만 하는 재시도 |
| **인증** | 내장 OAuth 인증 서버, 외부 인증 서버 연동, Client·Scope·토큰 관리, 허용 IP, mTLS, 키·인증서 교체 |
| **변경 관리** | 거래 변경 승인과 즉시 승인, 관리 메뉴 저장 즉시 반영, 여러 건 한꺼번에 적용, 예약 적용, 되돌리기, 개발 → 운영 설정 이관, 엑셀 일괄 등록 |
| **추적·통계** | 거래·인증·관리자 작업·설정 적용 이력, 거래·Adapter·Client별 사용 통계, 응답 코드 분포, 붐비는 시간대 |
| **운영** | 대시보드(역할 기준·Adapter 기준 상태), 서버별 상태, 통신 설정 재접속·Server 재구동, 점검 예약, 긴급 차단, Email·Slack·Mattermost·Webhook 알림, Adapter·업무별 DEBUG 로그(정한 시각에 자동 복귀), 모든 로그에 거래 ID, 로그 보존 기간과 암호화 저장 |
| **개발 지원** | 대상 시스템이 없어도 개발·시험 환경에서 정해 둔 응답을 돌려주는 가상 응답(운영 환경에서는 항상 차단) |

## 보안

- **처음부터 안전하게.** 최초 비밀번호는 첫 로그인 때 바꿔야 하고, 관리자 로그인에는 MFA를 씁니다.
- **기본은 거부.** 등록되고 승인된 거래, 허용된 Client와 Scope만 지나갑니다.
- **서버가 다시 확인합니다.** 화면에서 막은 것도 서버가 권한, 값, 조회 범위를 한 번 더 검사합니다.
- **비밀은 다시 보여 주지 않습니다.** 비밀번호·토큰·개인키는 보호해 저장하고 로그와 화면에서 가립니다.
- **회수하면 바로 막힙니다.** 계정이나 권한을 회수하면 다음 요청부터 거절합니다.
- **아는 곳으로만 보냅니다.** 등록된 주소만 호출하며 TLS 인증서를 예외 없이 확인합니다.
- **업무와 관리의 문이 다릅니다.** 업무 포트로는 운영 콘솔에 들어갈 수 없습니다.

취약점을 발견했다면 공개 이슈 대신 저장소의 비공개 보안 신고(Security → Report a vulnerability)로 알려 주세요.

## 자주 묻는 질문

<details>
<summary><b>Kafka나 RabbitMQ가 꼭 있어야 하나요?</b></summary>
<br>

아니요. 연계할 상대가 Kafka나 RabbitMQ일 때만 연결합니다. 쓰지 않으면 관련 연결이나 스레드도 만들지 않습니다. TCP도 같습니다. TCP 통신 설정이 없으면 TCP 포트를 열지 않고 TCP 전용 스레드도 만들지 않습니다.

</details>

<details>
<summary><b>API Gateway만 쓰고 싶은데요?</b></summary>
<br>

그대로 됩니다. 설치할 때 필요한 기능만 켭니다(`jag.modules.enabled`, 기본은 API Gateway만). 켜지 않은 TCP·메시징·처리 단계 거래·파일·DB·EDI 기능은 메뉴와 선택지가 보이지 않고 스레드나 연결도 만들지 않습니다. 나중에 켜도 쓰던 거래 설정은 그대로입니다.

</details>

<details>
<summary><b>인터넷이 안 되는 폐쇄망에서도 쓸 수 있나요?</b></summary>
<br>

네. 설치와 로그인, 운영 모두 외부 인터넷에 접속하지 않습니다. 관리자 MFA 인증 앱도 오프라인으로 동작하므로 서버와 휴대 기기의 시각만 맞추면 됩니다.

</details>

<details>
<summary><b>PostgreSQL이 멈추면 어떻게 되나요?</b></summary>
<br>

업무 중계는 이미 메모리에 있는 설정으로 계속하고, 거래 기록은 각 서버의 저널에 쌓았다가 복구되면 저장합니다. 전체 서버가 함께 세는 엄격한 한도나 비동기 접수처럼 DB 확인이 꼭 필요한 거래, 권한 확인이 불확실한 요청은 안전하게 거절합니다. 저널 디스크가 한도에 다다르면 새 거래는 보내기 전에 거절합니다. 예약 실행·파일·DB 처리 단계 거래는 실행 소유권을 확인할 수 없으므로 새 실행을 시작하지 않고, 진행 중이던 업무는 다음 단계 전에 멈췄다가 복구 후 마지막 확정 지점부터 이어 갑니다. 설정 변경은 DB가 돌아온 뒤에 할 수 있습니다. 저널은 서버 한 대의 디스크에 있으므로 그 디스크 자체를 잃으면 아직 DB에 옮기지 못한 그 서버의 기록은 되살릴 수 없고, 콘솔에 빠진 구간으로 표시됩니다.

</details>

<details>
<summary><b>설정을 잘못 반영하면요?</b></summary>
<br>

각 서버는 새 설정을 모두 준비한 뒤에만 바꿉니다. 준비에 실패하면 쓰던 설정을 유지합니다. 이미 적용했다면 **설정 적용 관리 › 적용 이력**에서 이전 버전으로 되돌릴 수 있습니다.

</details>

<details>
<summary><b>운영 콘솔 작업이 업무 처리에 부담을 주지 않나요?</b></summary>
<br>

콘솔은 업무와 다른 포트, 스레드, DB 연결을 씁니다. 완전히 나누고 싶으면 콘솔 전용 서버(`ADMIN`)를 따로 두면 됩니다.

</details>

<details>
<summary><b>새 버전으로 올리려면요?</b></summary>
<br>

백업한 뒤 `jag setup upgrade`로 DB를 올리고, 서버를 한 대씩 빼서 WAR를 바꾸고 다시 넣습니다. 수동으로 실행할 SQL은 없습니다.

</details>

## 문서와 기여

| 문서 | 내용 |
|---|---|
| [사용자 가이드](docs/user-guide.md) | 용어와 자주 하는 일 |
| [설치와 실행](docs/guide/01-getting-started.md) · [설정 참조](docs/config/configuration.md) | 준비물, 설치 명령, 설정 항목 |
| [운영](docs/guide/03-operations.md) · [장애 대응](docs/guide/04-troubleshooting.md) | 매일 확인할 일, 증상별 원인과 조치 |
| [예제](docs/examples/README.md) | 거래 호출, 서버 배치, 회사 색, 엑셀 등록 |
| [아키텍처](docs/reference/architecture.md) | 구성 요소와 처리 구조 |
| [개발 안내](docs/guide/00-development-start.md) · [개발 표준](docs/reference/development-standards.md) | 패키지 구조, 구현 순서와 기여 기준 |
| 화면별 도움말 | 운영 콘솔 오른쪽 위 **[? 도움말]** |

## 라이선스

[Apache License 2.0](LICENSE) · [NOTICE](NOTICE) · © UtiliLabs

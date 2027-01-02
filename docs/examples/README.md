# 예제

예제의 주소·ID·토큰은 자리 표시입니다. 실제 값으로 바꿔 사용하세요.

## 1. 동기 거래 호출

```bash
TOKEN=$(curl -s https://<서버>:8443/oauth2/token \
  -u "<Client ID>:<Secret>" \
  -d grant_type=client_credentials -d scope=ord.read \
  | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

curl -i https://<서버>:8443/gateway/v1/orders/100?channel=WEB -H "Authorization: Bearer $TOKEN"
```

PowerShell:

```powershell
$cred  = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("<Client ID>:<Secret>"))
$token = (Invoke-RestMethod -Method Post "https://<서버>:8443/oauth2/token" `
  -Headers @{Authorization = "Basic $cred"} `
  -Body @{grant_type = "client_credentials"; scope = "ord.read"}).access_token
Invoke-WebRequest "https://<서버>:8443/gateway/v1/orders/100?channel=WEB" -Headers @{Authorization = "Bearer $token"}
```

**거래 로그 조회**에서 거래 이름과 시간으로 방금 보낸 거래를 찾을 수 있습니다.

## 2. 업무 서버 3대 + 관리 서버 1대

```yaml
# 업무 서버 3대
jag:
  node:
    roles: GATEWAY
```

```yaml
# 관리 서버 1대
jag:
  node:
    roles: ADMIN
```

네 서버 모두 같은 `jag.war`와 같은 DB를 사용합니다. 서로 직접 통신하지 않으므로 서버 사이의 방화벽을 열 필요가 없습니다.

## 3. 회사 색 적용

```yaml
jag:
  instance:
    purpose: MCI          # 화면 왼쪽 위가 JAG(MCI)로 표시됩니다
  ui:
    theme:
      primary: "#e60012"
      nav: "#1a1a1a"
```

## 4. 엑셀로 여러 건 등록

1. 목록에서 **엑셀 다운로드**를 누릅니다.
2. 파일에서 행을 고치거나 추가합니다. 첫 줄의 제목은 바꾸지 않습니다.
3. **엑셀 업로드**로 올리면 행마다 검증 결과를 보여 줍니다.
4. 오류가 없으면 변경 후보로 저장되고, 이후는 승인·동기화 순서가 같습니다.

## 5. 시험 설치 데이터

`jag setup init --profile quickstart`가 등록하는 항목과 건수는 [quickstart-seed-contract.json](quickstart-seed-contract.json)에 있습니다.

## Quick Start HTTP 설정 가져오기

격리된 DEV·TEST 설치에서 배포 루트에 [HTTP 예제](quickstart-http.json)를 그대로 두고 `jag setup init --profile quickstart`를 실행한다. 설치기는 UTF-8 예제의 버전을 확인한다. 자료가 없거나 다른 배포본이면 최초 계정을 쓰기 전에 멈춘다. 일반 설치는 이 파일을 읽지 않는다.

수신 10개 중 두 설정은 하나의 Adapter에 속한다. 송신 30개를 합치면 Adapter 39개와 거래 30개가 작성 중 상태로 등록된다. 설치 결과의 식별자와 상태를 확인한다. 설정과 거래는 모두 비활성이다.

- `examplePort`는 원천 예시의 포트 번호다. 두 번째 예시의 9443은 기본 관리 포트와 겹친다. 업무용으로 설치된 Connector의 주소·포트와 인증서 정책을 선택한다. 사용하지 않는 수신 설정은 거래 참조에서 제외한다.
- 송신 서버의 기본 주소는 격리 예시 `https://127.0.0.1:18443`이다. 승인된 시험 서버의 주소와 TLS 신뢰 구성을 확인한 뒤 사용한다. 설치 명령은 서버를 띄우거나 호출하지 않는다.
- `timeoutMillis`는 밀리초다. 거래별 메서드·수신 경로·변수·송신 경로와 참조 대상을 확인하고 별도 승인·적용 및 Client 사용 권한 부여를 마친 뒤 호출한다. 설치 명령으로 거래 이력을 생성하지 않는다.

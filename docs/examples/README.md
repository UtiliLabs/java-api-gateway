# 예제

예제의 주소·ID·토큰은 자리 표시입니다. 실제 값으로 바꿔 사용하세요.

## 1. 동기 API 호출

```bash
TOKEN=$(curl -s https://<서버>:8443/oauth2/token \
  -u "<Client ID>:<Secret>" \
  -d grant_type=client_credentials -d scope=ord.read \
  | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

curl -i https://<서버>:8443/v1/orders?channel=WEB -H "Authorization: Bearer $TOKEN"
```

PowerShell:

```powershell
$cred  = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("<Client ID>:<Secret>"))
$token = (Invoke-RestMethod -Method Post "https://<서버>:8443/oauth2/token" `
  -Headers @{Authorization = "Basic $cred"} `
  -Body @{grant_type = "client_credentials"; scope = "ord.read"}).access_token
Invoke-WebRequest "https://<서버>:8443/v1/orders?channel=WEB" -Headers @{Authorization = "Bearer $token"}
```

**거래 로그 조회**에서 API 이름과 시간으로 방금 보낸 거래를 찾을 수 있습니다.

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

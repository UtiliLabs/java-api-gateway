import {codeGroups, type CodeBook, type CodeGroupId, type CodeItem} from './code-book';

/**
 * 제품이 처음부터 갖고 있는 공통 코드와 기본 이름(04 U61). 설치용 SQL(`tools/installation-codes.mjs`)과 검토 화면이 이 표를 쓴다.
 * 형식: 그룹 → [코드, 기본 이름][] (순서 = 화면 표시 순서). 선택 상자의 값은 여기서 바로 읽지 않고 서버의 활성 공통 코드에서 읽는다.
 *
 * 보호 그룹의 기본 이름은 화면 안에서 쓰는 값이기도 하다. 서버는 코드(ACTIVE)를 주고받고 화면의 판정과 정렬은 기본 이름('사용')으로
 * 한다. 운영자가 표시 이름을 바꿔도 판정이 달라지지 않도록 바뀐 이름은 {@link CodeItem.label}에만 담아 그릴 때 쓴다.
 */
export const builtInCodes: Readonly<Record<CodeGroupId, readonly (readonly [code: string, name: string])[]>> = {
  USE_YN: [['Y', '사용'], ['N', '미사용']],
  USE_STATE: [['ON', '사용'], ['OFF', '미사용'], ['NOT_APPLIED', '미적용']],
  APPLY_STATE: [
    ['APPLIED', '적용 완료'], ['CANDIDATE', '변경 저장'], ['REQUESTED', '승인 대기'], ['APPROVED', '승인 완료'],
    ['PARTIAL', '부분 적용'], ['FAILED', '적용 실패'], ['NOT_APPLIED', '미적용'], ['UNKNOWN', '미확인']
  ],
  CANDIDATE_STAGE: [['NONE', '없음'], ['SAVED', '저장'], ['REQUESTED', '승인 대기'], ['APPROVED', '승인 완료'], ['REJECTED', '반려'], ['WITHDRAWN', '신청 취소']],
  INSTANCE_APPLY: [['APPLIED', '적용 완료'], ['PARTIAL', '부분 적용'], ['NOT_APPLIED', '미적용'], ['NO_TARGET', '대상 서버 없음'], ['UNKNOWN', '미확인']],
  DEPLOY_STATE: [
    ['APPLIED', '전체 적용 완료'], ['PARTIAL', '부분 적용'], ['FAILED', '적용 실패'], ['RUNNING', '적용 진행 중'],
    ['SCHEDULED', '예약'], ['CANCELLED', '예약 취소'], ['ROLLED_BACK', '롤백 완료'], ['UNKNOWN', '상태 미확인']
  ],
  APPROVAL_STATE: [['PENDING', '승인 대기'], ['APPROVED', '승인 완료'], ['REJECTED', '반려'], ['WITHDRAWN', '철회']],
  REQUEST_TYPE: [['CREATE', '등록'], ['CHANGE', '변경'], ['GRANT', '사용 권한'], ['RETIRE', '폐기'], ['REPROCESS', '재처리']],
  CLIENT_BLOCK: [['OPEN', '미차단'], ['BLOCKED', '차단']],
  PROTOCOL: [['HTTP', 'HTTP'], ['HTTPS', 'HTTPS'], ['KAFKA', 'Kafka'], ['RABBITMQ', 'RabbitMQ'], ['TCP', 'TCP'], ['JDBC', 'JDBC'], ['SFTP', 'SFTP'], ['LOCAL_FILE', '로컬 디렉터리']],
  VIRTUAL_STATE: [['ON', '사용'], ['OFF', '미사용'], ['CANDIDATE', '변경 후 사용']],
  AUTH_POLICY_TYPE: [['AUTH_SERVER', '인증 서버'], ['TOKEN', '토큰 정책'], ['BUSINESS_IDP', '업무 IdP']],
  ASYNC_DEFAULTS: [['JOB_TTL_MS','900000'],['RESULT_TTL_MS','86400000'],['RETRIES','0'],['BACKOFF_MS','1000']],
  COMM_POLICY_TYPE: [['TIMEOUT', '타임아웃'], ['HEALTH', 'Health'], ['ASYNC', '비동기'], ['CB','자동 차단'], ['RETRY','재시도']],
  // 받는 쪽(서버 인증서·호출자 신뢰 CA·호출자 인증서)과 보내는 쪽(대상 신뢰 CA·Client 인증서)을 섞지 않는다(C260).
  KEY_USAGE: [
    ['JWT_SIGN', 'JWT 서명'], ['TLS_SERVER', 'TLS 서버'], ['TLS_CLIENT', 'TLS Client'],
    ['CALLER_CA', '호출자 신뢰 CA'], ['CALLER_CERT', '호출자 인증서'], ['TARGET_CA', '대상 신뢰 CA'],
    ['DB_CREDENTIAL', 'DB 접속 계정'], ['SSH_KEY', 'SSH 키'], ['FILE_CREDENTIAL', '파일 서버 계정'], ['SMTP_CREDENTIAL', 'SMTP 계정'], ['SIGN_SECRET', '서명 비밀'],
    ['SEND_SECRET', '송신 인증 비밀'], ['BROKER_CREDENTIAL', '브로커 접속 계정']
  ],
  KEY_ALGORITHM: [['RSA', 'RSA'], ['EC', 'EC'], ['ED25519', 'Ed25519']],
  KEY_STATE: [['VALID', '유효'], ['EXPIRING', '만료 임박'], ['EXPIRED', '만료']],
  SIGN_ALGORITHM: [['RS256', 'RS256'], ['ES256', 'ES256']],
  TOKEN_FORMAT: [['JWT', 'JWT'], ['OPAQUE', 'OPAQUE']],
  TOKEN_TYPE: [['ACCESS', 'Access'], ['REFRESH', 'Refresh']],
  TOKEN_STATE: [['VALID', '유효'], ['EXPIRED', '만료'], ['REVOKED', '폐기']],
  CLIENT_AUTH_METHOD: [['SECRET_BASIC', 'client_secret_basic'], ['SECRET_POST', 'client_secret_post'], ['PRIVATE_KEY_JWT', 'private_key_jwt'], ['TLS_CLIENT_AUTH', 'tls_client_auth'], ['NONE', 'none (PUBLIC · PKCE 필수)']],
  CLIENT_TYPE: [['CONFIDENTIAL', 'CONFIDENTIAL (서버 간 연계)'], ['PUBLIC', 'PUBLIC (브라우저·모바일 앱)']],
  OAUTH_GRANT: [['CLIENT_CREDENTIALS', 'client_credentials'], ['AUTHORIZATION_CODE', 'authorization_code'], ['REFRESH_TOKEN', 'refresh_token']],
  IDP_CLAIM: [['SUB', 'sub'], ['EMPLOYEE_NO', 'employee_number'], ['EMAIL', 'email'], ['PREFERRED_USERNAME', 'preferred_username']],
  // 연계 시스템 이름은 설치한 곳에서 등록한다.
  SYSTEM_CODE: [],
  VIRTUAL_USE: [['DENY', '사용 안 함'], ['ALLOW', '허용']],
  CHANNEL: [['WEB', 'WEB'], ['APP', 'APP'], ['BATCH', 'BATCH'], ['API', 'API'], ['PARTNER', 'PARTNER']],
  AUDIENCE: [['JAG_API', 'jag-api']],
  CONTROL_TYPE: [['BLOCK', '긴급 차단'], ['LIMIT', '일시 제한'], ['MAINTENANCE', '점검 제한']],
  CONTROL_TARGET: [['API', '거래'], ['SRC', '수신 통신 설정'], ['TGT', '송신 통신 설정'], ['ENDPOINT', '대상 서버'], ['ALL', '전체 Gateway']],
  CONTROL_STATE: [['DRAFT', '편집 저장'], ['SCHEDULED', '예약'], ['RUNNING', '진행 중'], ['ENDED', '종료'], ['CANCELED', '취소']],
  CONTROL_RESPONSE: [['DEFAULT', '기본 응답 (503 점검 중)'], ['CUSTOM', '직접 설정']],
  TIME_ZONE: [['ASIA_SEOUL', 'Asia/Seoul'], ['UTC', 'UTC']],
  IDEMPOTENCY_KEY: [['X_REQUEST_ID', 'X-Request-ID'], ['X_IDEMPOTENCY_KEY', 'X-Idempotency-Key'], ['TRANSACTION_ID', 'TRANSACTION_ID']],
  VALUE_DIRECTION: [['REQUEST', '요청'], ['RESPONSE', '응답']],
  VALIDATION_STATE: [['PENDING', '검증 대기'], ['VERIFIED', '검증됨'], ['FAILED', '검증 실패']],
  ASSIGN_TARGET: [['HEADER', 'HTTP Header'], ['JSON_BODY', 'JSON Body']],
  TRAFFIC_PERIOD: [['SECOND','1초'],['MINUTE','1분']],
  TRAFFIC_SCOPE: [['GLOBAL', '전체'], ['SOURCE', '수신 Adapter'], ['CLIENT', 'Client'], ['SUBJECT', '사용자'], ['API', '거래'], ['ADAPTER', 'Adapter'], ['CAPACITY_GROUP', '용량 그룹']],
  TRAFFIC_POLICY: [['DEFAULT_COST','1'],['SAMPLE_CALLS','1000']],
  OVERFLOW_ACTION: [['REJECT', '제한 응답'], ['WAIT', '대기']],
  LOG_SCOPE: [['ENV', '환경 공통'], ['NODE', '인스턴스'], ['ADAPTER', 'Adapter'], ['API', '거래']],
  TRACE_STORAGE: [['OFF', '미수집'], ['MASKED', '마스킹 저장'], ['PLAIN', '원문 저장']],
  LOG_STORE: [['OFF', '저장 안 함'], ['PLAIN', '평문'], ['ENCRYPTED', '암호화']],
  LOG_TARGET_KIND: [['ENV', '환경 공통'], ['NODE', '인스턴스'], ['ADAPTER', 'Adapter'], ['JOB', '처리 단계 거래']],
  LOG_LEVEL: [['TRACE', 'TRACE'], ['DEBUG', 'DEBUG'], ['INFO', 'INFO'], ['WARN', 'WARN'], ['ERROR', 'ERROR'], ['OFF', 'OFF']],
  LOG_SOURCE: [['ENV', '환경 공통'], ['NODE', '인스턴스'], ['ADAPTER', 'Adapter'], ['JOB', '처리 단계 거래']],
  ALERT_SCOPE: [['ALL', '전체'], ['API', '거래'], ['CHANNEL', '통신 설정']],
  ALERT_METRIC: [['CPU', 'CPU'], ['HEAP', 'JVM Heap'], ['MEMORY', '시스템 메모리'], ['DISK', '디스크']],
  ALERT_PROBE: [['SUCCESS', '성공'], ['FAILURE', '실패'], ['MISSING', '미관측'], ['DISABLED', '검사 미사용']],
  ALERT_SIGNAL: [['OPEN', '장애 발생'], ['CLEAR', '정상 복구'], ['MISSING', '미관측']],
  ALERT_DEFAULTS: [['REPEAT', 'N'], ['REPEAT_SECONDS', '900'], ['RECOVERY', 'Y'], ['SUPPRESS_MINUTES', '30'], ['WINDOW_MINUTES', '5'], ['SEVERITY', 'WARN']],
  ALERT_EVENT: [
    ['HEALTH_FAIL', 'Health 연속 실패'], ['AUTH_FAIL', '인증 실패 임계치'], ['JOURNAL_LIMIT', '저널 사용률 임계'], ['LATENCY', '응답 지연'],
    ['ERROR_RATE', '오류율 초과'], ['SYNC_FAIL', '설정 적용 실패'], ['CERT_EXPIRING', '인증서 만료 임박'],
    ['TCP_POLL_FAIL', 'TCP Polling 실패'], ['FILE_MISSING', '파일·CHK 미도착'], ['FILE_SEND_FAIL', '파일 전송 실패'], ['DB_FAIL', 'DB 조회·반영 실패'],
    ['RECORD_ERRORS', '레코드 오류 집계'], ['SRC_UPDATE_FAIL', 'TGT 성공 후 SRC 갱신 실패'], ['SCHEDULE_MISSED', '스케줄 실행 누락'], ['RUN_OVERTIME', '실행 시간 초과'],
    ['PREDECESSOR_DELAY', '선행 거래 지연'], ['RESULT_UNKNOWN', '결과 불명'], ['RESOURCE_LOW', 'JVM·디스크 자원 부족'], ['DB_STORAGE', 'DB 저장 용량 임계'], ['LOG_CLEANUP_FAIL', '로그 보존 정리 실패'], ['RECOVERED', '정상 복구']
  ],
  ALERT_CHANNEL: [['UI', '관리자 화면'], ['EMAIL', 'Email'], ['SLACK', 'Slack'], ['MATTERMOST', 'Mattermost'], ['WEBHOOK', 'Webhook']],
  ENV: [['DEV', '개발'], ['TEST', '검증'], ['PROD', '운영']],
  TRANSFER_STATE: [['PENDING', '검증 대기'], ['VERIFIED', '검증 완료'], ['FAILED', '검증 실패']],
  TRANSFER_REFS: [['INCLUDE', '포함'], ['EXCLUDE', '미포함']],
  TRANSFER_CONFLICT: [['STOP', '충돌 시 중단'], ['CANDIDATE', '새 변경으로 저장']],
  DIAG_ITEM: [['THREAD', '스레드 덤프'], ['RESOURCE', '자원 사용량'], ['CONFIG', '설정 요약'], ['ERROR_LOG', '최근 오류 로그']],
  LOG_FILE_KIND: [['GATEWAY', 'gateway (기동·공통 실행)'], ['ADMIN', 'admin (관리 API·작업)'], ['SECURITY', 'security (보안 사건)'], ['ADAPTER', 'Adapter별 통신 로그']],
  TRANSFER_SCOPE: [
    ['ADAPTER', 'Adapter 관리'], ['API', '거래 등록 관리'], ['API_POLICY', '거래 정책 관리'],
    ['AUTH_POLICY', '인증 정책 관리'], ['SCOPE', 'Scope 관리'], ['CLIENT', 'Client 관리'], ['ALERT', '알림 설정 관리'],
    ['COMMON_CODE', '공통 코드'], ['COMMON_MESSAGE', '공통 메시지']
  ],
  REVEAL_PURPOSE: [['INCIDENT', '장애 원인 분석'], ['COMPLAINT', '고객 민원 확인'], ['SECURITY', '보안 사고 조사']],
  UNKNOWN_CONFIRM: [['DONE', '처리됨(성공)'], ['NOT_DONE', '처리 안 됨(실패)'], ['UNSURE', '확인 불가']],
  NODE_STATE: [['NORMAL', '정상'], ['FAULT', '장애'], ['SYNC_WAIT', '적용 대기'], ['MAINTENANCE', '점검']],
  NODE_MATCH: [['MATCH', '일치'], ['MISMATCH', '불일치'], ['UNKNOWN', '미확인'], ['NONE', '해당 없음']],
  NODE_ROLE: [['COMBINED', '겸용'], ['GATEWAY', '게이트웨이 전용'], ['ADMIN', '관리 전용']],
  NODE_VIRTUAL: [['ALLOW', '허용'], ['BLOCK', '차단'], ['NONE', '해당 없음']],
  ACCOUNT: [['ACTIVE', '사용'], ['LOCKED', '잠금'], ['DISABLED', '중지']],
  TX_ORIGIN: [['REAL', '실제'], ['VIRTUAL', '가상'], ['UNKNOWN', '미확인']],
  TX_RESULT: [
    ['OK', '정상'], ['TARGET_ERROR', '대상 시스템 오류'], ['TIMEOUT', '대상 응답 시간 초과'], ['UNKNOWN', '결과 미확인'],
    ['DELIVERY_FAILED', '결과 전달 실패'], ['DELIVERED', '업무 완료 / 전달 완료'], ['AUTH_REJECT', '인증·인가 거절'],
    ['LIMITED', '호출량 제한'], ['BLOCKED', '차단'], ['INVALID', '요청 검증 실패']
  ],
  OUTCOME: [['SUCCESS', '성공'], ['FAIL', '실패']],
  AUTH_RESULT: [['SUCCESS', '성공'], ['DENIED', '거부'], ['FAIL', '실패']],
  AUTH_ACTION: [['API_AUTHZ', '거래 인가'], ['TOKEN_ISSUE', '토큰 발급'], ['TOKEN_REFRESH', '토큰 갱신'], ['TOKEN_REVOKE', '토큰 폐기'], ['TLS_HANDSHAKE', 'TLS 연결']],
  AUDIT_ACTION: [
    ['LOGIN', '로그인'], ['LOGOUT', '로그아웃'], ['PASSWORD', '비밀번호 변경'], ['MFA', 'MFA 변경'], ['SESSION', '세션 종료'],
    ['UNLOCK', '잠금 해제'], ['SAVE', '설정 저장'], ['STATUS', '사용 여부 변경'], ['DELETE', '삭제'], ['PERMISSION', '권한 변경'],
    ['REQUEST', '거래 신청'], ['APPROVE', '거래 신청 승인'], ['REJECT', '거래 신청 반려'], ['WITHDRAW', '거래 신청 철회'],
    ['SYNC_ALL', '전체 적용'], ['ROLLBACK', '롤백'], ['OPERATE', '운영 조치'], ['RUN', '수동 실행'], ['IMPORT', '엑셀 업로드'],
    ['VIEW', '거래 조회'], ['REVEAL', '원문 조회'], ['EXPORT', '엑셀 다운로드'], ['SETUP', '설치 명령']
  ],
  AUDIT_RESULT: [['SUCCESS', '성공'], ['FAIL', '실패'], ['DENIED', '거부']],
  CATALOG_STATE: [['APPLIED', '적용 완료'], ['PENDING', '적용 대기']],
  MENU_KIND: [['GROUP', '탐색 그룹'], ['SCREEN', '업무 화면']],
  MENU_LEVEL: [['L1', '1단계'], ['L2', '2단계'], ['L3', '3단계']],
  MENU_VISIBILITY: [['SHOW', '표시'], ['SHOW_PROTECTED', '표시 (보호)'], ['HIDE', '숨김']],
  MENU_AUDIENCE: [['USER', '업무 메뉴'], ['ADMIN', '관리 메뉴']],
  LOG_CAPTURE: [['NONE', '수집 안 함'], ['HEADER', 'Header'], ['BODY', 'Body'], ['HEADER_BODY', 'Header / Body']],
  PROTECT_SCOPE: [
    ['CLIENT', 'Client'], ['SRC', '수신 통신 설정'], ['API', '거래'], ['ENDPOINT', '대상 서버'],
    ['TGT', '송신 통신 설정'], ['GROUP', '공유 용량 그룹'], ['CONSUMER', '메시징 소비 경로'], ['AUX', '관리·보조 작업'],
    ['NODE', 'JAG 노드']
  ],
  PROTECT_STATE: [
    ['NORMAL', '정상 처리'], ['WARN', '주의'], ['LIMIT', '처리량 제한'], ['OPEN', '자동 차단'], ['RECOVERING', '복구 중'],
    ['UNKNOWN', '상태 미확인']
  ],
  PROTECT_MODE: [['INHERIT', '공통 정책 상속'], ['MONITOR', '관측 및 경고만'], ['AUTO', '자동 차단 및 제한 복구']],
  CHANNEL_FUNCTION: [
    ['SERVER', 'Server'], ['CLIENT', 'Client'], ['CONSUMER', 'Consumer'], ['PRODUCER', 'Producer'], ['COLLECT', '파일 수집'],
    ['SEND', '파일 전송'], ['READ', '파일 읽기'], ['WRITE', '파일 쓰기'], ['QUERY', '데이터 조회'], ['APPLY', '데이터 반영']
  ],
  ADAPTER_HEALTH: [['NORMAL', '정상'], ['PARTIAL', '일부 장애'], ['DOWN', '장애'], ['NONE', '설정 없음']],
  CHANNEL_STATE: [['NORMAL', '정상'], ['PARTIAL', '일부 장애'], ['DOWN', '장애'], ['DISABLED', '사용 중지'], ['NONE', '설정 없음'], ['UNOBSERVED', '미관측'], ['APPLY_FAILED', '적용 실패']],
  CHANNEL_COMMAND: [['CONNECT_TEST', '접속 테스트'], ['RECONNECT', '재접속'], ['RESTART', '재구동']],
  ADAPTER_PROTOCOL: [['HTTP', 'HTTP/HTTPS'], ['KAFKA', 'Kafka'], ['RABBITMQ', 'RabbitMQ'], ['TCP', 'TCP'], ['JDBC', 'JDBC'], ['SFTP', 'SFTP'], ['LOCAL_FILE', '로컬 디렉터리']],
  TCP_FRAMING: [['LENGTH', '길이 헤더'], ['DELIMITER', '종료 구분자'], ['FIXED', '고정 길이']],
  TCP_LENGTH_FORMAT: [['BINARY', '이진 정수'], ['ASCII', '숫자 문자 (0 채움)']],
  TCP_BYTE_ORDER: [['BIG', 'Big-endian (네트워크 순서)'], ['LITTLE', 'Little-endian']],
  TCP_LENGTH_SCOPE: [['BODY', '길이 필드 뒤 본문만'], ['WHOLE', '전문 전체 (앞 헤더·길이 필드 포함)']],
  TCP_PAYLOAD: [['BINARY', '바이너리 (원본 바이트)'], ['TEXT', '텍스트'], ['JSON', 'JSON'], ['XML', 'XML'], ['FIXED_TEXT', '고정길이 업무 데이터']],
  TCP_MATCH: [['SEQUENTIAL', '연결당 진행 1건 (권장)'], ['TRANSACTION_ID', '거래 ID로 매핑 (다중 처리)']],
  TCP_HEALTH: [['PASSIVE', '실거래 결과 기반 (권장)'], ['CONNECT', 'TCP 연결 확인'], ['HEARTBEAT', '합의된 Heartbeat 전문']],
  TARGET_BALANCE: [['ROUND_ROBIN', '순환 분배'], ['FAILOVER', '주 서버 우선 (장애 시 다음)']],
  HTTP_VERSION: [['HTTP1', 'HTTP/1.1'], ['HTTP2', 'HTTP/1.1 + HTTP/2 (HTTPS)']],
  HTTP_HEALTH: [['NONE', '미사용 (실거래 실패로만 제외)'], ['CONNECT', 'TCP 연결 확인'], ['HTTP', 'HTTP 검사 (경로·정상 코드)']],
  SEND_AUTH: [['NONE', '없음'], ['FORWARD', '호출자 인증 원본 전달'], ['API_KEY', 'API Key'], ['BASIC', 'Basic'], ['OAUTH', '외부 OAuth (client_credentials)']],
  TCP_CONNECTION: [['POOLED', '유지 연결 풀 (연결당 1건)'], ['SHORT', '거래마다 새 연결']],
  TCP_SECURITY: [['TLS', 'TLS · 호스트명 검증'], ['MTLS', 'mTLS · 양방향 인증서'], ['NONE', 'TLS 미사용 · 내부망 정책 검증 필요']],
  HTTP_METHOD: [
    ['POST', 'POST'], ['GET', 'GET'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE'], ['HEAD', 'HEAD'],
    ['OPTIONS', 'OPTIONS']
  ],
  API_TRANSFER: [['GENERAL', '일반'], ['UPLOAD', '업로드'], ['DOWNLOAD', '다운로드']],
  API_MODE: [['SYNC', '동기'], ['ASYNC', '비동기']],
  ROUTE_MATCH: [['NONE', '기본 경로 (조건 불일치 시)'], ['HEADER', 'Header 정확 일치'], ['KEY', 'Key 정확 일치'], ['PROPERTY', 'Property 정확 일치']],
  // 코드는 식별 코드 규칙(대문자)을 따르고, Kafka 속성값(auto.offset.reset=none·earliest·latest)은 서버가 코드에서 바꿔 쓴다.
  OFFSET_RESET: [['NONE', 'none · 미확정 위치 차단'], ['EARLIEST', 'earliest · 최초 위치'], ['LATEST', 'latest · 최신 위치 (영향 확인 필요)']],
  MESSAGE_KEY_MODE: [['NONE', '없음'], ['APPROVED_POLICY', '승인된 값 설정 정책']],
  BROKER_SECURITY: [['TLS', 'TLS · 호스트명 검증'], ['PLAIN', 'TLS 미사용 · 환경 정책 검증 필요']],
  MESSAGE_ORDER: [['DEFAULT', '프로토콜 기본 · 전체 순서 미보장'], ['SERIAL', '정의된 범위 내 직렬 처리']],
  MESSAGE_RESULT: [['NOT_SENT', '미송신'], ['UNKNOWN', '결과 미확인'], ['CONFIRMED', '확인됨'], ['FAILED', '실패']],
  TLS_MODE: [['HTTP', 'HTTP'], ['HTTPS', 'HTTPS'], ['MTLS', 'mTLS']],
  CLIENT_CERT: [['NONE', '요청 안 함'], ['OPTIONAL', '선택 요청 (HTTPS/mTLS 공용)'], ['REQUIRED', '필수 요청']],
  CONTENT_TYPE: [['JSON', 'application/json'], ['TEXT', 'text/plain'], ['XML', 'application/xml']],
  CHARSET: [['UTF_8', 'UTF-8'], ['EUC_KR', 'EUC-KR'], ['MS949', 'MS949'], ['US_ASCII', 'US-ASCII']],
  PORT_KIND: [['SRC', 'SRC'], ['TGT', 'TGT'], ['ADM', 'ADM']],
  APPLY_MODE: [['ALL', '전체 동시 적용 (기본 · 모두 준비 후 한 번에 전환)'], ['ROLLING', '순차 적용 (한 대씩 확인 후 다음 · 실패 시 중단)']],
  SYNC_SCOPE: [['OBJECT', '선택한 항목만'], ['DOMAIN', '메뉴 단위 (그 메뉴의 승인된 변경 전체)'], ['ALL', '시스템 전체 (모든 메뉴의 승인된 변경)']],
  GRANT_STATE: [['NONE', '미부여'], ['ALLOW', '허용'], ['DENY', '거부']],
  VALUE_TYPE: [['STRING', '문자열'], ['NUMBER', '숫자'], ['BOOLEAN', 'Boolean']],
  VALUE_REQUIRED: [['OPTIONAL', '선택'], ['REQUIRED', '필수']],
  VALUE_SENSITIVITY: [['NORMAL', '일반'], ['PROTECTED', '보호']],
  VALUE_PURPOSE: [['VALIDATE', '검증'], ['TRACE_ID', '거래 ID'], ['AUTHZ', '인가'], ['ROUTE', '라우팅'], ['LOG', '로그'], ['INSERT', '삽입']],
  OVERRIDE_RULE: [['INHERIT', '상속'], ['ALLOW', '허용']],
  EXTRACT_SOURCE: [
    ['HEADER', 'Header'], ['JSON', 'JSON'], ['XML', 'XML'], ['FIXED', '고정길이'], ['DELIMITED', '구분자'],
    ['TEXT', 'TEXT'], ['IDENTITY', '인증 정보']
  ],
  LENGTH_UNIT: [['CHAR', '문자'], ['BYTE', 'byte']],
  EXTRACT_ENCODING: [['UTF_8', 'UTF-8'], ['EUC_KR', 'EUC-KR'], ['MS949', 'MS949'], ['US_ASCII', 'US-ASCII'], ['APPROVED', '기타 승인 인코딩']],
  MISSING_ACTION: [['NEXT', '다음 위치'], ['ERROR', '오류']],
  MULTIPLE_ACTION: [['ERROR', '오류'], ['POLICY', '승인된 선택 정책']],
  CONDITION_KIND: [
    ['REQUIRED', '필수'], ['ALLOWED', '허용값'], ['TYPE', '데이터 타입'], ['EXACT_LENGTH', '정확한 길이'], ['LENGTH', '길이 범위'],
    ['REGEX', '정규식'], ['COMPOSITE', '복합'], ['CEL', 'CEL 직접 작성 (고급)']
  ],
  VALIDATION_TYPE: [
    ['STRING', '문자열'], ['INTEGER', '정수'], ['DECIMAL', '소수'], ['DIGITS', '숫자 문자열'], ['DATE', '날짜 (yyyyMMdd)'],
    ['DATETIME', '일시 (yyyyMMddHHmmss)'], ['BOOLEAN', 'Boolean']
  ],
  COMPARE_OP: [
    ['EQ', '같음'], ['NE', '다름'], ['CONTAINS', '포함'], ['STARTS', '시작'], ['EMPTY', '비어 있음'], ['NOT_EMPTY', '비어 있지 않음'],
    ['GT', '큼'], ['LT', '작음'], ['GE', '이상'], ['LE', '이하']
  ],
  LOGIC_OP: [['AND', '모두 만족 (AND)'], ['OR', '하나 이상 만족 (OR)']],
  HEADER_ACTION: [['ADD', 'ADD'], ['DELETE', 'DELETE'], ['RENAME', 'RENAME'], ['SET', 'SET'], ['ALLOW', 'ALLOW'], ['DENY', 'DENY']],
  BODY_ACTION: [['SET', 'SET'], ['KEEP', 'KEEP'], ['REMOVE', 'REMOVE']],
  ASSIGN_SOURCE: [['ITEM', '등록 항목'], ['TRACE_ID', '거래 ID(TID)'], ['UID', '내부 UID'], ['FIXED', '고정값'], ['NONE', '없음'], ['GID', 'GID']],
  ASSIGN_CONFLICT: [['KEEP', '기존 값 유지'], ['CHANGE', '명시 변경'], ['FAIL', '실패']],
  FORWARD_BASE: [['SAFE', '안전 기본 전달'], ['ALLOWLIST', '허용 목록 전달']],
  BODY_TRANSFER: [['HTTP', '일반 HTTP'], ['FILE', '파일'], ['STREAM', 'Streaming'], ['ENCRYPTED', '암호화 본문']],
  RESPONSE_POLICY_KIND: [['CODE', '응답 코드 정책'], ['MESSAGE', '오류 메시지']],
  ERROR_STAGE: [['TARGET', '대상 응답'], ['GATEWAY', 'JAG 자체 오류']],
  LANGUAGE: [['KO_KR', 'ko-KR'], ['EN_US', 'en-US']],
  POLICY_SCOPE: [
    ['SYSTEM', '시스템'], ['ADAPTER', 'Adapter'], ['SRC', 'SRC'], ['TGT', 'TGT'], ['API', '거래'], ['CLIENT', 'Client'],
    ['GROUP', '공유 용량 그룹']
  ],
  THRESHOLD_UNIT: [['COUNT', '횟수'], ['RATE', '비율']],
  DB_KIND: [['POSTGRESQL', 'PostgreSQL'], ['ORACLE', 'Oracle'], ['MYSQL', 'MySQL'], ['MARIADB', 'MariaDB'], ['SQLSERVER', 'SQL Server']],
  JOB_TYPE: [['DB_TO_DB', 'DB → DB'], ['DB_TO_SEND', 'DB → 송신'], ['DB_TO_FILE', 'DB → 파일'], ['FILE_TO_DB', '파일 → DB'], ['FILE_TO_FILE', '파일 → 파일'], ['TCP_POLLING', 'TCP Polling']],
  TRIGGER_TYPE: [['REQUEST', '요청 수신'], ['MESSAGE', '메시지 수신'], ['SCHEDULE', '스케줄'], ['MANUAL', '수동'], ['ON_DEMAND', 'On-Demand'], ['POLLING', 'Polling'], ['CHAIN', '선행 거래 연계'], ['RETRY', '재처리']],
  RUN_STATE: [['PLANNED', '예정'], ['WAITING', '대기'], ['RUNNING', '실행 중'], ['PARTIAL', '부분 성공'], ['SUCCESS', '성공'], ['FAILED', '실패'], ['UNKNOWN', '결과 불명'], ['RETRY_WAIT', '재처리 대기'], ['STOP_REQUESTED', '중지 요청'], ['STOPPED', '중지'], ['CANCELLED', '취소'], ['SKIPPED', '건너뜀']],
  RECORD_STATE: [['READ', '조회 완료'], ['CLAIMED', '작업 선점 완료'], ['INVALID', '데이터 검증 실패'], ['TGT_OK', 'TGT 반영 성공'], ['TGT_FAIL', 'TGT 반영 실패'], ['TGT_UNKNOWN', 'TGT 커밋 결과 불명'], ['SRC_OK', 'SRC 결과 갱신 성공'], ['SRC_FAIL', 'SRC 결과 갱신 실패'], ['POST_RETRY_WAIT', '후행 처리 재시도 대기'], ['DONE', '처리 완료']],
  FILE_STATE: [['WAITING', '수집 대기'], ['READY', '완료 확인'], ['INVALID', '검증 실패'], ['SENDING', '전송 중'], ['SENT_NO_CHK', '데이터 전송 완료·CHK 미생성'], ['UNKNOWN', '결과 불명'], ['DONE', '처리 완료'], ['FAILED', '실패']],
  CLAIM_MODE: [['ROW_LOCK', 'Row Lock'], ['CONDITIONAL_UPDATE', '조건부 UPDATE'], ['STATUS', '상태값'], ['BUSINESS_KEY', '업무 키 중복 방지'], ['NONE', '선점 없음(단일 실행)']],
  WRITE_MODE: [['INSERT', 'INSERT'], ['UPDATE', 'UPDATE'], ['DELETE', 'DELETE'], ['UPSERT', 'UPSERT']],
  SQL_UNIT: [['JOB', '업무 전체'], ['CHUNK', '청크'], ['RECORD', '레코드']],
  SQL_FAIL_ACTION: [['STOP', '중단'], ['CONTINUE', '계속'], ['RETRY', '재시도']],
  STALE_CLAIM: [['MARK_UNKNOWN', '결과 불명으로 표시'], ['RELEASE', '대기로 되돌림']],
  OVERLAP_POLICY: [['SKIP', '건너뜀'], ['QUEUE', '대기 1건'], ['PARALLEL', '병렬']],
  MISFIRE_POLICY: [['ONCE', '1회만 실행'], ['ALL', '모두 실행(최대 N)'], ['SKIP', '건너뜀']],
  SCHEDULE_KIND: [['ONCE', '특정 일시'], ['HOURLY', '매시간'], ['DAILY', '매일'], ['WEEKLY', '매주'], ['MONTHLY', '매월'], ['INTERVAL', '일정 간격'], ['CRON', 'Cron'], ['MONTH_END', '매월 말일'], ['FIRST_BIZ', '첫 근무일'], ['LAST_BIZ', '마지막 근무일'], ['NTH_BIZ', 'N번째 근무일']],
  CALENDAR_POLICY: [['BIZ_ONLY', '근무일만'], ['HOLIDAY_ONLY', '휴일만'], ['PREV_BIZ', '직전 근무일로'], ['NEXT_BIZ', '다음 근무일로'], ['ANY', '휴일 관계없이'], ['SKIP', '그 회차 건너뜀']],
  TRADE_KIND: [['SYNC', '동기 요청·응답'], ['ASYNC', '비동기'], ['MESSAGE', '메시지 수신'], ['STAGED', '처리 단계']],
  WEEKDAY: [['MON', '월'], ['TUE', '화'], ['WED', '수'], ['THU', '목'], ['FRI', '금'], ['SAT', '토'], ['SUN', '일']],
  DAY_KIND: [['BIZ', '근무일'], ['HOLIDAY', '휴일'], ['WEEKEND', '주말']],
  CALENDAR_STATE: [['DRAFT', '초안'], ['CONFIRMED', '확정']],
  CALENDAR_PURPOSE: [['COMPANY', '회사'], ['FINANCE', '금융기관'], ['AGENCY', '기관']],
  FILE_DONE_CHECK: [['CHK', 'CHK 파일'], ['STABLE_SIZE', '크기 안정'], ['RENAME', '이름 바꾸기 완료']],
  SOURCE_FILE_ACTION: [['KEEP', '유지'], ['MOVE', '이동'], ['DELETE', '삭제']],
  CHAIN_CONDITION: [['ALL_SUCCESS', '모두 성공'], ['CONDITION', '지정 조건 충족']],
  SUCCESSOR_WHEN: [['SUCCESS', '정상 완료 시'], ['FAILURE', '실패 시'], ['END', '종료 시']],
  EDI_STANDARD: [['EDIFACT', 'EDIFACT'], ['X12', 'ANSI X12']],
  ALERT_SEVERITY: [['INFO', '정보'], ['WARN', '주의'], ['CRITICAL', '심각']],
  FILE_FORMAT: [['DELIMITED', '구분자'], ['FIXED', '고정길이'], ['CSV', 'CSV'], ['JSON_LINES', 'JSON Lines'], ['XML', 'XML'], ['EDI', 'EDI'], ['BINARY', '바이너리 (원본 그대로)']],
  RETRY_SCOPE: [['FAILED_RECORDS', '실패 레코드'], ['UNKNOWN_CHECK', '결과 불명 확인(대사)'], ['SRC_UPDATE_ONLY', 'SRC 갱신만(후행 SQL만 재실행)'], ['FAILED_FILES', '실패 파일'], ['CHK_ONLY', 'CHK만 재생성'], ['RESUME', '중단 단계부터 재개']],
  OAUTH_POLICY_DEFAULT: [['WINDOW','300'], ['ATTEMPTS','10'], ['LOCK','300'], ['ACCESS','900'], ['SKEW','30'], ['ABSOLUTE','2592000'], ['IDLE','604800']],
  DASHBOARD_POLICY: [['EXPORT_MULTI_MINUTES','60'], ['EXPORT_SINGLE_MINUTES','1440'], ['EXPORT_CELLS','500000'], ['STEP_5','5'], ['STEP_10','5'], ['STEP_30','30'], ['STEP_60','60'], ['STEP_HISTORY','300'], ['DEFAULT_MINUTES', '5'], ['MAX_MINUTES', '60'], ['HISTORY_MINUTES', '1440'], ['RETENTION_MONTHS', '3'], ['AUTO_CHART', '1'], ['AUTO_STATUS', '1'], ['REFRESH_SECONDS', '5'], ['STATUS_SECONDS','30'], ['NEW_CHANNEL', '1'], ['LEGEND_COUNT', '3']],
  VALIDATION_POLICY: [['DEFAULT_COST','1000']],
  LIST_PAGE_POLICY: [['SEARCH_LIMIT','5'], ['BELL_SECONDS','60'], ['BLOCK', '10'], ['TRADE_EXTRA', '3']],
  DEPLOYMENT_POLICY: [['PREPARE_SECONDS','60'], ['CONFIRM_SECONDS','30'], ['MAX_ITEMS','100']],
  EXCEL_POLICY: [['LIST_ROWS', '5000'], ['EXPORT_MIB', '8'], ['UPLOAD_ROWS', '5000'], ['MAX_MIB', '5'], ['INFLATED_MIB', '32']],
  TRANSFER_POLICY: [['MAX_ITEMS','100'], ['MAX_MIB','8'], ['RETENTION_HOURS','24'], ['PARALLEL','2']],
  STAT_POLICY: [['HOUR', 'h0'], ['DAY', 'd14'], ['MONTH', 'm12'], ['YEAR', 'y3'], ['HOUR_DAYS', '7'], ['DAY_DAYS', '93'], ['MONTH_MONTHS', '36'], ['YEAR_YEARS', '10'], ['VIEW_ROWS', '100'], ['HOURLY_RETENTION', '35']],
  STAT_PRESET: [['H0', '오늘'], ['HY', '어제'], ['H3', '최근 3일'], ['H7', '최근 7일'], ['D7', '최근 7일'], ['D10', '최근 10일'], ['D14', '최근 14일'], ['DM1', '최근 1개월'], ['M1', '최근 1개월'], ['M2', '최근 2개월'], ['M3', '최근 3개월'], ['M6', '최근 6개월'], ['M12', '최근 12개월'], ['Y1', '최근 1년'], ['Y2', '최근 2년'], ['Y3', '최근 3년'], ['Y5', '최근 5년'], ['Y10', '최근 10년']],
  DASHBOARD_WINDOW: [['M5', '최근 5분'], ['M10', '최근 10분'], ['M30', '최근 30분'], ['M60', '최근 1시간']],
  // 목록 건수(04 U78): 선택지·기본값 모두 표시 이름 = 건수(5~100, 거래별 통계 전용 3건 포함). 기본값 DEFAULT는 선택지 안의 값이어야 한다. 바꾸면 모든 목록에 적용된다.
  LIST_PAGE_SIZE: [['SIZE_5', '5'], ['SIZE_10', '10'], ['SIZE_15', '15'], ['SIZE_20', '20'], ['SIZE_50', '50'], ['SIZE_100', '100']],
  LIST_PAGE_DEFAULT: [['DEFAULT', '20'], ['CHART', '5'], ['TRADE', '3']]
};

/** 값 자체가 설정인 그룹의 설명(운영자가 무엇을 바꾸는지 바로 알게). */
export const codeGuides: Partial<Record<CodeGroupId, string>> = {
  DEPLOYMENT_POLICY: 'PREPARE_SECONDS 준비 시간(초) · CONFIRM_SECONDS 전환·상태 확인 시간(초) · MAX_ITEMS 여러 묶음 일괄 적용 시 설정 수',
  EXCEL_POLICY: 'LIST_ROWS 목록 최대 행 수 · EXPORT_MIB 엑셀 출력 최대 크기(MiB) · UPLOAD_ROWS 업로드 최대 행 수 · MAX_MIB 업로드 최대 크기(MiB) · INFLATED_MIB 압축 해제 합계 한도(MiB)',
  TRANSFER_POLICY: 'MAX_ITEMS 참조 포함 설정 수 · MAX_MIB 파일 크기(MiB) · RETENTION_HOURS 보존 시간 · PARALLEL 관리 노드별 동시 작업',
  STAT_POLICY: 'HOUR·DAY·MONTH·YEAR 기본 빠른 기간 코드와 단위별 조회 상한, HOURLY_RETENTION 보존 일수',
  STAT_PRESET: 'H 시간별 · D 일별 · M 월별 · Y 연별 빠른 기간',
  ASYNC_DEFAULTS: '작업 기한과 결과 보존 및 최초 대기는 밀리초, 재시도는 미송신 확인 시에만 0~5회',
  ALERT_DEFAULTS: '신규 규칙의 지속 반복(REPEAT)과 복구 알림(RECOVERY)은 Y/N · 반복 60~86400초 · 억제 1~1440분 · 측정 1~60분 · 심각도는 ALERT_SEVERITY 코드',
  TRAFFIC_POLICY: 'DEFAULT_COST 신규 정책에 적용할 요청 비용(양의 정수) · SAMPLE_CALLS 모의 시험 동시 요청 수 상한(건)',
  VALIDATION_POLICY: 'DEFAULT_COST 신규 값 검증 규칙의 기본 비용 한도 (1~10000)',
  LIST_PAGE_POLICY: 'SEARCH_LIMIT 검색 조건 수 · BELL_SECONDS 상단 알림 갱신 초 · BLOCK 페이지 번호 묶음 · TRADE_EXTRA 거래별 추가 선택지',
  OAUTH_POLICY_DEFAULT: '인증 서버 실패 집계·횟수·잠금, 토큰 유효 시간과 시계 오차의 신규 등록 기본값 · 횟수 외 단위는 초',
  DASHBOARD_POLICY: 'STEP_5·10·30·60·HISTORY 기간별 표시 간격(초) · EXPORT_MULTI_MINUTES 다중·EXPORT_SINGLE_MINUTES 단일 Adapter 내려받기 상한(분) · EXPORT_CELLS 최대 셀 수 · AUTO_CHART 차트 · AUTO_STATUS 상태 자동 갱신(1 켜짐, 0 꺼짐) · REFRESH_SECONDS 차트 · STATUS_SECONDS 상태 갱신 주기(초) · NEW_CHANNEL 신규 통신 설정 표시(1 켜짐, 0 꺼짐) · LEGEND_COUNT 요약 범례 수 · DEFAULT_MINUTES 기본 기간(분) · MAX_MINUTES 실시간 상한(분) · HISTORY_MINUTES 이력 상한(분) · RETENTION_MONTHS 보존 개월(0이면 적재 중지)',
  LIST_PAGE_SIZE: '목록 페이지당 건수 선택지 · 표시 이름 = 건수(5~100, 서버 페이지 상한 100)',
  LIST_PAGE_DEFAULT: '목록 기본 페이지당 건수 · DEFAULT = 일반 목록, CHART = 일반 통계, TRADE = 거래별 통계(3건도 허용)'
};

const names = new Map<string, string>();
const codes = new Map<string, string>();
for (const group of Object.keys(builtInCodes) as CodeGroupId[])
  for (const [code, name] of builtInCodes[group]) {
    names.set(group + '.' + code, name);
    codes.set(group + '.' + name, code);
  }

/** 서버 코드 → 화면 안에서 쓰는 기본 이름. 모르는 코드는 지어내지 않고 그대로 보인다. */
export const codeName = (group: CodeGroupId, code: string): string => names.get(group + '.' + code) ?? code;

/** 화면 값(기본 이름) → 서버 코드. 이미 코드이거나 모르는 값이면 그대로 돌려주어 서버가 거절하게 한다. */
export const codeOf = (group: CodeGroupId, name: string): string => codes.get(group + '.' + name) ?? name;

/** 서버의 활성 공통 코드를 화면용으로 바꾼다. 보호 그룹은 기본 이름을 값으로 두고 운영자가 바꾼 이름을 표시 이름으로 더한다. */
export function toCodeBook(active: Readonly<Record<string, readonly {readonly code: string; readonly name: string}[]>>): CodeBook {
  const item = (group: string, code: string, name: string): CodeItem => {
    const base = codeGroups[group as CodeGroupId]?.protected ? names.get(group + '.' + code) : undefined;
    return base === undefined || base === name ? {code, name} : {code, name: base, label: name};
  };
  return Object.fromEntries(Object.entries(active).map(([group, items]) => [group, items.map(c => item(group, c.code, c.name))]));
}

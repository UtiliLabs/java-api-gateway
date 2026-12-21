import {codeGroups, type CodeGroupId} from '../src/shared/codes/code-book';

/**
 * 검토(Mock) 전용: 화면 선택 상자가 쓰는 공통 코드의 시작 값(04 U61).
 * 실제 제품은 DB migration 초기 자료(`config_object` 종류 COMMON_CODE)가 이 자리를 맡으며, 화면 코드에는 값이 없다.
 * 형식: 그룹 → [코드, 표시 이름][] (순서 = 화면 표시 순서). 목록에 나오는 모든 값은 여기 있어야 검색으로 찾을 수 있다
 * (`docs/tools/verify-select-codes.cjs`가 표본 값과 대조한다).
 */
const values: Record<CodeGroupId, readonly (readonly [string, string])[]> = {
  USE_YN: [['Y', '사용'], ['N', '미사용']],
  USE_STATE: [['ON', '사용'], ['OFF', '미사용'], ['NOT_APPLIED', '미적용']],
  APPLY_STATE: [
    ['APPLIED', '적용 완료'], ['CANDIDATE', '변경 후보'], ['REQUESTED', '승인 대기'], ['APPROVED', '승인 완료'],
    ['PARTIAL', '부분 적용'], ['FAILED', '적용 실패'], ['NOT_APPLIED', '미적용'], ['UNKNOWN', '미확인']
  ],
  CANDIDATE_STAGE: [['NONE', '없음'], ['SAVED', '저장'], ['REQUESTED', '승인 대기'], ['APPROVED', '승인 완료']],
  INSTANCE_APPLY: [['APPLIED', '적용 완료'], ['PARTIAL', '부분 적용'], ['NOT_APPLIED', '미적용'], ['NO_TARGET', '대상 서버 없음'], ['UNKNOWN', '미확인']],
  DEPLOY_STATE: [['APPLIED', '전체 적용 완료'], ['PARTIAL_FAILED', '일부 적용 실패'], ['RUNNING', '적용 진행 중'], ['UNKNOWN', '상태 미확인']],
  APPROVAL_STATE: [['PENDING', '승인 대기'], ['APPROVED', '승인 완료'], ['REJECTED', '반려'], ['WITHDRAWN', '철회']],
  REQUEST_TYPE: [['CREATE', '등록'], ['CHANGE', '변경'], ['GRANT', '사용 권한'], ['RETIRE', '폐기']],
  PROTOCOL: [['HTTP', 'HTTP'], ['HTTPS', 'HTTPS'], ['KAFKA', 'Kafka'], ['RABBITMQ', 'RabbitMQ']],
  VIRTUAL_STATE: [['ON', '사용'], ['OFF', '미사용'], ['CANDIDATE', '후보 사용']],
  AUTH_POLICY_TYPE: [['AUTH_SERVER', '인증 서버'], ['TOKEN', '토큰 정책']],
  COMM_POLICY_TYPE: [['TIMEOUT', '타임아웃'], ['HEALTH', 'Health'], ['ASYNC', '비동기']],
  // 받는 쪽(서버 인증서·호출자 신뢰 CA·호출자 인증서)과 보내는 쪽(대상 신뢰 CA·Client 인증서)을 섞지 않는다(C260).
  KEY_USAGE: [
    ['JWT_SIGN', 'JWT 서명'], ['TLS_SERVER', 'TLS 서버'], ['TLS_CLIENT', 'TLS Client'],
    ['CALLER_CA', '호출자 신뢰 CA'], ['CALLER_CERT', '호출자 인증서'], ['TARGET_CA', '대상 신뢰 CA']
  ],
  KEY_ALGORITHM: [['RSA', 'RSA'], ['EC', 'EC']],
  KEY_STATE: [['VALID', '유효'], ['EXPIRING', '만료 임박'], ['EXPIRED', '만료']],
  SIGN_ALGORITHM: [['RS256', 'RS256'], ['ES256', 'ES256']],
  TOKEN_FORMAT: [['JWT', 'JWT'], ['OPAQUE', 'OPAQUE']],
  TOKEN_TYPE: [['ACCESS', 'Access'], ['REFRESH', 'Refresh']],
  TOKEN_STATE: [['VALID', '유효'], ['EXPIRED', '만료'], ['REVOKED', '폐기']],
  CLIENT_AUTH_METHOD: [['SECRET_BASIC', 'client_secret_basic'], ['SECRET_POST', 'client_secret_post'], ['PRIVATE_KEY_JWT', 'private_key_jwt'], ['TLS_CLIENT_AUTH', 'tls_client_auth']],
  // 등록 ID 가운데에 쓰는 시스템 코드(영문 대문자 2~4자)와 같은 값이다.
  SYSTEM_CODE: [
    ['SHOP', 'SHOP'], ['ERP', 'ERP'], ['POS', 'POS'], ['CRM', 'CRM'], ['WMS', 'WMS'], ['PTN', 'PTN'],
    ['ORD', 'ORD'], ['PAY', 'PAY'], ['INV', 'INV'], ['BIL', 'BIL'], ['SHP', 'SHP'], ['PRD', 'PRD'],
    ['NTF', 'NTF'], ['DOC', 'DOC'], ['SUP', 'SUP'], ['ACC', 'ACC'], ['MKT', 'MKT'], ['PTS', 'PTS'],
    ['CPN', 'CPN'], ['RET', 'RET'], ['RFD', 'RFD'], ['STL', 'STL'], ['INT', 'INT'], ['EXT', 'EXT'],
    ['MOB', 'MOB'], ['FIN', 'FIN'], ['GOV', 'GOV'], ['LGS', 'LGS'], ['BAT', 'BAT']
  ],
  VIRTUAL_USE: [['DENY', '사용 안 함'], ['ALLOW', '허용']],
  CHANNEL: [['WEB', 'WEB'], ['APP', 'APP'], ['BATCH', 'BATCH'], ['API', 'API'], ['PARTNER', 'PARTNER']],
  AUDIENCE: [['JAG_API', 'jag-api'], ['JAG_PARTNER_API', 'jag-partner-api']],
  CONTROL_TYPE: [['BLOCK', '긴급 차단'], ['LIMIT', '일시 제한'], ['MAINTENANCE', '점검 제한']],
  CONTROL_STATE: [['SCHEDULED', '예약'], ['RUNNING', '진행 중'], ['ENDED', '종료'], ['CANCELED', '취소']],
  CONTROL_RESPONSE: [['DEFAULT', '기본 응답 (503 점검 중)'], ['CUSTOM', '직접 설정']],
  TIME_ZONE: [['ASIA_SEOUL', 'Asia/Seoul'], ['UTC', 'UTC']],
  IDEMPOTENCY_KEY: [['X_REQUEST_ID', 'X-Request-ID'], ['X_IDEMPOTENCY_KEY', 'X-Idempotency-Key'], ['TRANSACTION_ID', 'TRANSACTION_ID']],
  VALUE_DIRECTION: [['REQUEST', '요청'], ['RESPONSE', '응답']],
  VALIDATION_STATE: [['PENDING', '검증 대기'], ['VERIFIED', '검증됨'], ['FAILED', '검증 실패']],
  ASSIGN_TARGET: [['HEADER', 'HTTP Header'], ['JSON_BODY', 'JSON Body']],
  OVERFLOW_ACTION: [['REJECT', '제한 응답'], ['WAIT', '대기']],
  LOG_SCOPE: [['ENV', '환경 공통'], ['NODE', '인스턴스'], ['ADAPTER', 'Adapter'], ['API', 'API']],
  LOG_STORE: [['OFF', '저장 안 함'], ['PLAIN', '평문'], ['ENCRYPTED', '암호화']],
  LOG_TARGET_KIND: [['ENV', '환경 공통'], ['NODE', '인스턴스'], ['ADAPTER', 'Adapter']],
  LOG_LEVEL: [['TRACE', 'TRACE'], ['DEBUG', 'DEBUG'], ['INFO', 'INFO'], ['WARN', 'WARN'], ['ERROR', 'ERROR'], ['OFF', 'OFF']],
  LOG_SOURCE: [['ENV', '환경 공통'], ['NODE', '인스턴스'], ['ADAPTER', 'Adapter']],
  ALERT_EVENT: [
    ['HEALTH_FAIL', 'Health 연속 실패'], ['AUTH_FAIL', '인증 실패 임계치'], ['SPOOL_LIMIT', 'Spool 상한 주의'], ['LATENCY', '응답 지연'],
    ['ERROR_RATE', '오류율 초과'], ['SYNC_FAIL', '설정 동기화 실패'], ['CERT_EXPIRING', '인증서 만료 임박']
  ],
  ALERT_CHANNEL: [['SLACK', 'Slack'], ['MATTERMOST', 'Mattermost']],
  ENV: [['DEV', '개발'], ['STG', '검증'], ['PRD', '운영']],
  TRANSFER_STATE: [['PENDING', '검증 대기'], ['VERIFIED', '검증 완료'], ['FAILED', '검증 실패']],
  TRANSFER_REFS: [['INCLUDE', '포함'], ['EXCLUDE', '미포함']],
  TRANSFER_CONFLICT: [['STOP', '충돌 시 중단'], ['CANDIDATE', '새 변경 후보로 등록']],
  DIAG_ITEM: [['THREAD', '스레드 덤프'], ['RESOURCE', '자원 사용량'], ['CONFIG', '설정 요약'], ['ERROR_LOG', '최근 오류 로그']],
  TRANSFER_SCOPE: [
    ['SRC_ADAPTER', 'SRC Adapter 관리'], ['TGT_ADAPTER', 'TGT Adapter 관리'], ['API', 'API 등록 관리'], ['API_POLICY', 'API 정책 관리'],
    ['AUTH_POLICY', '인증 정책 관리'], ['SCOPE', 'Scope 관리'], ['CLIENT', 'Client 관리'], ['ALERT', '알림 설정 관리'],
    ['COMMON_CODE', '공통 코드'], ['COMMON_MESSAGE', '공통 메시지']
  ],
  REVEAL_PURPOSE: [['INCIDENT', '장애 원인 분석'], ['COMPLAINT', '고객 민원 확인'], ['SECURITY', '보안 사고 조사']],
  UNKNOWN_CONFIRM: [['DONE', '처리됨(성공)'], ['NOT_DONE', '처리 안 됨(실패)'], ['UNSURE', '확인 불가']],
  NODE_STATE: [['NORMAL', '정상'], ['FAULT', '장애'], ['SYNC_WAIT', '동기화 대기'], ['MAINTENANCE', '점검']],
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
  AUTH_ACTION: [['API_AUTHZ', 'API 인가'], ['TOKEN_ISSUE', '토큰 발급'], ['TOKEN_REFRESH', '토큰 갱신'], ['TOKEN_REVOKE', '토큰 폐기'], ['TLS_HANDSHAKE', 'TLS 연결']],
  AUDIT_ACTION: [
    ['VIEW', 'API 조회'], ['SAVE', '설정 저장'], ['REQUEST', 'API 신청'], ['APPROVE', 'API 신청 승인'], ['REJECT', 'API 신청 반려'],
    ['SYNC_ALL', '전체 동기화'], ['REVEAL', '원문 조회'], ['EXPORT', '엑셀 다운로드'], ['LOGIN', '로그인']
  ],
  AUDIT_RESULT: [['SUCCESS', '성공'], ['FAIL', '실패'], ['DENIED', '거부']],
  CATALOG_STATE: [['CANDIDATE', '변경 후보'], ['APPLIED', '적용 완료']],
  MENU_KIND: [['GROUP', '탐색 그룹'], ['SCREEN', '업무 화면']],
  MENU_LEVEL: [['L1', '1단계'], ['L2', '2단계'], ['L3', '3단계']],
  MENU_VISIBILITY: [['SHOW', '표시'], ['SHOW_PROTECTED', '표시 (보호)'], ['HIDE', '숨김']],
  LOG_CAPTURE: [['NONE', '수집 안 함'], ['HEADER', 'Header'], ['BODY', 'Body'], ['HEADER_BODY', 'Header / Body']],
  PROTECT_SCOPE: [
    ['CLIENT', 'Client'], ['SRC', 'SRC Adapter'], ['API', 'API'], ['ENDPOINT', 'TGT Endpoint'],
    ['TGT', 'TGT Adapter'], ['GROUP', '공유 용량 그룹'], ['CONSUMER', '메시징 소비 경로'], ['AUX', '관리·보조 작업'],
    ['NODE', 'JAG 노드']
  ],
  PROTECT_STATE: [
    ['NORMAL', '정상 처리'], ['WARN', '주의'], ['LIMIT', '처리량 제한'], ['OPEN', '자동 차단'], ['RECOVERING', '복구 중'],
    ['UNKNOWN', '상태 미확인']
  ],
  PROTECT_MODE: [['INHERIT', '공통 정책 상속'], ['MONITOR', '관측 및 경고만'], ['AUTO', '자동 차단 및 제한 복구']],
  ADAPTER_PROTOCOL: [['HTTP', 'HTTP/HTTPS'], ['KAFKA', 'Kafka'], ['RABBITMQ', 'RabbitMQ']],
  HTTP_METHOD: [
    ['POST', 'POST'], ['GET', 'GET'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE'], ['HEAD', 'HEAD'],
    ['OPTIONS', 'OPTIONS']
  ],
  API_TRANSFER: [['GENERAL', '일반'], ['UPLOAD', '업로드'], ['DOWNLOAD', '다운로드']],
  API_MODE: [['SYNC', '동기'], ['ASYNC', '비동기']],
  ROUTE_MATCH: [['NONE', '기본 경로 (조건 불일치 시)'], ['HEADER', 'Header 정확 일치'], ['KEY', 'Key 정확 일치'], ['PROPERTY', 'Property 정확 일치']],
  OFFSET_RESET: [['none', 'none · 미확정 위치 차단'], ['earliest', 'earliest · 최초 위치'], ['latest', 'latest · 최신 위치 (영향 확인 필요)']],
  MESSAGE_KEY_MODE: [['NONE', '없음'], ['APPROVED_POLICY', '승인된 값 설정 정책']],
  BROKER_SECURITY: [['TLS', 'TLS · 호스트명 검증'], ['PLAIN', 'TLS 미사용 · 환경 정책 검증 필요']],
  MESSAGE_ORDER: [['DEFAULT', '프로토콜 기본 · 전체 순서 미보장'], ['SERIAL', '정의된 범위 내 직렬 처리']],
  MESSAGE_RESULT: [['NOT_SENT', '미송신'], ['UNKNOWN', '결과 미확인'], ['CONFIRMED', '확인됨'], ['FAILED', '실패']],
  TLS_MODE: [['HTTP', 'HTTP'], ['HTTPS', 'HTTPS'], ['MTLS', 'mTLS']],
  CLIENT_CERT: [['NONE', '요청 안 함'], ['OPTIONAL', '선택 요청 (HTTPS/mTLS 공용)'], ['REQUIRED', '필수 요청']],
  CONTENT_TYPE: [['JSON', 'application/json'], ['TEXT', 'text/plain'], ['XML', 'application/xml']],
  CHARSET: [['UTF_8', 'UTF-8']],
  PORT_KIND: [['SRC', 'SRC'], ['TGT', 'TGT'], ['ADM', 'ADM']],
  APPROVAL_MODE: [['INHERIT', '상속'], ['REQUIRED', '승인 필수'], ['SKIP', '승인 생략']],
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
  EXTRACT_ENCODING: [['UTF_8', 'UTF-8'], ['APPROVED', '기타 승인 인코딩']],
  MISSING_ACTION: [['NEXT', '다음 후보'], ['ERROR', '오류']],
  MULTIPLE_ACTION: [['ERROR', '오류'], ['POLICY', '승인된 선택 정책']],
  CONDITION_KIND: [['REQUIRED', '필수'], ['LENGTH', '길이'], ['REGEX', '정규식'], ['COMPOSITE', '복합']],
  HEADER_ACTION: [['ADD', 'ADD'], ['DELETE', 'DELETE'], ['RENAME', 'RENAME'], ['SET', 'SET'], ['ALLOW', 'ALLOW'], ['DENY', 'DENY']],
  BODY_ACTION: [['SET', 'SET'], ['KEEP', 'KEEP'], ['REMOVE', 'REMOVE']],
  ASSIGN_SOURCE: [['ITEM', '등록 항목'], ['TRACE_ID', '대표 거래 ID'], ['UID', '내부 UID'], ['FIXED', '고정값'], ['NONE', '없음']],
  ASSIGN_CONFLICT: [['KEEP', '기존 값 유지'], ['CHANGE', '명시 변경'], ['FAIL', '실패']],
  FORWARD_BASE: [['SAFE', '안전 기본 전달'], ['ALLOWLIST', '허용 목록 전달']],
  BODY_TRANSFER: [['HTTP', '일반 HTTP'], ['FILE', '파일'], ['STREAM', 'Streaming'], ['ENCRYPTED', '암호화 본문']],
  RESPONSE_POLICY_KIND: [['CODE', '응답 코드 정책'], ['MESSAGE', '오류 메시지']],
  ERROR_STAGE: [['TARGET', '대상 응답'], ['GATEWAY', 'JAG 자체 오류']],
  LANGUAGE: [['KO_KR', 'ko-KR'], ['EN_US', 'en-US']],
  POLICY_SCOPE: [
    ['SYSTEM', '시스템'], ['ADAPTER', 'Adapter'], ['SRC', 'SRC'], ['TGT', 'TGT'], ['API', 'API'], ['CLIENT', 'Client'],
    ['GROUP', '공유 용량 그룹']
  ],
  THRESHOLD_UNIT: [['COUNT', '횟수'], ['RATE', '비율']]
};

/** 공통 코드 시드 행([그룹, 코드, 표시 이름, 설명, 보호 여부]). */
export const uiCodeRows = (Object.keys(codeGroups) as CodeGroupId[]).flatMap(g =>
  values[g].map(([code, name]) => [g, code, name, `${codeGroups[g].label} · 화면 선택 값`, codeGroups[g].protected] as const)
);

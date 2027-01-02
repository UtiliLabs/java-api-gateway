import * as React from 'react';

/**
 * 선택 상자 값의 단일 원천 — 공통 코드(04 U61).
 *
 * 화면의 선택 상자(검색 조건·등록/수정 양식)는 값을 코드에 적지 않고, 조회 결과 표본에서 만들지도 않는다.
 * 여기 등록한 코드 그룹 ID만 가리키고, 실제 값과 표시 이름·순서·사용 여부는 [공통 코드 관리]가 정한다
 * (DB `config_object` 종류 COMMON_CODE, 서버가 활성 스냅샷으로 제공 → `CatalogPort.activeCodes()`).
 * - 보호 그룹(protected): 서버 상태 의미와 1:1인 값(승인 상태·적용 상태 등). 표시 이름만 바꿀 수 있고 추가·삭제는 배포로만.
 * - 업무 그룹: 운영자가 값을 추가할 수 있다(채널·알림 이벤트·시간대 등). 서버가 같은 그룹으로 입력을 재검증한다.
 * 등록된 업무 대상(거래·Adapter·Client·인스턴스·인증 서버·메뉴)은 코드가 아니라 등록 목록 참조이고,
 * 상대 시스템이 정하는 열린 값(응답 코드 등)은 선택 상자가 아니라 입력 칸이다.
 * 그룹이 없거나 비어 있으면 선택 상자를 비활성 + 사유로 보인다(값을 지어내지 않는다).
 */
export interface CodeItem {
  /** 저장·전송 값(그룹 안에서 고유, 배포 후 불변). */
  readonly code: string;
  /** 화면 안에서 비교·저장에 쓰는 이름. 보호 그룹은 제품 기본 이름으로 고정되고, 업무 그룹은 운영자가 정한 이름이다. */
  readonly name: string;
  /** 운영자가 보호 그룹의 표시 이름을 바꿨을 때만 있다. 그릴 때는 {@link codeLabel}로 이 이름을 먼저 쓴다. */
  readonly label?: string;
}
/** 그룹 ID → 활성·사용 중인 코드(표시 순서대로). */
export type CodeBook = Readonly<Record<string, readonly CodeItem[]>>;

/** 화면이 참조하는 코드 그룹. 값은 두지 않는다(값은 공통 코드). */
export const codeGroups = {
  USE_YN: {label: '사용 여부', protected: true},
  USE_STATE: {label: '사용 상태', protected: true},
  APPLY_STATE: {label: '적용 상태', protected: true},
  CANDIDATE_STAGE: {label: '진행 단계', protected: true},
  INSTANCE_APPLY: {label: '인스턴스 적용', protected: true},
  DEPLOY_STATE: {label: '설정 적용 상태', protected: true},
  APPROVAL_STATE: {label: '승인 상태', protected: true},
  CLIENT_BLOCK: {label: '긴급 차단', protected: true},
  REQUEST_TYPE: {label: '신청 유형', protected: true},
  PROTOCOL: {label: '프로토콜', protected: true},
  VIRTUAL_STATE: {label: '가상 응답 상태', protected: true},
  AUTH_POLICY_TYPE: {label: '인증 정책 유형', protected: true},
  ASYNC_DEFAULTS: {label: '비동기 신규 설정', protected: false},
  COMM_POLICY_TYPE: {label: '통신 정책 유형', protected: true},
  KEY_USAGE: {label: '키 용도', protected: true},
  KEY_ALGORITHM: {label: '키 알고리즘', protected: true},
  KEY_STATE: {label: '키 상태', protected: true},
  SIGN_ALGORITHM: {label: '서명 알고리즘', protected: true},
  TOKEN_FORMAT: {label: '토큰 형식', protected: true},
  TOKEN_TYPE: {label: '토큰 유형', protected: true},
  TOKEN_STATE: {label: '토큰 상태', protected: true},
  CLIENT_AUTH_METHOD: {label: 'Client 인증 방식', protected: true},
  CLIENT_TYPE: {label: 'Client 유형', protected: true},
  OAUTH_GRANT: {label: 'OAuth Grant', protected: true},
  IDP_CLAIM: {label: '업무 IdP 사용자 식별 클레임', protected: false},
  CHANNEL: {label: '채널', protected: false},
  SYSTEM_CODE: {label: '연계 시스템', protected: false},
  VIRTUAL_USE: {label: 'Client 가상 응답 이용', protected: true},
  AUDIENCE: {label: 'Audience', protected: false},
  CONTROL_TYPE: {label: '통제 유형', protected: true},
  CONTROL_TARGET: {label: '서비스 통제 대상 유형', protected: true},
  CONTROL_STATE: {label: '통제 상태', protected: true},
  CONTROL_RESPONSE: {label: '통제 응답 방식', protected: true},
  TIME_ZONE: {label: '시간대', protected: false},
  IDEMPOTENCY_KEY: {label: '멱등 키 Header', protected: false},
  VALUE_DIRECTION: {label: '값 방향', protected: true},
  VALIDATION_STATE: {label: '검증 상태', protected: true},
  ASSIGN_TARGET: {label: '값 설정 위치', protected: true},
  TRAFFIC_PERIOD: {label: '호출량 기준 기간', protected: true},
  TRAFFIC_SCOPE: {label: '처리량 제어 범위', protected: true},
  TRAFFIC_POLICY: {label: '호출량 설정', protected: false},
  OVERFLOW_ACTION: {label: '초과 처리', protected: true},
  LOG_SCOPE: {label: '로그 범위', protected: true},
  TRACE_STORAGE: {label: '거래 로그 추가 정보 저장 방식', protected: true},
  LOG_STORE: {label: '로그 저장 방식', protected: true},
  LOG_TARGET_KIND: {label: '로그 대상 구분', protected: true},
  LOG_LEVEL: {label: '로그 레벨', protected: true},
  LOG_SOURCE: {label: '로그 설정 출처', protected: true},
  ALERT_SCOPE: {label: '알림 감시 범위', protected: true},
  ALERT_METRIC: {label: '알림 자원 지표', protected: true},
  ALERT_PROBE: {label: '알림 검사 결과', protected: true},
  ALERT_SIGNAL: {label: '알림 사건 전이', protected: true},
  ALERT_DEFAULTS: {label: '알림 규칙 기본값', protected: false},
  ALERT_EVENT: {label: '알림 이벤트', protected: false},
  ALERT_CHANNEL: {label: '알림 전달 채널', protected: false},
  ENV: {label: '환경', protected: true},
  TRANSFER_STATE: {label: '이관 검증 상태', protected: true},
  TRANSFER_REFS: {label: '참조 설정 포함', protected: true},
  TRANSFER_CONFLICT: {label: '이관 충돌 처리', protected: true},
  DIAG_ITEM: {label: '진단 수집 항목', protected: true},
  LOG_FILE_KIND: {label: '서버 로그 파일 종류', protected: true},
  TRANSFER_SCOPE: {label: '이관 대상 메뉴', protected: true},
  REVEAL_PURPOSE: {label: '원문 조회 목적', protected: false},
  UNKNOWN_CONFIRM: {label: '결과 미확인 확인 결과', protected: true},
  NODE_STATE: {label: '인스턴스 운영 상태', protected: true},
  NODE_MATCH: {label: '설정 일치', protected: true},
  NODE_ROLE: {label: '실행 역할', protected: true},
  NODE_VIRTUAL: {label: '인스턴스 가상 응답', protected: true},
  ACCOUNT: {label: '계정 상태', protected: true},
  TX_RESULT: {label: '거래 처리 결과', protected: true},
  TX_ORIGIN: {label: '거래 구분(실제·가상)', protected: true},
  OUTCOME: {label: '처리 결과(성공·실패)', protected: true},
  AUTH_RESULT: {label: '인증 결과', protected: true},
  AUTH_ACTION: {label: '인증 행위', protected: true},
  AUDIT_ACTION: {label: '관리 작업 행위', protected: true},
  AUDIT_RESULT: {label: '관리 작업 결과', protected: true},
  CATALOG_STATE: {label: '공통 코드·메시지 적용 상태', protected: true},
  MENU_KIND: {label: '메뉴 유형', protected: true},
  MENU_LEVEL: {label: '메뉴 단계', protected: true},
  MENU_VISIBILITY: {label: '메뉴 표시 여부', protected: true},
  MENU_AUDIENCE: {label: '메뉴 사용 대상', protected: true},
  LOG_CAPTURE: {label: '로그 수집 범위', protected: true},
  PROTECT_SCOPE: {label: '자동 통제 범위', protected: true},
  PROTECT_STATE: {label: '자동 통제 상태', protected: true},
  PROTECT_MODE: {label: '자동 장애 통제 방식', protected: true},
  ADAPTER_PROTOCOL: {label: 'Adapter 프로토콜', protected: true},
  CHANNEL_FUNCTION: {label: '통신 기능', protected: true},
  ADAPTER_HEALTH: {label: 'Adapter 운영 상태', protected: true},
  CHANNEL_STATE: {label: '통신 설정 상태', protected: true},
  CHANNEL_COMMAND: {label: '통신 설정 운영 명령', protected: true},
  TCP_FRAMING: {label: 'TCP 프레임 방식', protected: true},
  TCP_LENGTH_FORMAT: {label: 'TCP 길이 필드 형식', protected: true},
  TCP_BYTE_ORDER: {label: 'TCP 바이트 순서', protected: true},
  TCP_LENGTH_SCOPE: {label: 'TCP 길이 포함 범위', protected: true},
  TCP_PAYLOAD: {label: 'TCP 전문 형식', protected: true},
  TCP_MATCH: {label: 'TCP 응답 매핑', protected: true},
  TCP_HEALTH: {label: 'TCP 상태 확인', protected: true},
  TARGET_BALANCE: {label: '대상 서버 분배', protected: true},
  HTTP_VERSION: {label: 'HTTP 버전', protected: true},
  HTTP_HEALTH: {label: 'HTTP 상태 확인', protected: true},
  SEND_AUTH: {label: '송신 인증 방식', protected: true},
  TCP_CONNECTION: {label: 'TCP 연결 방식', protected: true},
  TCP_SECURITY: {label: 'TCP 연결 보안', protected: true},
  HTTP_METHOD: {label: 'HTTP Method', protected: true},
  API_TRANSFER: {label: '거래 전송 유형', protected: true},
  API_MODE: {label: '거래 처리 방식', protected: true},
  ROUTE_MATCH: {label: '메시지 경로 조건', protected: true},
  OFFSET_RESET: {label: 'Offset 초기 위치', protected: true},
  MESSAGE_KEY_MODE: {label: '메시지 Key 정책', protected: true},
  BROKER_SECURITY: {label: 'Broker 연결 보안', protected: true},
  MESSAGE_ORDER: {label: '메시지 처리 순서', protected: true},
  MESSAGE_RESULT: {label: '메시지 결과 상태', protected: true},
  TLS_MODE: {label: '연결 TLS 방식', protected: true},
  CLIENT_CERT: {label: 'Client 인증서 요청', protected: true},
  CONTENT_TYPE: {label: 'Content-Type', protected: false},
  CHARSET: {label: '문자셋', protected: false},
  PORT_KIND: {label: '포트 용도', protected: true},
  SYNC_SCOPE: {label: '적용 범위', protected: true},
  // 04 U86: 적용 방식. 순차 적용 가능 여부는 변경 내용으로 서버가 판정한다(apply-plan.ts rollingBlockers).
  APPLY_MODE: {label: '적용 방식', protected: true},
  GRANT_STATE: {label: '권한 부여 상태', protected: true},
  VALUE_TYPE: {label: '값 타입', protected: true},
  VALUE_REQUIRED: {label: '값 필수 여부', protected: true},
  VALUE_SENSITIVITY: {label: '값 민감도', protected: true},
  VALUE_PURPOSE: {label: '값 허용 용도', protected: true},
  OVERRIDE_RULE: {label: '거래별 재정의', protected: true},
  EXTRACT_SOURCE: {label: '값 추출 출처', protected: true},
  LENGTH_UNIT: {label: '길이 단위', protected: true},
  EXTRACT_ENCODING: {label: '추출 인코딩', protected: false},
  MISSING_ACTION: {label: '누락 처리', protected: true},
  MULTIPLE_ACTION: {label: '다중값 처리', protected: true},
  CONDITION_KIND: {label: '검증 조건 유형', protected: true},
  VALIDATION_TYPE: {label: '검증 데이터 타입', protected: true},
  COMPARE_OP: {label: '조건 비교', protected: true},
  LOGIC_OP: {label: '조건 결합', protected: true},
  HEADER_ACTION: {label: 'Header 동작', protected: true},
  BODY_ACTION: {label: 'Body 동작', protected: true},
  ASSIGN_SOURCE: {label: '설정 값 출처', protected: true},
  ASSIGN_CONFLICT: {label: '값 충돌 처리', protected: true},
  FORWARD_BASE: {label: '기본 전달 방식', protected: true},
  BODY_TRANSFER: {label: '본문 전송 유형', protected: true},
  RESPONSE_POLICY_KIND: {label: '응답 정책 종류', protected: true},
  ERROR_STAGE: {label: '오류 발생 위치', protected: true},
  LANGUAGE: {label: '언어', protected: false},
  POLICY_SCOPE: {label: '정책 적용 범위', protected: true},
  THRESHOLD_UNIT: {label: '임계 단위', protected: true},
  DB_KIND: {label: 'DB 종류', protected: true},
  JOB_TYPE: {label: '처리 단계 유형', protected: true},
  TRIGGER_TYPE: {label: '실행 계기', protected: true},
  RUN_STATE: {label: '실행 상태', protected: true},
  RECORD_STATE: {label: '레코드 처리 상태', protected: true},
  FILE_STATE: {label: '파일 처리 상태', protected: true},
  CLAIM_MODE: {label: '작업 선점 방식', protected: true},
  WRITE_MODE: {label: '반영 방식', protected: true},
  SQL_UNIT: {label: 'SQL 실행 단위', protected: true},
  SQL_FAIL_ACTION: {label: 'SQL 실패 시', protected: true},
  STALE_CLAIM: {label: '오래된 선점 회수', protected: true},
  OVERLAP_POLICY: {label: '이전 실행 미완료 시', protected: true},
  MISFIRE_POLICY: {label: '누락 회차 처리', protected: true},
  SCHEDULE_KIND: {label: '실행 조건', protected: true},
  CALENDAR_POLICY: {label: '캘린더 정책', protected: true},
  TRADE_KIND: {label: '처리 방식', protected: true},
  WEEKDAY: {label: '요일', protected: true},
  DAY_KIND: {label: '날짜 구분', protected: true},
  CALENDAR_STATE: {label: '캘린더 상태', protected: true},
  CALENDAR_PURPOSE: {label: '캘린더 용도', protected: true},
  FILE_DONE_CHECK: {label: '수집 완료 확인', protected: true},
  SOURCE_FILE_ACTION: {label: '원본 처리', protected: true},
  CHAIN_CONDITION: {label: '선행 조건', protected: true},
  SUCCESSOR_WHEN: {label: '후행 실행 시점', protected: true},
  EDI_STANDARD: {label: 'EDI 표준', protected: true},
  ALERT_SEVERITY: {label: '알림 심각도', protected: true},
  FILE_FORMAT: {label: '파일 형식', protected: true},
  RETRY_SCOPE: {label: '재처리 범위', protected: true},
  VALIDATION_POLICY: {label: '값 검증 설정', protected: false},
  LIST_PAGE_POLICY: {label: '목록 표시 설정', protected: false},
  DEPLOYMENT_POLICY: {label:'설정 적용 제한', protected:false},
  EXCEL_POLICY: {label:'엑셀 제한', protected:false},
  TRANSFER_POLICY: {label:'설정 이관 제한', protected:false},
  STAT_POLICY: {label: '거래 통계 조회 설정', protected: false},
  STAT_PRESET: {label: '거래 통계 빠른 기간', protected: false},
  OAUTH_POLICY_DEFAULT: {label: '인증 정책 등록 기본값', protected: false},
  DASHBOARD_POLICY: {label: '대시보드 관측 정책', protected: false},
  DASHBOARD_WINDOW: {label: '대시보드 관측 기간', protected: true},
  LIST_PAGE_SIZE: {label: '목록 페이지당 건수', protected: false},
  LIST_PAGE_DEFAULT: {label: '목록 기본 건수', protected: false}
} as const satisfies Record<string, {label: string; protected: boolean}>;
export type CodeGroupId = keyof typeof codeGroups;

/** 활성 공통 코드 스냅샷. 로그인 후 앱 조립부가 채우고 화면 이동·공통 코드 적용 후 다시 읽는다. */
export const CodeBookContext = React.createContext<CodeBook>({});

/** 그룹의 이름 목록(선택 상자 값). 그룹이 없으면 빈 목록. */
export const codeNames = (book: CodeBook, group: CodeGroupId): readonly string[] => (book[group] || []).map(c => c.name);
/** 화면 값(이름)을 사용자에게 보일 표시 이름으로 바꾼다. 바뀐 이름이 없거나 그룹 밖의 값이면 그대로다. */
export const codeLabel = (book: CodeBook, group: CodeGroupId | undefined, name: string): string =>
  (group && book[group]?.find(c => c.name === name)?.label) || name;

/** 그룹이 비었을 때 선택 상자에 보일 비활성 사유. */
export const missingCodeReason = (group: CodeGroupId) =>
  `공통 코드 '${codeGroups[group].label}'(${group}) 그룹이 없거나 비어 있어 선택할 수 없습니다. [공통 코드 관리]에서 확인하세요.`;

/**
 * 표시 값 비교. 목록 칸이 'HTTPS → HTTPS', 'Slack · 1개', '미사용 (변경 후 사용)'처럼 코드 이름을 품은 묶음일 때도
 * 구성 토큰이 코드 이름과 같으면 일치로 본다.
 */
export const codeMatches = (cell: string, name: string) =>
  cell === name || cell.split(/\s*(?:→|·|,|\/|\()\s*/).some(t => t.replace(/\)$/, '').trim() === name);

/** 새 통신 설정에만 적용한다. 저장된 표시 여부는 Adapter 설정을 따른다. */
export function newChannelVisible(book: CodeBook): boolean {
  return book.DASHBOARD_POLICY?.find(item => item.code === 'NEW_CHANNEL')?.name !== '0';
}

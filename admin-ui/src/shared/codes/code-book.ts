import * as React from 'react';

/**
 * 선택 상자 값의 단일 원천 — 공통 코드(04 U61).
 *
 * 화면의 선택 상자(검색 조건·등록/수정 양식)는 값을 코드에 적지 않고, 조회 결과 표본에서 만들지도 않는다.
 * 여기 등록한 코드 그룹 ID만 가리키고, 실제 값과 표시 이름·순서·사용 여부는 [공통 코드 관리]가 정한다
 * (DB `config_object` 종류 COMMON_CODE, 서버가 활성 스냅샷으로 제공 → `CatalogPort.activeCodes()`).
 * - 보호 그룹(protected): 서버 상태 의미와 1:1인 값(승인 상태·적용 상태 등). 표시 이름만 바꿀 수 있고 추가·삭제는 배포로만.
 * - 업무 그룹: 운영자가 값을 추가할 수 있다(채널·알림 이벤트·시간대 등). 서버가 같은 그룹으로 입력을 재검증한다.
 * 등록된 업무 대상(API·Adapter·Client·인스턴스·인증 서버·메뉴)은 코드가 아니라 등록 목록 참조이고,
 * 상대 시스템이 정하는 열린 값(응답 코드 등)은 선택 상자가 아니라 입력 칸이다.
 * 그룹이 없거나 비어 있으면 선택 상자를 비활성 + 사유로 보인다(값을 지어내지 않는다).
 */
export interface CodeItem {
  /** 저장·전송 값(그룹 안에서 고유, 배포 후 불변). */
  readonly code: string;
  /** 화면 표시 이름(공통 코드 관리에서 변경 가능). */
  readonly name: string;
}
/** 그룹 ID → 활성·사용 중인 코드(표시 순서대로). */
export type CodeBook = Readonly<Record<string, readonly CodeItem[]>>;

/** 화면이 참조하는 코드 그룹. 값은 두지 않는다(값은 공통 코드). */
export const codeGroups = {
  USE_YN: {label: '사용 여부', protected: true},
  USE_STATE: {label: '사용 상태', protected: true},
  APPLY_STATE: {label: '적용 상태', protected: true},
  CANDIDATE_STAGE: {label: '변경 후보 단계', protected: true},
  INSTANCE_APPLY: {label: '인스턴스 적용', protected: true},
  DEPLOY_STATE: {label: '설정 적용 상태', protected: true},
  APPROVAL_STATE: {label: '승인 상태', protected: true},
  REQUEST_TYPE: {label: '신청 유형', protected: true},
  PROTOCOL: {label: '프로토콜', protected: true},
  VIRTUAL_STATE: {label: '가상 응답 상태', protected: true},
  AUTH_POLICY_TYPE: {label: '인증 정책 유형', protected: true},
  COMM_POLICY_TYPE: {label: '통신 정책 유형', protected: true},
  KEY_USAGE: {label: '키 용도', protected: true},
  KEY_ALGORITHM: {label: '키 알고리즘', protected: true},
  KEY_STATE: {label: '키 상태', protected: true},
  SIGN_ALGORITHM: {label: '서명 알고리즘', protected: true},
  TOKEN_FORMAT: {label: '토큰 형식', protected: true},
  TOKEN_TYPE: {label: '토큰 유형', protected: true},
  TOKEN_STATE: {label: '토큰 상태', protected: true},
  CLIENT_AUTH_METHOD: {label: 'Client 인증 방식', protected: true},
  CHANNEL: {label: '채널', protected: false},
  SYSTEM_CODE: {label: '연계 시스템', protected: false},
  VIRTUAL_USE: {label: 'Client 가상 응답 이용', protected: true},
  AUDIENCE: {label: 'Audience', protected: false},
  CONTROL_TYPE: {label: '통제 유형', protected: true},
  CONTROL_STATE: {label: '통제 상태', protected: true},
  CONTROL_RESPONSE: {label: '통제 응답 방식', protected: true},
  TIME_ZONE: {label: '시간대', protected: false},
  IDEMPOTENCY_KEY: {label: '멱등 키 Header', protected: false},
  VALUE_DIRECTION: {label: '값 방향', protected: true},
  VALIDATION_STATE: {label: '검증 상태', protected: true},
  ASSIGN_TARGET: {label: '값 설정 위치', protected: true},
  OVERFLOW_ACTION: {label: '초과 처리', protected: true},
  LOG_SCOPE: {label: '로그 범위', protected: true},
  LOG_STORE: {label: '로그 저장 방식', protected: true},
  LOG_TARGET_KIND: {label: '로그 대상 구분', protected: true},
  LOG_LEVEL: {label: '로그 레벨', protected: true},
  LOG_SOURCE: {label: '로그 설정 출처', protected: true},
  ALERT_EVENT: {label: '알림 이벤트', protected: false},
  ALERT_CHANNEL: {label: '알림 전달 채널', protected: false},
  ENV: {label: '환경', protected: true},
  TRANSFER_STATE: {label: '이관 검증 상태', protected: true},
  TRANSFER_REFS: {label: '참조 설정 포함', protected: true},
  TRANSFER_CONFLICT: {label: '이관 충돌 처리', protected: true},
  DIAG_ITEM: {label: '진단 수집 항목', protected: true},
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
  LOG_CAPTURE: {label: '로그 수집 범위', protected: true},
  PROTECT_SCOPE: {label: '자동 통제 범위', protected: true},
  PROTECT_STATE: {label: '자동 통제 상태', protected: true},
  PROTECT_MODE: {label: '자동 장애 통제 방식', protected: true},
  ADAPTER_PROTOCOL: {label: 'Adapter 프로토콜', protected: true},
  HTTP_METHOD: {label: 'HTTP Method', protected: true},
  API_TRANSFER: {label: 'API 전송 유형', protected: true},
  API_MODE: {label: 'API 처리 방식', protected: true},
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
  APPROVAL_MODE: {label: '승인 정책', protected: true},
  SYNC_SCOPE: {label: '동기화 범위', protected: true},
  GRANT_STATE: {label: '권한 부여 상태', protected: true},
  VALUE_TYPE: {label: '값 타입', protected: true},
  VALUE_REQUIRED: {label: '값 필수 여부', protected: true},
  VALUE_SENSITIVITY: {label: '값 민감도', protected: true},
  VALUE_PURPOSE: {label: '값 허용 용도', protected: true},
  OVERRIDE_RULE: {label: 'API별 재정의', protected: true},
  EXTRACT_SOURCE: {label: '값 추출 출처', protected: true},
  LENGTH_UNIT: {label: '길이 단위', protected: true},
  EXTRACT_ENCODING: {label: '추출 인코딩', protected: false},
  MISSING_ACTION: {label: '누락 처리', protected: true},
  MULTIPLE_ACTION: {label: '다중값 처리', protected: true},
  CONDITION_KIND: {label: '검증 조건 유형', protected: true},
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
  THRESHOLD_UNIT: {label: '임계 단위', protected: true}
} as const satisfies Record<string, {label: string; protected: boolean}>;
export type CodeGroupId = keyof typeof codeGroups;

/** 활성 공통 코드 스냅샷. 로그인 후 앱 조립부가 채우고 화면 이동·공통 코드 적용 후 다시 읽는다. */
export const CodeBookContext = React.createContext<CodeBook>({});

/** 그룹의 표시 이름 목록(선택 상자 값). 그룹이 없으면 빈 목록. */
export const codeNames = (book: CodeBook, group: CodeGroupId): readonly string[] => (book[group] || []).map(c => c.name);

/** 그룹이 비었을 때 선택 상자에 보일 비활성 사유. */
export const missingCodeReason = (group: CodeGroupId) =>
  `공통 코드 '${codeGroups[group].label}'(${group}) 그룹이 없거나 비어 있어 선택할 수 없습니다. [공통 코드 관리]에서 확인하세요.`;

/**
 * 표시 값 비교. 목록 칸이 'HTTPS → HTTPS', 'Slack · 1개', '미사용 (후보 사용)'처럼 코드 이름을 품은 묶음일 때도
 * 구성 토큰이 코드 이름과 같으면 일치로 본다.
 */
export const codeMatches = (cell: string, name: string) =>
  cell === name || cell.split(/\s*(?:→|·|,|\/|\()\s*/).some(t => t.replace(/\)$/, '').trim() === name);

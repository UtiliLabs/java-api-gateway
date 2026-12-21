/** 02 표 12의 주요 열과 제외 범위(요약 시안), 실제 양식 schema는 A절/P10 원천. */
export interface ExcelSpec {
  title: string;
  source: string;
  columns: string;
  details: string;
}
export const excelSpecs: Record<string, ExcelSpec> = {
  adapters: {
    title: 'SRC Adapter 관리',
    source: 'A.02',
    columns: 'DATA: Adapter ID·이름·Protocol·Bind IP·Port·TLS 자산 참조·사용 여부',
    details: 'ALLOW_CONDITION: 등록 항목 객체 ID/revision·허용값; TLS 비밀 제외'
  },
  'adapters-tgt': {
    title: 'TGT Adapter 관리',
    source: 'A.03~A.04',
    columns: 'DATA: Adapter ID·이름·Protocol·부하분산·인증/신뢰 정책 참조·timeout',
    details:
      'ENDPOINT: 주소·Port·Health; 단계별 타임아웃은 DATA에 전부 포함(상속/직접값 구분); 인증 비밀 제외. EDIT 동일 보호값 유지, 신규/방식 변경의 필수 보호값은 일반 등록/편집 안내 및 행 오류(전건 미저장)'
  },
  apis: {
    title: 'API 등록 관리',
    source: 'A.05',
    columns:
      'DATA: API ID·이름·업무 용도(purpose)·전송 유형(transfer_type)·Method·수신/대상 URI·처리 방식·요청/응답 형식·각 최대 크기(bytes)·정책 참조',
    details: 'SRC_REF/ROUTE/POLICY_REF: 전체 참조; 실제 grant·승인 상태 제외'
  },
  'auth-policies': {
    title: '인증 정책',
    source: 'A.07',
    columns: 'DATA: 정책 ID·유형·issuer·형식·TTL·Grant·키 참조',
    details: 'SERVER/TOKEN 유형별 필드; 키/Secret 원문 제외'
  },
  clients: {
    title: 'Client',
    source: 'A.09',
    columns: 'DATA: Client ID·이름·유형·Grant·인증 방식·서버 참조·사용 여부',
    details: 'SCOPE_REF: 승인된 기본 후보만; 미승인 REDIRECT/PKCE 입력 제외, Secret·권한 부여 제외'
  },
  scopes: {
    title: 'Scope',
    source: 'A.10',
    columns: 'DATA: 인증 서버 ID+Scope ID(업무 키; 수정 시 불변 참조 ID/revision 포함)·Scope 이름·설명·사용 여부',
    details:
      'API_REF: 부모 인증 서버 ID+Scope ID 및 허용 가능 API 객체 ID/revision(0건 허용=호출 허용 0건); 실제 API grant 제외'
  },
  'service-controls': {
    title: '서비스 통제',
    source: 'A.16',
    columns: 'DATA: 통제 ID·유형·시작/종료·사유·응답 정책',
    details: 'TARGET_REF: 허용 대상 ID; 점검 초안만, 실행 상태 제외'
  },
  'log-settings': {
    title: 'DB 로그 예외',
    source: 'A.17',
    columns: 'DATA: 예외 ID·대상 유형/ID·요청/응답 설정값(OFF/PLAIN/ENCRYPTED)·허용 수집 범위',
    details:
      '공통 모드/정리 시각 및 방향별 적용값·출처는 읽기 전용; 실제 기록 제외. 공통 보호 우선순위는 A.17에서 재산정.'
  },
  'log-settings-file': {
    title: '파일 로그 예외',
    source: 'A.18',
    columns: 'DATA: 예외 ID·대상 유형/ID·레벨 또는 상속',
    details: '공통 경로·롤링·정리 시각 및 실제 로그 제외'
  },
  notifications: {
    title: '알림 발송 규칙',
    source: 'A.19',
    columns: 'DATA: 규칙 ID·이름·이벤트·수신 그룹 참조·사용 여부',
    details: 'CONDITION: 대상·임계·지속·억제/회복; 채널/연락처/인증정보 제외'
  },
  'value-extraction': {
    title: '값 추출 관리',
    source: 'A.20',
    columns: 'DATA: 항목 ID·이름·방향·타입·민감도·용도',
    details: 'SELECTOR: 항목 ID·출처/형식·위치·순서; 거래 ID 후보는 등록 항목 ID/revision 참조'
  },
  'value-validation': {
    title: '값 검증 관리',
    source: 'A.21',
    columns: 'DATA: 규칙 ID·이름·방향·실패 응답 참조',
    details: 'CONDITION: 등록 항목 객체 ID/revision·연산·값·조건 순서/허용 CEL'
  },
  'value-assignment': {
    title: '값 설정 관리',
    source: 'A.22',
    columns: 'DATA: 정책 ID·이름·설명·방향·기본 전달 방식·사용 여부',
    details:
      'RULE: 값 출처(종류 및 등록 항목 ID/revision·대표 거래 ID·내부 UID·보호된 고정값 중 해당 값; 값 없는 동작은 NONE)·대상·동작·충돌·순서'
  },
  'response-mapping': {
    title: '응답 코드 관리',
    source: 'A.23',
    columns: 'DATA: 정책 ID·유형·이름·사용 여부',
    details: 'MAPPING 또는 MESSAGE: 유형별 원본/최종 코드·메시지·허용 변수'
  },
  'traffic-control': {
    title: '호출량·부하 관리',
    source: 'A.24',
    columns: 'DATA: 정책 ID·이름·범위·사용 여부',
    details: 'LIMIT: Rate/Burst/Quota·동시성/대기·회복/단위'
  },
  'communication-policies': {
    title: '통신·비동기 관리',
    source: 'A.25',
    columns: 'DATA: 정책 ID·이름·유형·사용 여부',
    details: 'TYPE_DETAIL: Timeout/Health/CB/Retry/비동기 조건부 필드'
  },
  'common-codes': {
    title: '공통 코드',
    source: '통합 표준 §2.1.1',
    columns: '식별 코드·그룹·이름·설명·사용 여부',
    details: '보호 의미·적용값·참조·권한·이력 제외. 불변 식별자/그룹은 수정 금지.'
  },
  'common-messages': {
    title: '공통 메시지',
    source: '통합 표준 §2.1.1',
    columns: '메시지 ID·영역·이름·문구·사용 여부',
    details: '변수 schema·보호·참조·활성값·권한 변경 금지. 허용 변수만 사용.'
  }
};

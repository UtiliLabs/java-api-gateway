import {type ScreenHelp, syncAfter, tradeTip, deleteTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const valueValidationHelp: ScreenHelp = {
  form: [
    ['규칙 이름', '업무 이름.'],
    ['명령코드 항목', 'HTTP Header·TCP 전문 헤더·메시지 속성에서 꺼낸 명령코드 추출 항목. 지정하면 규칙마다 적용할 명령코드를 고릅니다(비우면 모든 거래에 적용).'],
    ['규칙', '항목 · 검사 유형(필수·허용값·데이터 타입·정확한 길이·길이 범위·정규식·복합) · 길이 단위(문자/byte) · 적용 조건 · 오류 코드. CEL은 자동 생성되어 읽기 전용으로 보입니다.'],
    ['샘플 시험', '시험 프로토콜과 시험 전문(Header 줄 · 빈 줄 · Body)을 넣어 규칙별 통과·실패와 실패 시 처리를 확인합니다.'],
    ['변경 사유', '승인용 사유.']
  ],
  purpose:
    '명령코드에 따라 Body 값의 필수·허용값·타입·길이·패턴을 게이트웨이에서 먼저 확인합니다. HTTP·TCP·Kafka·RabbitMQ에 같은 규칙을 쓰고, 실패하면 대상 시스템에 보내지 않습니다.',
  features: [
    ['＋ 신규 등록', '명령코드 항목을 고르고 규칙을 추가합니다. 조건식을 직접 쓰지 않아도 됩니다.'],
    ['샘플 시험', '샘플 전문에서 값을 추출해 규칙별 결과와 첫 실패의 오류 코드·프로토콜별 처리를 보여줍니다. 화면 안 모의 시험이며 실제 송신하지 않습니다.'],
    ['사용 중지 · 삭제', deleteTip]
  ],
  before: [{route: 'value-extraction', what: '명령코드·검증할 값의 추출 위치 등록'}, {route: 'response-mapping', what: '오류 코드별 응답 준비'}],
  after: [{route: 'apis', what: '거래에 검증 규칙 연결'}, syncAfter],
  tips: [
    tradeTip,
    '길이 단위가 byte이면 추출 항목의 문자셋으로 셉니다(EUC-KR 한글 1자 = 2byte, UTF-8 = 3byte).',
    '실패 시 HTTP는 400 오류 본문, TCP는 오류 응답 전문(미정의면 연결 종료), Kafka는 DLT, RabbitMQ는 DLQ로 보냅니다. 재시도하지 않습니다.'
  ]
};

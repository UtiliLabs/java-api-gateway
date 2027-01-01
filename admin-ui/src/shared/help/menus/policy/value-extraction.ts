import {type ScreenHelp, syncAfter, tradeTip, deleteTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const valueExtractionHelp: ScreenHelp = {
  form: [['항목 이름', '업무 이름.'], ['방향', '요청 또는 응답.'], ['추출 위치', 'Header 이름(메시징은 Kafka Header·RabbitMQ Property), Query 이름, JSON 경로(예: $.order.no), TCP 고정 길이 위치(시작·길이, 문자 또는 byte)·구분자 등. 한 번 추출한 값을 검증·라우팅·추적이 함께 씁니다.'], ['사용 여부 · 설명 · 변경 사유', '운영 사용 여부와 용도, 승인용 사유.']],
  purpose: 'HTTP·TCP·Kafka·RabbitMQ 요청·응답에서 거래 추적·검증·라우팅에 쓸 값(예: 주문번호, 전문 명령코드)을 꺼내는 규칙을 정합니다.',
  features: [
    ['＋ 신규 등록', '항목 ID·추출 위치(Header·Query·Body 경로)·형식을 입력합니다.'],
    ['추출 시험', '예시 전문으로 실제 추출 결과를 확인합니다.'],
    ['사용 중지 · 삭제', deleteTip]
  ],
  after: [
    {route: 'value-validation', what: '추출한 값의 검증 규칙 등록'},
    {route: 'apis', what: '거래에 추출 규칙 연결'},
    syncAfter
  ],
  tips: [tradeTip]
};

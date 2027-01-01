import {type ScreenHelp} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const authHistoryHelp: ScreenHelp = {
  purpose: '토큰 발급·검증·거래 인가·TLS 연결의 성공·거부 기록을 조회합니다.',
  features: [['기간·조건 검색', '발생일시는 필수이며 최대 24시간, 종료 시각은 그 초까지 포함(Asia/Seoul 기준)입니다. Client·결과·사유로 좁힙니다.'], ['엑셀 다운로드', '사유를 입력하고 내려받습니다(업로드 없음).']],
  after: [{route: 'clients', what: '실패가 잦은 Client 설정 확인'}],
  tips: ['TLS 연결에서 거부되면 거래가 시작되기 전이라 거래 로그에는 없습니다. 이 화면에서 사유를 확인합니다.', '조회 전용 기록입니다. 수정·삭제할 수 없습니다.']
};

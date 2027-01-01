import type {Screen} from '../../../../shared/config/screen-contract';

/** 거래 로그 조회의 열·검색 조건·편집 가능 여부를 정의한다. */
export const transactionLogsScreen: Screen = {
  id: 'transaction-logs',
  title: '거래 로그 조회',
  group: '거래 로그',
  section: '',
  columns: ['거래 ID', '거래 코드', '거래일자', '요청시간', '응답시간', '처리시간', '최종 코드 / 상태'],
  editable: false
};

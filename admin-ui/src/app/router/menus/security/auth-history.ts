import type {Screen} from '../../../../shared/config/screen-contract';

/** 인증 이력의 열·검색 조건·편집 가능 여부를 정의한다. */
export const authHistoryScreen: Screen = {
  id: 'auth-history',
  title: '인증 이력',
  group: '거래 연계 관리',
  section: '인증·보안 관리',
  columns: ['이력 ID', '발생일시', 'Client ID', '행위', '호출 IP', '결과'],
  editable: false
};

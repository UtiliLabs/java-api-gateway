import type {Screen} from '../../../../shared/config/screen-contract';

/** 대시보드의 열·검색 조건·편집 가능 여부를 정의한다. */
export const dashboardScreen: Screen = {
  id: 'dashboard',
  title: '대시보드',
  group: '대시보드',
  section: '',
  // 'Adapter 서비스 상태' 표: 통신 설정 단위(역할 기준). [Adapter 기준]으로 바꾸면 같은 열에 Adapter별 요약을 보인다(04 U79).
  columns: ['통신 설정', 'Adapter 이름', '역할', '상태', '정상/전체', '오류 건수 (5분)', '상태 설명'],
  editable: false
};

import type {Screen} from '../../../../shared/config/screen-contract';

/** 거래 통계의 열·검색 조건·편집 가능 여부를 정의한다. */
export const statisticsScreen: Screen = {
// 거래 통계(04 U55): 서버 집계 테이블(api_usage_*)만 조회한다. `jag.stats.enabled=false`면 메뉴를 숨긴다.
  // 목록 열은 권한 표·도움말·엑셀 내려받기 열의 기준이며, 화면은 전용 통계 페이지가 그린다.
  id: 'statistics',
  title: '거래 통계',
  group: '거래 통계',
  section: '',
  columns: ['구분', '거래 건수', '성공', '실패', '실패율', '평균 응답(ms)', 'P95(ms)', '최대(ms)'],
  editable: false
};

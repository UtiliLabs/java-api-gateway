import type {Screen} from '../../../../shared/config/screen-contract';

/** 설정 변경 승인의 열·검색 조건·편집 가능 여부를 정의한다. */
export const changeApprovalsScreen: Screen = {
// 승인 관리의 [설정 변경 승인] 탭(04 U85): 메뉴별 설정 변경 후보 중 승인 대기를 한곳에서 처리한다.
  id: 'change-approvals',
  title: '설정 변경 승인',
  group: '시스템 관리',
  section: '승인·적용 관리',
  columns: [],
  editable: false
};

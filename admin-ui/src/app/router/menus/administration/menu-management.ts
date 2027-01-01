import type {Screen} from '../../../../shared/config/screen-contract';

/** 메뉴 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const menuManagementScreen: Screen = {
  id: 'menu-management',
  title: '메뉴 관리',
  group: '시스템 관리',
  section: '권한 관리',
  columns: ['메뉴 ID', '메뉴 이름', '유형', '상위 메뉴', '단계', '표시 여부', '사용 대상'],
  editable: false
};

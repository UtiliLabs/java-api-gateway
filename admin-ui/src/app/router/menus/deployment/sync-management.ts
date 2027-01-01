import type {Screen} from '../../../../shared/config/screen-contract';

/** 설정 적용 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const syncManagementScreen: Screen = {
  id: 'sync-management',
  title: '설정 적용 관리',
  group: '시스템 관리',
  section: '승인·적용 관리',
  columns: [],
  editable: false
};

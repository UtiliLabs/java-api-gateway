import type {Screen} from '../../../../shared/config/screen-contract';

/** 사용자 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const adminAccountsScreen: Screen = {
  id: 'admin-accounts',
  title: '사용자 관리',
  group: '시스템 관리',
  section: '권한 관리',
  columns: ['로그인 ID', '직원명', '권한 그룹', '계정 상태', '최근 로그인'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '로그인 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '직원명',
      kind: 'text',
      primary: true
    },
    {
      column: 3,
      label: '계정 상태',
      kind: 'select',
      codeGroup: 'ACCOUNT',
      primary: true
    },
    {
      column: 2,
      label: '권한 그룹',
      kind: 'text'
    }
  ]
};

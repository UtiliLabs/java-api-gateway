import type {Screen} from '../../../../shared/config/screen-contract';

/** 권한 그룹 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const roleGroupsScreen: Screen = {
  id: 'role-groups',
  title: '권한 그룹 관리',
  group: '시스템 관리',
  section: '권한 관리',
  columns: ['그룹 ID', '그룹 이름', '계정 수', '사용 여부', '적용 상태'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '그룹 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '그룹 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 3,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN',
      primary: true
    },
    {
      column: 2,
      label: '계정 수',
      kind: 'numberRange'
    },
    {
      column: 4,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

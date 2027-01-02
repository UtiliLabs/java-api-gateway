import type {Screen} from '../../../../shared/config/screen-contract';

/** Scope 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const scopesScreen: Screen = {
  id: 'scopes',
  title: 'Scope 관리',
  group: '거래 연계 관리',
  section: '인증·보안 관리',
  columns: ['Scope ID', 'Scope 이름', '인증 서버', '사용 거래 수', '사용 여부', '적용 상태', '설명'],
  editable: false,
  filters: [
    {
      column: 0,
      label: 'Scope ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: 'Scope 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 4,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN',
      primary: true
    },
    {
      column: 2,
      label: '인증 서버',
      kind: 'reference'
    },
    {
      column: 3,
      label: '사용 거래 수',
      kind: 'numberRange'
    },
    {
      column: 6,
      label: '설명',
      kind: 'text'
    },
    {
      column: 5,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

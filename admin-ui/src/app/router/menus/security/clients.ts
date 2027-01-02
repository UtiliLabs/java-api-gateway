import type {Screen} from '../../../../shared/config/screen-contract';

/** Client 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const clientsScreen: Screen = {
  id: 'clients',
  title: 'Client 관리',
  group: '거래 연계 관리',
  section: '인증·보안 관리',
  columns: ['Client ID', 'Client 이름', '시스템', '채널', 'IP', '사용 여부', '긴급 차단', '적용 상태'],
  editable: false,
  filters: [
    {
      column: 0,
      label: 'Client ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: 'Client 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 2,
      label: '시스템',
      kind: 'select',
      codeGroup: 'SYSTEM_CODE'
    },
    {
      column: 3,
      label: '채널',
      kind: 'select',
      codeGroup: 'CHANNEL'
    },
    {
      column: 4,
      label: 'IP',
      kind: 'text'
    },
    {
      column: 5,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN',
      primary: true
    },
    {column: 6, label: '긴급 차단', kind: 'select', codeGroup: 'CLIENT_BLOCK'},
    {column: 7, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
  ]
};

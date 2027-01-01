import type {Screen} from '../../../../shared/config/screen-contract';

/** 토큰 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const tokensScreen: Screen = {
  id: 'tokens',
  title: '토큰 관리',
  group: '거래 연계 관리',
  section: '인증·보안 관리',
  columns: ['토큰 ID', 'Client ID', '유형', '발급시간', '만료시간', '상태'],
  editable: false,
  filters: [
    {
      column: 1,
      label: 'Client ID',
      kind: 'reference',
      primary: true
    },
    {
      column: 0,
      label: '토큰 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 5,
      label: '상태',
      kind: 'select',
      codeGroup: 'TOKEN_STATE',
      primary: true
    },
    {
      column: 2,
      label: '유형',
      kind: 'select',
      codeGroup: 'TOKEN_TYPE'
    },
    {
      column: 3,
      label: '발급시간',
      kind: 'datetimeRange'
    },
    {
      column: 4,
      label: '만료시간',
      kind: 'datetimeRange'
    }
  ]
};

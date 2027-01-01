import type {Screen} from '../../../../shared/config/screen-contract';

/** 키·인증서 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const keysCertificatesScreen: Screen = {
  id: 'keys-certificates',
  title: '키·인증서 관리',
  group: '거래 연계 관리',
  section: '인증·보안 관리',
  columns: ['키 ID', '인증서 이름', '용도', '알고리즘', '만료일', '상태'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '키 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '인증서 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 5,
      label: '상태',
      kind: 'select',
      codeGroup: 'KEY_STATE',
      primary: true
    },
    {
      column: 2,
      label: '용도',
      kind: 'select',
      codeGroup: 'KEY_USAGE'
    },
    {
      column: 3,
      label: '알고리즘',
      kind: 'select',
      codeGroup: 'KEY_ALGORITHM'
    },
    {
      column: 4,
      label: '만료일',
      kind: 'dateRange'
    }
  ]
};

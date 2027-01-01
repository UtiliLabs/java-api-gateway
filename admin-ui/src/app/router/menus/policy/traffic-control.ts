import type {Screen} from '../../../../shared/config/screen-contract';

/** 호출량·부하 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const trafficControlScreen: Screen = {
  id: 'traffic-control',
  title: '호출량·부하 관리',
  group: '거래 연계 관리',
  section: '거래 정책 관리',
  columns: ['정책 ID', '정책 이름', '적용 범위', 'TPS 한도', '초과 처리', '사용 여부'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '정책 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '정책 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 2,
      label: '적용 범위',
      kind: 'reference',
      primary: true
    },
    {
      column: 3,
      label: 'TPS 한도',
      kind: 'numberRange'
    },
    {
      column: 4,
      label: '초과 처리',
      kind: 'select',
      codeGroup: 'OVERFLOW_ACTION'
    },
    {
      column: 5,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN'
    }
  ]
};

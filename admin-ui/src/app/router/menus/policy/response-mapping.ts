import type {Screen} from '../../../../shared/config/screen-contract';

/** 응답 코드 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const responseMappingScreen: Screen = {
  id: 'response-mapping',
  title: '응답 코드 관리',
  group: '거래 연계 관리',
  section: '거래 정책 관리',
  columns: ['정책 ID', '정책 이름', '원본 코드', '최종 코드', '메시지', '사용 여부'],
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
      column: 3,
      label: '최종 코드',
      kind: 'reference',
      match: 'prefix',
      primary: true
    },
    {
      column: 2,
      label: '원본 코드',
      kind: 'reference',
      match: 'prefix'
    },
    {
      column: 5,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN'
    }
  ]
};

import type {Screen} from '../../../../shared/config/screen-contract';

/** 값 추출 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const valueExtractionScreen: Screen = {
  id: 'value-extraction',
  title: '값 추출 관리',
  group: '거래 연계 관리',
  section: '거래 정책 관리',
  columns: ['항목 ID', '항목 이름', '방향', '추출 위치 수', '사용 여부'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '항목 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '항목 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 2,
      label: '방향',
      kind: 'select',
      codeGroup: 'VALUE_DIRECTION',
      primary: true
    },
    {
      column: 4,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN'
    },
    {
      column: 3,
      label: '추출 위치 수',
      kind: 'numberRange'
    }
  ]
};

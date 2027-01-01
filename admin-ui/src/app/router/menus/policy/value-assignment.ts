import type {Screen} from '../../../../shared/config/screen-contract';

/** 값 설정 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const valueAssignmentScreen: Screen = {
  id: 'value-assignment',
  title: '값 설정 관리',
  group: '거래 연계 관리',
  section: '거래 정책 관리',
  columns: ['정책 ID', '정책 이름', '방향', '대상 위치', '규칙 수', '사용 여부', '적용 상태'],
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
      label: '방향',
      kind: 'select',
      codeGroup: 'VALUE_DIRECTION',
      primary: true
    },
    {
      column: 3,
      label: '대상 위치',
      kind: 'select',
      codeGroup: 'ASSIGN_TARGET'
    },
    {
      column: 4,
      label: '규칙 수',
      kind: 'numberRange'
    },
    {
      column: 5,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN'
    },
    {
      column: 6,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

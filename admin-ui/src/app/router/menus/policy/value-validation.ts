import type {Screen} from '../../../../shared/config/screen-contract';

/** 값 검증 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const valueValidationScreen: Screen = {
  id: 'value-validation',
  title: '값 검증 관리',
  group: '거래 연계 관리',
  section: '거래 정책 관리',
  columns: ['규칙 ID', '규칙 이름', '방향', '검증 상태', '사용 여부'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '규칙 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '규칙 이름',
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
      label: '검증 상태',
      kind: 'select',
      codeGroup: 'VALIDATION_STATE'
    },
    {
      column: 4,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN'
    }
  ]
};

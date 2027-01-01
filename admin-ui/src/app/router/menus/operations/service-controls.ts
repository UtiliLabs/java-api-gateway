import type {Screen} from '../../../../shared/config/screen-contract';

/** 서비스 통제 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const serviceControlsScreen: Screen = {
  id: 'service-controls',
  title: '서비스 통제 관리',
  group: '시스템 관리',
  section: '운영 관리',
  columns: ['통제 ID', '대상', '유형', '시작일시', '종료일시', '상태'],
  editable: false,
  filters: [
    {
      column: 1,
      label: '대상',
      kind: 'text',
      projection: 'idPrefix',
      primary: true
    },
    {
      column: 2,
      label: '유형',
      kind: 'select',
      codeGroup: 'CONTROL_TYPE',
      primary: true
    },
    {
      column: 5,
      label: '상태',
      kind: 'select',
      codeGroup: 'CONTROL_STATE',
      primary: true
    },
    {
      column: 0,
      label: '통제 ID',
      kind: 'text'
    },
    {
      column: 3,
      label: '시작일시',
      kind: 'datetimeRange'
    },
    {
      column: 4,
      label: '종료일시',
      kind: 'datetimeRange'
    }
  ]
};

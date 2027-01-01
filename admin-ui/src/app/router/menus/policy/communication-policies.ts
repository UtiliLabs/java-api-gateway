import type {Screen} from '../../../../shared/config/screen-contract';

/** 통신·비동기 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const communicationPoliciesScreen: Screen = {
  id: 'communication-policies',
  title: '통신·비동기 관리',
  group: '거래 연계 관리',
  section: '거래 정책 관리',
  columns: ['정책 ID', '정책 이름', '유형', '주요 설정', '사용 여부', '적용 상태'],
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
      label: '유형',
      kind: 'select',
      codeGroup: 'COMM_POLICY_TYPE',
      primary: true
    },
    {
      column: 4,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN'
    },
    {
      column: 5,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

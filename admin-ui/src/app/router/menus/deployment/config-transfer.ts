import type {Screen} from '../../../../shared/config/screen-contract';

/** 설정 이관 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const configTransferScreen: Screen = {
  id: 'config-transfer',
  title: '설정 이관 관리',
  group: '시스템 관리',
  section: '승인·적용 관리',
  columns: ['작업 ID', '원본 환경', '대상 환경', '생성일시', '검증 상태', '패키지 ID'],
  editable: false,
  filters: [
    {column:5,label:'패키지 ID',kind:'text'},
    {
      column: 0,
      label: '작업 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 2,
      label: '대상 환경',
      kind: 'select',
      codeGroup: 'ENV',
      primary: true
    },
    {
      column: 4,
      label: '검증 상태',
      kind: 'select',
      codeGroup: 'TRANSFER_STATE',
      primary: true
    },
    {
      column: 1,
      label: '원본 환경',
      kind: 'select',
      codeGroup: 'ENV'
    },
    {
      column: 3,
      label: '생성일시',
      kind: 'datetimeRange'
    }
  ]
};

import type {Screen} from '../../../../shared/config/screen-contract';

/** 로그 설정 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const logSettingsScreen: Screen = {
  id: 'log-settings',
  title: '로그 설정 관리',
  group: '시스템 관리',
  section: '운영 관리',
  columns: ['정책 ID', '범위', '상세 로그 저장', '보존', '정리 시간', '적용 상태'],
  editable: false,
  filters: [
    {
      column: 1,
      label: '범위',
      kind: 'select',
      codeGroup: 'LOG_SCOPE',
      primary: true
    },
    {
      column: 0,
      label: '정책 ID',
      kind: 'text'
    },
    {
      column: 2,
      label: '상세 로그 저장',
      kind: 'select',
      codeGroup: 'LOG_STORE'
    },
    {
      column: 5,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

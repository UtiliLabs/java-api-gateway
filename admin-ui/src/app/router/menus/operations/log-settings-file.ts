import type {Screen} from '../../../../shared/config/screen-contract';

/** 파일 로그의 열·검색 조건·편집 가능 여부를 정의한다. */
export const logSettingsFileScreen: Screen = {
  id: 'log-settings-file',
  title: '파일 로그',
  group: '시스템 관리',
  section: '운영 관리',
  columns: ['대상 ID', '대상 구분', '설정 레벨', '적용 레벨', '출처', '적용 상태'],
  editable: false,
  filters: [
    {
      column: 1,
      label: '대상 구분',
      kind: 'select',
      codeGroup: 'LOG_TARGET_KIND',
      primary: true
    },
    {
      column: 0,
      label: '대상 ID',
      kind: 'text'
    },
    {
      column: 3,
      label: '적용 레벨',
      kind: 'select',
      codeGroup: 'LOG_LEVEL'
    },
    {
      column: 4,
      label: '출처',
      kind: 'select',
      codeGroup: 'LOG_SOURCE'
    },
    {
      column: 5,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

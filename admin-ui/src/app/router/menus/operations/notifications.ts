import type {Screen} from '../../../../shared/config/screen-contract';

/** 알림 설정 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const notificationsScreen: Screen = {
  id: 'notifications',
  title: '알림 설정 관리',
  group: '시스템 관리',
  section: '운영 관리',
  columns: ['규칙 ID', '규칙 이름', '이벤트', '수신 그룹', '사용 여부', '적용 상태'],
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
      column: 4,
      label: '사용 여부',
      kind: 'select',
      codeGroup: 'USE_YN',
      primary: true
    },
    {
      column: 2,
      label: '이벤트',
      kind: 'select',
      codeGroup: 'ALERT_EVENT'
    },
    {
      column: 3,
      label: '수신 그룹',
      kind: 'reference'
    },
    {
      column: 5,
      label: '적용 상태',
      kind: 'select',
      codeGroup: 'APPLY_STATE'
    }
  ]
};

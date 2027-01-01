import type {Screen} from '../../../../shared/config/screen-contract';

/** 관리자 작업 이력의 열·검색 조건·편집 가능 여부를 정의한다. */
export const adminAuditScreen: Screen = {
  id: 'admin-audit',
  title: '관리자 작업 이력',
  group: '시스템 관리',
  section: '권한 관리',
  columns: ['감사 ID', '발생일시', '행위자', '행위', '대상 ID', '결과'],
  editable: false
};

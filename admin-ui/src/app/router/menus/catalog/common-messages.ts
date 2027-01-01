import type {Screen} from '../../../../shared/config/screen-contract';

/** 공통 메시지 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const commonMessagesScreen: Screen = {
  id: 'common-messages',
  title: '공통 메시지 관리',
  group: '시스템 관리',
  section: '공통 설정 관리',
  columns: ['식별 코드', '그룹', '이름', '표시 내용', '사용 여부', '적용 상태', '참조 수'],
  editable: false
};

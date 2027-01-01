import type {Screen} from '../../../../shared/config/screen-contract';

/** 설정 적용 이력의 열·검색 조건·편집 가능 여부를 정의한다. */
export const deploymentHistoryScreen: Screen = {
  id: 'deployment-history',
  title: '설정 적용 이력',
  group: '시스템 관리',
  section: '승인·적용 관리',
  columns: ['적용 ID', '설정 버전', '요청자', '적용일시', '인스턴스 적용 현황', '상태'],
  editable: false
};

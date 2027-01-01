import type {Screen} from '../../../shared/config/screen-contract';
/** 알림 수신 대상은 별도 메뉴가 아닌 동일 업무 내부의 읽기 모델이다. */
export const recipientScreen: Screen = {
  id: 'notification-recipients',
  title: '알림 설정 관리',
  group: '시스템 관리',
  section: '운영 관리',
  // 누가 받는지(담당 부서·수신자)를 목록에서 바로 본다. 받는 알림 규칙은 상세에서 본다.
  columns: ['그룹 ID', '그룹 이름', '담당 부서', '수신자', '전달 채널', '사용 여부', '적용 상태'],
  editable: false,
  // 02 표 424: 알림 설정 관리 기본 조건 = 설정 ID · 이름 · 사용 여부 (수신 대상 탭에서는 그룹 ID/이름).
  filters: [
    {column: 0, label: '그룹 ID', kind: 'text', primary: true},
    {column: 1, label: '그룹 이름', kind: 'text', primary: true},
    {column: 5, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN', primary: true},
    {column: 2, label: '담당 부서', kind: 'text'},
    {column: 3, label: '수신자', kind: 'text'},
    {column: 4, label: '전달 채널', kind: 'select', codeGroup: 'ALERT_CHANNEL'},
    {column: 6, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
  ]
};

import type {Screen} from '../../../../shared/config/screen-contract';

// 04 U69: 공통 스케줄러 하나가 처리 단계 거래·거래를 실행 요청한다(실제 실행·중복 방지는 공통 실행 엔진).
/** 스케줄 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const schedulesScreen: Screen = {
  id: 'schedules',
  title: '스케줄 관리',
  group: '거래 연계 관리',
  section: '거래 실행 관리',
  columns: ['스케줄 ID', '스케줄 이름', '대상', '실행 조건', '캘린더', '다음 실행', '사용 여부', '적용 상태'],
  editable: false,
  filters: [
    {column: 0, label: '스케줄 ID', kind: 'text', primary: true},
    {column: 1, label: '스케줄 이름', kind: 'text', primary: true},
    {column: 2, label: '대상', kind: 'text', primary: true},
    {column: 3, label: '실행 조건', kind: 'text'},
    {column: 4, label: '캘린더', kind: 'text'},
    {column: 5, label: '다음 실행', kind: 'datetimeRange'},
    {column: 6, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN'},
    {column: 7, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
  ]
};

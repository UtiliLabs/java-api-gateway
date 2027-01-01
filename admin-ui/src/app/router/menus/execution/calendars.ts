import type {Screen} from '../../../../shared/config/screen-contract';

// 04 U102: 관리자 전용 기준 정보. 연도를 만들거나 올리면 바로 쓰인다(초안·확정·승인 없음). 공통 코드·메시지와 같은 공통 설정 관리에 둔다.
/** 캘린더 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const calendarsScreen: Screen = {
  id: 'calendars',
  title: '캘린더 관리',
  group: '시스템 관리',
  section: '공통 설정 관리',
  columns: ['캘린더 ID', '캘린더 이름', '용도', '등록 연도', '사용 스케줄', '사용 여부', '적용 상태'],
  editable: false,
  filters: [
    {column: 0, label: '캘린더 ID', kind: 'text', primary: true},
    {column: 1, label: '캘린더 이름', kind: 'text', primary: true},
    {column: 2, label: '용도', kind: 'select', codeGroup: 'CALENDAR_PURPOSE', primary: true},
    {column: 3, label: '등록 연도', kind: 'text'},
    {column: 4, label: '사용 스케줄', kind: 'numberRange'},
    {column: 5, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN'},
    {column: 6, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
  ]
};

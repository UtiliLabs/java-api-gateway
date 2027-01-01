import type {Screen} from '../../../../shared/config/screen-contract';

// 04 U69·U76: 파일·DB·TCP Polling 처리 단계 거래. [거래 등록 관리]의 하위 화면이며 탐색 메뉴에 따로 보이지 않는다.
// SQL 단계·선점·결과 반영은 쓰는 것만 설정한다.
/** 거래 등록 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const jobsScreen: Screen = {
  id: 'jobs',
  title: '거래 등록 관리',
  group: '거래 연계 관리',
  section: '거래 관리',
  columns: ['거래 코드', '거래 이름', '처리 단계 유형', 'SRC', 'TGT', '실행 계기', '사용 여부', '적용 상태'],
  editable: false,
  filters: [
    {column: 0, label: '거래 코드', kind: 'text', primary: true},
    {column: 1, label: '거래 이름', kind: 'text', primary: true},
    {column: 2, label: '처리 단계 유형', kind: 'select', codeGroup: 'JOB_TYPE', primary: true},
    {column: 3, label: 'SRC', kind: 'text'},
    {column: 4, label: 'TGT', kind: 'text'},
    {column: 5, label: '실행 계기', kind: 'select', codeGroup: 'TRIGGER_TYPE'},
    {column: 6, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN'},
    {column: 7, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
  ]
};

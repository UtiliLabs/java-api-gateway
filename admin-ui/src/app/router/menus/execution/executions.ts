import type {Screen} from '../../../../shared/config/screen-contract';

// 04 U69: 스케줄·수동·On-Demand·Polling·선행 거래·재처리 실행 건의 단일 이력(job_run). 조회 기간 상한은 거래 로그와 같은 24시간.
/** 실행 현황 조회의 열·검색 조건·편집 가능 여부를 정의한다. */
export const executionsScreen: Screen = {
  id: 'executions',
  title: '실행 현황 조회',
  group: '거래 연계 관리',
  section: '거래 실행 관리',
  columns: ['실행 ID', '거래 코드', '거래 이름', '실행 계기', '업무일자', '시작일시', '처리시간', '처리 건수', '실패·미확인 건수', '실행 상태', '실행 인스턴스'],
  editable: false,
  filters: [
    {column: 2, label: '거래 이름', kind: 'text', primary: true},
    {column: 9, label: '실행 상태', kind: 'select', codeGroup: 'RUN_STATE', primary: true},
    // 실행 현황은 이력형 목록이라 거래 로그와 같은 24시간 상한을 쓴다(04 U56, 의견서 UI-18).
    {column: 5, label: '시작일시', kind: 'datetimeRange', primary: true, maxSpanHours: 24},
    {column: 0, label: '실행 ID', kind: 'text', match: 'prefix'},
    {column: 1, label: '거래 코드', kind: 'text'},
    {column: 3, label: '실행 계기', kind: 'select', codeGroup: 'TRIGGER_TYPE'},
    {column: 4, label: '업무일자', kind: 'dateRange'},
    {column: 6, label: '처리시간', kind: 'text'},
    {column: 7, label: '처리 건수', kind: 'numberRange'},
    {column: 8, label: '실패·미확인 건수', kind: 'numberRange'},
    {column: 10, label: '실행 인스턴스', kind: 'text'}
  ]
};

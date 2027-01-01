import {FieldSpec, ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {useField, nameField, describe} from '../common-fields';

/** 캘린더 연도 범위 입력(연도 생성). 종료 연도를 비우면 시작 연도 한 해만 처리한다. 서버도 같은 범위 규칙(최대 5년)으로 다시 검사한다. */
const yearRange = (verb: string): FieldSpec[] => [
  {key: 'from', label: '시작 연도', kind: 'number', required: true, min: 2000, max: 2100, placeholder: '2027'},
  {key: 'to', label: '종료 연도', kind: 'number', min: 2000, max: 2100, placeholder: '2028', hint: `비우면 시작 연도 한 해만 ${verb}합니다. 한 번에 최대 5년입니다.`,
    check: v => (!v.to ? '' : Number(v.to) < Number(v.from) ? '시작 연도보다 빠를 수 없습니다.' : Number(v.to) - Number(v.from) > 4 ? '한 번에 최대 5년까지입니다.' : '')}
];

/** 캘린더 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const calendars: ScreenSpec = {
  // 관리자 전용 기준 정보(04 U102): 승인·초안·확정 없이 저장하면 바로 쓰인다(반영은 설정 동기화).
  editable: true,
  description: '근무일·휴일을 연도별로 관리합니다. 연도를 만들거나 엑셀로 올리면 바로 쓰이고, 달력에서 날짜를 눌러 고칩니다. 외부 접속 없이 동작합니다.',
  form: [
    {key: 'id', label: '캘린더 ID', kind: 'id', column: 0, typeCode: () => 'CAL'},
    nameField('캘린더 이름'),
    {key: 'purpose', label: '용도', kind: 'select', required: true, column: 2, codeGroup: 'CALENDAR_PURPOSE'},
    useField,
    {key: 'weekend', label: '주말 요일', kind: 'multi', required: true, codeGroup: 'WEEKDAY', initial: '토, 일', section: '기본 규칙'},
    {key: 'extra', label: '용도별 추가 휴무', kind: 'textarea', maxLength: 2000, placeholder: '12-31 금융기관 연말 휴무', section: '기본 규칙', pattern: /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\s+.{1,40}$/, patternMessage: '한 줄에 "MM-DD 이름" 형식입니다(매년 반복).'},
    {key: 'zone', label: '시간대', kind: 'select', required: true, codeGroup: 'TIME_ZONE', initial: 'Asia/Seoul', section: '기본 규칙'},
    describe
  ],
  actions: [
    // 실무는 몇 해를 미리 만들어 둔다: 시작~종료 연도(최대 5년)를 한 번에 만들고 바로 쓴다(초안·확정 단계 없음, 04 U102).
    // 연도 생성·엑셀 왕복·날짜 지정은 달력에 딸린 기능이라 [연간 달력] 도구 줄과 날짜 누르기에만 둔다(content, 04 U99).
    {id: 'generate', label: '연도 생성', group: '연도 관리', content: true, help: '지정한 연도(한 번에 최대 5년)의 근무일·휴일을 주말 요일·법정 공휴일(제품 포함 계산)·용도별 추가 휴무로 만듭니다. 만들면 바로 사용하고, 이미 있는 연도는 건너뜁니다.', effect: '연도별 달력을 만들고 [연간 달력]에 만든 연도를 바로 엽니다. 사용 스케줄의 회차를 다시 계산합니다.', fields: yearRange('생성')},
    // 인터넷이 없는 곳에서도 쓰도록 연도 달력을 엑셀로 주고받는다(04 U101): 내려받아 고친 뒤 올리면 그 연도가 바로 바뀐다.
    {id: 'year-download', label: '엑셀 내려받기', group: '연도 관리', content: true, reason: false, help: '고른 연도의 날짜별 구분(근무일·휴일·주말)과 이름을 엑셀로 내려받습니다. 아직 만들지 않은 연도는 기본값(주말·법정 공휴일·추가 휴무)으로 채운 양식을 받습니다.', effect: '엑셀 파일(달력 시트: 날짜 | 요일 | 날짜 구분 | 이름)을 내려받습니다.', fields: [{key: 'year', label: '연도', kind: 'number', required: true, min: 2000, max: 2100}]},
    {id: 'year-upload', label: '엑셀 올리기', group: '연도 관리', content: true, help: '[엑셀 내려받기]로 받은 양식(달력 시트)에 날짜 구분·이름을 고쳐 올립니다. 파일에 든 연도마다 저장하며, 이미 있는 연도는 파일 내용으로 바뀝니다.', effect: '검증을 통과한 연도를 저장하고 연간 달력에 엽니다. 사용 스케줄의 회차를 바로 다시 계산합니다.', fields: [{key: 'file', label: '달력 파일', kind: 'file', required: true, hint: 'XLSX만 받습니다(수식·매크로·외부 링크 불가). 날짜 구분은 근무일·휴일·주말입니다.'}]},
    {id: 'day-edit', label: '날짜 지정', group: '연도 관리', content: true, help: '달력에서 누른 날짜를 임시 공휴일·회사 휴무·임시 근무일로 지정합니다.', effect: '날짜 구분을 바꾸고 사용 스케줄의 회차를 다시 계산합니다.', fields: [{key: 'date', label: '날짜', kind: 'date', required: true}, {key: 'kind', label: '날짜 구분', kind: 'select', required: true, codeGroup: 'DAY_KIND'}, {key: 'note', label: '이름', kind: 'text', required: true, maxLength: 40, placeholder: '창립기념일'}]},
  ]
};

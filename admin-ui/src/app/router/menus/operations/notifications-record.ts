import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {distinct, useField, nameField, ids, channels} from '../common-fields';

import type {CodeBook} from '../../../../shared/codes/code-book';

/** 운영자가 변경한 신규 규칙 기본값을 읽고 선택 항목은 코드에서 화면 값으로 변환한다. */
const preset = (key: string, group?: 'USE_YN' | 'ALERT_SEVERITY') => (book: CodeBook) => {
  const value = book.ALERT_DEFAULTS?.find(row => row.code === key)?.name;
  return (group ? book[group]?.find(row => row.code === value)?.name : value) ?? '';
};

/** 처리 단계 거래 이벤트(공통 코드 ALERT_EVENT 표시 이름). 대상 후보가 처리 단계 거래 목록으로 바뀐다. */
const jobEvents = ['TCP Polling 실패', '파일·CHK 미도착', '파일 전송 실패', 'DB 조회·반영 실패', '레코드 오류 집계', 'TGT 성공 후 SRC 갱신 실패', '스케줄 실행 누락', '실행 시간 초과', '선행 거래 지연', '결과 불명'];

/** 알림 설정 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const notifications: ScreenSpec = {
  approval: true,
  editable: true,
  description: '장애·임계치 사건이 생기면 어느 수신 그룹에 알릴지 정합니다.',
  form: [
    {key: 'id', label: '규칙 ID', kind: 'id', column: 0, typeCode: () => 'ALT'},
    nameField('규칙 이름'),
    {key: 'event', label: '이벤트', kind: 'select', required: true, column: 2, codeGroup: 'ALERT_EVENT'},
    {key: 'group', label: '수신 그룹', kind: 'select', required: true, column: 3, options: l => distinct(l, 'notification-recipients', 1), hint: '전달 채널은 수신 그룹에 등록된 채널을 씁니다.'},
    {
      key: 'target',
      label: '대상',
      kind: 'select',
      required: true,
      options: (l, v) => (jobEvents.includes(v.event) ? ['전체 서버군', ...ids(l, 'jobs')] : ['전체 서버군', ...channels(l, '송신'), ...ids(l, 'apis')]),
     
      initial: '전체 서버군',
      hint: '특정 송신 통신 설정(Adapter ID · 설정명)·거래만 감시하려면 고르세요. 실행 이벤트(처리 단계 실행 분류)는 처리 단계 거래를 고릅니다.'
    },
    {key: 'severity', label: '심각도', kind: 'select', required: true, codeGroup: 'ALERT_SEVERITY', initialFromCodes: preset('SEVERITY', 'ALERT_SEVERITY'), hint: '수신 화면·메일 제목의 표시 등급입니다.'},
    useField,
    {key: 'threshold', label: '임계치', kind: 'number', required: true, min: 1, initial: '3', when: v => ['Health 연속 실패', '인증 실패 임계치', '응답 지연', '오류율 초과', '레코드 오류 집계', '실행 시간 초과', 'DB 저장 용량 임계', '저널 사용률 임계', '인증서 만료 임박', 'JVM·디스크 자원 부족'].includes(v.event), hint: '응답 지연은 ms, 비율은 %, 실행 시간은 분, 인증서 잔여 기간은 일, 그 외는 건수·횟수', section: '조건'},
    {key: 'metric', label: '자원 지표', kind: 'select', required: true, codeGroup: 'ALERT_METRIC', when: v => v.event === 'JVM·디스크 자원 부족', section: '조건'},
    {key: 'aggregate', label: '묶어 보내기', kind: 'number', unit: '분', min: 1, max: 60, when: v => jobEvents.includes(v.event), hint: '이 시간 동안 같은 거래의 사건을 한 통으로 묶습니다(레코드 오류가 많아도 알림이 쏟아지지 않음). 비우면 바로 보냅니다.', section: '조건'},
    {key: 'period', label: '측정 기간', kind: 'number', unit: '분', required: true, min: 1, max: 60, initialFromCodes: preset('WINDOW_MINUTES'), when: v => ['인증 실패 임계치', '응답 지연', '오류율 초과', '레코드 오류 집계', 'JVM·디스크 자원 부족'].includes(v.event), section: '조건'},
    {key: 'repeat', label: '지속 반복', kind: 'select', required: true, codeGroup: 'USE_YN', initialFromCodes: preset('REPEAT', 'USE_YN'), section: '발송'},
    {key: 'cycle', label: '반복 주기', kind: 'number', unit: '초', required: true, min: 60, max: 86400, initialFromCodes: preset('REPEAT_SECONDS'), when: v => v.repeat === '사용', section: '발송'},
    {key: 'suppress', label: '중복 억제', kind: 'number', unit: '분', required: true, min: 1, max: 1440, initialFromCodes: preset('SUPPRESS_MINUTES'), section: '발송', hint: '같은 사건은 이 시간 안에 다시 보내지 않습니다.'},
    {key: 'recovery', label: '복구 알림', kind: 'select', required: true, codeGroup: 'USE_YN', initialFromCodes: preset('RECOVERY', 'USE_YN'), section: '발송'},
    {key: 'message', label: '메시지', kind: 'text', maxLength: 500, section: '발송'}
  ],
  actions: [
    {id: 'condition-test', label: '조건 시험', group: '점검', reason: false, help: '샘플 관측값으로 이 규칙이 발송 조건에 해당하는지 확인합니다(실제 발송 없음).', effect: '조건 충족 여부를 보여 줍니다.', fields: [{key: 'sample', label: '샘플 관측값', kind: 'number', required: true, initial: '5'}]},
    {id: 'send-test', label: '시험 발송', group: '점검', reason: true, help: '수신 그룹 채널로 시험 메시지를 보냅니다(업무 데이터 없음).', effect: '채널별 발송 결과를 보여 줍니다.'},
    {id: 'resend', label: '최근 실패 재발송', group: '점검', help: '최근 발송에 실패한 알림을 다시 보냅니다.', effect: '실패 건을 1회 재발송합니다.'}
  ]
};

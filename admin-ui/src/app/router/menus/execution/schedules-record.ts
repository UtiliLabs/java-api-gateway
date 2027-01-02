import {cronProblem} from '../../../../shared/config/schedule-cron';
import {FieldSpec, ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {ids, useField, nameField, describe} from '../common-fields';
import {targetSource, internalRunBlock, secretLiteral, requestSources} from './process-fields';

/** 등록 요청과 거래 상세의 일회 요청은 전송 형식 검증만 공유한다. */
export const requestFields: readonly FieldSpec[] = [
    {
      key: 'reqHeaders',
      label: '요청 Header',
      kind: 'textarea',
      maxLength: 2000,
      section: '요청 값',
      when: v => ['HTTP', 'KAFKA', 'RABBITMQ'].includes(v.targetSource),
      placeholder: 'X-Biz-Date: {bizDate}',
      pattern: /^[A-Za-z0-9-]{1,64}:\s?.{0,500}$/,
      patternMessage: '한 줄에 "이름: 값" 형식입니다(Kafka·RabbitMQ는 메시지 Header).',
      hint: '쓸 수 있는 변수: {bizDate}(업무일자) {runAt}(실행 시각, UTC) {runId}(실행 ID) {scheduleId}. 비밀은 {secret:SEC-ERP-001}처럼 참조로만 씁니다.',
      check: v => (secretLiteral(v.reqHeaders || '') ? '인증·비밀번호·토큰 값은 그대로 적지 않습니다. {secret:SEC-…} 참조로 바꾸세요.' : '')
    },
    {
      key: 'reqParams',
      label: '요청 파라미터',
      kind: 'textarea',
      maxLength: 2000,
      section: '요청 값',
      when: v => v.targetSource === 'HTTP',
      placeholder: 'date={bizDate}',
      pattern: /^[A-Za-z0-9_.-]{1,64}=.{0,500}$/,
      patternMessage: '한 줄에 "이름=값" 형식입니다(경로·조회 파라미터).',
      check: v => (secretLiteral(v.reqParams || '') ? '인증·비밀번호·토큰 값은 그대로 적지 않습니다. {secret:SEC-…} 참조로 바꾸세요.' : '')
    },
    {
      key: 'reqBody',
      label: '요청 Body',
      kind: 'textarea',
      maxLength: 8000,
      wide: true,
      section: '요청 값',
      when: v => requestSources.includes(v.targetSource),
      placeholder: '{"date":"{bizDate}"}',
      requiredWhen: v => (['TCP', 'KAFKA', 'RABBITMQ'].includes(v.targetSource) ? 'TCP 전문·메시지 거래는 요청 Body(전문·메시지 본문)가 필요합니다.' : false),
      hint: 'TCP는 전문 본문(문자 또는 0x로 시작하는 16진수), Kafka·RabbitMQ는 메시지 본문입니다. 실제 Topic·Queue에서 메시지를 소비하지 않으므로 원본 Offset·ACK는 처리하지 않습니다.',
      check: v => (secretLiteral(v.reqBody || '') ? '인증·비밀번호·토큰 값은 그대로 적지 않습니다. {secret:SEC-…} 참조로 바꾸세요.' : '')
    },
];

/** 스케줄 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const schedules: ScreenSpec = {
  approval: true,
  editable: true,
  description: '거래를 언제 실행할지 정합니다. 한 거래에 시각이 다른 스케줄을 여러 개 둘 수 있습니다.',
  form: [
    {key: 'id', label: '스케줄 ID', kind: 'id', column: 0, typeCode: () => 'SCH'},
    nameField('스케줄 이름'),
    // 대상은 거래 하나다(실시간·배치 구분 없음, 04 U89). 요청을 받는 거래면 아래 '요청 값'으로 같은 처리 로직을 내부 실행한다.
    {key: 'target', label: '대상', kind: 'select', required: true, column: 2, options: l => [...ids(l, 'apis'), ...ids(l, 'jobs')], hint: '[거래 등록 관리]에서 적용한 사용 거래만 선택할 수 있습니다. 수동 실행에 저장한 개인 파라미터는 예약에 쓰이지 않습니다.', check: v => v.internalBlock || ''},
    {key: 'targetSource', label: '대상 SRC 종류', kind: 'text', when: () => false, derive: (v, l) => targetSource(l, v.target)},
    {key: 'internalBlock', label: '내부 실행 불가 사유', kind: 'text', when: () => false, derive: (v, l) => internalRunBlock(l, v.target)},
    useField,
    {key: 'kind', label: '실행 조건', kind: 'select', required: true, codeGroup: 'SCHEDULE_KIND', initial: '매일', section: '실행 조건'},
    {key: 'at', label: '실행 일시', kind: 'datetime', required: true, section: '실행 조건', when: v => v.kind === '특정 일시'},
    {key: 'times', label: '실행 시각', kind: 'text', required: true, maxLength: 200, initial: '00:10', placeholder: '00:10, 12:00', section: '실행 조건', when: v => ['매일', '매주', '매월', '매월 말일', '첫 근무일', '마지막 근무일', 'N번째 근무일'].includes(v.kind), pattern: /^([01]\d|2[0-3]):[0-5]\d(\s*,\s*([01]\d|2[0-3]):[0-5]\d){0,23}$/, patternMessage: 'HH:mm 형식, 여러 개는 쉼표로 구분합니다(최대 24개).'},
    {key: 'minute', label: '매시 실행 분', kind: 'number', unit: '분', required: true, min: 0, max: 59, initial: '0', section: '실행 조건', when: v => v.kind === '매시간'},
    {key: 'interval', label: '실행 간격', kind: 'number', unit: '초', required: true, min: 10, max: 86400, initial: '900', section: '실행 조건', when: v => v.kind === '일정 간격', hint: '최소 10초(엔진 계약). 예: 900초 = 15분, 3600초 = 1시간.'},
    {key: 'weekdays', label: '요일', kind: 'multi', required: true, codeGroup: 'WEEKDAY', section: '실행 조건', when: v => v.kind === '매주'},
    {key: 'dayOfMonth', label: '실행 일', kind: 'number', unit: '일', required: true, min: 1, max: 31, initial: '1', section: '실행 조건', when: v => v.kind === '매월', hint: '없는 날(예: 2월 30일)은 그 달 말일에 실행합니다.'},
    {key: 'nth', label: '몇 번째 근무일', kind: 'number', unit: '번째', required: true, min: 1, max: 23, initial: '3', section: '실행 조건', when: v => v.kind === 'N번째 근무일'},
    {key: 'cron', label: 'Cron', kind: 'text', required: true, maxLength: 100, placeholder: '0 0 2 * * MON-FRI', section: '실행 조건', when: v => v.kind === 'Cron', check: v => cronProblem(v.cron), hint: '초 분 시 일 월 요일 6필드(Spring CronExpression, 엔진과 같음). 최소 간격 10초. 다음 실행 10회 미리보기로 확인하세요.'},
    {key: 'window', label: '실행 허용 시간대', kind: 'text', maxLength: 11, placeholder: '06:00-23:55', section: '실행 조건', when: v => ['매시간', '일정 간격', 'Cron'].includes(v.kind), pattern: /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/, patternMessage: 'HH:mm-HH:mm 형식입니다.'},
    {key: 'zone', label: '시간대', kind: 'select', required: true, codeGroup: 'TIME_ZONE', initial: 'Asia/Seoul', section: '실행 조건'},
    {key: 'start', label: '시작일', kind: 'date', section: '실행 조건', when: v => v.kind !== '특정 일시'},
    {key: 'end', label: '종료일', kind: 'date', section: '실행 조건', when: v => v.kind !== '특정 일시', check: v => (v.start && v.end && v.end < v.start ? '종료일은 시작일 이후여야 합니다.' : '')},
    {key: 'calendar', label: '캘린더', kind: 'select', options: l => ids(l, 'calendars'), section: '캘린더', when: v => v.kind !== '특정 일시', requiredWhen: v => (['첫 근무일', '마지막 근무일', 'N번째 근무일'].includes(v.kind) ? '근무일 기준 실행(첫·마지막·N번째 근무일)은 캘린더가 필요합니다.' : false), hint: '확정된 연도만 씁니다. 확정되지 않은 연도의 회차는 실행하지 않고 스케줄 실행 누락 알림을 보냅니다.'},
    {key: 'policy', label: '캘린더 정책', kind: 'select', required: true, codeGroup: 'CALENDAR_POLICY', initial: '근무일만', section: '캘린더', when: v => !!v.calendar && !['첫 근무일', '마지막 근무일', 'N번째 근무일'].includes(v.kind)},
    {key: 'exclude', label: '제외 날짜', kind: 'textarea', maxLength: 2000, placeholder: '2026-12-31', section: '캘린더', when: v => v.kind !== '특정 일시', pattern: /^\d{4}-\d{2}-\d{2}$/, patternMessage: '한 줄에 날짜 하나(YYYY-MM-DD)입니다.'},
    {key: 'misfire', label: '누락 회차 처리', kind: 'select', required: true, codeGroup: 'MISFIRE_POLICY', initial: '1회만 실행', section: '실행 조건', hint: '전체 인스턴스가 멈춰 지난 회차를 놓쳤을 때입니다.'},
    {key: 'misfireMax', label: '최대 보충 회차', kind: 'number', unit: '회', required: true, min: 1, max: 24, initial: '3', section: '실행 조건', when: v => (v.misfire || '').startsWith('모두 실행')},
    // 요청 값(04 U89): 요청을 받는 거래를 스케줄이 부를 때 쓸 Header·Body·파라미터. 게이트웨이 자신에게 HTTP로 다시 보내지 않고
    // 같은 거래 처리 로직을 내부에서 실행한다. 외부 호출자 인증 대신 스케줄 실행 주체의 거래 실행 권한을 실행 직전에 다시 확인한다.
    ...requestFields,
    describe
  ],
  actions: [
    {id: 'preview', label: '다음 실행 미리보기', group: '점검', content: true, reason: false, help: '캘린더 정책을 적용한 다음 실행 10회를 계산합니다.', effect: '실행 예정 시각 10개를 보여 줍니다.'},
    {
      id: 'request-preview',
      label: '요청 미리보기',
      group: '점검',
      reason: false,
      help: '다음 회차 기준으로 변수({bizDate}·{runAt}·{runId})를 채운 요청 값과 내부 실행 가능 여부를 보여 줍니다. 거래를 실행하지 않습니다.',
      effect: '채워진 요청 값, 필수값 검증 결과, 내부 실행 가능 여부를 보여 줍니다.'
    },
    {
      id: 'test-run',
      label: '시험 실행',
      group: '점검',
      reauth: true,
      help: '저장된 요청 값으로 거래를 지금 한 번 실행해 결과를 바로 보여 줍니다. 정기 회차는 바뀌지 않으며, 거래 로그에 실행 계기 \'수동\'·실행 주체(본인)로 남습니다.',
      effect: '실행 건(RUN-)을 만들고 결과·거래 ID를 보여 줍니다. 대상 거래가 사용 중이고 적용된 버전이어야 합니다.',
      fields: [{key: 'checked', label: '대상 시스템에 실제로 요청이 전달됨을 확인했습니다', kind: 'check', required: true}]
    },
    {id: 'run-now', label: '지금 실행', group: '실행', reauth: true, help: '다음 회차를 기다리지 않고 대상을 한 번 실행합니다. 정기 회차는 그대로 유지됩니다.', effect: '수동 실행 건을 만들고 [실행 현황 조회]로 진행을 봅니다.', blockedBy: r => (r[6] !== '사용' ? '미사용 스케줄입니다.' : '')},
    {id: 'pause', label: '일시 중지', group: '사용 상태', help: '정기 회차 실행을 멈춥니다. 설정은 그대로 둡니다.', effect: '모든 인스턴스가 이 스케줄의 회차를 만들지 않습니다(누락 회차 처리는 재개 때 적용).', blockedBy: r => (r[5] === '일시 중지' ? '이미 일시 중지되었습니다.' : r[6] !== '사용' ? '미사용 스케줄입니다.' : '')},
    {id: 'resume', label: '재개', group: '사용 상태', help: '일시 중지한 스케줄을 다시 실행합니다.', effect: '다음 회차부터 실행합니다.', blockedBy: r => (r[5] !== '일시 중지' ? '일시 중지 상태에서만 재개합니다.' : '')}
  ]
};

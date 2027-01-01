import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {channels, useField, nameField} from '../common-fields';

/* ── 거래 정책 · 운영 ─────────────────────────────────────────── */

/** 통신·비동기 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const communication: ScreenSpec = {
  approval: true,
  editable: true,
  description: '처리·Health·비동기 정책을 등록합니다.',
  form: [
    {key: 'id', label: '정책 ID', kind: 'id', column: 0, typeCode: v => ({타임아웃: 'TMO', Health: 'HLC', 비동기: 'ASY'})[v.type as '타임아웃'] || ''},
    nameField('정책 이름'),
    {key: 'type', label: '유형', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'COMM_POLICY_TYPE', hint: '고르면 ID 추천 앞부분이 바뀝니다(타임아웃=TMO, Health=HLC, 비동기=ASY). 다른 ID도 쓸 수 있습니다.'},
    useField,
    {key: 'timeout', label: '응답 제한 시간', kind: 'number', unit: '초', required: true, min: 1, max: 300, initial: '30', when: v => v.type === '타임아웃', section: '처리'},
    {key: 'retry', label: '재시도 횟수', kind: 'number', unit: '회', required: true, min: 0, max: 2, initial: '0', when: v => v.type !== 'Health', section: '처리', hint: '송신 결과를 알 수 없는 거래는 재시도하지 않습니다(중복 처리 방지).'},
    {key: 'backoff', label: '재시도 간격', kind: 'number', unit: 'ms', required: true, min: 100, max: 60000, initial: '1000', when: v => v.type !== 'Health' && Number(v.retry) > 0, section: '처리'},
    {key: 'interval', label: '검사 주기', kind: 'number', unit: '초', required: true, min: 1, max: 300, initial: '5', when: v => v.type === 'Health', section: 'Health'},
    {key: 'failures', label: '장애 판정 연속 실패', kind: 'number', unit: '회', required: true, min: 1, max: 10, initial: '3', when: v => v.type === 'Health', section: 'Health'},
    {key: 'queue', label: '대기열 상한', kind: 'number', unit: '건', required: true, min: 1, max: 100000, initial: '1000', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'concurrency', label: '동시 작업', kind: 'number', unit: '건', required: true, min: 1, max: 256, initial: '16', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'body', label: 'Body 상한', kind: 'number', unit: 'KB', required: true, min: 1, max: 1024, initial: '1024', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'jobTtl', label: '작업 유효 시간', kind: 'number', unit: 'ms', required: true, min: 1000, initial: '600000', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'polling', label: '결과 조회(Polling) 허용', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', when: v => v.type === '비동기', section: '결과 전달'},
    {key: 'callbackAdapter', label: 'Callback 통신 설정', kind: 'select', options: l => channels(l, '송신', ['HTTP/HTTPS']), when: v => v.type === '비동기', section: '결과 전달', hint: 'Callback으로 결과를 보낼 때만 HTTP Client 설정(Adapter ID · 설정명)을 고릅니다.'},
    {key: 'callbackUri', label: 'Callback URI', kind: 'text', maxLength: 2048, placeholder: '/callbacks/orders', when: v => v.type === '비동기' && !!v.callbackAdapter, required: true, pattern: /^\/[^\s]*$/, patternMessage: '/ 로 시작하는 경로를 입력하세요.', section: '결과 전달'},
    {key: 'resultTtl', label: '결과 보존 기간', kind: 'number', unit: 'ms', required: true, min: 60000, initial: '86400000', when: v => v.type === '비동기', section: '결과 전달'},
    {key: 'idempotency', label: '멱등 키', kind: 'select', required: true, codeGroup: 'IDEMPOTENCY_KEY', initial: 'X-Request-ID', when: v => v.type === '비동기', section: '결과 전달'}
  ],
  actions: [
    {id: 'callback-test', label: 'Callback 시험', group: '점검', reason: false, help: '샘플 결과를 Callback 대상에 모의 전송해 연결·인증·응답을 확인합니다(실제 업무 데이터 없음).', effect: '전송 결과와 응답 시간을 보여 줍니다.', appliesTo: r => r[2] === '비동기'},
    {id: 'validate', label: '정책 검증', group: '점검', reason: false, help: '이 정책을 참조하는 거래와 함께 상한·시간 조건이 맞는지 확인합니다.', effect: '검증 결과와 영향 거래를 보여 줍니다.'}
  ]
};

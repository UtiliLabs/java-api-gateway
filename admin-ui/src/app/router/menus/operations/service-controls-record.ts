import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {state, ids, channels} from '../common-fields';

/** 서비스 통제 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const serviceControls: ScreenSpec = {
  editable: false,
  description: '점검·장애 시 특정 Adapter·거래의 호출을 일시적으로 막고, 정해진 응답을 돌려줍니다.',
  createVariants: [
    {label: '점검 등록', title: '점검 등록', preset: {type: '점검 제한'}},
    {label: '긴급 차단', title: '긴급 차단', preset: {type: '긴급 차단'}, danger: true}
  ],
  form: [
    {key: 'type', label: '통제 유형', kind: 'readonly', column: 2},
    {key: 'target', label: '대상', kind: 'select', required: true, options: l => [...channels(l, '송신'), ...ids(l, 'apis')], hint: '송신 통신 설정(Adapter ID · 설정명)을 고르면 그 설정으로 가는 모든 거래가, 거래를 고르면 그 거래만 막힙니다.'},
    {key: 'start', label: '시작일시', kind: 'datetime', required: true, when: v => v.type === '점검 제한'},
    {key: 'end', label: '종료 일시', kind: 'datetime', required: true, when: v => v.type === '점검 제한'},
    {key: 'zone', label: '시간대', kind: 'select', required: true, codeGroup: 'TIME_ZONE', initial: 'Asia/Seoul', when: v => v.type === '점검 제한'},
    {key: 'response', label: '응답 방식', kind: 'select', required: true, codeGroup: 'CONTROL_RESPONSE', initial: '기본 응답 (503 점검 중)'},
    {key: 'status', label: 'HTTP 코드', kind: 'number', required: true, min: 400, max: 599, initial: '503', when: v => v.response === '직접 설정'},
    {key: 'message', label: '응답 메시지', kind: 'text', required: true, maxLength: 200, when: v => v.response === '직접 설정', placeholder: '시스템 점검 중입니다(02:00~04:00).'},
    {key: 'reason', label: '사유', kind: 'textarea', required: true, maxLength: 500, placeholder: '정기 점검(CHG-20261218-02) · 장애 확산 방지'},
    {key: 'confirm', label: '저장 즉시 모든 인스턴스에 적용됨을 확인했습니다', kind: 'check', required: true, when: v => v.type === '긴급 차단'}
  ],
  actions: [
    {id: 'release', label: '해제·복구', group: '통제', help: '진행 중인 차단·점검을 끝내고 정상 호출을 다시 받습니다.', effect: '모든 인스턴스에서 통제를 해제합니다.', blockedBy: r => (!['진행 중', '적용 중'].includes(state(r)) ? '진행 중인 통제만 해제할 수 있습니다.' : '')},
    {id: 'reschedule', label: '예약 변경', group: '예약', help: '예약된 점검의 시작·종료 시각을 바꿉니다.', effect: '새 시각으로 예약을 바꿉니다.', blockedBy: r => (state(r) !== '예약' ? '예약 상태에서만 바꿀 수 있습니다.' : ''), fields: [{key: 'start', label: '새 시작일시', kind: 'datetime', required: true}, {key: 'end', label: '새 종료 일시', kind: 'datetime', required: true}]},
    {id: 'cancel', label: '예약 취소', group: '예약', danger: true, help: '예약된 점검을 취소합니다.', effect: '예약을 취소하며 호출은 계속 정상 처리됩니다.', blockedBy: r => (state(r) !== '예약' ? '예약 상태에서만 취소할 수 있습니다.' : '')}
  ]
};

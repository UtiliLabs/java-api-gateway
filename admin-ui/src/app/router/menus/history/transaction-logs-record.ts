import type {Row} from '../../../../shared/api/ui-port';
import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';

/* ── 거래 로그 · 승인·적용 ──────────────────────────────────── */

const outcome = (r: Row) => String(r[6] || '');
/** 조사 근거는 신청과 즉시 승인 모두에서 같은 양식으로 받고, 실제 승인은 서버가 증거와 대조한다. */
const reprocessFields = [
  {key: 'evidence', label: '미송신 또는 대상 미처리 확인 근거', kind: 'text', required: true, maxLength: 200},
  {key: 'idempotency', label: '중복 처리 방지 근거', kind: 'text', required: true, maxLength: 200},
  {key: 'checked', label: '원거래와 대상 시스템의 처리 결과를 대조했습니다', kind: 'check', required: true}
] as const;
const canRequest = (r: Row) => /결과 불명|결과 미확인|실패/.test(outcome(r)) && !/전달 실패/.test(outcome(r));

/** 거래 로그 조회의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const transactions: ScreenSpec = {
  actions: [
    {id: 'reveal', label: '민감 Header·Body 조회', group: '조회', content: true, reauth: true, help: '마스킹된 개인정보·인증값의 원문을 업무 목적에 한해 일시 조회합니다.', effect: '원문을 이 화면에만 일시 표시하며 조회 사유는 감사 이력에 남습니다.', fields: [{key: 'purpose', label: '조회 목적', kind: 'select', required: true, codeGroup: 'REVEAL_PURPOSE'}]},
    {id: 'confirm-unknown', label: '결과 미확인 확인', group: '결과 확정', help: '대상 시스템에서 처리 여부를 확인한 결과를 기록합니다. 근거 없이 성공·실패로 바꾸지 않습니다.', effect: '확인 결과와 근거를 거래에 기록합니다(원 거래 상태는 보존).', appliesTo: r => /결과 불명|결과 미확인/.test(outcome(r)), fields: [{key: 'result', label: '대상 시스템 확인 결과', kind: 'select', required: true, codeGroup: 'UNKNOWN_CONFIRM'}, {key: 'evidence', label: '확인 근거', kind: 'text', required: true, maxLength: 200, placeholder: '주문 시스템 담당 김OO 확인 · 주문번호 2026121300123'}]},
    {id: 'reprocess', label: '재처리 요청', group: '결과 확정', help: '미처리가 확인된 거래만 신청합니다. 승인 후 새 거래 ID를 원거래에 연결합니다.', effect: '승인 관리에 신청을 보냅니다. 승인 전에는 다시 보내지 않습니다.', appliesTo: canRequest, fields: reprocessFields},
    {id: 'reprocess-approve', label: '신청 후 즉시 승인', group: '결과 확정', danger: true,
      help: '신청과 승인을 함께 처리합니다. 대상에서 이미 처리한 거래를 재실행하면 중복될 수 있습니다.',
      effect: '원거래를 보존하고 새 거래 ID로 재처리를 승인합니다. 실제 송신 결과는 거래 이력에서 확인하세요.',
      blockedBy: (_row, lists) => lists['reprocess-policy']?.length ? '' : '권한 그룹 관리의 운영 선택에서 즉시 승인을 허용해야 합니다.',
      appliesTo: canRequest, fields: reprocessFields},
    {id: 'resend-callback', label: 'Callback 재전송', group: '결과 확정', help: '업무는 완료됐지만 결과 통보에 실패한 거래의 Callback을 다시 보냅니다. 같은 전달 ID를 사용해 중복 수신을 막습니다.', effect: 'Callback을 1회 재전송합니다.', appliesTo: r => /전달 실패/.test(outcome(r))},
    {id: 'cancel', label: '취소 요청', group: '결과 확정', danger: true, help: '아직 처리 중인 비동기 거래의 취소를 요청합니다.', effect: '대상 시스템에 취소를 요청합니다.', blockedBy: () => '처리 중인 비동기 거래만 취소할 수 있습니다(이 거래는 이미 종료).'}
  ]
};

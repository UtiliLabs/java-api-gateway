import type {Row} from '../../../../shared/api/ui-port';
import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';

/* ── 거래 신청 내역(A.6 REQ-05~09·REQ-DELETE): 본인 신청의 상태별 후속 조치 ── */
const requestState = (r: Row) => String(r[8] || '');
/** 거래 신청 내역의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const apiRequests: ScreenSpec = {
  actions: [
    {
      id: 'withdraw',
      label: '신청 취소',
      group: '신청 상태',
      danger: true,
      help: '아직 승인되지 않은 본인 신청을 철회합니다. 서버가 신청자를 확인하며, 다른 사람의 신청은 승인 권한자가 [승인 관리]에서 반려합니다. 신청 기록은 보존되고 변경은 저장 단계로 돌아갑니다.',
      effect: '신청 상태를 철회로 바꾸고 승인 대기 목록에서 뺍니다. 운영 설정은 바뀌지 않습니다.',
      blockedBy: r => (requestState(r) !== '승인 대기' ? `승인 대기 중인 신청만 취소할 수 있습니다(현재 ${requestState(r)}).` : '')
    },
    {
      id: 'resubmit',
      label: '재신청',
      group: '신청 상태',
      help: '반려 사유를 반영해 같은 설정 변경으로 다시 신청합니다. 새 신청 ID가 만들어지고 반려된 신청 기록은 그대로 남습니다.',
      effect: '새 신청을 만들어 승인 대기로 보냅니다.',
      blockedBy: r => (requestState(r) !== '반려' ? '반려된 신청만 재신청할 수 있습니다. 내용을 고치려면 거래 등록 관리의 해당 거래에서 수정하세요.' : ''),
      fields: [{key: 'checked', label: '반려 사유를 확인하고 설정을 보완했습니다', kind: 'check', required: true}]
    },
    {
      id: 'delete-draft',
      label: '초안 삭제',
      group: '신청 상태',
      danger: true,
      help: '아직 신청하지 않은 본인 초안을 지웁니다. 낸 신청·반려·철회 기록과 운영 설정은 지울 수 없습니다.',
      effect: '초안을 삭제하고 작업 이력에 남깁니다.',
      blockedBy: r => (!['초안', '임시저장'].includes(requestState(r)) ? '신청 전 초안만 삭제할 수 있습니다. 낸 신청은 기록으로 보존됩니다.' : '')
    }
  ]
};


import {type ApprovalDecision, ApprovalError} from '../../../shared/api/contracts/approval-request';
export {
  type ApprovalType,
  type ApprovalState,
  type CheckLevel,
  type AdapterSide,
  type ApprovalChange,
  type ApprovalCheck,
  type ApprovalEvent,
  type ApprovalRequestView,
  type ApprovalDecision,
  type ApprovalPort,
  ApprovalError,
  unavailableApproval
} from '../../../shared/api/contracts/approval-request';

/** 반려는 사유가 필수이며 승인 의견은 선택이다. 길이 상한은 화면 보호용이고 서버가 재검증한다. */
export function validateDecision(decision: ApprovalDecision, comment: string): string | null {
  const text = comment.trim();
  if (decision === '반려' && text.length < 5) return '반려 사유를 5자 이상 입력하세요.';
  if (text.length > 500) return '처리 의견은 500자 이하로 입력하세요.';
  return null;
}
export const approvalErrorText: Record<ApprovalError['code'], string> = {
  UNAVAILABLE: '승인 정보를 불러올 수 없습니다. 잠시 후 다시 시도하세요.',
  FORBIDDEN: '이 신청을 처리할 권한이 없습니다.',
  STATE_CHANGED: '다른 사용자가 먼저 처리했습니다. 최신 상태를 확인하세요.',
  INVALID: '입력값을 확인하세요.'
};

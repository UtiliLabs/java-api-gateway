/**
 * 롤백 신청 저장소(검토 대역, 운영 번들 제외). [설정 적용 관리 › 적용 이력]의 [롤백 요청]이 만든 신청을
 * [승인 관리 › 설정 변경 승인]과 [설정 적용 관리 › 적용 대기]가 같은 기록으로 본다(04 U85·의견서 UI-04).
 * 제품에서는 서버가 롤백 대상 세대의 불변 snapshot으로 후보 release를 만들고, 승인 → 적용(새 세대) 순서를 강제한다.
 * - 같은 기준 버전의 처리 전(승인 대기·승인 완료) 신청이 있으면 새로 만들지 않고 그 신청을 돌려준다(중복 신청 방지).
 * - 승인 완료 ≠ 운영 반영. 적용은 [적용 대기]에서 따로 하며, 적용하면 새 적용 ID·새 설정 버전이 생긴다(기존 이력 불변).
 */
export type RollbackStage = '승인 대기' | '승인 완료' | '반려' | '적용 완료';
export interface RollbackRequest {
  /** 신청 ID(RB-001…). */
  readonly id: string;
  /** 되돌릴 기준 적용 ID와 설정 버전. */
  readonly from: string;
  readonly to: string;
  /** 신청 당시 운영 버전(이 버전에서 기준 버전으로 되돌린다). */
  readonly current: string;
  readonly reason: string;
  readonly requestedBy: string;
  readonly requestedAt: string;
  stage: RollbackStage;
  decidedBy?: string;
  rejectReason?: string;
  /** 적용 완료 시 새 적용 ID. */
  deployment?: string;
}
export const rollbackRequests: RollbackRequest[] = [];
/** 신청·결정·적용이 바뀌면 화면(승인·적용 대기)이 다시 그리도록 알린다. */
export const rollbackListeners = new Set<() => void>();
export const notifyRollback = () => rollbackListeners.forEach(l => l());
/** 처리 전(승인 대기·승인 완료) 신청. */
export const openRollback = (to: string) => rollbackRequests.find(r => r.to === to && (r.stage === '승인 대기' || r.stage === '승인 완료'));
/** 새 신청을 만들거나, 같은 기준 버전의 처리 전 신청이 있으면 그것을 돌려준다. */
export function requestRollback(input: Omit<RollbackRequest, 'id' | 'stage'>): {request: RollbackRequest; created: boolean} {
  const open = openRollback(input.to);
  if (open) return {request: open, created: false};
  const request: RollbackRequest = {...input, id: `RB-${String(rollbackRequests.length + 1).padStart(3, '0')}`, stage: '승인 대기'};
  rollbackRequests.unshift(request);
  notifyRollback();
  return {request, created: true};
}

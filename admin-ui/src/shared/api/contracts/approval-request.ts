/**
 * 거래 신청 승인 판단용 읽기 모델(02 A절 거래 신청/승인).
 * 승인자가 "무엇을, 어디서 어디로, 왜, 어떤 영향으로" 바꾸는지 한 화면에서 판단하도록 필요한 정보를 묶는다.
 * 화면 전용 모델이며 외부 HTTP DTO·권한 코드를 확정하지 않는다. 승인/반려 권한·재처리 분리 승인 정책·상태 경합은
 * 서버가 최종 판정한다(UI 비활성화는 안내일 뿐 인가가 아니다).
 */
export type ApprovalType = '등록' | '변경' | '사용 권한' | '폐기' | '재처리';
export type ApprovalState = '승인 대기' | '승인 완료' | '반려' | '철회';
export type CheckLevel = '통과' | '주의' | '실패';

export interface AdapterSide {
  readonly id: string;
  readonly name: string;
  readonly protocol: string;
  /** SRC: 수신 위치(포트·토픽·큐), TGT: 등록 서버 요약 */
  readonly location: string;
}
export interface ApprovalChange {
  readonly field: string;
  readonly before: string;
  readonly after: string;
}
export interface ApprovalCheck {
  readonly name: string;
  readonly level: CheckLevel;
  readonly detail: string;
}
export interface ApprovalEvent {
  readonly at: string;
  readonly actor: string;
  readonly action: string;
  readonly comment?: string;
}
export interface ApprovalRequestView {
  readonly id: string;
  readonly type: ApprovalType;
  readonly state: ApprovalState;
  readonly requester: string;
  readonly requesterId: string;
  readonly requestedAt: string;
  readonly reason: string;
  readonly environment: string;
  readonly api: {readonly id: string; readonly name: string; readonly method: string; readonly uri: string};
  readonly source: AdapterSide;
  readonly target: AdapterSide & {readonly path: string; readonly timeout: string};
  readonly authentication: string;
  /** 사용 권한 신청의 대상 Client·Scope. 다른 유형은 비어 있다. */
  readonly clients: readonly string[];
  readonly scopes: readonly string[];
  readonly changes: readonly ApprovalChange[];
  readonly impact: {readonly clients: number; readonly dailyCalls: string; readonly relatedApis: readonly string[]};
  readonly checks: readonly ApprovalCheck[];
  readonly history: readonly ApprovalEvent[];
}
export type ApprovalDecision = '승인' | '반려';
export interface ApprovalPort {
  read(id: string): Promise<ApprovalRequestView>;
  /** 서버가 권한·재처리 분리 승인 정책·상태(승인 대기)·경합을 재검증한다. */
  decide(id: string, decision: ApprovalDecision, comment: string): Promise<ApprovalRequestView>;
}
export class ApprovalError extends Error {
  constructor(readonly code: 'UNAVAILABLE' | 'FORBIDDEN' | 'STATE_CHANGED' | 'INVALID') {
    super(code);
  }
}
/** 실제 거래 연결 전 기본 거부. */
export const unavailableApproval: ApprovalPort = {
  async read() {
    throw new ApprovalError('UNAVAILABLE');
  },
  async decide() {
    throw new ApprovalError('UNAVAILABLE');
  }
};

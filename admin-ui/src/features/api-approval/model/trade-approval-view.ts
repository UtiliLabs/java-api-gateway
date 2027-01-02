import type {ApprovalRequestView, ApprovalState, ApprovalType} from '../../../shared/api/contracts/approval-request';
import {codeName} from '../../../shared/codes/built-in-codes';

/** 서버의 권한 범위가 적용된 설정 변경 신청 목록이다. */
export interface ApprovalRow {
  menu?:string;
  id: string; digest: string; code: string; name: string; endpoint: string; route: string;
  canApprove: boolean; mine: boolean; type: string; requester: string; requestedAt: string; state: string; revision: number;
}

import type {Trade, ChannelRef as Channel} from '../../../shared/api/contracts/trade-candidate';

/** 신청 후 수정된 운영값과 뒤섞이지 않도록 제출 당시 자료와 비교 기준을 함께 받는다. */
export interface TradeApprovalDetail {
  members?: ApprovalRequestView['members'];
  row: ApprovalRow; environment: string; reason: string; before: Trade | null; document: Trade;
  decider: string | null; decidedAt: string | null; decisionReason: string | null; canApprove: boolean; canWithdraw: boolean;
  referencesChanged: boolean; calls: number | null; clientCount: number | null; related: string[];
}

const channel = (c: Channel) => c.adapter + '-' + c.channel;
export const tradeFields = (t: Trade): Record<string, string> => ({
  '요청 검증 ID':t.requestValidation||'미지정', '응답 검증 ID':t.responseValidation||'미지정',
  '요청 값 설정 ID':t.requestAssignment||'미지정', '응답 값 설정 ID':t.responseAssignment||'미지정',
  '인증 서버 · Scope': t.requiredScope ? t.requiredScope.server + ' · ' + t.requiredScope.scope : '미지정',
  '거래 이름': t.name, '사용 여부': t.enabled ? '사용' : '중지',
  'SRC 통신 설정': t.sources.map(channel).join(', '), 'TGT 통신 설정': channel(t.target),
  'HTTP Method': [...t.methods].sort().join(', '), 'SRC Endpoint': t.inboundPath,
  'TGT Endpoint': t.targetPath ?? t.inboundPath, '응답 제한 시간': t.timeoutMillis + ' ms',
  '전송 유형': codeName('API_TRANSFER', t.transfer), '요청 한도': t.requestBytes + ' B', '응답 한도': t.responseBytes + ' B'
});

/** 실제 신청 문서의 필드 차이와 처리 이력만 표시한다. 통계를 확인하지 못한 경우 0건으로 추정하지 않는다. */
export function approvalView(d: TradeApprovalDetail): ApprovalRequestView {
  const {row: r, document: t} = d;
  const trade=!r.menu || r.menu==='apis';
  const before: Record<string, string> = trade && d.before ? tradeFields(d.before) : {};
  const after: Record<string,string> = trade ? tradeFields(t) : {};
  const state = codeName('APPROVAL_STATE', r.state) as ApprovalState;
  return {
    menu:r.menu, id: r.id, digest: r.digest, canApprove: d.canApprove, canWithdraw: d.canWithdraw, type: codeName('REQUEST_TYPE', r.type) as ApprovalType,
    state, requester: r.requester, requesterId: r.requester, requestedAt: r.requestedAt, reason: d.reason,
    environment: d.environment, members: d.members,
    api: {id: r.code, name: t.name, method: after['HTTP Method'], uri: t.inboundPath},
    source: {id: after['SRC 통신 설정'], name: '수신', protocol: 'HTTPS', location: t.inboundPath},
    target: {id: trade ? channel(t.target) : '', name: '송신', protocol: 'HTTP 계열', location: trade ? t.target.adapter : '',
      path: after['TGT Endpoint'], timeout: after['응답 제한 시간']},
    authentication: 'Client 인증서 및 거래 사용 권한', clients: [], scopes: [],
    changes: Object.keys(after).filter(key => before[key] !== after[key])
      .map(field => ({field, before: before[field] ?? '', after: after[field]})),
    impact: {clients: d.clientCount, dailyCalls: d.calls == null ? '집계 정보 없음' : d.calls.toLocaleString('ko-KR') + '건',
      relatedApis: d.related.length > 100 ? [...d.related.slice(0,100), '외 추가 거래 있음'] : d.related},
    approvalBlocked: d.referencesChanged && r.state === 'PENDING' ? '참조 변경됨 · 다시 검증 필요' : undefined,
    checks: d.referencesChanged
      ? [{name: '참조 설정', level: '주의', detail: '참조 변경됨 · 다시 검증 필요'}]
      : [{name: '신청 버전', level: '통과', detail: '제출 시 검증한 버전 ' + r.revision + ' · 승인 시 참조 재확인'}],
    history: [{at: r.requestedAt, actor: r.requester, action: '승인 신청', comment: d.reason},
      ...(d.decidedAt && d.decider ? [{at: d.decidedAt, actor: d.decider, action: state, comment: d.decisionReason ?? ''}] : [])]
  };
}

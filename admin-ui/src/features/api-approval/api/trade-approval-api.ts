import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {ApprovalError, type ApprovalPort} from '../../../shared/api/contracts/approval-request';
import {codeName} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {approvalView, type ApprovalRow, type TradeApprovalDetail} from '../model/trade-approval-view';

// 목록 행이 교체되면 기존 결정 근거도 회수된다. 정렬·검색용 표시 문자열에 요약값을 넣지 않는다.
const seals = new WeakMap<readonly string[], ApprovalRow>();

/** 업무 메뉴와 본인 내역이 같은 열과 공통 코드를 사용한다. 전체 건수는 서버가 권한 검사를 마친 값이다. */
export const approvalList = (mine: boolean): ListSource<ApprovalRow> => ({
  path: mine ? 'api-requests' : 'approvals',
  identity: 'id',
  fields: {
    '신청 ID': {key: 'id'}, '거래 코드': {key: 'code'}, '거래 이름': {key: 'name'},
    'SRC Endpoint': {key: 'endpoint'}, 'SRC → TGT': {key: 'route'}, 유형: {key: 'type', code: 'REQUEST_TYPE'},
    신청자: {key: 'requester'}, 신청일시: {key: 'requestedAt'}, '승인 상태': {key: 'state', code: 'APPROVAL_STATE'}
  },
  item: r => {
    const row = [r.id, r.code, r.name, r.endpoint, r.route, codeName('REQUEST_TYPE', r.type), r.requester,
    formatTimestamp(r.requestedAt), codeName('APPROVAL_STATE', r.state)];
    if (!mine) seals.set(row, r);
    return {row};
  }
});

function failure(e: unknown): never {
  if (e instanceof ApprovalError) throw e;
  const status = e instanceof ApiFailure ? e.status : 0;
  throw new ApprovalError(status === 403 ? 'FORBIDDEN' : status === 409 ? 'STATE_CHANGED'
    : status === 400 || status === 422 ? 'INVALID' : 'UNAVAILABLE');
}

/** 결정 시에는 사용자가 실제로 열어 본 신청의 요약값만 보낸다. 새 자료로 바꿔 재시도하지 않는다. */
export function tradeApprovalApi(http: AdminHttp): ApprovalPort {
  async function read(id: string, mine = false) {
    try {
      const data = await http.get<TradeApprovalDetail>(mine ? route`api-requests/${id}` : route`approvals/${id}`);
      if (data.row.id !== id) throw new ApprovalError('STATE_CHANGED');
      return approvalView(data);
    } catch (error) {
      return failure(error);
    }
  }
  return {
    read,
    batch: {
      eligible(row) {
        const r = seals.get(row);
        return r?.canApprove ? {mine: r.mine, blocked: r.state === 'PENDING' ? '' : '승인 대기만 선택할 수 있습니다.'} : undefined;
      },
      async decide(rows, decision, reason) {
        const selected = rows.map(row => {
          const r = seals.get(row);
          if (!r?.canApprove || r.state !== 'PENDING') throw new ApprovalError('STATE_CHANGED');
          return {id: r.id, digest: r.digest};
        });
        const result = await http.send<{approval: string; status: string}[]>('POST',
          decision === '승인' ? 'approvals/approve' : 'approvals/reject', {selected, reason});
        const status = decision === '승인' ? 'APPROVED' : 'REJECTED';
        if (!result || result.length !== rows.length || selected.some(s =>
          !result.some(out => out.approval === s.id && out.status === status))) throw new ApprovalError('STATE_CHANGED');
      }
    },
    async withdraw(id, digest, reason) {
      try {
        await http.send('POST', route`api-requests/${id}/withdraw`, {digest, reason});
        const view = await read(id, true);
        if (view.digest !== digest || view.state !== '철회') throw new ApprovalError('STATE_CHANGED');
        return view;
      } catch (error) {
        return failure(error);
      }
    },
    async decide(id, decision, comment, digest) {
      if (!digest) throw new ApprovalError('STATE_CHANGED');
      try {
        await http.send('POST', decision === '승인' ? 'approvals/approve' : 'approvals/reject',
          {selected: [{id, digest}], reason: comment});
        const view = await read(id);
        if (view.digest !== digest || view.state !== (decision === '승인' ? '승인 완료' : '반려')) {
          throw new ApprovalError('STATE_CHANGED');
        }
        return view;
      } catch (error) {
        return failure(error);
      }
    }
  };
}

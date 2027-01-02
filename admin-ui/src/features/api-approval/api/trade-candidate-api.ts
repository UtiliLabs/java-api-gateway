import {route, type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import type {TradePort, TradeResult} from '../../../shared/api/contracts/trade-candidate';
import {codeName} from '../../../shared/codes/built-in-codes';

interface Row {
  code: string; name: string; source: string; endpoint: string; target: string; path: string;
  timeout: number; usage: string; stage: string;
}

/** 사용 상태는 실제 운영본, 진행 단계는 최신 작성본에 해당한다. */
export const tradeList: ListSource<Row> = {
  path: 'apis', identity: 'code',
  fields: {
    '거래 코드': {key: 'code'}, '거래 이름': {key: 'name'}, SRC: {key: 'source'}, 'SRC Endpoint': {key: 'endpoint'},
    TGT: {key: 'target'}, 'TGT Endpoint': {key: 'path'}, '응답 제한 시간': {key: 'timeout'},
    '사용 상태': {key: 'usage', code: 'USE_STATE'}, '진행 단계': {key: 'stage', code: 'CANDIDATE_STAGE'}
  },
  item: r => ({row: [r.code, r.name, r.source, r.endpoint, r.target, r.path, r.timeout + ' ms',
    codeName('USE_STATE', r.usage), codeName('CANDIDATE_STAGE', r.stage)]})
};

/** 작성·신청은 한 번에 저장할 수 있지만 승인을 적용으로 해석하지 않는다. */
export function tradeCandidateApi(http: AdminHttp): TradePort {
  return {
    approval: () => http.get('apis/options/approval'),
    read: code => http.get(route`apis/${code}`),
    validations:(direction,keyword)=>http.get('apis/options/validations',new URLSearchParams({direction,keyword})),
    assignments:(direction,keyword)=>http.get('apis/options/assignments',new URLSearchParams({direction,keyword})),
    scopes: keyword => http.get('apis/options/scopes', new URLSearchParams({keyword})),
    channels: keyword => http.get('apis/options/channels', new URLSearchParams({keyword})),
    preview: item => {
      if (!item.approval || !item.digest) throw new Error('승인 정보를 다시 확인하세요.');
      return http.get(route`approvals/${item.approval}/apply-preview`, new URLSearchParams({digest: item.digest}));
    },
    async execute(action, code, document, item, reason, preview) {
      const options = {revision: item?.revision};
      const draft = route`apis/${code}/draft`;
      if (action === '초안 삭제') {
        if (!item) throw new Error('삭제할 초안을 다시 선택하세요.');
        await http.send('DELETE', draft, {reason}, options);
        return {status: 'DELETED'};
      }
      let result: TradeResult | undefined;
      if (action === '적용') {
        if (!item?.approval || !item.digest || !preview) throw new Error('적용 대상을 다시 확인하세요.');
        result = await http.send<TradeResult>('POST', route`approvals/${item.approval}/apply`,
          {digest: item.digest, versions: preview.versions, policyChanged: preview.policyChanged, reason});
      } else if (action === '신청' || action === '즉시 승인') {
        result = await http.send<TradeResult>('POST', route`apis/${code}/submit`, {reason, immediate: action === '즉시 승인'}, options);
      } else {
        result = await http.send<TradeResult>(item ? 'PATCH' : 'POST', draft,
          {document, reason, submit: action !== '저장', immediate: action === '저장 후 즉시 승인'}, options);
      }
      if (!result) throw new Error('처리 결과를 다시 조회하세요. 같은 요청을 반복하지 마세요.');
      return result;
    }
  };
}

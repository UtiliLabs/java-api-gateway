import {route, type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import type {AdapterPort, AdapterReceipt, AdapterValidation} from '../../../shared/api/contracts/adapter-management';
import {codeName} from '../../../shared/codes/built-in-codes';

interface Row {code: string; name: string; servers: number; clients: number; keys: string | null; health: string}

/** 조회 권한을 적용한 서버 목록을 표시한다. 응답이 없는 서버를 정상으로 간주하지 않는다. */
export const adapterList: ListSource<Row> = {
  path: 'adapters', identity: 'code',
  fields: {
    'Adapter ID': {key: 'code'}, 'Adapter 이름': {key: 'name'}, '통신 설정': {key: 'function', code: 'CHANNEL_FUNCTION', sortable: false},
    '운영 상태': {key: 'health', code: 'CHANNEL_STATE'}, '통신 설정 ID': {key: 'keys'}
  },
  item: r => ({row: [r.code, r.name, [r.servers && 'Server ' + r.servers, r.clients && 'Client ' + r.clients].filter(Boolean).join(' · ') || '설정 없음',
    codeName('CHANNEL_STATE', r.health), r.keys ?? '']})
};

/** 변경 이력만 확인된 경우에는 배포 결과를 추정하지 않는다. */
export function adapterApi(http: AdminHttp): AdapterPort {
  async function receipt(call: Promise<AdapterReceipt | undefined>) {
    const result = await call;
    if (!result?.items.length) throw new Error('변경 내역을 다시 조회하세요. 같은 요청을 반복하지 마세요.');
    return result;
  }
  return {
    read: code => http.get(route`adapters/${code}`),
    traceOptions: () => http.get('adapters/options/trace-items'),
    connectors: () => http.get('adapters/options/connectors'),
    async validate(code, document, revision) {
      const checked = await http.send<AdapterValidation>('POST', route`adapters/${code}/validate`, {document, revision}, {recorded: false});
      if (!checked) throw new Error('설정 검증 결과를 확인하지 못했습니다.');
      return checked;
    },
    save: (code, document, reason, original, validation) => receipt(http.send<AdapterReceipt>(original ? 'PATCH' : 'POST',
      route`adapters/${code}`, {document, reason, validation}, {revision: original?.revision})),
    retire: (original, reason) => receipt(http.send<AdapterReceipt>('DELETE', route`adapters/${original.code}`,
      {reason, generation: original.impact.generation}, {revision: original.revision}))
  };
}

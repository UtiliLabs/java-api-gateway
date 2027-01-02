import type {TransferPort, TransferRow, TransferInput, TransferInfo, TransferReview, TransferReceipt} from '../../../shared/api/contracts/config-transfer';
import {route, type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

/** 이관 원장의 패키지 ID와 필터를 같은 서버 조회에 사용한다. */
export const transferList: ListSource<TransferRow> = {
  path: 'config-transfer', identity: 'id',
  fields: {
    '작업 ID': {key: 'id'}, '패키지 ID': {key: 'packageId'}, '원본 환경': {key: 'source', code: 'ENV'}, '대상 환경': {key: 'destination', code: 'ENV'},
    생성일시: {key: 'created'}, '검증 상태': {key: 'status', code: 'TRANSFER_STATE'}
  },
  item: r => ({row: [r.id,codeName('ENV',r.source),codeName('ENV',r.destination),
    formatTimestamp(r.created),codeName('TRANSFER_STATE',r.status),r.packageId]})
};

/** 임시 URL은 내려받기 직후 회수하고, 파일이나 권한 정보를 브라우저 저장소에 남기지 않는다. */
export function transferApi(http: AdminHttp): TransferPort {
  const submit = async <T,>(path: string, body: TransferInput, recorded = false) => {
    const result = await http.send<T>('POST','config-transfer/' + path,body,{recorded});
    if (!result) throw new Error('이관 목록에서 결과를 확인하세요. 저장 요청은 반복하지 마세요.');
    return result;
  };
  return {
    inspect: input => submit<TransferInfo>('inspect',input),
    validate: input => submit<TransferReview>('validate',input),
    save(input,review,reason,immediate) {
      const evidence = {generation: review.preview.generation, checks: review.preview.items.map(row => row.check)};
      const body = {...input,digest: review.digest,evidence,reason,immediate};
      return submit<TransferReceipt>('import',body,true);
    },
    options: (kind,keyword) => http.get('config-transfer/options',new URLSearchParams({kind,keyword})),
    read: id => http.get(route`config-transfer/${id}`),
    async create(destination, selected, references) {
      const result = await http.send<{id: string}>('POST','config-transfer/export',{destination, selected, references});
      if (!result?.id) throw new Error('이관 목록에서 생성 결과를 확인하세요. 중복으로 요청하지 마세요.');
      return result.id;
    },
    async download(id,maximumMiB) {
      if (!Number.isSafeInteger(maximumMiB) || maximumMiB < 1) throw Error('이관 제한을 확인하세요.');
      const result = await http.send<{content: string}>('POST',route`config-transfer/${id}/download`,{});
      if (!result?.content || result.content.length > 4*Math.ceil(maximumMiB*1024*1024/3)) throw new Error('패키지 크기와 만료 시각을 확인하세요.');
      const data = Uint8Array.from(atob(result.content), c => c.charCodeAt(0));
      let url: string;
      try {
        if (data.length > maximumMiB*1024*1024) throw Error('패키지 크기 제한을 확인하세요.');
        url = URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));
      } finally { data.fill(0); }
      try {
        const element = document.createElement('a');
        element.href = url;
        element.download = 'JAG-' + id + '.jagpkg';
        element.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url),1000);
      }
    }
  };
}

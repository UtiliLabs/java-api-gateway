import type {Row} from '../../../shared/api/ui-port';
import type {HistoryContext} from './history-query';
export const transactionColumns=['거래일자','요청시간','응답시간','소요시간','거래 ID','인스턴스 ID','API 이름','최종 응답 코드','상태 코드','SRC Adapter','TGT Adapter'];
export const transactionIdentity=4;
/** 원본 7열 표본을 보존한다. 현재 API 설정으로 과거 실제 노드/송신 Adapter를 추정하지 않는다. */
export function transactionDisplay(r:Row,c:HistoryContext|null):Row {const meta=c?.transactionMetadata?.[r[0]];const [code,...state]=String(r[6]||'').split(' / ');return [r[2],r[3],r[4],r[5],r[0],meta?.nodeId||'미확인',meta?.apiName||c?.apiRefs?.[r[1]]?.name||'미확인',code||'미확인',state.join(' / ')||'상태 미확인',meta?.srcAdapter||'미확인',meta?.tgtAdapter===null?'—':meta?.tgtAdapter||'미확인'];}

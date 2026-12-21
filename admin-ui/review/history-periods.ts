// 02 §4.13 approved Word image95.png: directly transcribed first-page historical display values.
// Not inferred from today's API/Adapter config; rows outside the image remain unconfirmed.
/** 가상 응답으로 처리된 개발 환경 거래 표본(TGT를 호출하지 않음). */
export const virtualTransactions: ReadonlySet<string> = new Set(['INV202612130011']);
export const approvedTransactionRows: readonly [string, string, string, string, string | null][] = [
  ['ORD202612130001', 'JAG-01', '주문 등록', 'SAH-INT-001', 'TAH-ORD-001'],
  ['ORD202612130002', 'JAG-02', '주문 조회', 'SAH-INT-001', 'TAH-ORD-001'],
  ['ORD202612130003', 'JAG-01', '주문 등록', 'SAH-INT-001', null],
  ['NTF202612130004', 'JAG-02', '알림 발송', 'SAH-INT-001', 'TAH-NTF-001'],
  ['e628aab1-deb2-5c8b-8d4a-478e1a338d0f', 'JAG-01', '전표 조회', 'SAH-INT-001', 'TAH-ERP-001'],
  ['ERP202612130006', 'JAG-02', '발주 조회', 'SAH-INT-001', 'TAH-ERP-001'],
  ['PAY202612130007', 'JAG-01', '결제 승인', 'SAH-INT-001', 'TAH-PAY-001'],
  ['PAY202612130008', 'JAG-02', '결제 조회', 'SAH-INT-001', 'TAH-PAY-001'],
  ['PAY202612130009', 'JAG-01', '결제 취소', 'SAH-INT-001', 'TAH-PAY-001'],
  ['INV202612130010', 'JAG-02', '재고 조회', 'SAH-INT-001', 'TAH-INV-001'],
  ['INV202612130011', 'JAG-01', '재고 조정', 'SAH-INT-001', 'TAH-INV-001'],
  ['CRM202612130012', 'JAG-02', '고객 조회', 'SAH-INT-001', 'TAH-CRM-001'],
  ['CRM202612130013', 'JAG-01', '고객 등록', 'SAH-INT-001', 'TAH-CRM-001'],
  ['SHP202612130014', 'JAG-02', '배송 조회', 'SAH-INT-001', 'TAH-SHP-001'],
  ['SHP202612130015', 'JAG-01', '배송 요청', 'SAH-INT-001', 'TAH-SHP-001'],
  ['PRD202612130016', 'JAG-02', '상품 조회', 'SAH-INT-001', 'TAH-PRD-001'],
  ['PRD202612130017', 'JAG-01', '상품 등록', 'SAH-INT-001', 'TAH-PRD-001'],
  ['BIL202612130018', 'JAG-02', '정산 조회', 'SAH-INT-001', 'TAH-BIL-001'],
  ['BIL202612130019', 'JAG-01', '정산 요청', 'SAH-INT-001', 'TAH-BIL-001'],
  ['NTF202612130020', 'JAG-02', '알림 조회', 'SAH-INT-001', 'TAH-NTF-001']
];
import {HistoryContext, TransactionHistoryMetadata, isHistory} from '../src/features/history-query/model/history-query';
import {fixtures} from './fixtures';
/** 02 B 원천표 387/428/429 (0-based) 및 I166 확장 기간의 표본 날짜를 명시한다. */
export function historyContext(screen: string): HistoryContext | null {
  if (!isHistory(screen)) return null;
  const timestamps: Record<string, string> = {};
  for (const r of fixtures[screen]) {
    let time: string;
    if (screen === 'transaction-logs') time = `${r[2]}T${r[3]}`;
    else if (screen === 'auth-history') time = `2026-12-13T${r[1]}`;
    else {
      const [date, clock] = r[1].split(' ');
      time = `2026-${date}T${clock.length === 5 ? clock + ':00' : clock}`;
    }
    timestamps[r[0]] = time + '+09:00';
  }
  const apiRefs =
    screen === 'transaction-logs'
      ? Object.fromEntries(fixtures.apis.map(r => [r[0], {name: r[1], url: r[2].slice(r[2].indexOf(' ') + 1)}]))
      : undefined;
  const transactionMetadata: Record<string, TransactionHistoryMetadata> | undefined =
    screen === 'transaction-logs'
      ? Object.fromEntries(
          approvedTransactionRows.map(([id, nodeId, apiName, srcAdapter, tgtAdapter]) => [
            id,
            {nodeId, apiName, srcAdapter, tgtAdapter: virtualTransactions.has(id) ? null : tgtAdapter, origin: virtualTransactions.has(id) ? '가상' : '실제'}
          ])
        )
      : undefined;
  return {screen, anchor: '2026-12-13T00:31', timestamps, apiRefs, transactionMetadata};
}

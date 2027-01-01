// 02 §4.13 approved Word image95.png: directly transcribed first-page historical display values.
// Not inferred from today's API/Adapter config; rows outside the image remain unconfirmed.
/** 가상 응답으로 처리된 개발 환경 거래 표본(TGT를 호출하지 않음). */
export const virtualTransactions: ReadonlySet<string> = new Set(['INV202612130011']);
export const approvedTransactionRows: readonly [string, string, string, string, string | null][] = [
  ['ORD202612130001', 'JAG-01', '주문 등록', 'ADH-0001 · 내부 업무 수신', 'ADH-0010 · 운영 서버군'],
  ['ORD202612130002', 'JAG-02', '주문 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0010 · 운영 서버군'],
  ['ORD202612130003', 'JAG-01', '주문 등록', 'ADH-0001 · 내부 업무 수신', null],
  ['NTF202612130004', 'JAG-02', '알림 발송', 'ADH-0001 · 내부 업무 수신', 'ADH-0018 · 운영 서버군'],
  ['e628aab1-deb2-5c8b-8d4a-478e1a338d0f', 'JAG-01', '전표 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0011 · 운영 서버군'],
  ['ERP202612130006', 'JAG-02', '발주 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0011 · 운영 서버군'],
  ['PAY202612130007', 'JAG-01', '결제 승인', 'ADH-0001 · 내부 업무 수신', 'ADH-0012 · 운영 서버군'],
  ['PAY202612130008', 'JAG-02', '결제 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0012 · 운영 서버군'],
  ['PAY202612130009', 'JAG-01', '결제 취소', 'ADH-0001 · 내부 업무 수신', 'ADH-0012 · 운영 서버군'],
  ['INV202612130010', 'JAG-02', '재고 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0013 · 운영 서버군'],
  ['INV202612130011', 'JAG-01', '재고 조정', 'ADH-0001 · 내부 업무 수신', 'ADH-0013 · 운영 서버군'],
  ['CRM202612130012', 'JAG-02', '고객 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0014 · 운영 서버군'],
  ['CRM202612130013', 'JAG-01', '고객 등록', 'ADH-0001 · 내부 업무 수신', 'ADH-0014 · 운영 서버군'],
  ['SHP202612130014', 'JAG-02', '배송 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0015 · 운영 서버군'],
  ['SHP202612130015', 'JAG-01', '배송 요청', 'ADH-0001 · 내부 업무 수신', 'ADH-0015 · 운영 서버군'],
  ['PRD202612130016', 'JAG-02', '상품 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0016 · 운영 서버군'],
  ['PRD202612130017', 'JAG-01', '상품 등록', 'ADH-0001 · 내부 업무 수신', 'ADH-0016 · 운영 서버군'],
  ['BIL202612130018', 'JAG-02', '정산 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0017 · 운영 서버군'],
  ['BIL202612130019', 'JAG-01', '정산 요청', 'ADH-0001 · 내부 업무 수신', 'ADH-0017 · 운영 서버군'],
  ['NTF202612130020', 'JAG-02', '알림 조회', 'ADH-0001 · 내부 업무 수신', 'ADH-0018 · 운영 서버군'],
  // 04 U66 TCP 표본(이미지 전사 아님): 응답 코드 열은 HTTP 상태 대신 응답 전문 코드(응답 없음은 —)이며 뜻은 프로토콜 열로 읽는다.
  ['COR202612130001', 'JAG-01', tcpSampleApi.name, tcpSampleApi.src, tcpSampleApi.tgt],
  ['COR202612130002', 'JAG-01', tcpSampleApi.name, tcpSampleApi.src, tcpSampleApi.tgt]
];
/** TCP 표본 거래인가(수신 프로토콜 기록 = TCP). */
export const isTcpTransaction = (id: string) => id.startsWith('COR2026');
/**
 * 기록 당시 수신 프로토콜. TCP 표본은 TCP, 나머지는 SRC Adapter 원천 행의 연결 방식(HTTPS·HTTP)이다.
 * 현재 설정을 다시 읽어 과거 거래를 추정하지 않도록 표본 원천 값만 쓴다.
 */
function recordedProtocol(id: string, src: string): string {
  if (isTcpTransaction(id)) return 'TCP';
  const batch = batchTransactionMeta.find(m => m[0] === id);
  if (batch) return batch[5];
  // 기록 당시 SRC 통신 설정('Adapter ID · 설정명')의 프로토콜. HTTP 계열 수신 표본은 TLS 리스너(HTTPS)다.
  const [adapterId, channelName] = src.split(' · ');
  const a = adapterSample(adapterId), c = a?.channels.find(x => x.name === channelName);
  if (!a || !c) return '미확인';
  return a.family === 'HTTP' ? (/^http:/i.test(c.endpoint) ? 'HTTP' : 'HTTPS') : familyChannels[a.family].label;
}
import {HistoryContext, TransactionHistoryMetadata, isHistory} from '../src/features/history-query/model/history-query';
import {fixtures} from './fixtures';
import {recordedRun} from './execution-store';
import {adapterSample} from './adapter-catalog';
import {familyChannels} from '../src/shared/config/adapter-channels';
import {batchRunOfTx, batchTransactionMeta, jobSamples} from './execution-fixture';
import {jobEndpoints} from './batch-trade-rows';
import {tcpSampleApi} from './tcp-model';
import {routeKeyLabel} from '../src/shared/ui/protocol-label';
import {apiReferenceTables} from './api-references';
/**
 * 기록 당시 호출 Client(인증된 주체). 표본은 거래별 허용 Client 표에서 고른다(거래 ID마다 고정).
 * Client 인증이 없는 수신(TCP 전문·처리 단계 실행)은 '—'.
 */
export function recordedClient(id: string): string {
  const code = fixtures['transaction-logs'].find(r => r[0] === id)?.[1] || '';
  const cell = apiReferenceTables[0].find(x => x[0] === code)?.[1] || '';
  const ids = String(cell).match(/CLI-[A-Z]+-\d{3}/g) || [];
  if (!ids.length || isTcpTransaction(id)) return '—';
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ids[h % ids.length];
}
/** 02 B 원천표 387/428/429 (0-based) 및 I166 확장 기간의 표본 날짜를 명시한다. */
export function historyContext(screen: string, rows = fixtures): HistoryContext | null {
  if (!isHistory(screen)) return null;
  const timestamps: Record<string, string> = {};
  for (const r of rows[screen]) {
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
      ? {
          // SRC Endpoint는 공통 표시 규칙(routeKeyLabel)으로 만든다. HTTP는 Method를 포함해 거래 등록 관리 목록과 같은 값이다.
          ...Object.fromEntries(
            rows.apis.map(r => {
              const [method, ...path] = r[2].split(' ');
              return [r[0], {name: r[1], url: routeKeyLabel('HTTP', method, path.join(' '))}];
            })
          ),
          [tcpSampleApi.id]: {name: tcpSampleApi.name, url: routeKeyLabel('TCP', '', tcpSampleApi.code)},
          // 처리 단계 거래: 요청 경로 대신 실행 방식(스케줄·수동·On-Demand·Polling)을 보인다(04 U76).
          ...Object.fromEntries(jobSamples.map(j => [j.id, {name: j.name, url: jobEndpoints(j.id)[0]}]))
        }
      : undefined;
  const transactionMetadata: Record<string, TransactionHistoryMetadata> | undefined =
    screen === 'transaction-logs'
      ? Object.fromEntries(
          [...approvedTransactionRows, ...batchTransactionMeta.map(m => [m[0], m[1], m[2], m[3], m[4]] as const)].map(([id, nodeId, apiName, srcAdapter, tgtAdapter]) => [
            id,
            {
              nodeId,
              apiName,
              srcAdapter,
              tgtAdapter: virtualTransactions.has(id) ? null : tgtAdapter,
              origin: virtualTransactions.has(id) ? '가상' : '실제',
              protocol: recordedProtocol(id, srcAdapter),
              clientId: recordedClient(id),
              // 실행 계기·주체(04 U89): 처리 단계 거래는 실행 건의 계기·주체, 요청·메시지 거래는 수신 종류와 인증된 Client.
              ...((run => run
                ? {trigger: run.trigger, actor: run.actor}
                : {
                    trigger: /Kafka|RabbitMQ/.test(recordedProtocol(id, srcAdapter)) ? '메시지 수신' : '요청 수신',
                    actor: recordedClient(id) === '—' ? '인증 없는 수신 · ' + srcAdapter.split(' · ')[0] : recordedClient(id)
                  })(batchRunOfTx(id)?.run))
            }
          ])
        )
      : undefined;
  if (transactionMetadata) for (const row of rows[screen]) {
    const run = recordedRun(row);
    if (!run) continue;
    transactionMetadata[run.tx] = {
      nodeId: run.node, apiName: run.name, srcAdapter: run.src, tgtAdapter: run.tgt || null,
      trigger: run.trigger, actor: run.actor, clientId: '—', protocol: run.protocol, origin: '실제'
    };
  }
  // 이력은 [시작, 종료)라 기준 초에 생긴 실행을 보려면 조회 상한은 그 다음 초여야 한다.
  const anchor = screen === 'transaction-logs' && rows[screen].some(row => recordedRun(row)) ? '2026-12-13T00:31:01' : '2026-12-13T00:31';
  return {screen, anchor, timestamps, apiRefs, transactionMetadata};
}

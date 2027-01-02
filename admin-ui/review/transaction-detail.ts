/**
 * 거래 로그 상세 읽기 모델(검토 대역). 프로토콜이 달라도 순서가 같다:
 * (실패·결과 미확인일 때만) 원인 분석과 조치 → 기본 정보 → 수신 (SRC) → 송신 (TGT) → 처리 단계 → 전문.
 * 처리 단계 거래·내부 실행은 전문 대신 실행 요약과 처리 흐름을 보이고, 레코드·파일별 결과는 [실행 현황 조회]의 실행 건이 맡는다.
 * 전문은 저장할 때 개인정보·인증값을 가린 형태이며 토큰·비밀 원문을 만들지 않는다.
 */
import type {DetailField, DetailMessage, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import {parseChannelRef} from '../src/shared/config/adapter-channels';
import {DetailLogState, detailLogStateHelp, detailLogStateLabel} from '../src/features/log-settings/model/detail-log-state';
import {resultLabel} from '../src/features/history-query/model/transaction-display';
import {adapterSample} from './adapter-catalog';
import {clientScopes, tradeScope} from './api-references';
import {initialDbLog} from './db-log-store';
import {fmt, num, pick, type Row, type Rows} from './detail-parts';
import {batchRunOfTx, type RunSample} from './execution-fixture';
import {recordedRun} from './execution-store';
import {sampleFlow, approvedTransactionRows, isTcpTransaction, recordedClient, virtualTransactions} from './history-periods';
import {tcpSampleApi} from './tcp-model';

/** 모든 거래에 공통인 기본 정보. 목록 열과 같은 이름을 쓰고, 처리시간은 요청시간 바로 다음에 둔다(거래 로그 목록과 같은 순서). */
function basics(r: Row, name: string, more: readonly DetailField[]): DetailSection {
  const [id, trade, date, req, res, elapsed, codeState] = r;
  const [code, ...state] = codeState.split(' / ');
  return {
    title: '기본 정보',
    fields: [
      ['거래 ID', id],
      ['처리 결과', {status: resultLabel(state.join(' / '))}],
      ['외부 거래 ID(EID)', sampleFlow(id).eid || '미기록'],
      ['GID', sampleFlow(id).gid],
      ['GID 출처', sampleFlow(id).gidSource],
      ['거래 코드', trade],
      ['거래 이름', name],
      ['요청시간', `${date} ${req}`],
      ['처리시간', elapsed],
      ['응답시간', res === '—' ? res : `${date} ${res}`],
      ...(code && code !== '—' ? [['응답 코드', code] as DetailField] : []),
      ...more
    ]
  };
}
/** [단계, 시작시간, 처리시간, 처리 결과] 줄로 처리 단계 표를 만든다. */
const steps = (rows: readonly (readonly string[])[]): DetailSection => ({
  title: '처리 단계',
  table: {columns: ['단계', '시작시간', '처리시간', '처리 결과'], rows}
});
/** 원인 분석과 조치: 실패·이상 거래에서 운영자가 가장 먼저 읽는 내용. */
const diagnosis = (판정: string, 원인: string, 영향: string, 조치: string): DetailSection => ({
  title: '원인 분석과 조치',
  alert: true,
  fields: [['판정', 판정], ['원인', 원인], ['영향', 영향], ['조치', 조치]]
});

/* ── 처리 단계 거래·내부 실행 ───────────────────────────────── */

function runTransaction(r: Row, run: RunSample, name: string, src: string, tgt: string): DetailView {
  return {
    title: `${name} · ${r[0]}`,
    sections: [
      basics(r, name, [
        ['실행 ID', run.id],
        ['실행 계기', run.trigger],
        ['실행 주체', run.actor],
        ...(run.scheduleId ? [['스케줄 ID', run.scheduleId] as DetailField] : []),
        ['업무일자', run.bizDate],
        ['처리 건수', `${fmt(run.total)}건`],
        ['실패·미확인 건수', `${fmt(run.failed + run.unknown)}건`],
        ['SRC 통신 설정', src || '—'],
        ['TGT 통신 설정', tgt || '—'],
        ['인스턴스 ID', run.node]
      ]),
      {title: '처리 흐름', flow: run.steps}
    ]
  };
}

/* ── TCP ───────────────────────────────────────────────────── */

/** 16진수 보기(오프셋 · 바이트 16개 · 문자). 출력할 수 없는 바이트는 '.'으로 보인다. */
function hexDump(bytes: readonly number[]): string {
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const row = bytes.slice(i, i + 16);
    const text = row.map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ').padEnd(47, ' ');
    out.push(`${i.toString(16).padStart(4, '0').toUpperCase()}  ${text}  ${row.map(b => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('')}`);
  }
  return out.join('\n');
}
/** 길이 헤더(4바이트 big-endian, 본문 길이) + 본문. */
const frame = (body: string) => {
  const b = Array.from(new TextEncoder().encode(body));
  return [(b.length >>> 24) & 255, (b.length >>> 16) & 255, (b.length >>> 8) & 255, b.length & 255, ...b];
};
/** 결과 불명 = 송신한 뒤 응답 전문을 받지 못한 거래. 자동으로 다시 보내지 않는다. */
function tcpTransaction(r: Row): DetailView {
  const [id, trade, date, req, res, elapsed, codeState] = r;
  const unknown = codeState.includes('결과 불명');
  const reqBody = 'JAG10101' + '3021****8812' + '00000000' + date.replace(/-/g, '');
  const resBody = 'JAG10101' + '0000' + '000001250000' + 'KRW';
  const sent = frame(reqBody),
    received = frame(resBody);
  const message = (title: string, bytes: readonly number[], body: string): DetailSection => ({
    title,
    caption: `${bytes.length} B`,
    blocks: [{label: '16진수', content: hexDump(bytes)}, {label: '문자 (EUC-KR)', content: body}]
  });
  return {
    title: `${tcpSampleApi.name} · ${id}`,
    sections: [
      ...(unknown
        ? [
            diagnosis(
              '요청 전문은 송신했지만 30초 안에 응답 전문을 받지 못했습니다.',
              '응답 대기 제한 시간 30초를 넘겼습니다. 연결은 유지됐습니다.',
              '계정계에서 이미 처리됐을 수 있어 자동으로 다시 보내지 않았습니다. 늦게 온 응답은 이 거래에 붙이지 않습니다.',
              `계정계 담당자에게 거래 ID ${id}의 처리 여부를 확인하세요. 처리되지 않은 것이 확인된 때만 다시 요청합니다.`
            )
          ]
        : []),
      basics(r, tcpSampleApi.name, [
        ['거래 구분', '실제'],
        ['인스턴스 ID', 'JAG-01'],
        ['재시도', '0회'],
        ['적용 설정 버전', '25'],
        ['상세 로그', detailLogStateLabel.STORED]
      ]),
      {
        title: '수신 (SRC)',
        fields: [
          ['SRC 통신 설정', 'ADT-0001 · 계정계 전문 수신'],
          ['전문 코드', tcpSampleApi.code],
          ['호출 IP', `10.20.5.11:${num(id, 40000, 60000)}`],
          ['연결 번호', `C-${num(id, 10000, 99999)}`],
          ['요청 크기', `${sent.length} B`]
        ]
      },
      {
        title: '송신 (TGT)',
        fields: [
          ['TGT 통신 설정', 'ADT-0001 · 계정계 전문 송신'],
          ['대상 서버', 'core-a.corp.local:9100'],
          ['TGT 응답', unknown ? '응답 없음 (30초 초과)' : `0000 · ${received.length} B`]
        ]
      },
      steps([
        ['연결 수락', req, '0.001초', '성공'],
        ['전문 수신', req, '0.001초', '성공'],
        [`거래 식별 (${trade})`, req, '0.001초', '성공'],
        ['호출량·값 검증', req, '0.001초', '성공'],
        ['TGT 송신·응답 대기', req, unknown ? '30초' : elapsed, unknown ? '결과 미확인' : '성공'],
        ['응답 반환', res, '0.001초', '성공']
      ]),
      message('요청 전문', sent, reqBody),
      ...(unknown ? [] : [message('응답 전문', received, resBody)])
    ]
  };
}

/* ── HTTP ──────────────────────────────────────────────────── */

/** 표본 기준일(거래 표본이 쌓인 날). 상세 로그 보존 만료 판정에 쓴다(실제는 서버의 정리 기록). */
const today = Date.parse('2026-12-13T00:00:00+09:00');
const logStateOf = (date: string): DetailLogState =>
  (today - Date.parse(`${date}T00:00:00+09:00`)) / 86400000 > initialDbLog.retentionDays ? 'EXPIRED' : 'STORED';
/** 통신 설정 참조 → 표본 설정(실제로 쓴 서버·제한 시간을 읽는다). */
const channelOfRef = (ref: string) => {
  const {adapter, channel} = parseChannelRef(ref);
  return adapterSample(adapter)?.channels.find(c => c.name === channel);
};
const none = '(본문 없음)';
const orderNoOf = (id: string) => `20261213${num(id, 1000, 9999)}`;
/** 수신 요청 Body. 요청 크기와 전문 크기가 같은 원천을 쓴다(UTF-8 바이트). */
const requestBody = (id: string, method: string) =>
  method === 'GET' || method === 'DELETE'
    ? none
    : JSON.stringify(
        {
          orderNo: orderNoOf(id),
          channel: 'WEB',
          customer: {name: '홍*동', phone: '010-****-5821'},
          items: [
            {sku: 'SKU-100231', qty: 2, price: 12900},
            {sku: 'SKU-200118', qty: 1, price: 45000}
          ],
          payment: {method: 'CARD', amount: 70800}
        },
        null,
        2
      );
const bytes = (body: string) => (body === none ? 0 : new TextEncoder().encode(body).length);
const statusText: Readonly<Record<string, string>> = {'200': 'OK', '201': 'Created', '202': 'Accepted', '403': 'Forbidden', '504': 'Gateway Timeout'};

function httpTransaction(r: Row, d: Rows): DetailView {
  const [id, trade, date, req, res, elapsed, codeState] = r;
  const [code, ...rest] = codeState.split(' / ');
  const meta = approvedTransactionRows.find(x => x[0] === id);
  const api = (d.apis || []).find(a => a[0] === trade);
  const name = meta?.[2] || api?.[1] || trade;
  const [method, uri] = (api?.[2] || 'GET /').split(' ');
  const src = meta?.[3] || 'ADH-0001 · 내부 업무 수신',
    tgt = meta?.[4] || '';
  const node = meta?.[1] || 'JAG-01';
  // 거래가 쓴 통신 설정과, 그 설정의 대상 서버 가운데 실제로 보낸 한 대.
  const target = channelOfRef(tgt);
  const servers = (target?.endpoint || 'https://10.10.20.11:8443').split(',').map(x => x.trim().replace(/^https?:\/\//, ''));
  const host = servers[num(id, 0, servers.length - 1)] || servers[0];
  const limit = target?.timeout || '8초';
  const path = uri.replace('{id}', String(num(id, 100000, 999999)));
  // TGT 값은 'ADH-0012 · 운영 서버군 /payments/{id}' 형식이라 '/'로 시작하는 토큰이 송신 경로다.
  const tgtPath = ((api?.[3] || '').split(' ').find(t => t.startsWith('/')) || path).replace('{id}', path.split('/').pop() || '');
  const client = recordedClient(id);
  const denied = code === '403',
    virtual = virtualTransactions.has(id),
    unknown = rest.join(' / ') === '결과 불명',
    // 비동기 접수(202) 뒤 업무는 끝났지만 결과 통보에 실패한 거래.
    callbackFailed = codeState.includes('전달 실패');
  const called = !denied && !virtual;
  const mapped = code === '200' && called;
  const logState = logStateOf(date);
  const body = requestBody(id, method);
  const sections: DetailSection[] = [];
  // 거부 거래: 필요한 Scope는 거래에, 가진 Scope는 Client를 허용한 거래들에 있다(Client 관리 상세와 같은 원천).
  const need = tradeScope(trade) || '—',
    owned = clientScopes(client);
  if (denied)
    sections.push(
      diagnosis(
        '인가 단계에서 거부했습니다. 대상 시스템으로 보내지 않았습니다.',
        `Client에 이 거래의 Scope(${need})가 없습니다. 가진 Scope: ${owned.filter(x => x !== need).join(', ') || '없음'}.`,
        '이 거래만 실패했고 대상 시스템에는 영향이 없습니다.',
        `[거래 등록 관리]에서 이 거래의 허용 Client에 ${client}를 넣고 적용한 뒤, 호출 측에 다시 호출하도록 안내하세요.`
      )
    );
  else if (unknown)
    sections.push(
      diagnosis(
        `요청은 송신했지만 ${limit} 안에 응답을 받지 못했습니다.`,
        `${host}의 응답 대기 제한 시간 ${limit}를 넘겼습니다. 연결은 성공했습니다.`,
        '대상 시스템에서 이미 처리됐을 수 있어 자동으로 다시 보내지 않았습니다.',
        `대상 시스템 담당자에게 거래 ID ${id}의 처리 여부를 확인하세요. 처리되지 않은 것이 확인된 때만 다시 요청합니다.`
      )
    );
  else if (callbackFailed)
    sections.push(
      diagnosis(
        '업무 처리는 끝났지만 결과 통보(Callback)에 실패했습니다.',
        'Callback 수신 서버가 연결을 거부했습니다. 3회 다시 보냈지만 모두 실패했습니다.',
        '호출 측이 처리 결과를 받지 못했습니다. 업무 데이터는 정상 반영됐습니다.',
        '호출 측 Callback 수신 서버가 살아 있는지 확인한 뒤 아래 [Callback 재전송]을 실행하세요.'
      )
    );
  sections.push(
    basics(r, name, [
      ['거래 구분', virtual ? '가상' : '실제'],
      ['Client ID', client === '—' ? '— (Client 인증 없는 수신)' : client],
      ['인스턴스 ID', node],
      ['재시도', '0회'],
      ['적용 설정 버전', '25'],
      ['상세 로그', detailLogStateLabel[logState]]
    ]),
    {
      title: '수신 (SRC)',
      fields: [
        ['SRC 통신 설정', src],
        ['호출 IP', pick(id, ['10.10.30.21', '10.10.40.11'])],
        ['호출 URL', `${method} https://api.jag.corp.local:8443${path}?channel=WEB`],
        ['요청 크기', `${fmt(bytes(body))} B`]
      ]
    },
    {
      title: '송신 (TGT)',
      fields: called
        ? [
            ['TGT 통신 설정', tgt],
            ['대상 서버', host],
            ['송신 URL', `${method} https://${host}${tgtPath}`],
            ['TGT 응답', unknown ? `응답 없음 (${limit} 초과)` : `${mapped ? '201' : code} · ${fmt(num(id, 90, 2400))} B`],
            ...(mapped || unknown ? [['응답 변환', mapped ? 'RSP-ORD-001 (201 → 200)' : 'RSP-COM-001 (응답 없음 → 504)'] as DetailField] : [])
          ]
        : denied
          ? [['TGT 호출', '하지 않음 (인가 거부)']]
          : [
              ['TGT 호출', '하지 않음 (가상 응답)'],
              // 어떤 응답을 돌려줬는지 남겨야 개발·시험 담당자가 [거래 등록 관리 > 가상 응답] 설정과 대조할 수 있다.
              ['사용한 응답', `${code} · 거래에 정해 둔 기본 응답 (일치한 조건 없음)`]
            ]
    },
    steps([
      ['수신', req, '0.001초', '성공'],
      ['인증·인가', req, '0.002초', denied ? '거부' : '성공'],
      ...(denied
        ? []
        : [
            ['호출량·값 검증', req, '0.001초', '성공'],
            virtual ? ['가상 응답 생성', req, elapsed, '성공'] : ['TGT 송신·응답 대기', req, unknown ? limit : elapsed, unknown ? '결과 미확인' : '성공']
          ]),
      ['응답 반환', res, '0.001초', '성공']
    ])
  );
  if (logState !== 'STORED')
    return {title: `${name} · ${id}`, sections: [...sections, {title: '전문 로그', fields: [['상세 로그', detailLogStateLabel[logState]], ['안내', detailLogStateHelp[logState]]]}]};
  // 전문 4구간: 수신 요청 → 송신 요청 → 원본 응답 → 최종 응답. TGT를 부르지 않은 거래는 앞뒤 두 구간만 있다.
  // 본문이 없는 요청에는 Content-Type을 붙이지 않는다(실제 HTTP 관례와 같게).
  const json = 'Content-Type: application/json; charset=UTF-8';
  const typed = (text: string) => (text ? [json] : []);
  const stage = (group: DetailMessage['group'], title: string, route: string, start: string, bodyText: string, header: readonly string[], note?: string): DetailMessage => ({
    group,
    title,
    route,
    start,
    size: `${fmt(bytes(bodyText))} B`,
    note,
    header: header.join('\n'),
    body: bodyText
  });
  const ok = JSON.stringify({resultCode: '0000', resultMessage: '정상 처리', data: {orderNo: orderNoOf(id), status: 'ACCEPTED', acceptedAt: `${date}T${res}+09:00`}}, null, 2);
  const final = JSON.stringify(
    denied
      ? {code: '403', message: '허용되지 않은 호출', traceId: id}
      : unknown
        ? {code: '504', message: '대상 응답 시간 초과', traceId: id}
        : {code, message: '정상 처리', data: {orderNo: orderNoOf(id), status: 'ACCEPTED'}},
    null,
    2
  );
  const messages: DetailMessage[] = [
    stage('요청', '수신 요청', 'Client → JAG', `${method} ${path}?channel=WEB HTTP/1.1`, body, [
      'Host: api.jag.corp.local:8443',
      ...typed(body),
      'Authorization: Bearer ****(마스킹)',
      `X-Request-ID: ${id}`,
      'X-Channel-Code: WEB',
      'User-Agent: shop-order-client/3.4.1'
    ])
  ];
  if (called) {
    messages.push(stage('요청', '송신 요청', 'JAG → TGT', `${method} ${tgtPath} HTTP/1.1`, body, [`Host: ${host}`, ...typed(body), `X-Trace-ID: ${id}`, `X-Gateway: ${node}`]));
    if (!unknown) messages.push(stage('응답', '원본 응답', 'TGT → JAG', `HTTP/1.1 ${mapped ? '201 Created' : `${code} ${statusText[code] || ''}`.trim()}`, ok, [json, `Content-Length: ${bytes(ok)}`]));
  }
  messages.push(
    stage(
      '응답',
      '최종 응답',
      'JAG → Client',
      `HTTP/1.1 ${code} ${statusText[code] || ''}`.trim(),
      final,
      [json, `X-Request-ID: ${id}`, ...(virtual ? ['X-JAG-Virtual-Response: true', 'Cache-Control: no-store'] : [])],
      mapped ? '응답 변환 RSP-ORD-001 · 201 → 200' : unknown ? '응답 변환 RSP-COM-001 · 응답 없음 → 504' : virtual ? '가상 응답' : undefined
    )
  );
  sections.push({title: '전문 로그', caption: `${messages.length}구간`, actions: ['reveal'], messages});
  return {title: `${name} · ${id}`, sections};
}

export function transactionDetail(r: Row, d: Rows): DetailView {
  // 이번 접속에서 실행한 건은 목록 행에 연결된 실행 기록을 읽는다(임의의 외부 Client·전문을 붙이지 않는다).
  const run = recordedRun(r);
  if (run) return runTransaction(r, run, run.name, run.src, run.tgt);
  const batch = batchRunOfTx(r[0]);
  if (batch) return runTransaction(r, batch.run, batch.job?.name || batch.run.job, batch.job?.src || '', batch.job?.tgt || '');
  return isTcpTransaction(r[0]) ? tcpTransaction(r) : httpTransaction(r, d);
}

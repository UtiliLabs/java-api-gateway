/**
 * 거래·Adapter 설정의 상세 읽기 모델(검토 대역 · 04 U66·U79).
 *
 * 프로토콜(HTTP/HTTPS·TCP·Kafka·RabbitMQ·JDBC·SFTP·로컬 디렉터리)이 달라도 같은 틀(기본 정보 → 고유 내용)로 보이되,
 * 각 칸에는 그 프로토콜에 의미 있는 값만 넣는다. 다른 프로토콜의 빈 칸('해당 없음' 나열)을 만들지 않는다.
 * SRC Endpoint 표기는 공통 규칙(`routeKeyLabel`)을 따르므로 목록·거래 로그·상세가 같은 값을 보인다.
 * 거래 로그·키·인스턴스처럼 다른 메뉴가 맡은 내용은 옮겨 싣지 않고 ID 링크로만 잇는다.
 */
import {valueText, type DetailField, type DetailSection, type DetailValue, type DetailView} from '../src/shared/ui/pages/detail-view';
import {screen as screenOf} from '../src/app/router/catalog';
import {recordOfId} from '../src/shared/config/id-standards';
import {apiReferenceTables} from './api-references';
import {fixtures} from './fixtures';
import {routeKeyLabel} from '../src/shared/ui/protocol-label';
import type {CodeGroupId} from '../src/shared/codes/code-book';
import {uiCodeRows} from './code-groups-seed';
import {receiveLocation, wireProtocol} from './configuration-projection';
import {adapterFamily, apiSourceRefs, channelIdFor, channelLabel, channelOf, channelServers, isInbound, key, orderChannels, type AdapterChannel, type AdapterConfig, type Item} from './design-model';
import {isMessaging, type AdapterProtocol, type ApiRouteDraft, type Protocol} from './messaging-model';
import {adapterSample, sampleChannelState} from './adapter-catalog';
import {adapterHealth, functionLabel} from '../src/shared/config/adapter-channels';
import {isJobProtocol, jobAdapterFacts} from './batch-adapter-model';
import {framingSummary, tcpEndpoints, type TcpFields} from './tcp-model';
import {effectiveSecurity} from './tls-policy';
import {defaultHttp, httpFacts} from './http-model';

type Fact = readonly [string, string];
const codeName = (group: CodeGroupId, code: string) => uiCodeRows.find(r => r[0] === group && r[1] === code)?.[2] ?? code;
const lines = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean);

/** TCP 전문 처리 공통 값(수신·송신 공통). */
function tcpFrameFacts(t: TcpFields): Fact[] {
  return [
    ['전문 구분', framingSummary(t)],
    ['전문 형식', codeName('TCP_PAYLOAD', t.payloadFormat) + (t.charset ? ` · ${t.charset}` : '')],
    ['최대 전문 크기', `${Number(t.maxFrameBytes).toLocaleString()} 바이트`],
    ['전문 완성 제한', `${t.frameTimeout}ms`]
  ];
}
/** TCP 연결 보안 표시. 인증서는 [키·인증서 관리] 자산 ID로만 보인다. */
function tcpSecurity(t: TcpFields, src: boolean): Fact[] {
  return [
    ['연결 보안', codeName('TCP_SECURITY', t.tls)],
    ...(t.tls !== 'NONE' ? [[src ? '서버 인증서' : '대상 신뢰 CA', t.certificateRef || '미지정'] as Fact] : []),
    ...(t.tls === 'MTLS' ? [[src ? '호출자 신뢰 CA' : '송신 Client 인증서', t.peerRef || '미지정'] as Fact] : [])
  ];
}

/**
 * 통신 설정 하나의 프로토콜별 값(04 U79). 수신·송신에 따라 의미 있는 값만 고르고, 첫 줄은 항상 연결 위치(수신 주소 또는 대상 서버와 상태)다.
 * 연결·처리·보안 순으로 한 목록에 두어 어느 프로토콜이든 같은 자리에서 찾게 한다.
 */
function channelFacts(p: AdapterProtocol | undefined, adapterId: string, a: AdapterChannel): DetailField[] {
  const src = isInbound(a);
  if (isJobProtocol(p)) return [...jobAdapterFacts(p, a.endpoint, a)];
  const at: DetailField = src
    ? [isMessaging(p) ? 'Broker 주소' : p === 'HTTP' ? '수신 Connector' : '수신 주소', a.endpoint]
    : [isMessaging(p) ? 'Broker 주소' : '대상 서버', isMessaging(p) ? a.endpoint : serverStates(adapterId, a).map(([ep, state]) => ({status: `${ep} ${state}`, tone: state === '정상' ? 'good' : state === '장애' ? 'danger' : 'neutral'}) as const)];
  if (p === 'TCP' && a.tcp) {
    const t = a.tcp;
    return [
      at,
      ...(src
        ? ([
            ['전문 코드 위치', t.codeLength ? `${t.codeOffset}~${Number(t.codeOffset) + Number(t.codeLength) - 1}바이트 (${t.codeLength}바이트)` : '미지정'],
            ['허용 IP/CIDR', lines(t.allowCidrs).join(', ') || '없음 (모든 연결 거절)'],
            ['동시 연결 상한', t.maxConnections],
            ['접수 확인 전문', t.ackHex ? `${t.ackHex} (16진수)` : '없음'],
            ['오류 응답 전문', t.errorTemplate || '없음 (실패 시 연결 종료)']
          ] as DetailField[])
        : ([
            ['연결 방식', codeName('TCP_CONNECTION', t.connection) + (t.connection === 'POOLED' ? ` · 서버별 ${t.maxConnections}개` : '')],
            ['응답 매핑', codeName('TCP_MATCH', t.responseMatch) + (t.responseMatch === 'TRANSACTION_ID' ? ` · ${t.transactionIdRef} · 연결당 ${t.inflightPerConnection}건` : '')],
            ['서버 분배', t.balance === 'FAILOVER' ? '장애 시 다음 서버' : '순환 분배'],
            ['응답 대기 제한', `${t.responseTimeout}ms`],
            ['재연결 간격', `${t.reconnectMinMs}~${t.reconnectMaxMs}ms`],
            ['상태 확인', codeName('TCP_HEALTH', t.health)]
          ] as DetailField[])),
      ...tcpFrameFacts(t),
      ['연결 제한 시간', `${t.connectTimeout}ms`],
      ['유휴 연결 종료', `${t.idleSeconds}초`],
      ['Keepalive', t.keepalive ? '사용' : '미사용'],
      ...tcpSecurity(t, src)
    ];
  }
  if (isMessaging(p) && a.messaging) {
    const m = a.messaging;
    const own: DetailField[] =
      p === 'KAFKA'
        ? src
          ? [['토픽', m.destination || '미지정'], ['Consumer Group', m.group || '미지정'], ['초기 위치', m.offset], ['동시 처리', `${m.workers}개 · 묶음 ${m.batch}건`]]
          : [['토픽', m.destination || '미지정'], ['메시지 Key', m.keyMode === 'APPROVED_POLICY' ? '승인 정책 값' : '지정 안 함']]
        : src
          ? [['큐', m.destination || '미지정'], ['Virtual host', m.vhost], ['Prefetch', m.prefetch], ['동시 처리', `${m.workers}개`]]
          : [['Exchange', m.destination || '기본 Exchange'], ['Routing key', m.routingKey || '없음'], ['Virtual host', m.vhost]];
    return [
      at,
      ...own,
      ['처리 실패 시', m.deadLetter ? `DLQ/DLT ${m.deadLetter}` : '실패 정책 기본값'],
      ['처리 순서', m.ordering === 'SERIAL' ? '순서 보장 (직렬)' : '기본 (병렬)'],
      ['TLS', m.tls ? '사용' : '미사용'],
      ['인증 자산', m.credentialRef || '미선택']
    ];
  }
  // HTTP 계열: 연결 보안 + 요청 한도·허용 조건(Server) / 제한 시간·연결 풀·분배·상태 확인·송신 인증(Client). Method·경로는 거래가 가진다.
  const tls = a.tls;
  return [
    at,
    ...(src ? [] : [['전체 제한 시간', a.timeout || '통신 정책 상속'] as DetailField]),
    ['전송 보안 방식', wireProtocol('HTTP', a.endpoint, tls)],
    ...httpFacts(src, {...defaultHttp(), ...a.http}),
    ...(tls
      ? ([
          ...((src ? [['인증서 요청', tls.listener], ['서버 인증서', tls.serverKey || '지정 안 함']] : [['송신 Client 인증서', tls.clientKey || '지정 안 함']]) as DetailField[]),
          ['신뢰 CA', tls.trustCa || '지정 안 함'],
          ['OAuth', tls.oauth ? '필수' : '기존 인증 정책']
        ] as DetailField[])
      : [])
  ];
}

/** 표본 관측 상태(인스턴스 보고 요약). 실제 제품은 endpoint_health(노드, endpoint_id) 집계다. */
const observed = (adapterId: string, k: string) => adapterSample(adapterId)?.channels.find(c => c.key === k);
/** 통신 설정 상태(04 U81): 사용 중지 → '사용 중지', 관측 보고 없음 → '미관측', 대상 서버 일부 장애 → '일부 장애', 전부 장애 → '장애'. */
export function channelState(adapterId: string, c: AdapterChannel): string {
  const o = observed(adapterId, c.key);
  return !c.enabled ? '사용 중지' : o ? sampleChannelState(o) : '미관측';
}
/** 송신 설정의 대상 서버별 상태 [서버, 상태]. 관측 보고가 없으면 '미관측'(04 U81). */
export function serverStates(adapterId: string, c: AdapterChannel): (readonly [string, string])[] {
  const o = observed(adapterId, c.key);
  return channelServers(c.endpoint).map(ep => [ep, o?.servers?.find(s => s[0] === ep)?.[1] || (o && !o.servers ? o.state : '미관측')] as const);
}

/** 공통 보호 값(모든 프로토콜 공통). */
function protectionFacts(a: AdapterConfig): Fact[] {
  return [
    ['연결 상한', a.inherit ? '환경 상속' : a.limit],
    ['호출량 정책', a.policy],
    [
      '자동 장애 통제',
      a.autoProtection === 'MONITOR' ? '관측 및 경고만' : a.autoProtection === 'AUTO' ? '자동 제한·차단 및 복구' : '공통 설정 상속'
    ]
  ];
}

/**
 * Adapter 상세(04 U79·U81): 기본 정보 → 통신 설정마다 한 섹션 → 연결 및 처리 한도(수정 화면과 같은 묶음·순서).
 * 설정별 상태·대상 서버 수·사용 거래·점검 버튼을 보이는 '통신 설정' 표는 화면(DesignWorkspace)이 두 구역 사이에 그린다.
 */
export function adapterView(i: Item, saved: AdapterConfig): DetailView {
  // 수신 계열 설정을 위, 송신 계열 설정을 아래에 모아 보인다(편집 화면과 같은 순서).
  const channels = orderChannels(saved.channels);
  const p = saved.protocol;
  return {
    title: `${saved.name} · ${saved.id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['Adapter ID', saved.id],
          ['Adapter 이름', saved.name],
          ['운영 상태', {status: i.rev ? adapterHealth(channels.map(c => channelState(saved.id, c))) : '적용 전'}],
          ['프로토콜', codeName('ADAPTER_PROTOCOL', p || '')],
          ['로그 레벨', saved.level],
          ['설명', saved.description || '없음']
        ]
      },
      ...channels.map(c => ({
        title: `${channelIdFor(saved.id, saved.channels, c)} · ${c.name}`,
        caption: `${functionLabel(c.fn)} (${isInbound(c) ? '수신' : '송신'})`,
        fields: isJobProtocol(p) ? channelFacts(p,saved.id,c)
          : [['대시보드 기본 표시',c.dashboardDefault !== false ? '표시' : '—'] as DetailField, ...channelFacts(p,saved.id,c)]
      })),
      {title: '연결 및 처리 한도', fields: protectionFacts(saved)}
    ]
  };
}

/**
 * 표본 Server 설정('Adapter ID · 설정명')의 수신 보안(C260 · 수신 mTLS). 표본 통신 설정에는 TLS 정책 원본이 없어 여기서 보탠다.
 * 실제 제품은 통신 설정의 TLS 정책(TlsPolicy) 원본을 그대로 표시한다.
 */
const sampleInbound: Readonly<Record<string, string>> = {
  'ADH-0001 · 내부 업무 수신': 'HTTPS (인증서 선택)',
  'ADH-0003 · 배치 업무 수신': 'HTTPS (인증서 선택)',
  'ADH-0001 · 외부 기관 수신': 'HTTPS (mTLS) + OAuth',
  'ADH-0005 · 금융 기관 수신': 'HTTPS (mTLS)',
  'ADH-0009 · 공공 기관 수신': 'HTTPS (mTLS)',
  'ADH-0004 · 제휴 업무 수신': 'HTTPS (mTLS) + OAuth'
};
/** 표본 거래의 참조 관계(허용 Client·Scope·정책). 새로 등록한 거래처럼 표본에 없으면 null. */
function tradeRefs(id: string) {
  const ref = apiReferenceTables[0].slice(1).find(r => r[0] === id),
    pol = apiReferenceTables[1].slice(1).find(r => r[0] === id);
  if (!ref && !pol) return null;
  const nameOf = (route: string, x: string) => fixtures[route]?.find(r => r[0] === x)?.[1] || '—';
  return {
    scope: String(ref?.[2] || '—'),
    extraction: String(ref?.[3] || '—'),
    format: String(ref?.[4] || ''),
    // 'CLI-SHOP-001 (SHOP/WEB) / CLI-ERP-001 (ERP/BATCH)' → [Client ID, Client 이름, 연계 시스템, 채널]
    clients: String(ref?.[1] || '')
      .split(' / ')
      .map(v => /^(\S+)\s*\(([^/]+)\/([^)]+)\)$/.exec(v.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map(m => [m[1], nameOf('clients', m[1]), m[2], m[3]]),
    policies: String(pol?.[1] || '')
      .split(',')
      .map(v => v.trim())
      .filter(Boolean)
      .map(x => {
        const route = x === 'LOG-DEFAULT' ? 'log-settings' : recordOfId(x)?.route || '';
        return [x, nameOf(route, x), route ? screenOf(route).title : '—'];
      })
  };
}

/** 거래 상세. 수신 프로토콜이 SRC Endpoint·인가 표시를, 송신 프로토콜이 송신 칸을 정한다. 표본 거래와 새로 등록한 거래가 같은 틀을 쓴다. */
export function apiView(a: ApiRouteDraft, items: Readonly<Record<string, Item>>, env: string): DetailView {
  const srcItem = items[key('adapters', a.sourceId)],
    tgtItem = items[key('adapters', a.targetId)],
    all = items as Record<string, Item>,
    refs = tradeRefs(a.id);
  const sp = adapterFamily(srcItem) as Protocol | undefined,
    tp = adapterFamily(tgtItem) as Protocol | undefined;
  // 거래가 고른 통신 설정(첫 설정을 추정하지 않는다).
  const s = channelOf(srcItem?.adapter, a.sourceChannel),
    t = channelOf(tgtItem?.adapter, a.targetChannel);
  const wire = (x?: AdapterChannel, f?: AdapterProtocol) => (x ? wireProtocol(f, x.endpoint, x.tls) : '미확인');
  const idOf = (x: Item | undefined, id: string, c?: AdapterChannel) => (c ? `${channelIdFor(id, x?.adapter?.channels || [c], c)} · ${c.name}` : id);
  const srcRefs = apiSourceRefs(a);
  const srcRows = srcRefs.map(({id, channel}, n) => {
    const x = items[key('adapters', id)],
      f = adapterFamily(x),
      c = channelOf(x?.adapter, channel);
    return [
      idOf(x, id, c) + (n === 0 && srcRefs.length > 1 ? ' (대표)' : ''),
      x?.name || '미등록',
      c ? receiveLocation(f, c.endpoint, c.messaging?.destination) : '미확인',
      (!c?.tls && sampleInbound[channelLabel(all, id, channel)]) || wire(c, f),
      (n === 0 ? a.sourceAllow : a.extraSources?.[n - 1]?.allow) || '제한 없음'
    ];
  });
  const match =
    !a.matchKind || a.matchKind === 'NONE'
      ? '기본 경로 (조건 없음)'
      : `${a.matchKind === 'KEY' ? 'Key' : a.matchKind === 'HEADER' ? 'Header' : 'Property'} ${a.matchName || ''} = ${a.matchValue || ''} · 우선순위 ${a.priority}`;
  // 수신 쪽 식별 값: 프로토콜마다 거래를 찾는 근거가 다르다.
  const receiveFacts: DetailField[] =
    sp === 'TCP' && s?.tcp
      ? [
          ['전문 코드', a.sourcePath],
          ['전문 코드 위치', `${s.tcp.codeOffset}~${Number(s.tcp.codeOffset) + Number(s.tcp.codeLength) - 1}바이트 · ${framingSummary(s.tcp)}`],
          ['오류 응답 전문', s.tcp.errorTemplate || '없음 (실패 시 연결 종료)'],
          ...(isMessaging(tp) ? [['접수 확인 전문', s.tcp.ackHex || '없음'] as DetailField] : [])
        ]
      : isMessaging(sp)
        ? [[sp === 'KAFKA' ? '토픽' : '큐', a.sourcePath], ['수신 조건', match]]
        : [['HTTP Method', a.method || '미확인'], ['수신 URI', a.sourcePath || '미확인']];
  const tcpT = tp === 'TCP' ? t?.tcp : undefined;
  // 송신 쪽 값: 송신 프로토콜마다 목적지를 나타내는 값이 다르다.
  const sendFacts = (): DetailField[] => {
    if (tp === 'HTTP') return [['대상 URI', a.targetPath || '기본 경로'], ['대상 서버', t ? channelServers(t.endpoint).join(', ') : '미확인']];
    if (tcpT && t)
      return [
        ['대상 서버', tcpEndpoints(t.endpoint).join(', ')],
        ['연결 · 응답 매핑', `${codeName('TCP_CONNECTION', tcpT.connection)} · ${codeName('TCP_MATCH', tcpT.responseMatch)}`]
      ];
    if (tp === 'KAFKA') return [['토픽', t?.messaging?.destination || '미지정']];
    if (tp === 'RABBITMQ') return [['Exchange', t?.messaging?.destination || '기본 Exchange'], ['Routing key', t?.messaging?.routingKey || '없음']];
    return [];
  };
  const sec = effectiveSecurity(s?.tls, a.security);
  const authFacts: DetailField[] =
    sp === 'HTTP'
      ? [
          ...(refs ? [['Scope', refs.scope] as DetailField] : []),
          ['mTLS 필수', sec.mtls ? '필수' : '통신 설정 기본'],
          ['OAuth 필수', sec.oauth ? '필수' : '통신 설정 기본']
        ]
      : [
          ['업무 인가 참조', a.principalRef || '미지정'],
          ...(sp === 'TCP' && s?.tcp ? [['허용 IP/CIDR', lines(s.tcp.allowCidrs).join(', ')] as DetailField, ...tcpSecurity(s.tcp, true)] : [])
        ];
  return {
    title: `${a.name} · ${a.id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['거래 코드', a.id],
          ['거래 이름', a.name],
          ['연계 방식', `${wire(s, sp)} → ${wire(t, tp)}`],
          ['응답 제한 시간', fixtures.apis?.find(r => r[0] === a.id)?.[5] || t?.timeout || (tcpT ? `${tcpT.responseTimeout}ms` : '공통 정책')],
          ...(refs?.format ? [['요청 / 응답 형식', refs.format] as DetailField] : [])
        ]
      },
      {
        title: '수신 (SRC)',
        caption: routeKeyLabel(sp, a.method, a.sourcePath),
        fields: receiveFacts,
        table: {columns: ['SRC 통신 설정', 'Adapter 이름', '수신 위치', '수신 보안', '허용 조건'], rows: srcRows}
      },
      {
        title: '송신 (TGT)',
        fields: [['TGT Adapter', `${a.targetId} · ${tgtItem?.name || '미등록'}`], ['TGT 통신 설정', idOf(tgtItem, a.targetId, t)], ...sendFacts()]
      },
      {
        title: '처리',
        fields: [
          ...(sp === 'HTTP' && tp === 'HTTP' ? [['전송 유형', {GENERAL: '일반', UPLOAD: '업로드', DOWNLOAD: '다운로드'}[a.transferType || 'GENERAL']] as DetailField] : []),
          ['처리 방식', a.processingMode === 'ASYNC' ? '비동기' : '동기'],
          ...(a.processingMode === 'ASYNC' ? [['비동기 정책', a.asyncPolicyRef || '미지정'] as DetailField] : [])
        ]
      },
      {
        title: '인증 · 호출 허용',
        fields: authFacts,
        ...(refs?.clients.length ? {table: {columns: ['Client ID', 'Client 이름', '연계 시스템', '채널'], rows: refs.clients}} : {})
      },
      ...(sp === 'HTTP'
        ? [
            {
              title: '가상 응답',
              fields: [['가상 응답 사용', env === '운영' ? '사용 불가 (운영 서버)' : a.virtualResponse?.enabled ? '사용 · ' + a.virtualResponse.clients.join(', ') : '미사용'] as DetailField]
            }
          ]
        : []),
      ...(refs
        ? [
            {
              title: '적용 정책',
              fields: [['값 추출 항목', refs.extraction] as DetailField],
              ...(refs.policies.length ? {table: {columns: ['정책 ID', '정책 이름', '메뉴'], rows: refs.policies}} : {})
            }
          ]
        : [])
    ]
  };
}

/** 제목이 'ID · 이름'인 섹션(통신 설정)은 ID로 짝을 찾는다. 이름만 바꾼 설정이 통째로 새 설정처럼 보이지 않게 한다. */
const sectionKey = (title: string) => (/^[A-Z]{3}-/.test(title) ? title.split(' · ')[0] : title);
/**
 * 진행 중인 변경이 실제로 바꾸는 값 [항목, 현재, 변경 후]. 두 상세의 항목과 표 줄을 같은 이름끼리 맞춰 달라진 값만 보인다.
 * 표는 첫 열(순서·ID)로 짝을 맞추고, 열마다 달라진 칸만 적는다. 새로 생기거나 없어진 줄은 '없음'으로 보인다.
 */
export function viewDiff(before: readonly DetailSection[], after: readonly DetailSection[]): string[][] {
  const flat = (list: readonly DetailSection[]) => {
    const m = new Map<string, string>();
    for (const s of list) {
      const at = sectionKey(s.title);
      if (at !== s.title) m.set(`${at} · 설정명`, s.title.slice(at.length + 3));
      for (const [k, v] of s.fields || []) m.set(`${at} · ${k}`, valueText(v));
      for (const r of s.table?.rows || [])
        s.table!.columns.slice(1).forEach((c, j) => m.set(`${at} ${valueText(r[0] as DetailValue)} · ${c}`, valueText((r[j + 1] ?? '') as DetailValue)));
    }
    return m;
  };
  const a = flat(before),
    b = flat(after);
  // 관측 값(대상 서버 '… 정상', 운영 상태)은 설정 변경이 아니므로 비교에서 뺀다. 사용 여부(사용↔미사용)는 설정이라 남긴다.
  const plain = (v?: string) => (v ?? '없음').replace(/(\S+:\d+) (정상|장애|미관측)/g, '$1');
  return [...new Set([...a.keys(), ...b.keys()])]
    .filter(k => plain(a.get(k)) !== plain(b.get(k)) && !/ · 운영 상태$/.test(k))
    .map(k => [k.replace(/^기본 정보 · /, ''), plain(a.get(k)) || '—', plain(b.get(k)) || '—']);
}

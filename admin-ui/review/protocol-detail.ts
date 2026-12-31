/**
 * 타입 있는 거래·Adapter 설정의 상세 보기(검토 대역 · 04 U66).
 *
 * 4개 프로토콜(HTTP/HTTPS·TCP·Kafka·RabbitMQ)을 같은 틀(기본 정보 → 수신 → 송신 → 인증·보호 → 연관 조회)로 보이되,
 * 각 칸에는 그 프로토콜에 의미 있는 값만 넣는다. 다른 프로토콜의 빈 칸('해당 없음' 나열)을 만들지 않는다.
 * SRC Endpoint 표기는 공통 규칙(`routeKeyLabel`)을 따르므로 목록·거래 로그·상세가 같은 값을 보인다.
 */
import type {DetailLink, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import {routeKeyLabel} from '../src/shared/ui/protocol-label';
import type {CodeGroupId} from '../src/shared/codes/code-book';
import {uiCodeRows} from './code-groups-seed';
import {receiveLocation, wireProtocol} from './configuration-projection';
import {adapterFamily, apiSourceRefs, channelIdFor, channelLabel, channelOf, channelServers, channelUsers, isInbound, key, orderChannels, parseTradeRow, type AdapterChannel, type AdapterConfig, type Item} from './design-model';
import {isMessaging, type AdapterProtocol, type ApiRouteDraft, type Protocol} from './messaging-model';
import {adapterSample, sampleChannelState} from './adapter-catalog';
import {adapterHealth, functionLabel, parseChannelRef} from '../src/shared/config/adapter-channels';
import {isJobProtocol, jobAdapterFacts} from './batch-adapter-model';
import {framingSummary, tcpEndpoints, type TcpFields} from './tcp-model';
import {effectiveSecurity} from './tls-policy';
import {defaultHttp, httpFacts} from './http-model';
import {jobEndpoints} from './batch-trade-rows';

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

/** 통신 설정 하나의 프로토콜별 핵심 값. 수신 계열과 송신 계열에 따라 의미 있는 값만 고른다(04 U79). */
export function channelFacts(p: AdapterProtocol | undefined, a: AdapterChannel): {title: string; fields: Fact[]}[] {
  const src = isInbound(a);
  if (isJobProtocol(p))
    return [
      {title: p === 'JDBC' ? 'DB 연결' : '파일 연결', fields: jobAdapterFacts(p, a.endpoint, a)},
      {title: '사용 범위', fields: [['쓰는 곳', '처리 단계 거래 전용(요청·메시지 거래의 SRC/TGT로는 고를 수 없음)'], ['자원 격리', p === 'JDBC' ? '통신 설정 전용 연결 풀' : '통신 설정 전용 전송 풀·임시 저장 상한']]}
    ];
  if (p === 'TCP' && a.tcp) {
    const t = a.tcp;
    const sideFacts: Fact[] = src
      ? [
          ['전문 코드 위치', t.codeLength ? `${t.codeOffset}~${Number(t.codeOffset) + Number(t.codeLength) - 1}바이트 (${t.codeLength}바이트)` : '미지정'],
          ['허용 IP/CIDR', lines(t.allowCidrs).join(', ') || '없음 (모든 연결 거절)'],
          ['동시 연결 상한', t.maxConnections],
          ['접수 확인 전문', t.ackHex ? `${t.ackHex} (16진수)` : '없음 · TCP→메시징 거래 등록 불가'],
          ['오류 응답 전문', t.errorTemplate || '미정의 · 실패 시 연결 종료']
        ]
      : [
          ['대상 서버', tcpEndpoints(a.endpoint).join(', ') || '미지정'],
          ['연결 방식', codeName('TCP_CONNECTION', t.connection) + (t.connection === 'POOLED' ? ` · 서버별 ${t.maxConnections}개` : '')],
          ['응답 매핑', codeName('TCP_MATCH', t.responseMatch) + (t.responseMatch === 'TRANSACTION_ID' ? ` · ${t.transactionIdRef} · 연결당 ${t.inflightPerConnection}건` : '')],
          ['서버 분배', t.balance === 'FAILOVER' ? '장애 시 다음 서버' : '순환 분배'],
          ['응답 대기 제한', `${t.responseTimeout}ms · 초과 시 결과 불명(자동 재송신 없음)`],
          ['재연결 간격', `${t.reconnectMinMs}~${t.reconnectMaxMs}ms (지수 증가)`],
          ['상태 확인', codeName('TCP_HEALTH', t.health)]
        ];
    return [
      {title: src ? 'TCP 수신 · 거래 식별' : 'TCP 송신 · 응답 매핑', fields: sideFacts},
      {title: '전문 처리', fields: tcpFrameFacts(t)},
      {title: '연결 유지 · 보안', fields: [['연결 제한 시간', `${t.connectTimeout}ms`], ['유휴 연결 종료', `${t.idleSeconds}초`], ['Keepalive', t.keepalive ? '사용' : '미사용'], ...tcpSecurity(t, src)]}
    ];
  }
  if (isMessaging(p) && a.messaging) {
    const m = a.messaging,
      kafka = p === 'KAFKA';
    const fields: Fact[] = kafka
      ? src
        ? [['토픽', m.destination || '미지정'], ['Consumer Group', m.group || '미지정'], ['초기 위치', m.offset], ['동시 처리', `${m.workers}개 · 묶음 ${m.batch}건`]]
        : [['토픽', m.destination || '미지정'], ['메시지 Key', m.keyMode === 'APPROVED_POLICY' ? '승인 정책 값' : '지정 안 함']]
      : src
        ? [['큐', m.destination || '미지정'], ['Virtual host', m.vhost], ['Prefetch', m.prefetch], ['동시 처리', `${m.workers}개`]]
        : [['Exchange', m.destination || '기본 Exchange'], ['Routing key', m.routingKey || '없음'], ['Virtual host', m.vhost]];
    return [
      {title: kafka ? 'Kafka 연결' : 'RabbitMQ 연결', fields: [['Broker 주소', a.endpoint], ...fields]},
      {
        title: '전달 보장 · 보안',
        fields: [
          ['처리 실패 시', m.deadLetter ? `DLQ/DLT ${m.deadLetter}` : '실패 정책 기본값'],
          ['처리 순서', m.ordering === 'SERIAL' ? '순서 보장 (직렬)' : '기본 (병렬)'],
          ['TLS', m.tls ? '사용' : '미사용'],
          ['인증 자산', m.credentialRef || '미선택']
        ]
      }
    ];
  }
  // HTTP 계열: 연결 보안 + 요청 한도·허용 조건(Server) / 제한 시간·연결 풀·분배·상태 확인·송신 인증(Client). Method·경로는 거래가 가진다.
  const tls = a.tls;
  return [
    {title: src ? 'HTTP 수신 · 요청 한도와 접근 통제' : 'HTTP 송신 · 연결과 상태 확인', fields: httpFacts(src, {...defaultHttp(), ...a.http}, a.timeout)},
    {
      title: 'HTTP 연결 보안',
      fields: [
        ['연결 방식', wireProtocol('HTTP', a.endpoint, tls)],
        ...(tls
          ? ([
              ...(src ? [['인증서 요청', tls.listener] as Fact, ['서버 인증서', tls.serverKey || '지정 안 함'] as Fact] : []),
              ['신뢰 CA', tls.trustCa || '지정 안 함'],
              ...(!src ? [['송신 Client 인증서', tls.clientKey || '지정 안 함'] as Fact] : []),
              ['OAuth', tls.oauth ? '필수' : '기존 인증 정책']
            ] as Fact[])
          : [])
      ]
    }
  ];
}

/** 이 Adapter를 쓰는 거래 행 [거래 코드, 거래 이름, 역할, 통신 설정, SRC Endpoint]. 같은 거래가 SRC·TGT 모두이면 두 행. */
function adapterApis(i: Item, items: Readonly<Record<string, Item>>): string[][] {
  const rows: string[][] = [];
  for (const x of Object.values(items)) {
    if (x.retired || (x.route !== 'apis' && x.route !== 'jobs')) continue;
    // 표본(적용된 기존) 거래·처리 단계 거래는 목록 행의 SRC·TGT 참조로 찾는다(사용 거래 수와 같은 기준, channelUsers).
    if (!x.api) {
      const row = x.displaySource && parseTradeRow(x.route, x.displaySource);
      if (!row) continue;
      const ep = x.route === 'apis' ? x.displaySource![2] || '—' : jobEndpoints(x.id)[0];
      for (const ref of row.sources) if (parseChannelRef(ref).adapter === i.id) rows.push([x.id, x.name, 'SRC', ref, ep]);
      if (parseChannelRef(row.target).adapter === i.id) rows.push([x.id, x.name, 'TGT', row.target, ep]);
      continue;
    }
    const a = x.api,
      route = routeKeyLabel(adapterFamily(items[key('adapters', a.sourceId)]), a.method, a.sourcePath);
    for (const s of apiSourceRefs(a)) if (s.id === i.id) rows.push([a.id, a.name, 'SRC', channelLabel(items as Record<string, Item>, s.id, s.channel), route]);
    if (a.targetId === i.id) rows.push([a.id, a.name, 'TGT', channelLabel(items as Record<string, Item>, a.targetId, a.targetChannel), route]);
  }
  return rows;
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

/** 공통 보호·운영 값(모든 프로토콜 공통). */
function protectionFacts(a: AdapterConfig): Fact[] {
  return [
    ['연결 상한', a.inherit ? '환경 상속' : a.limit],
    ['호출량 정책', a.policy],
    [
      '자동 장애 통제',
      a.autoProtection === 'MONITOR' ? '관측 및 경고만' : a.autoProtection === 'AUTO' ? '자동 제한·차단 및 복구' : '공통 설정 상속'
    ],
    ['로그 레벨', a.level]
  ];
}

/**
 * 통합 Adapter 상세(04 U79·U81): 공통 정보 → 운영 상태(전체·설정별·대상 서버별, 설정별 사용 거래 수) → 설정별 세부 값 → 보호·운영.
 * 사용 거래 목록은 복제하지 않고 설정별 사용 건수 링크로 거래 등록 관리를 조건과 함께 연다.
 * 일부 설정·일부 서버만 장애면 '일부 장애'로 전체 장애와 구분해 보인다.
 */
export function adapterView(i: Item, saved: AdapterConfig, items: Readonly<Record<string, Item>>): DetailView {
  // 수신 계열 설정을 위, 송신 계열 설정을 아래에 모아 보인다(편집 화면과 같은 순서).
  const a = {...saved, channels: orderChannels(saved.channels)};
  const p = a.protocol,
    apis = adapterApis(i, items),
    all = items as Record<string, Item>;
  const states = a.channels.map(c => channelState(a.id, c));
  const overall = adapterHealth(states);
  const legacy = (adapterSample(a.id)?.channels || []).filter(c => c.legacy).map(c => `${c.legacy} → ${c.name}`);
  const servers = a.channels.filter(c => !isInbound(c)).flatMap(c => serverStates(a.id, c).map(([ep, st]) => [c.name, ep, st]));
  const sections: DetailSection[] = [
    {
      title: '기본 정보',
      fields: [
        ['Adapter ID', a.id],
        ['Adapter 이름', a.name],
        ['프로토콜', codeName('ADAPTER_PROTOCOL', p || '')],
        ['설명', a.description || '없음'],
        ...(legacy.length ? [['이전 형식 ID', legacy.join(' · ')] as Fact] : [])
      ]
    },
    {
      title: '운영 상태',
      caption: `통신 설정 ${a.channels.length}개 · ${overall}`,
      accent: 'result',
      table: {
        columns: ['통신 설정 ID', '설정명', '기능', '연결 위치', '상태', '사용 거래'],
        rows: a.channels.map((c, n) => [channelIdFor(a.id, saved.channels, c), c.name, `${functionLabel(c.fn)} (${isInbound(c) ? '수신' : '송신'})`, c.endpoint, states[n], String(channelUsers(all, a.id, c.key).length)])
      },
      note: a.channels.length
        ? overall === '일부 장애'
          ? '일부 통신 설정 또는 대상 서버만 장애입니다. 나머지 설정·서버로 거래는 계속 처리됩니다.'
          : undefined
        : '통신 설정이 없습니다. 사용하려면 통신 설정을 1개 이상 추가하세요.',
      noteTone: overall === '일부 장애' || !a.channels.length ? 'warning' : 'muted'
    },
    ...(servers.length ? [{title: '대상 서버 상태', caption: `${servers.length}대`, table: {columns: ['설정명', '대상 서버', '상태'], rows: servers}} as DetailSection] : []),
    // 통신 설정마다 한 구역: 제목은 통신 설정 ID · 설정명, 부제는 기능·연결 위치. 프로토콜별 세부 묶음은 한 구역 안에 이어 보인다.
    ...a.channels.map(c => {
      const groups = channelFacts(p, c);
      return {
        title: `${channelIdFor(a.id, saved.channels, c)} · ${c.name}`,
        // 부제: 기능(방향) · 이 구역에 담긴 세부 묶음 이름(연결 위치는 위 운영 상태 표에 있다).
        caption: [`${functionLabel(c.fn)} (${isInbound(c) ? '수신' : '송신'})`, ...groups.map(g => g.title)].join(' · '),
        accent: isInbound(c) ? ('in' as const) : ('out' as const),
        fields: groups.flatMap(g => g.fields)
      };
    }),
    {title: '보호 · 운영', fields: protectionFacts(a)}
  ];
  const links: DetailLink[] = [
    // 거래 로그 검색 항목은 목록 열과 같다(SRC·TGT 통신 설정, 앞부분 일치). Adapter ID만 넘기면 그 Adapter의 모든 설정이 걸린다.
    ...(a.channels.some(isInbound) ? [{label: `${a.id} 수신 거래 로그`, route: 'transaction-logs', conditions: [{label: 'SRC 통신 설정', value: a.id}]}] : []),
    ...(a.channels.some(c => !isInbound(c)) ? [{label: `${a.id} 송신 거래 로그`, route: 'transaction-logs', conditions: [{label: 'TGT 통신 설정', value: a.id}]}] : []),
    // 사용 거래(04 U81): Adapter 상세에 거래 목록을 복제하지 않는다. 설정별 사용 건수를 누르면 거래 등록 관리가 그 조건으로 열린다.
    ...a.channels.flatMap(c => {
      const n = channelUsers(all, a.id, c.key).length,
        id = channelIdFor(a.id, saved.channels, c);
      return n ? [{label: `${id} 사용 거래 ${n}건`, route: 'apis', conditions: [{label: isInbound(c) ? 'SRC' : 'TGT', value: id}]}] : [];
    }),
    ...(apis.length ? [] : [{label: '거래 등록 관리', route: 'apis'}]),
    {label: '키·인증서 관리', route: 'keys-certificates'},
    {label: '인스턴스 관리', route: 'instances'}
  ];
  return {
    title: `${a.name} · ${a.id}`,
    subtitle: `${codeName('ADAPTER_PROTOCOL', p || '')} · 통신 설정 ${a.channels.length}개`,
    badges: [
      {label: i.enabled ? '사용' : '미사용'},
      {label: overall, tone: overall === '정상' ? 'good' : overall === '설정 없음' ? 'neutral' : overall === '장애' ? 'danger' : 'warning'},
      {label: `거래 ${new Set(apis.map(r => r[0])).size}개`, tone: 'neutral'}
    ],
    sections,
    links
  };
}

/** 타입 있는 거래 상세. 수신 프로토콜이 SRC Endpoint·인가 표시를, 송신 프로토콜이 송신 칸을 정한다. */
export function apiView(i: Item, a: ApiRouteDraft, items: Readonly<Record<string, Item>>, env: string): DetailView {
  const srcItem = items[key('adapters', a.sourceId)],
    tgtItem = items[key('adapters', a.targetId)],
    all = items as Record<string, Item>;
  const sp = adapterFamily(srcItem) as Protocol | undefined,
    tp = adapterFamily(tgtItem) as Protocol | undefined;
  // 거래가 고른 통신 설정(첫 설정을 추정하지 않는다).
  const s = channelOf(srcItem?.adapter, a.sourceChannel),
    t = channelOf(tgtItem?.adapter, a.targetChannel);
  const wire = (x?: AdapterChannel, f?: AdapterProtocol) => (x ? wireProtocol(f, x.endpoint, x.tls) : '미확인');
  const route = routeKeyLabel(sp, a.method, a.sourcePath);
  const refs = apiSourceRefs(a);
  const srcRows = refs.map(({id, channel}, n) => {
    const x = items[key('adapters', id)],
      f = adapterFamily(x),
      c = channelOf(x?.adapter, channel);
    return [
      channelLabel(all, id, channel) + (n === 0 && refs.length > 1 ? ' (대표)' : ''),
      x?.name || '미등록',
      c ? receiveLocation(f, c.endpoint, c.messaging?.destination) : '미확인',
      wire(c, f),
      (n === 0 ? a.sourceAllow : a.extraSources?.[n - 1]?.allow) || '제한 없음'
    ];
  });
  const match =
    !a.matchKind || a.matchKind === 'NONE'
      ? '기본 경로 (조건 없음)'
      : `${a.matchKind === 'KEY' ? 'Key' : a.matchKind === 'HEADER' ? 'Header' : 'Property'} ${a.matchName || ''} = ${a.matchValue || ''} · 우선순위 ${a.priority}`;
  // 수신 쪽 식별 값: 프로토콜마다 거래를 찾는 근거가 다르다.
  const receiveFacts: Fact[] =
    sp === 'TCP' && s?.tcp
      ? [
          ['전문 코드', a.sourcePath],
          ['전문 코드 위치', `${s.tcp.codeOffset}~${Number(s.tcp.codeOffset) + Number(s.tcp.codeLength) - 1}바이트 · ${framingSummary(s.tcp)}`],
          ['오류 응답 전문', s.tcp.errorTemplate || '미정의 · 실패 시 연결 종료'],
          ...(isMessaging(tp) ? [['접수 확인 전문', s.tcp.ackHex || '없음'] as Fact] : [])
        ]
      : isMessaging(sp)
        ? [[sp === 'KAFKA' ? '토픽' : '큐', a.sourcePath], ['수신 조건', match]]
        : [['Method', a.method || '미확인'], ['수신 URI', a.sourcePath || '미확인']];
  const tcpT = tp === 'TCP' ? t?.tcp : undefined;
  // 송신 쪽 값: 송신 프로토콜마다 목적지를 나타내는 값이 다르다.
  const sendExtra = (): Fact[] => {
    if (tp === 'HTTP') return [['대상 URI', a.targetPath || '기본 경로'], ['대상 서버', t ? channelServers(t.endpoint).join(', ') : '미확인']];
    if (tcpT && t)
      return [
        ['대상 서버', tcpEndpoints(t.endpoint).join(', ')],
        ['연결 · 응답 매핑', `${codeName('TCP_CONNECTION', tcpT.connection)} · ${codeName('TCP_MATCH', tcpT.responseMatch)}`],
        ['응답 대기 제한', `${tcpT.responseTimeout}ms`]
      ];
    if (tp === 'KAFKA') return [['토픽', t?.messaging?.destination || '미지정']];
    if (tp === 'RABBITMQ') return [['Exchange', t?.messaging?.destination || '기본 Exchange'], ['Routing key', t?.messaging?.routingKey || '없음']];
    return [];
  };
  const sendFacts: Fact[] = [['TGT Adapter', `${a.targetId} · ${tgtItem?.name || '미등록'}`], ['TGT 통신 설정', t ? `${channelIdFor(a.targetId, tgtItem?.adapter?.channels || [t], t)} · ${t.name} (${functionLabel(t.fn)})` : '미확인'], ...sendExtra()];
  const sec = effectiveSecurity(s?.tls, a.security);
  const authFacts: Fact[] =
    sp === 'HTTP'
      ? [
          ['추가 인증', (sec.mtls ? 'mTLS 필수' : '기존 전송 정책') + (sec.oauth ? ' + OAuth 필수' : '')],
          ['가상 응답', env === '운영' ? '사용 불가 · 운영 서버는 강제 차단' : a.virtualResponse?.enabled ? '사용 · ' + a.virtualResponse.clients.join(', ') : '미사용']
        ]
      : [
          ['업무 인가 참조', a.principalRef || '미지정'],
          ...(sp === 'TCP' && s?.tcp ? [['허용 IP/CIDR', lines(s.tcp.allowCidrs).join(', ')] as Fact, ...tcpSecurity(s.tcp, true)] : [])
        ];
  return {
    title: `${a.name} · ${a.id}`,
    subtitle: `${route} → ${channelLabel(all, a.targetId, a.targetChannel)}`,
    badges: [{label: i.enabled ? '사용' : '미사용'}, {label: `${wire(s, sp)} → ${wire(t, tp)}`, tone: 'neutral'}],
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['거래 코드', a.id],
          ['거래 이름', a.name],
          ['연계 방식', `${wire(s, sp)} → ${wire(t, tp)}`],
          ['SRC Endpoint', route],
          ['처리 방식', (a.processingMode === 'ASYNC' ? '비동기' : '동기') + (a.asyncPolicyRef ? ` · ${a.asyncPolicyRef}` : '')],
          ...(sp === 'HTTP' && tp === 'HTTP' ? [['전송 유형', {GENERAL: '일반', UPLOAD: '업로드', DOWNLOAD: '다운로드'}[a.transferType || 'GENERAL']] as Fact] : []),
          ['설명', a.description || '없음']
        ]
      },
      {
        title: '수신 · SRC Adapter',
        caption: `${srcRows.length}개`,
        accent: 'in',
        fields: receiveFacts,
        table: {columns: ['SRC 통신 설정', 'Adapter 이름', '수신 위치', '프로토콜', '허용 조건'], rows: srcRows}
      },
      {title: '송신 · TGT Adapter', accent: 'out', fields: sendFacts},
      {title: '인증 · 인가', fields: authFacts}
    ],
    links: [
      {label: '이 거래의 로그', route: 'transaction-logs', conditions: [{label: '거래 이름', value: a.name}]},
      {label: `${a.sourceId} 상세`, route: 'adapters', openId: a.sourceId},
      ...(a.targetId !== a.sourceId ? [{label: `${a.targetId} 상세`, route: 'adapters', openId: a.targetId}] : [])
    ]
  };
}

/**
 * 변경 후보 비교 표 [항목, 현재, 변경 후보]. 두 상세의 필드를 같은 이름끼리 맞춰 달라진 값만 보인다.
 * 활성 값이 없으면(신규) 모든 값을 '적용 전'과 비교한다.
 */
export function candidateDiff(active: DetailView | null, next: DetailView): string[][] {
  const flat = (v: DetailView | null) =>
    new Map((v?.sections || []).flatMap(s => (s.fields || []).map(([k, val]) => [`${s.title} · ${k}`, val] as const)));
  const before = flat(active),
    after = flat(next);
  return [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => [k, before.get(k) ?? '적용 전', v]);
}

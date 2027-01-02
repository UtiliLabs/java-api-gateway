import {codeName} from '../src/shared/codes/built-in-codes';
import {managedAudit} from './audit-fixture';
import {ConfigurationListRow, ConfigurationRoute} from '../src/features/configuration-management/model/configuration-list';
import {
  Item, NodeSample, key, syncState, adapterFamily, apiSourceRefs, channelLabel, channelIdFor, channelOf, orderChannels,
  parseTradeRow, type AdapterChannel
} from './design-model';
import {protocolName, type AdapterProtocol} from './messaging-model';
import {familyChannels, parseChannelRef} from '../src/shared/config/adapter-channels';
import {channelSummary} from './adapter-catalog';
import {adapterHealth} from '../src/shared/config/adapter-channels';
import {channelState} from './protocol-detail';
import {isJobProtocol, jobProtocolName} from './batch-adapter-model';
import type {TlsPolicy} from './tls-policy';
import {routeKeyLabel, targetEndpointLabel, type ProtocolCode} from '../src/shared/ui/protocol-label';
import {apiReferenceTables} from './api-references';
/** 검토 목록의 표시와 검색 조건에 서버의 진행 단계 코드 이름을 함께 쓴다. */
export function candidateStage(candidate: Item['candidate']): string {
  const code = !candidate ? 'NONE' : candidate.stage === '승인 대기' ? 'REQUESTED'
    : candidate.stage !== '저장' ? 'APPROVED' : candidate.withdrawn ? 'WITHDRAWN'
    : candidate.rejectedBy ? 'REJECTED' : 'SAVED';
  return codeName('CANDIDATE_STAGE', code);
}

export function knownReferenceFields(i: Item): readonly string[] {
  if (i.route !== 'apis' || !i.displaySource) return [];
  const ref = apiReferenceTables[0].slice(1).find(r => r[0] === i.id),
    pol = apiReferenceTables[1].slice(1).find(r => r[0] === i.id);
  return [...(ref?.slice(1) || []), ...(pol?.slice(1) || [])];
}
/**
 * TGT 목록의 등록 서버 요약. 복수 주소를 나열하지 않고 대표 주소와 나머지 수만 보여 준다(스티어링 §6).
 * 서버별 Health는 목록 원천에 없으므로 정상/장애 건수를 임의 산출하지 않는다.
 */
export function serverSummary(servers: readonly string[]): string {
  const list = servers.map(v => v.trim()).filter(Boolean);
  if (!list.length) return '미확인';
  return list.length === 1 ? list[0] : `${list[0]} 외 ${list.length - 1}개`;
}
/**
 * 목록용 실제 프로토콜 표기. 저장 모델의 HTTP 계열(HTTP/HTTPS)을 실제 연결 방식으로 구분한다.
 * TLS 설정이 있으면 그 값을, 없으면(기존 표본) 주소의 scheme·포트로 판정한다.
 */
export function wireProtocol(family: AdapterProtocol | undefined, endpoint = '', tls?: TlsPolicy): string {
  if (isJobProtocol(family)) return jobProtocolName(family);
  if (family === 'KAFKA' || family === 'RABBITMQ') return protocolName(family);
  if (family === 'TCP') return 'TCP';
  if (family !== 'HTTP') return '미확인';
  if (tls?.mode === 'MTLS') return 'HTTPS (mTLS)';
  if (tls?.mode === 'HTTPS') return 'HTTPS';
  if (tls?.mode === 'HTTP') return 'HTTP';
  return /https|:(443|8443|9443|10443|1[0-9]443)\b/i.test(endpoint) ? 'HTTPS' : 'HTTP';
}
/** SRC 수신 위치: HTTP 계열은 포트, Kafka는 토픽, RabbitMQ는 큐. Bind IP는 상세 정보다. */
export function receiveLocation(family: AdapterProtocol | undefined, endpoint: string, destination?: string): string {
  if (family === 'JDBC') return endpoint.replace(/^jdbc:[a-z:]+(\/\/|@)/, '').split(/[;?]/)[0] || '미확인';
  if (family === 'SFTP' || family === 'LOCAL_FILE') return endpoint || '미확인';
  if (family === 'KAFKA') return destination ? `토픽 ${destination}` : '토픽 미지정';
  if (family === 'RABBITMQ') return destination ? `큐 ${destination}` : '큐 미지정';
  const port = /:(\d{2,5})\b/.exec(endpoint)?.[1];
  return port ? `포트 ${port}` : endpoint || '미확인';
}
/** 원본 표본은 그대로 보존, 신규/수정 후보의 표시값은 단일 Item에서 산출한다. */
export function projectConfiguration(
  i: Item,
  route: ConfigurationRoute,
  nodes: NodeSample[],
  observed: boolean,
  items: Record<string, Item>
): ConfigurationListRow {
  const isApi = route === 'apis',
    n = isApi ? 5 : 3;
  // 거래의 연계 방식은 거래가 고른 통신 설정의 실제 연결 방식이다(HTTP Adapter 안에서도 설정마다 HTTP/HTTPS가 다를 수 있다).
  const wireOf = (x: Item | undefined, c: AdapterChannel | undefined) => (c ? wireProtocol(adapterFamily(x), c.endpoint, c.tls) : '미확인');
  const protocolFor = (a: NonNullable<Item['api']>) => {
    const src = items[key('adapters', a.sourceId)],
      tgt = items[key('adapters', a.targetId)];
    return src && tgt ? wireOf(src, channelOf(src.adapter, a.sourceChannel)) + ' → ' + wireOf(tgt, channelOf(tgt.adapter, a.targetChannel)) : '미확인';
  };
  // TGT Endpoint: 거래가 고른 TGT 통신 설정의 프로토콜별 목적지(HTTP 상대 경로 · TCP 대상 서버 · 토픽 · Exchange, 04 U80).
  const tgtEndpoint = (x: Item | undefined, c: AdapterChannel | undefined, path: string) => {
    const p = adapterFamily(x) as ProtocolCode | undefined;
    if (p === 'HTTP') return targetEndpointLabel(p, path);
    if (!c) return '—';
    return p === 'TCP'
        ? targetEndpointLabel(p, c.endpoint)
        : targetEndpointLabel(p, c.messaging?.destination || '', c.messaging?.routingKey || '');
  };
  // 응답 제한 시간: TGT 통신 설정의 값(HTTP 전체 제한 시간 · TCP 응답 대기), 없으면 공통 정책.
  const tgtTimeout = (c: AdapterChannel | undefined) => (c?.timeout ? c.timeout : c?.tcp?.responseTimeout ? `${c.tcp.responseTimeout}ms` : '공통 정책');
  // 거래 목록 열 [SRC, SRC Endpoint, TGT, TGT Endpoint, 응답 제한 시간](04 U80: 흐름 순서, IT 표준 용어).
  const apiFields = (a: NonNullable<Item['api']>) => {
    const tx = items[key('adapters', a.targetId)],
      tc = channelOf(tx?.adapter, a.targetChannel);
    return [
      apiSourceRefs(a).map(x => channelLabel(items, x.id, x.channel)).join(' / '),
      // SRC Endpoint는 공통 표시 규칙: HTTP `POST /v1/orders` · TCP `전문 0101` · Kafka `토픽 x` · RabbitMQ `큐 x`.
      routeKeyLabel(adapterFamily(items[key('adapters', a.sourceId)]), a.method, a.sourcePath),
      channelLabel(items, a.targetId, a.targetChannel),
      tgtEndpoint(tx, tc, a.targetPath),
      tgtTimeout(tc)
    ];
  };
  // 표본 거래 행 [ID, 이름, SRC Endpoint, 'TGT참조 경로', 'SRC참조 / …', 실효 제한] → 목록 열.
  const seedFields = (src: readonly string[]) => {
    const row = parseTradeRow('apis', src);
    if (!row) return Array(n).fill('—');
    const {adapter, channel} = parseChannelRef(row.target),
      tx = items[key('adapters', adapter)],
      tc = tx?.adapter?.channels.find(c => c.name === channel);
    return [src[4] || '—', src[2] || '—', row.target, tgtEndpoint(tx, tc, row.targetPath), src[5] || tgtTimeout(tc)];
  };
  // 기존 거래 표본 행 [ID, 이름, SRC Endpoint, 'TGT참조 경로', 'SRC참조 / …', 실효 제한]의 통신 설정으로 실제 프로토콜을 찾는다.
  const refWire = (ref: string) => {
    const {adapter, channel} = parseChannelRef(ref),
      x = items[key('adapters', adapter)];
    return wireOf(x, x?.adapter?.channels.find(c => c.name === channel));
  };
  const apiSeedProtocol = (src?: readonly string[]) => {
    const row = src && parseTradeRow('apis', src);
    return row && row.sources[0] ? refWire(row.sources[0]) + ' → ' + refWire(row.target) : '미확인';
  };
  // Adapter 목록 열 [통신 설정 요약, 운영 상태, 통신 설정 ID](04 U79·U80·U83). 주소는 목록에 두지 않는다(상세에서 확인).
  const adapterFields = (a: NonNullable<Item['adapter']>) => [
    channelSummary(a.channels.map(c => c.fn)),
    adapterHealth(a.channels.map(c => channelState(a.id, c))),
    // 값은 '통신 설정 ID · 설정명' 목록이다. 표 칸은 ID만(여러 개면 '외 n개') 보이고 전체는 마우스를 올리면 보인다.
    orderChannels(a.channels).map(c => channelIdFor(a.id, a.channels, c) + ' · ' + c.name).join(' / ') || '—'
  ];
  const active =
    i.rev > 0
      ? i.api
        ? apiFields(i.api)
        : i.adapter
          ? adapterFields(i.adapter)
          : // 적용된 표본 거래는 표본 행을 흐름 순서(SRC → TGT)로 보인다.
            isApi && i.displaySource
            ? seedFields(i.displaySource)
            : Array(n).fill('—')
      : Array(n).fill('적용 전');
  const candidate = i.candidate?.api
    ? apiFields(i.candidate.api)
    : i.candidate?.adapter
      ? adapterFields(i.candidate.adapter)
      : undefined;
  const fam = (i.adapter || i.candidate?.adapter)?.protocol;
  const protocol = i.api
    ? protocolFor(i.api)
    : isApi
      ? i.displaySource
        ? apiSeedProtocol(i.displaySource)
        : '미정'
      : fam
        ? familyChannels[fam].label
        : '미정';
  return {
    // 적용 이력이 있는 설정만 등록·수정 메타데이터가 있다. 미적용 신규 후보는 '—'로 표시한다.
    audit: i.rev > 0 ? managedAudit(route, i.id) : {createdBy: null, createdAt: null, updatedBy: null, updatedAt: null},
    key: key(i.route, i.id),
    id: i.id,
    name: i.rev ? i.name : i.candidate?.name || i.name,
    activeFields: active,
    candidateFields: candidate,
    protocol,
    revision: i.rev,
    enabled: i.enabled,
    candidateStatus: i.route === 'apis' ? candidateStage(i.candidate) : i.candidate?.stage || '',
    syncStatus: observed ? syncState(i, nodes) : '미확인',
    // Adapter 목록의 '통신 설정 ID' 검색은 통신 설정 ID·설정명·연결 위치(대상 서버 주소)로 찾는다.
    referenceSearch:
      route === 'adapters'
        ? ((cs = (i.candidate?.adapter || i.adapter)?.channels || []) => cs.flatMap(c => [c.name, c.endpoint, channelIdFor(i.id, cs, c)]))()
        : knownReferenceFields(i),
    // 처리 방식(04 U89): 메시지 SRC는 메시지 수신, 비동기 설정이면 비동기, 나머지는 동기 요청·응답.
    tradeKind: isApi
      ? ((a = i.api || i.candidate?.api) =>
          a && ['KAFKA', 'RABBITMQ'].includes(adapterFamily(items[key('adapters', a.sourceId)]) || '') ? '메시지 수신' : a?.processingMode === 'ASYNC' ? '비동기' : '동기 요청·응답')()
      : undefined,
    virtualStatus: isApi
      ? // 가상 응답 기본값은 OFF(C259). 설정이 없는 기존 거래도 미사용으로 표시한다.
        (i.api?.virtualResponse?.enabled ? '사용' : '미사용') +
        (i.candidate?.api?.virtualResponse?.enabled ? ' (변경 후 사용)' : '')
      : undefined
  };
}

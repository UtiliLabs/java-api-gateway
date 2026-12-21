import {managedAudit} from './audit-fixture';
import {
  ConfigurationListRow,
  ConfigurationRoute
} from '../src/features/configuration-management/model/configuration-list';
import {Item, NodeSample, key, syncState, adapterFamily} from './design-model';
import {Protocol, protocolName, apiSourceIds} from './messaging-model';
import type {TlsPolicy} from './tls-policy';
import {apiReferenceTables} from './api-references';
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
export function wireProtocol(family: Protocol | undefined, endpoint = '', tls?: TlsPolicy): string {
  if (family === 'KAFKA' || family === 'RABBITMQ') return protocolName(family);
  if (family !== 'HTTP') return '미확인';
  if (tls?.mode === 'MTLS') return 'HTTPS (mTLS)';
  if (tls?.mode === 'HTTPS') return 'HTTPS';
  if (tls?.mode === 'HTTP') return 'HTTP';
  return /https|:(443|8443|9443|10443|1[0-9]443)\b/i.test(endpoint) ? 'HTTPS' : 'HTTP';
}
/** SRC 수신 위치: HTTP 계열은 포트, Kafka는 토픽, RabbitMQ는 큐. Bind IP는 상세 정보다. */
export function receiveLocation(family: Protocol | undefined, endpoint: string, destination?: string): string {
  if (family === 'KAFKA') return destination ? `토픽 ${destination}` : '토픽 미지정';
  if (family === 'RABBITMQ') return destination ? `큐 ${destination}` : '큐 미지정';
  const port = /:(\d{2,5})\b/.exec(endpoint)?.[1];
  return port ? `포트 ${port}` : endpoint || '미확인';
}
/** TGT 원천 행 [ID, 이름, 서버1, 서버2, 타임아웃]을 목록 열 [등록 서버, 타임아웃]으로 변환한다. */
function tgtSource(route: ConfigurationRoute, source?: readonly string[]): readonly string[] | undefined {
  if (!source) return undefined;
  if (route === 'adapters') return [receiveLocation('HTTP', source[2] || '')];
  if (route !== 'adapters-tgt') return source.slice(2);
  return [serverSummary(source.slice(2, source.length - 1)), source[source.length - 1] || '미확인'];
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
    n = isApi ? 4 : route === 'adapters' ? 1 : 2;
  const wireOf = (x: Item | undefined) =>
    wireProtocol(adapterFamily(x), x?.adapter?.endpoint || x?.displaySource?.[2] || '', x?.adapter?.tls);
  const protocolFor = (a: NonNullable<Item['api']>) => {
    const src = items[key('adapters', a.sourceId)],
      tgt = items[key('adapters-tgt', a.targetId)];
    return src && tgt ? wireOf(src) + ' → ' + wireOf(tgt) : '미확인';
  };
  const apiFields = (a: NonNullable<Item['api']>) => [
    a.method ? a.method + ' ' + a.sourcePath : a.sourcePath,
    a.targetId + (a.targetPath ? ' / ' + a.targetPath : ''),
    apiSourceIds(a).join(' / '),
    '미확인'
  ];
  // 기존 API 표본 행 [ID, 이름, Method/수신 URI, TGT / 송신 URI, SRC, 실효 제한]의 SRC·TGT로 실제 프로토콜을 찾는다.
  const apiSeedProtocol = (src?: readonly string[]) => {
    const s = src && items[key('adapters', (src[4] || '').split(' / ')[0])],
      t = src && items[key('adapters-tgt', (src[3] || '').split(' ')[0])];
    return s && t ? wireOf(s) + ' → ' + wireOf(t) : '미확인';
  };
  const adapterFields = (a: NonNullable<Item['adapter']>) =>
    route === 'adapters'
      ? [receiveLocation(a.protocol, a.endpoint, a.messaging?.destination)]
      : [serverSummary([a.endpoint]), '미확인'];
  const active =
    i.rev > 0
      ? i.api
        ? apiFields(i.api)
        : i.adapter
          ? adapterFields(i.adapter)
          : tgtSource(route, i.displaySource) || Array(n).fill('미확인')
      : Array(n).fill('적용 전');
  const candidate = i.candidate?.api
    ? apiFields(i.candidate.api)
    : i.candidate?.adapter
      ? adapterFields(i.candidate.adapter)
      : undefined;
  const protocol = i.api
    ? protocolFor(i.api)
    : i.adapter || i.displaySource
      ? isApi
        ? apiSeedProtocol(i.displaySource)
        : wireOf(i)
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
    candidateStatus: i.candidate?.stage || '',
    syncStatus: observed ? syncState(i, nodes) : '미확인',
    // TGT는 목록에 요약만 보이므로 개별 서버 주소를 '등록 서버' 추가 검색값으로 제공한다.
    referenceSearch:
      route === 'adapters-tgt'
        ? i.adapter
          ? [i.adapter.endpoint]
          : i.displaySource?.slice(2, i.displaySource.length - 1) || []
        : knownReferenceFields(i),
    virtualStatus: isApi
      ? // 가상 응답 기본값은 OFF(C259). 설정이 없는 기존 API도 미사용으로 표시한다.
        (i.api?.virtualResponse?.enabled ? '사용' : '미사용') +
        (i.candidate?.api?.virtualResponse?.enabled ? ' (후보 사용)' : '')
      : undefined
  };
}

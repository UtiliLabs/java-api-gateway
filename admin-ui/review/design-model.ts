import {adapterSamples, type AdapterSample} from './adapter-catalog';
import {validateTcp, type TcpFields, tcpSampleApi} from './tcp-model';
import {defaultFile, defaultJdbc, isJobProtocol, validateFile, validateJdbc, type FileFields, type JdbcFields} from './batch-adapter-model';
import {
  TlsPolicy, validateTls, validateApiSecurity, validateConnector, businessConnectors, adminConnectorPort, connectorOf
} from './tls-policy';
import {validateHttp, type HttpFields} from './http-model';
import {
  channelIdOf, channelRef, familyChannels, functionDirection, functionLabel, parseChannelRef, type ChannelFunction
} from '../src/shared/config/adapter-channels';
import {RuntimeMode, VirtualAuthority, validateVirtual} from './virtual-response-model';
import {apiReferenceTables} from './api-references';
import {policySeed, samplePolicy} from './policy-detail';
/** 단계 A UI 설계 대역. 실제 DTO/권위/성능 구현이 아니다. */
import {
  Protocol, isProtocol, isAdapterProtocol, type AdapterProtocol, MessagingFields, ApiRouteDraft, validateRoute, routeConflict,
  topicNames, validateMessaging, apiSourceIds, defaultMessaging, isMessaging, validateCombination
} from './messaging-model';
import {fixtures} from './fixtures';
import {PolicyDraft, isPolicy, validatePolicy} from './policy-review-model';
export const releaseRoutes = [
  'adapters',
  'apis',
  'auth-policies',
  'scopes',
  'clients',
  'notifications',
  'notification-recipients',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'response-mapping',
  'traffic-control',
  'communication-policies',
  'common-codes',
  'common-messages',
  'log-settings',
  'log-settings-file',
  // 04 U69 거래 실행 관리: 처리 단계 거래·스케줄도 같은 후보 → 동기화 흐름을 쓴다(승인은 승인 대상 메뉴만, 04 U102).
  // 캘린더는 관리자 전용 기준 정보라 저장하면 바로 쓰인다(변경 후보 없음).
  'jobs',
  'schedules'
] as const;
export type Mode = '상속' | '승인 필수' | '승인 생략';
export type Env = '개발' | '검증' | '운영';
export type NodeState = '정상' | '장애' | '적용 대기' | '점검';
export interface NodeSample {
  registeredMode?: RuntimeMode;
  runtimeMode?: RuntimeMode;
  modeTrusted?: boolean;
  id: string;
  boot: number;
  state: NodeState;
  capacity: number;
}
export interface Candidate {
  target: boolean;
  stage: '저장' | '승인 대기' | '승인 완료' | '시스템 승인' | '폐기 승인 완료' | '폐기 시스템 승인';
  retire?: boolean;
  name?: string;
  changeReason?: string;
  /** 공통 정책 변경으로 함께 재승인되는 거래 후보이면 원인 설정 ID(operational-ui-contract AP: 영향 거래 일괄 재승인). */
  reapprovalOf?: string;
  /** 승인 신청한 로그인 ID(본인 승인 금지 판정, 04 U52). */
  requestedBy?: string;
  /** 결정한 로그인 ID. */
  approvedBy?: string;
  /** 반려한 로그인 ID와 사유(반려되면 후보는 '저장'으로 돌아가 신청자가 고쳐 다시 신청한다). */
  rejectedBy?: string;
  /** 신청 취소와 반려는 편집 가능 여부가 같아도 진행 단계 표시가 다르다. */
  withdrawn?: boolean;
  rejectReason?: string;
  /** 시스템 관리자가 저장과 함께 바로 승인한 건(이력 '즉시 승인', 04 U54). */
  instant?: boolean;
  policy?: PolicyDraft;
  adapter?: AdapterConfig;
  api?: ApiRouteDraft;
  /**
   * 신청 당시 현재 값과 후보 값의 구조화된 차이 [항목, 현재, 변경 후](의견서 UI-13). 서버는 신청 시점 원본·후보 revision을 고정해
   * 같은 차이를 만든다. 변경 사유(입력 문장)와 별개이며, 승인 화면은 이 값으로 실제 바뀌는 내용을 보인다.
   */
  changes?: readonly (readonly [string, string, string])[];
}
/**
 * 통신 설정 하나(04 U79). Adapter 안에서 실제 연결·실행 자원을 만드는 단위다.
 * - `key`: 서버가 만든 불변 내부 키. 거래·로그·상태가 이 키로 설정을 가리키므로 설정명을 바꿔도 참조가 끊기지 않는다.
 * - `fn`: 계열의 수신 기능(SRC 후보) 또는 송신 기능(TGT 후보) 하나.
 * - 송신 계열의 `endpoint`는 대상 서버 1~16개(쉼표 구분)로, 분배·장애 제외·연결 풀 단위다(복수 송신 설정과 다른 개념).
 * - 프로토콜별 세부 값은 해당 필드에만 둔다(서로 다른 프로토콜 설정을 한 구조에 억지로 넣지 않는다).
 */
export interface AdapterChannel {
  traceBindings?: readonly import('../src/shared/api/contracts/adapter-management').TraceBinding[];
  dashboardDefault?: boolean;
  key: string;
  /** 방향(IN/OUT)별 순번. 통신 설정 ID 'Adapter ID-IN01'을 만들며 한 번 배정하면 바꾸거나 다시 쓰지 않는다(04 U80). */
  seq?: number;
  name: string;
  fn: ChannelFunction;
  enabled: boolean;
  endpoint: string;
  /** 송신 계열 응답 대기 상한(공통 정책 상속 시 빈 값). */
  timeout?: string;
  tls?: TlsPolicy;
  /** HTTP 계열 세부 값(요청 한도·허용 조건 / 연결 풀·분배·상태 확인·송신 인증). 없으면 권장 기본값. */
  http?: HttpFields;
  tcp?: TcpFields;
  messaging?: MessagingFields;
  jdbc?: JdbcFields;
  file?: FileFields;
}
/**
 * 통합 Adapter 설정(04 U79). 공통 정보(ID·이름·프로토콜·설명·사용 여부·공통 관리 정책)와
 * 통신 설정 목록(channels, 수신·송신 각 0:N)을 분리한다. 프로토콜은 등록 후 바꿀 수 없다.
 */
export interface AdapterConfig {
  autoProtection?: 'INHERIT' | 'MONITOR' | 'AUTO';
  protocol?: AdapterProtocol;
  id: string;
  name: string;
  description?: string;
  channels: AdapterChannel[];
  /**
   * 방향별로 지금까지 발급한 최대 통신 설정 순번(04 U80·U83). 지운 설정의 번호도 포함해 영구 보관하며 새 설정은 그 다음 번호를 받는다.
   * 없으면(이전 표본) 현재 설정의 최대 순번으로 본다.
   */
  issued?: {in: number; out: number};
  inherit: boolean;
  limit: string;
  policy: string;
  level: string;
  mode: '등록' | '수정' | '복사등록';
}
export interface Item {
  displaySource?: readonly string[];
  route: string;
  id: string;
  name: string;
  enabled: boolean;
  rev: number;
  hold: number;
  protected: boolean;
  retired: boolean;
  policy?: PolicyDraft;
  adapter?: AdapterConfig;
  api?: ApiRouteDraft;
  candidate?: Candidate;
  acks: Record<string, string>;
}
/** Only typed adapters or exact, read-only original HTTP display samples have a known family. */
export function adapterFamily(i: Item | undefined): AdapterProtocol | undefined {
  if (!i || i.route !== 'adapters' || !i.adapter) return undefined;
  return isAdapterProtocol(i.adapter.protocol) ? i.adapter.protocol : undefined;
}
/* ── 통신 설정(04 U79) ─────────────────────────────────────────── */
/** 한 Adapter의 통신 설정 상한과 송신 설정의 대상 서버 상한. 무제한 자원을 만들지 않는다. */
export const channelLimits = {perAdapter: 16, serversPerChannel: 16, nameLength: 40} as const;
export const isInbound = (c: Pick<AdapterChannel, 'fn'>) => functionDirection(c.fn) === 'IN';
/**
 * 통신 설정 표시·저장 순서: 수신 계열(Server·Consumer…)을 먼저, 송신 계열(Client·Producer…)을 뒤에 모은다.
 * 같은 계열 안에서는 추가한 순서를 지킨다. 편집기·상세·운영 패널·선택지가 같은 순서를 쓴다.
 */
/** 방향별 순번(저장값이 없으면 같은 방향 안의 순서). */
export const channelSeq = (cs: readonly Pick<AdapterChannel, 'fn' | 'seq'>[], c: Pick<AdapterChannel, 'fn' | 'seq'>) =>
  c.seq ?? cs.filter(x => isInbound(x) === isInbound(c)).indexOf(c) + 1;
/** 방향별 발급 최대 순번: 보관된 값과 현재 설정 순번 중 큰 값. 번호를 다시 쓰지 않기 위한 기준이다. */
export function issuedSeq(cs: readonly Pick<AdapterChannel, 'fn' | 'seq'>[], kept?: {in: number; out: number}): {in: number; out: number} {
  const top = (inbound: boolean) => Math.max(0, ...cs.filter(c => isInbound(c) === inbound).map(c => channelSeq(cs, c)));
  return {in: Math.max(kept?.in || 0, top(true)), out: Math.max(kept?.out || 0, top(false))};
}
/** 통신 설정 ID(04 U80). 목록에는 이 ID만, 설정명은 마우스를 올리면 보인다. */
export const channelIdFor = (adapterId: string, cs: readonly Pick<AdapterChannel, 'fn' | 'seq'>[], c: Pick<AdapterChannel, 'fn' | 'seq'>) =>
  channelIdOf(adapterId, isInbound(c) ? 'IN' : 'OUT', channelSeq(cs, c));
export const orderChannels = <T extends Pick<AdapterChannel, 'fn'>>(cs: readonly T[]): T[] => [...cs.filter(isInbound), ...cs.filter(c => !isInbound(c))];
export const channelOf = (a: AdapterConfig | undefined, k: string | undefined) => (k ? a?.channels.find(c => c.key === k) : undefined);
/** 'Adapter ID · 설정명' 표시. 설정을 찾지 못하면 '설정 미확인'으로 드러낸다(조용히 첫 설정으로 대체하지 않는다). */
export const channelLabel = (items: Record<string, Item>, adapterId: string, k: string | undefined) =>
  channelRef(adapterId, channelOf(items[key('adapters', adapterId)]?.adapter, k)?.name || (k ? '설정 미확인' : '통신 설정 미선택'));
/** 송신 계열 대상 서버 목록(쉼표 구분, 공백 제거). */
export const channelServers = (endpoint: string) => endpoint.split(',').map(x => x.trim()).filter(Boolean);
/** host:port에서 포트(없으면 ''). URL이면 URL 포트(기본 443/80). */
export const endpointPort = (ep: string) => {
  const m = /^(https?):\/\/[^/:]+(?::(\d+))?/i.exec(ep);
  if (m) return m[2] || (m[1].toLowerCase() === 'https' ? '443' : '80');
  return /:(\d+)$/.exec(ep.trim())?.[1] || '';
};
const endpointHost = (ep: string) => (/^(?:https?:\/\/)?\[?([^\]/:]+)/i.exec(ep.trim())?.[1] || '').toLowerCase();
/**
 * 통신 설정 하나를 프로토콜 계약으로 검증한다. 수신 계열이면 SRC 규칙, 송신 계열이면 TGT 규칙을 쓴다.
 * 단건 저장·복사·엑셀·이관·승인 적용이 같은 함수를 쓴다(서버도 같은 규칙으로 다시 검증).
 */
export function validateChannel(protocol: AdapterProtocol, c: AdapterChannel): string | null {
  const fam = familyChannels[protocol];
  const label = `통신 설정 '${c.name || '이름 없음'}': `;
  if (!c.name?.trim() || c.name.length > channelLimits.nameLength || /[\x00-\x1f\x7f]/.test(c.name) || c.name.includes(' · '))
    return label + `설정명은 1~${channelLimits.nameLength}자로 입력하세요(' · ' 사용 불가).`;
  if (fam.in[0] !== c.fn && fam.out[0] !== c.fn) return label + `${fam.label} Adapter에서 쓸 수 없는 기능입니다(${functionLabel(c.fn)}).`;
  if (!c.endpoint?.trim()) return label + '연결 위치를 입력하세요.';
  const src = isInbound(c);
  if (!src && protocol === 'HTTP') {
    const eps = channelServers(c.endpoint);
    if (!eps.length || eps.length > channelLimits.serversPerChannel || new Set(eps).size !== eps.length)
      return label + `대상 서버는 1~${channelLimits.serversPerChannel}개, 중복 없이 입력하세요.`;
    const scheme = (x: string) => /^(https?):\/\//i.exec(x)?.[1].toLowerCase();
    if (eps.some(x => !scheme(x)) || new Set(eps.map(scheme)).size > 1) return label + '대상 서버는 모두 같은 방식(https:// 또는 http://)으로 입력하세요.';
    for (const ep of eps) {
      const e = validateTls(c.tls, false, protocol, ep);
      if (e) return label + e;
    }
    const h = validateHttp(false, eps[0], c.http);
    if (h) return label + h;
  } else if (protocol === 'HTTP') {
    // HTTP Server는 포트를 열지 않고 업무 Connector를 고른다(C260 · 04 U87 BE-05). 엑셀·이관·적용도 이 함수로 같은 거절을 받는다.
    const k = validateConnector(c.endpoint, c.tls);
    if (k) return label + k;
    const e = validateTls(c.tls, true, protocol, c.endpoint);
    if (e) return label + e;
    const h = validateHttp(true, c.endpoint, c.http, (fixtures['value-extraction'] || []).map(r => r[0]));
    if (h) return label + h;
  }
  const e =
    protocol === 'TCP'
      ? validateTcp(src, c.endpoint, c.tcp)
      : protocol === 'JDBC'
        ? validateJdbc(c.endpoint, c.jdbc ?? defaultJdbc())
        : isJobProtocol(protocol)
          ? validateFile(protocol, c.endpoint, c.file ?? defaultFile())
          : protocol !== 'HTTP'
            ? validateMessaging(protocol, src, c.endpoint, c.messaging ?? defaultMessaging())
            : null;
  return e ? label + e : null;
}
/**
 * Adapter의 통신 설정 목록 전체를 검증한다: 설정 수 상한, 키·설정명 중복, 같은 Adapter 안 수신 포트 중복,
 * 활성화(사용 Y)하려면 사용 중인 유효 설정이 1개 이상.
 */
export function validateChannels(protocol: AdapterProtocol, channels: readonly AdapterChannel[], activating: boolean): string | null {
  if (channels.length > channelLimits.perAdapter) return `통신 설정은 Adapter 하나에 최대 ${channelLimits.perAdapter}개입니다.`;
  if (new Set(channels.map(c => c.key)).size !== channels.length) return '통신 설정 내부 키가 중복되었습니다.';
  if (new Set(channels.map(c => c.name.trim())).size !== channels.length) return '같은 Adapter 안에서 설정명이 중복되었습니다.';
  if (activating && !channels.some(c => c.enabled)) return '사용하려면 사용 중인 통신 설정이 1개 이상 있어야 합니다. 통신 설정을 추가하거나 사용으로 바꾸세요.';
  for (const c of channels) {
    const e = validateChannel(protocol, c);
    if (e) return e;
  }
  return bindConflict([{id: '', protocol, channels}]);
}
/** 포트를 직접 여는 수신 설정(TCP Server)의 Bind 포트. HTTP Server는 업무 Connector를 함께 쓰고, 메시징·파일·DB 수신은 포트를 열지 않는다. */
const listenPorts = (protocol: AdapterProtocol | undefined, channels: readonly AdapterChannel[]) =>
  protocol === 'TCP' ? channels.filter(c => c.enabled && isInbound(c)).map(c => ({c, port: endpointPort(c.endpoint)})) : [];
/**
 * 수신 충돌 검사(인스턴스 전체 리스너는 한 집합).
 * - TCP Server Bind 포트끼리, 그리고 업무·관리 Connector 포트와 겹치면 거절한다.
 * - 같은 업무 Connector를 쓰는 HTTP Server 설정은 TLS를 따로 둘 때 수신 서버 인증서·신뢰 CA가 같아야 한다
 *   (Connector 하나가 handshake 인증서 하나를 쓴다. 이름별 인증서(SNI)는 1차 범위 밖).
 */
export function bindConflict(adapters: readonly {id: string; protocol?: AdapterProtocol; channels: readonly AdapterChannel[]}[]): string | null {
  const seen = new Map<string, string>([
    ...businessConnectors.map(k => [endpointPort(k.endpoint)!, '업무 Connector(' + k.label + ')'] as [string, string]),
    [adminConnectorPort, '관리 Connector']
  ]);
  for (const a of adapters)
    for (const {c, port} of listenPorts(a.protocol, a.channels)) {
      if (!port) continue;
      const who = channelRef(a.id || '이 Adapter', c.name);
      if (seen.has(port)) return `수신 포트 충돌: ${port} 포트를 이미 ${seen.get(port)}이(가) 사용 중입니다. 다른 포트를 지정하세요.`;
      seen.set(port, who);
    }
  const certs = new Map<string, {who: string; key: string}>();
  for (const a of adapters)
    if (a.protocol === 'HTTP')
      for (const c of a.channels.filter(x => x.enabled && isInbound(x) && x.tls && x.tls.mode !== 'HTTP')) {
        const k = connectorOf(c.endpoint);
        if (!k) continue;
        const key = c.tls!.serverKey + '|' + c.tls!.trustCa,
          prev = certs.get(k.endpoint);
        if (prev && prev.key !== key)
          return `같은 수신 Connector(${k.label})를 쓰는 ${prev.who}와 ${channelRef(a.id || '이 Adapter', c.name)}의 수신 서버 인증서·신뢰 CA가 다릅니다. Connector 하나는 인증서 하나를 씁니다 — 맞추거나 다른 Connector를 고르세요.`;
        certs.set(k.endpoint, {who: channelRef(a.id || '이 Adapter', c.name), key});
      }
  return null;
}
/** 이 Adapter의 Server 설정과 다른 활성 Adapter 리스너 간 포트 충돌. */
export function bindConflictWith(items: Record<string, Item>, a: Pick<AdapterConfig, 'id' | 'protocol' | 'channels'>): string | null {
  const others = Object.values(items)
    // 아직 적용 전인 신규 Adapter(후보만 있음)도 포트를 차지한다 — 빠뜨리면 같은 포트의 신규 후보가 둘 생긴다.
    .filter(i => i.route === 'adapters' && i.id !== a.id && !i.retired && (i.candidate?.adapter || i.adapter))
    .map(i => {
      const cfg = (i.candidate?.adapter || i.adapter)!;
      return {id: i.id, protocol: cfg.protocol, channels: cfg.channels};
    });
  return bindConflict([...others, {id: a.id, protocol: a.protocol, channels: a.channels}]);
}
/** 게이트웨이 자신을 가리키는 주소(자기 호출 판정). 실제 제품은 인스턴스 등록 주소·VIP를 서버가 판정한다. */
const selfHosts = ['localhost', '127.0.0.1', '0.0.0.0', '::1', 'jag-01', 'jag-02', 'jag-03', 'jag.corp.local'];
/**
 * 거래 SRC/TGT 통신 설정 조합 검증(04 U79 ⑦·U81 ①, 제품 서버 `TradeLinkValidator`와 같은 순서): 같은 설정 금지, 방향(SRC=수신 계열·TGT=송신 계열), 사용 여부,
 * 자기 호출(TGT 대상 서버가 게이트웨이 자신의 수신 리스너)을 막는다. 같은 Adapter를 SRC·TGT로 함께 쓰는 것은
 * 설정이 다르고 자기 호출이 아니면 허용한다.
 */
export function channelPairError(items: Record<string, Item>, srcId: string, srcKey: string | undefined, tgtId: string, tgtKey: string | undefined): string | null {
  const sa = items[key('adapters', srcId)]?.adapter,
    ta = items[key('adapters', tgtId)]?.adapter,
    s = channelOf(sa, srcKey),
    t = channelOf(ta, tgtKey);
  if (!srcKey || !tgtKey) return 'SRC와 TGT의 통신 설정을 각각 고르세요(첫 설정이나 전체 설정을 자동으로 쓰지 않습니다).';
  if (!s || !t) return '고른 통신 설정을 찾을 수 없습니다. Adapter 상세에서 설정을 확인하세요.';
  // 같은 Adapter의 서로 다른 설정은 SRC·TGT로 함께 쓸 수 있지만 같은 설정 하나를 양쪽에 쓰지는 않는다(04 U81).
  if (srcId === tgtId && srcKey === tgtKey) return `같은 통신 설정을 SRC와 TGT로 함께 쓸 수 없습니다: ${channelRef(srcId, s.name)}`;
  if (!isInbound(s)) return `SRC에는 수신 계열 설정만 쓸 수 있습니다: ${channelRef(srcId, s.name)}(${functionLabel(s.fn)})`;
  if (isInbound(t)) return `TGT에는 송신 계열 설정만 쓸 수 있습니다: ${channelRef(tgtId, t.name)}(${functionLabel(t.fn)})`;
  if (!s.enabled || !t.enabled) return '사용 중지된 통신 설정은 거래에 연결할 수 없습니다.';
  // 게이트웨이 수신 리스너 = 업무 Connector(HTTP Server가 함께 씀) + TCP Server Bind 포트(04 U87 BE-05).
  const ports = new Set([
    ...businessConnectors.map(k => endpointPort(k.endpoint)),
    ...Object.values(items)
      .filter(i => i.route === 'adapters' && !i.retired && i.adapter)
      .flatMap(i => listenPorts(i.adapter!.protocol, i.adapter!.channels).map(x => x.port))
  ]);
  const loop = channelServers(t.endpoint).find(ep => selfHosts.includes(endpointHost(ep)) && ports.has(endpointPort(ep)));
  if (loop) return `TGT 대상 서버 ${loop}가 게이트웨이 자신의 수신 리스너입니다. 자기 호출·순환 거래는 등록할 수 없습니다.`;
  return null;
}
/** 통신 설정을 쓰는 거래(실시간 typed 초안 + 표시 행 표본 + 처리 단계 거래). 설정 삭제·사용 중지 차단과 상세 '사용 거래'에 쓴다. */
export function channelUsers(items: Record<string, Item>, adapterId: string, k: string): string[] {
  const name = channelOf(items[key('adapters', adapterId)]?.adapter, k)?.name;
  const ref = name ? channelRef(adapterId, name) : '';
  const out = new Set<string>();
  for (const i of Object.values(items)) {
    if (i.retired) continue;
    for (const v of [i.api, i.candidate?.api])
      if (v && ((v.targetId === adapterId && v.targetChannel === k) || apiSourceRefs(v).some(x => x.id === adapterId && x.channel === k))) out.add(i.id);
    if (!i.api && i.displaySource && ref) {
      const row = parseTradeRow(i.route, i.displaySource);
      if (row && [row.target, ...row.sources].some(x => x === ref)) out.add(i.id);
    }
  }
  return [...out].sort();
}
/** 거래 SRC 참조 전체(대표 + 추가) [Adapter ID, 설정 키]. */
export const apiSourceRefs = (d: Pick<ApiRouteDraft, 'sourceId' | 'sourceChannel' | 'extraSources'>) =>
  [{id: d.sourceId, channel: d.sourceChannel || ''}, ...(d.extraSources || []).map(x => ({id: x.id, channel: x.channel || ''}))].filter(x => x.id);
/**
 * 거래·처리 단계 거래 목록 표시 행의 SRC/TGT 참조를 읽는다(공통 해석기, 화면별 분해 금지).
 * 요청·메시지 거래 행: [코드, 이름, 'Method 경로', 'TGT참조 경로', 'SRC참조 / SRC참조', …]. 처리 단계 거래 행: [코드, 이름, 유형, SRC참조, TGT참조, …].
 */
export function parseTradeRow(route: string, r: readonly string[]): {target: string; targetPath: string; sources: string[]} | undefined {
  if (route === 'apis') {
    const m = /^(.+? · .+?)(?: (\/.*))?$/.exec(String(r[3] || ''));
    if (!m) return undefined;
    return {target: m[1], targetPath: m[2] || '', sources: String(r[4] || '').split(' / ').filter(Boolean)};
  }
  if (route === 'jobs') return {target: String(r[4] || ''), targetPath: '', sources: [String(r[3] || '')].filter(Boolean)};
  return undefined;
}
/** 'ADH-0001 · 내부 업무 수신' → {id, channel key}. 설정명을 키로 바꾼다(못 찾으면 key ''). */
export function resolveRef(items: Record<string, Item>, ref: string): {id: string; channel: string} {
  const {adapter, channel} = parseChannelRef(ref);
  const a = items[key('adapters', adapter)]?.adapter ?? adapterSamples.find(x => x.id === adapter);
  return {id: adapter, channel: a?.channels.find(c => c.name === channel)?.key || ''};
}
export const key = (route: string, id: string) => route + '|' + id;
export const ack = (n: NodeSample, rev: number) => `${n.boot}:${rev}`;
export const normalNodes = (): NodeSample[] => [
  {id: 'JAG-01', boot: 1, state: '정상', capacity: 60},
  {id: 'JAG-02', boot: 1, state: '정상', capacity: 60},
  {id: 'JAG-03', boot: 1, state: '정상', capacity: 40}
];
export const policyKey = (route: string) => (route === 'log-settings-file' ? 'log-settings' : route);
export const effectiveMode = (env: Env, modes: Record<string, Mode>, route: string): Mode => {
  if (!['개발', '검증', '운영'].includes(env)) throw Error('승인 대상 환경 확인 필요');
  const k = env + '|' + policyKey(route),
    m = modes[k];
  if (Object.prototype.hasOwnProperty.call(modes, k) && !['상속', '승인 필수', '승인 생략'].includes(m))
    throw Error('승인 정책 확인 필요');
  return m && m !== '상속' ? m : env === '운영' ? '승인 필수' : '승인 생략';
};
export const candidatesReady = (c?: Candidate) =>
  !!c &&
  typeof c.target === 'boolean' &&
  (c.retire === undefined || typeof c.retire === 'boolean') &&
  (c.retire === true
    ? c.target === false && ['폐기 승인 완료', '폐기 시스템 승인'].includes(c.stage)
    : ['승인 완료', '시스템 승인'].includes(c.stage));
/** 원문 01 §3.2 / 02 공통 동기화: 명시 선택은 전건 검증, 메뉴/전체는 승인 완료 후보만. */
export const syncScope = (
  items: Record<string, Item>,
  scope: 'OBJECT' | 'DOMAIN' | 'ALL',
  route: string,
  selected: string[]
) => {
  if (
    !['OBJECT', 'DOMAIN', 'ALL'].includes(scope) ||
    !Array.isArray(selected) ||
    selected.some(k => typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(items, k)) ||
    new Set(selected).size !== selected.length
  )
    throw Error('적용 범위 또는 선택 대상 확인 실패');
  if (scope === 'OBJECT') return {ids: withBundle(items, [...selected]), excluded: [] as string[]};
  if (scope === 'DOMAIN' && !releaseRoutes.includes(route as (typeof releaseRoutes)[number]))
    throw Error('적용 메뉴 확인 실패');
  const candidates = Object.keys(items).filter(
    k => !!items[k].candidate && (scope === 'ALL' || items[k].route === route)
  );
  return {
    ids: withBundle(items, candidates.filter(k => candidatesReady(items[k].candidate))),
    excluded: candidates.filter(k => !candidatesReady(items[k].candidate))
  };
};
/**
 * 영향 거래 재승인 묶음을 같은 적용 단위로 합친다. 원인 설정을 고르면 함께 재승인된 거래가,
 * 재승인 거래를 고르면 원인 설정이 따라온다. 한쪽만 적용되어 거래와 정책 revision이 어긋나는 것을 막는다.
 */
export const withBundle = (items: Record<string, Item>, ids: string[]) => {
  const out = [...ids];
  for (let n = 0; n < out.length; n++) {
    const i = items[out[n]];
    if (!i?.candidate) continue;
    for (const [k, x] of Object.entries(items)) {
      const related =
        (x.candidate?.reapprovalOf === i.id && x.route === 'apis') ||
        (!!i.candidate.reapprovalOf && x.id === i.candidate.reapprovalOf && x.route !== 'apis' && !!x.candidate);
      if (related && !out.includes(k) && candidatesReady(x.candidate)) out.push(k);
    }
  }
  return out;
};
export function validNodes(nodes: NodeSample[]): boolean {
  return (
    Array.isArray(nodes) &&
    nodes.every(
      n =>
        n &&
        typeof n.id === 'string' &&
        n.id.trim() === n.id &&
        n.id.length > 0 &&
        Number.isSafeInteger(n.boot) &&
        n.boot > 0 &&
        ['정상', '장애', '적용 대기', '점검'].includes(n.state) &&
        Number.isSafeInteger(n.capacity) &&
        n.capacity >= 0
    ) &&
    new Set(nodes.map(n => n.id)).size === nodes.length
  );
}
export const syncState = (i: Item, nodes: NodeSample[]) =>
  !i.rev
    ? '미적용'
    : !nodes.length
      ? '대상 서버 없음'
      : !validNodes(nodes)
        ? '미확인'
        : nodes.every(n => (n.state === '정상' || n.state === '점검') && i.acks[n.id] === ack(n, i.rev))
          ? '적용 완료'
          : nodes.some(n => (n.state === '정상' || n.state === '점검') && i.acks[n.id] === ack(n, i.rev))
            ? '부분 적용'
            : '미확인';
/** 정상 최신 노드는 재적재 대상이 아니다. 장애는 복구 후에만 가능. */
export const canResync = (n: NodeSample | undefined, items: Record<string, Item>) =>
  !!n &&
  validNodes([n]) &&
  n.state !== '장애' &&
  (n.state === '적용 대기' || Object.values(items).some(i => i.rev > 0 && i.acks[n.id] !== ack(n, i.rev)));
/**
 * 인스턴스가 현재 운영 설정(활성 revision)을 모두 메모리에 적재했는지 계산한다.
 * 운영 설정의 권위는 DB 활성본이고 인스턴스 메모리는 사본이므로, 사본이 권위와 같은지(ACK 일치)를 항목 단위로 센다.
 * 0건이면 '최신', 그 외는 뒤처진 설정 수를 보여 주고 [재적재]로 다시 맞춘다(재시작 불필요).
 */
export const nodeLag = (n: NodeSample, items: Record<string, Item>) =>
  Object.values(items).filter(i => !i.retired && i.rev > 0 && i.acks[n.id] !== ack(n, i.rev)).length;
/** 중지·삭제·영향 조회가 같은 연결을 사용한다. 운영본과 변경 신청이 동시에 사용해도 소유 항목은 한 번만 센다. */
export const referrers = (items: Record<string, Item>, target: Item) =>
  Object.values(items).filter(owner => {
    if (owner.retired || key(owner.route,owner.id) === key(target.route,target.id)) return false;
    let found = false;
    visitReferences(owner, (route,id) => {
      if (route === target.route && id === target.id) found = true;
    }, true);
    return found;
  });

/** API-007: 알려진 활성/최종 참조 그래프의 영향 거래를 역방향 탐색한다.
 * 기존 표본의 미제공 상세와 실제 승인 digest/권한은 이 시안의 검증 범위가 아니다. */
/**
 * 표본 거래(표시 행만 있는 기존 거래)의 참조 정책 목록. 정본 02 B 원천표 420의 읽기 전용 표본에서 만든다.
 * 이 표가 있는 거래는 SRC·TGT·참조 정책 간선을 확정할 수 있으므로 영향 범위 계산에 포함한다.
 */
const legacyPolicyRefs = new Map(
  apiReferenceTables[1]
    .slice(1)
    .map(r => [r[0], r[1].replace(/\(.*?\)/g, '').split(',').map(x => x.trim()).filter(Boolean)] as const)
);
/** 표시 행 거래가 참조 원천표로 영향 간선을 확정할 수 있는지 여부. 없으면 영향 계산이 불완전하므로 적용을 막는다. */
const legacyResolvable = (i: Item) => !!i.displaySource && legacyPolicyRefs.has(i.id);
/** 표본도 상세와 같은 원본에서 참조를 읽는다. 수정된 항목은 오래된 표시 행으로 되돌리지 않는다. */
function visitReferences(owner: Item, edge: (route:string,id?:string)=>void, includeCandidate=false) {
  for (const value of includeCandidate ? [owner,owner.candidate] : [owner]) {
    if (!value) continue;
    if (value.adapter) {
      edge('traffic-control',value.adapter.policy);
      for (const channel of value.adapter.channels)
        for (const binding of channel.traceBindings ?? [])
          if (binding.storage !== 'OFF') edge('value-extraction',binding.item);
    }
    if (value.api) {
      for (const id of apiSourceIds(value.api)) edge('adapters',id);
      edge('adapters',value.api.targetId);
      if (value.api.processingMode === 'ASYNC') edge('communication-policies',value.api.asyncPolicyRef);
    }
    if (owner.route === 'value-validation' || owner.route === 'value-assignment') {
      const policy = value.policy ?? (value === owner && owner.displaySource ? policySeed(owner.route,owner.displaySource) : undefined);
      if (policy) {
        edge('value-extraction',policy.fields?.commandItem);
        for (const rule of policy.rules)
          if (owner.route === 'value-validation' || rule.source === '등록 항목') edge('value-extraction',rule.item);
      }
    }
  }
  if (!owner.api && owner.displaySource && (owner.route === 'apis' || owner.route === 'jobs')) {
    const row = parseTradeRow(owner.route,owner.displaySource);
    if (row) for (const ref of [row.target,...row.sources]) if (ref) edge('adapters',parseChannelRef(ref).adapter);
    if (owner.route === 'apis')
      for (const id of legacyPolicyRefs.get(owner.id) ?? [])
        for (const route of releaseRoutes) if (route !== 'apis' && route !== 'jobs') edge(route,id);
  }
}

export function affectedApis(before: Record<string, Item>, after: Record<string, Item>, ids: string[]): string[] {
  const reverse = new Map<string, Set<string>>();
  const edge = (owner: Item, route: string, ref?: string) => {
    if (!ref) return;
    const target = key(route, ref),
      owners = reverse.get(target) || new Set<string>();
    owners.add(key(owner.route, owner.id));
    reverse.set(target, owners);
  };
  for (const graph of [before, after])
    for (const i of Object.values(graph)) {
      if (!i.enabled || i.retired || !i.rev) continue;
      visitReferences(i,(route,id)=>{if (id && graph[key(route,id)]) edge(i,route,id);});
    }
  const seen = new Set<string>(),
    affected = new Set<string>(),
    pending = ids.filter(k => before[k]?.route !== 'apis');
  for (let pos = 0; pos < pending.length; pos++) {
    const k = pending[pos];
    if (seen.has(k)) continue;
    seen.add(k);
    for (const owner of reverse.get(k) || []) {
      if ((before[owner] || after[owner])?.route === 'apis') affected.add(owner);
      if (!seen.has(owner)) pending.push(owner);
    }
  }
  return [...affected].sort();
}
/** Exact read-only legacy routing projection. It is not a complete approval graph. */
export function legacyRouteConflict(items: Record<string, Item>, d: ApiRouteDraft, source: Protocol): boolean {
  if (source !== 'HTTP') return false;
  return Object.values(items).some(i => {
    const row = i.displaySource;
    return (
      i.route === 'apis' &&
      !!row &&
      i.id !== d.id &&
      !i.retired &&
      i.enabled &&
      i.rev > 0 &&
      !i.api &&
      (parseTradeRow('apis', row)?.sources || []).some(ref => {
        const x = resolveRef(items, ref);
        return apiSourceRefs(d).some(s => s.id === x.id && s.channel === x.channel);
      }) &&
      row[2] === d.method + ' ' + d.sourcePath
    );
  });
}
/** 참조 원천표로도 영향 간선을 확정할 수 없는 표시 행 거래가 있으면, 기존 참조 도메인 변경 적용을 fail-closed로 막는다. */
export function requireLegacyClosure(items: Record<string, Item>, ids: string[]): void {
  const incomplete = Object.values(items).filter(
    i => i.route === 'apis' && i.enabled && !i.retired && i.rev > 0 && !i.api && !legacyResolvable(i)
  );
  if (!incomplete.length) return;
  const affectedDomains = new Set([
    'apis',
    'adapters',
    'auth-policies',
    'scopes',
    'value-extraction',
    'value-validation',
    'value-assignment',
    'response-mapping',
    'traffic-control',
    'communication-policies',
    'log-settings',
    'log-settings-file'
  ]);
  const changes = ids
    .map(id => items[id])
    .filter(i => i && i.rev > 0 && affectedDomains.has(i.route) && (fixtures[i.route] || []).some(r => r[0] === i.id));
  if (changes.length)
    throw Error(
      '전체 영향 거래 경로·정책 참조를 확인할 수 없습니다. 기존 설정 변경 적용을 차단합니다: ' +
        changes.map(i => i.id).join(', ')
    );
}
export const referenceCount = (items: Record<string, Item>, target: Item) =>
  referrers(items, target).length;
/**
 * 지금 삭제할 수 없는 이유(없으면 빈 목록). 상세의 [삭제] 옆에 공백으로 이어 보이므로 각 이유는 할 일을 담은 완결된 문장이다.
 * 적용 직전에도 같은 조건으로 다시 확인한다(화면 표시만 믿지 않는다).
 */
export const deleteReasons = (i: Item, nodes: NodeSample[], items: Record<string, Item> = {}) => {
  const refs = referenceCount(items, i);
  return [
    i.enabled ? '사용 중지한 뒤 삭제할 수 있습니다.' : null,
    i.candidate ? '진행 중인 변경이 있습니다. 먼저 적용하거나 취소하세요.' : null,
    syncState(i, nodes) !== '적용 완료' ? '아직 모든 인스턴스에 적용되지 않았습니다.' : null,
    refs ? '연결된 항목에서 이 설정을 교체하거나 연결을 해제하세요.' : null,
    i.hold ? '이 설정으로 처리 중인 거래가 있습니다. 끝난 뒤 삭제하세요.' : null,
    i.protected ? '시스템이 관리하는 보호 항목입니다.' : null,
    i.retired ? '이미 삭제된 설정입니다.' : null
  ].filter(Boolean) as string[];
};
export const createItems = (nodes: NodeSample[]) => {
  const out: Record<string, Item> = {};
  for (const route of releaseRoutes) {
    const rows = fixtures[route] || [];
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      const log = route.startsWith('log-settings');
      out[key(route, r[0])] = {
        route,
        id: r[0],
        name: r[1] || r[0],
        displaySource: [...r],
        enabled: !r.includes('미사용'),
        rev: 25,
        hold: 0,
        protected: log || r[0].includes('DEFAULT') || route.startsWith('common-'),
        retired: false,
        acks: Object.fromEntries(nodes.map(n => [n.id, ack(n, 25)]))
      };
    }
  }
  for (const a of adapterSamples) {
    const k = key('adapters', a.id);
    out[k] = {...out[k], ...adapterItem(a), acks: Object.fromEntries(nodes.map(n => [n.id, ack(n, 25)]))};
  }
  for (const s of tcpSamples()) out[key(s.route, s.id)] = {...s, acks: Object.fromEntries(nodes.map(n => [n.id, ack(n, 25)]))};
  seedChanges(out);
  return out;
};
/**
 * 검토 대역의 진행 중인 변경 표본(04 U85·U102). 승인·적용 관리 화면이 비어 보이지 않고 단계별 상태(저장 → 승인 대기 → 승인 완료/관리 메뉴 시스템 승인 →
 * 적용)를 바로 이해하도록 메뉴별로 몇 건을 둔다. 실제 제품은 서버의 config_version 후보가 이 역할을 한다.
 */
function seedChanges(out: Record<string, Item>) {
  const first = (route: string) => (fixtures[route] || [])[0]?.[0];
  // [메뉴, 설정 ID, 단계, 변경 사유(신청자 입력), 신청자, 승인자, 실제 변경 [항목, 현재, 변경 후]]. 현재 값은 목록 표본과 같다(의견서 UI-13).
  type Seed = [string, string | undefined, Candidate['stage'], string, string, string | undefined, (readonly [string, string, string])[]];
  const seeds: Seed[] = [
    ['apis', 'TRX-ORD-0002', '승인 대기', '주문 시스템 조회 주소 변경(v2)', 'dev02', undefined, [['대상 URI', '/orders/detail/{id}', '/orders/v2/detail/{id}']]],
    // 관리 메뉴(호출량·Adapter·Client·통신)는 승인이 없다(04 U102). 아래는 저장 때 인스턴스 점검으로 바로 반영하지 못해 적용을 기다리는 표본이다.
    ['traffic-control', first('traffic-control'), '시스템 승인', '연말 이벤트 호출 증가 대비', 'ops01', undefined, [['초당 한도(TPS)', '1000', '1500']]],
    ['adapters', 'ADH-0012', '시스템 승인', '결제 승인 처리량 증설', 'ops01', undefined, []],
    ['response-mapping', first('response-mapping'), '승인 완료', '고객 안내 문구 정비', 'dev03', 'ops02', [['안내 문구', '정상 처리', '정상 처리되었습니다']]],
    // 아래 두 건은 명세 기반 메뉴라 [수정] 양식 값이 record-store의 pendingSeeds에 있다(값을 같이 고친다).
    ['clients', 'CLI-SHOP-001', '시스템 승인', '쇼핑몰 서버 증설', 'ops03', undefined, [['허용 IP/CIDR', '10.10.30.21', '10.10.30.21, 10.10.30.22']]],
    ['communication-policies', 'TMO-COM-001', '시스템 승인', '대상 응답 지연 때 빨리 실패하도록 단축', 'ops02', undefined, [['응답 제한 시간', '30초', '20초']]]
  ];
  for (const [route, id, stage, reason, by, approver, changes] of seeds) {
    const k = id && key(route, id);
    const i = k && out[k];
    if (!i) continue;
    // ADH-0012는 실제 변경 설정(송신 설정 대상 서버 1대 추가)을 만들어 상세의 '변경 중인 내용'이 계산으로 나오게 한다.
    // 거래·정책도 실제 변경 내용을 넣어 [수정] 양식이 그 값을 이어서 고치고, 적용하면 그 값으로 바뀐다.
    const adapter = i.adapter && route === 'adapters' ? withExtraServer(i.adapter, '10.10.20.13:8443') : i.adapter;
    const content = contentOf(route, i);
    const computed = adapter && i.adapter && adapter !== i.adapter ? serverChange(i.adapter, adapter) : [];
    out[k] = {
      ...i,
      candidate: {
        target: i.enabled,
        stage,
        name: i.name,
        changeReason: reason,
        requestedBy: by,
        changes: computed.length ? computed : changes,
        ...(approver ? {approvedBy: approver} : {}),
        ...(adapter ? {adapter} : {}),
        ...content
      }
    };
  }
  /** 표본 변경의 실제 내용(목록 표본 값에서 한 항목만 바꾼다). */
  function contentOf(route: string, i: Item): Partial<Candidate> {
    const row = i.displaySource;
    if (route === 'apis') {
      const api = apiSeed(i, out);
      return api ? {api: {...api, targetPath: api.targetPath.replace('/orders/', '/orders/v2/')}} : {};
    }
    if (!row) return {};
    if (route === 'traffic-control') {
      const p = samplePolicy('traffic-control', row);
      return {policy: {...p, fields: {...p.fields, rate: '1500', minute: '90000', burst: '1500'}}};
    }
    if (route === 'response-mapping') {
      const p = samplePolicy('response-mapping', row);
      return {policy: {...p, rules: p.rules.map((r, j) => (j ? r : {...r, message: '정상 처리되었습니다'}))}};
    }
    return {};
  }
}
/** 첫 송신 설정에 대상 서버 하나를 더한 후보 설정(원본은 바꾸지 않음). 송신 설정이 없거나 상한이면 원본 그대로. */
function withExtraServer(a: AdapterConfig, server: string): AdapterConfig {
  const idx = (a.channels || []).findIndex(c => !isInbound(c) && channelServers(c.endpoint).length < channelLimits.serversPerChannel);
  if (idx < 0) return a;
  const channels = a.channels.map((c, j) => (j === idx ? {...c, endpoint: [...channelServers(c.endpoint), server].join(', ')} : c));
  return {...a, channels};
}
/** 대상 서버 변경 요약 [항목, 현재, 변경 후]. */
function serverChange(before: AdapterConfig, after: AdapterConfig): [string, string, string][] {
  return after.channels.flatMap((c, j) => {
    const b = before.channels[j];
    return b && b.endpoint !== c.endpoint ? [[`${c.name || '송신 설정'} 대상 서버`, `${channelServers(b.endpoint).length}대`, `${channelServers(c.endpoint).length}대 (+${channelServers(c.endpoint).filter(x => !channelServers(b.endpoint).includes(x)).join(', ')})`] as [string, string, string]] : [];
  });
}
/** 표본 거래·처리 단계 거래 표시 행이 이 Adapter를 참조하는 수(삭제·폐기 차단 근거). */
/** 통합 Adapter 표본 → 설정 항목(타입 있는 설정이므로 수정·복사등록·상세가 같은 원천을 쓴다). */
function adapterItem(a: AdapterSample): Omit<Item, 'acks'> {
  return {
    route: 'adapters',
    id: a.id,
    name: a.name,
    enabled: true,
    rev: 25,
    hold: 0,
    protected: false,
    retired: false,
    displaySource: (fixtures.adapters || []).find(r => r[0] === a.id),
    adapter: {
      autoProtection: 'INHERIT',
      protocol: a.family,
      id: a.id,
      name: a.name,
      description: a.description,
      inherit: true,
      limit: '80',
      level: '상속',
      mode: '수정',
      // 호출량·부하 관리 정책: 같은 이름의 대상 시스템 정책이 있으면 그것, 없으면 공통 정책.
      policy: (fixtures['traffic-control'] || []).find(r => r[2] === a.id)?.[0] || 'TRF-COM-001',
      channels: a.channels.map(c => ({
        key: c.key,
        seq: a.channels.filter(x => isInbound(x) === isInbound(c)).indexOf(c) + 1,
        name: c.name,
        fn: c.fn,
        enabled: c.enabled,
        endpoint: c.endpoint,
        ...(c.timeout ? {timeout: c.timeout} : {}),
        ...(c.http ? {http: c.http} : {}),
        ...(c.tcp ? {tcp: c.tcp} : {}),
        ...(c.messaging ? {messaging: c.messaging} : {}),
        ...(c.jdbc ? {jdbc: c.jdbc} : {}),
        ...(c.file ? {file: c.file} : {})
      }))
    }
  };
}

/**
 * TCP 업무 중계 표본(04 U66·U79): ADT-0001 '계정계 전문 수신'(Server) → 같은 Adapter의 '계정계 전문 송신'(Client, 대상 서버 2대).
 * 같은 Adapter를 SRC·TGT로 함께 쓰는 예다(설정이 다르고 자기 호출이 아니므로 허용).
 */
function tcpSamples(): Omit<Item, 'acks'>[] {
  const base = {enabled: true, rev: 25, hold: 0, protected: false, retired: false};
  return [
    {
      ...base,
      route: 'apis',
      id: tcpSampleApi.id,
      name: tcpSampleApi.name,
      api: {
        id: tcpSampleApi.id,
        name: tcpSampleApi.name,
        sourceId: tcpSampleApi.src,
        sourceChannel: tcpSampleApi.srcChannel,
        targetId: tcpSampleApi.tgt,
        targetChannel: tcpSampleApi.tgtChannel,
        method: '',
        sourcePath: tcpSampleApi.code,
        targetPath: '',
        principalRef: 'AUTH-CORE-01',
        description: 'TCP 표본',
        matchKind: 'NONE',
        transferType: 'GENERAL',
        processingMode: 'SYNC',
        mode: '수정'
      }
    }
  ];
}
export const applyItems = (
  items: Record<string, Item>,
  ids: string[],
  nodes: NodeSample[],
  virtualContext?: {authority: VirtualAuthority; clients: readonly string[]}
) => {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('적용 대상 누락 또는 중복');
  if (!validNodes(nodes)) throw Error('적용 대상 인스턴스 식별·상태 확인 실패');
  const next = {...items};
  for (const id of ids) {
    const i = items[id];
    if (!i || !candidatesReady(i.candidate)) throw Error('승인되지 않은 변경이 포함되어 있습니다.');
    const c = i.candidate!;
    if (
      key(i.route, i.id) !== id ||
      !releaseRoutes.includes(i.route as (typeof releaseRoutes)[number]) ||
      typeof i.enabled !== 'boolean'
    )
      throw Error('적용 객체 식별·유형 오류');
    if (
      (c.api && (i.route !== 'apis' || c.api.id !== i.id)) ||
      (c.adapter && (i.route !== 'adapters' || c.adapter.id !== i.id)) ||
      (c.policy && (!isPolicy(i.route) || c.policy.id !== i.id))
    )
      throw Error('변경 유형 또는 대상 ID가 맞지 않습니다.');
    if (
      c.target &&
      i.rev === 0 &&
      ((i.route === 'apis' && !c.api) ||
        (i.route === 'adapters' && !c.adapter) ||
        (isPolicy(i.route) && !c.policy))
    )
      throw Error('신규 활성 설정 상세 누락');
    if (c.policy && isPolicy(i.route)) {
      if (typeof c.policy.enabled !== 'boolean' || c.policy.enabled !== c.target) throw Error('정책 사용 여부 불일치');
      const errors = validatePolicy(i.route, {...c.policy, reason: c.changeReason ?? c.policy.reason});
      if (errors.length) throw Error('정책 적용 재검증 실패: ' + errors.join(' / '));
    }
    if (i.retired) throw Error('폐기 완료 객체는 재활성화 또는 재폐기할 수 없습니다.');
    if (c.retire && deleteReasons({...i, candidate: undefined}, nodes, items).length)
      throw Error('폐기 전제 재검증 실패');
    if (i.protected || (!c.target && (i.route !== 'adapters' || c.retire) && referenceCount(items, i))) throw Error('보호 설정 또는 참조 확인 필요');
    if (
      c.adapter &&
      (i.route !== 'adapters' ||
        !isAdapterProtocol(c.adapter.protocol) ||
        (i.rev > 0 && adapterFamily(i) !== c.adapter.protocol))
    )
      throw Error('지원하지 않는 업무 프로토콜 또는 기존 유형 변경입니다.');
    if (i.route === 'adapters' && c.target && !i.enabled && !c.adapter && i.adapter) {
      const why = validateChannels(i.adapter.protocol!,i.adapter.channels,true) || bindConflictWith(items,i.adapter);
      if (why) throw Error(why);
    }
    if (c.adapter) {
      if (c.adapter.autoProtection !== undefined && !['INHERIT', 'MONITOR', 'AUTO'].includes(c.adapter.autoProtection!))
        throw Error('자동 장애 통제 정책 오류');
      if (c.adapter.autoProtection === 'AUTO') throw Error('승인된 자동 장애 통제 임계·복구 프로파일 미확인');
      // 통신 설정 전체 재검증(04 U79): 프로토콜 계약·설정명 중복·수신 포트 충돌·활성화 최소 1개 설정.
      const ce = validateChannels(c.adapter.protocol!, c.adapter.channels || [], c.target) || (c.target ? bindConflictWith(items, c.adapter) : null);
      if (ce) throw Error(ce);
      // 사용 중인 거래가 있는 통신 설정은 삭제하거나 사용 중지할 수 없다(설정 단위 삭제 보호).
      for (const old of i.adapter?.channels || []) {
        const now = c.adapter.channels.find(x => x.key === old.key);
        const users = !now || !now.enabled ? channelUsers(items, i.id, old.key) : [];
        if (users.length) throw Error(`통신 설정 '${old.name}'을 쓰는 거래가 있어 ${now ? '사용 중지' : '삭제'}할 수 없습니다: ${users.join(', ')}`);
      }
    }
  }
  for (const id of ids) {
    const i = items[id],
      rev = i.rev + 1;
    next[id] = {
      ...i,
      rev,
      enabled: i.candidate!.target,
      name: i.candidate!.name || i.name,
      retired: !!i.candidate!.retire,
      policy: i.candidate!.policy || i.policy,
      adapter: i.candidate!.adapter || i.adapter,
      api: i.candidate!.api || i.api,
      candidate: undefined,
      acks: Object.fromEntries(nodes.filter(n => n.state === '정상').map(n => [n.id, ack(n, rev)]))
    };
  }
  // 변경 후보를 전부 반영한 projected generation에서도 참조/경로를 확인한다.
  // 기존 표본에 없는 상세 원천을 추정하지 않고 실제 시안 입력으로 연결한 관계만 검증한다.
  const changed = new Set(ids);
  const active = (i?: Item) => !!i && i.enabled && !i.retired && i.rev > 0;
  const affected = (owner: Item, route: string, ref: string) =>
    changed.has(key(owner.route, owner.id)) || changed.has(key(route, ref));
  const requireActive = (route: string, ref: string) => {
    const t = next[key(route, ref)];
    if (!active(t)) throw Error('적용 후 활성 참조 재검증 실패: ' + ref);
    return t;
  };
  const routes = Object.values(next).filter(i => active(i) && i.api);
  for (const i of Object.values(next)) {
    if (!active(i)) continue;
    if (i.adapter?.autoProtection !== undefined && !['INHERIT', 'MONITOR', 'AUTO'].includes(i.adapter.autoProtection))
      throw Error('자동 장애 통제 정책 오류');
    if (i.adapter && !isAdapterProtocol(i.adapter.protocol)) throw Error('활성 Adapter 업무 프로토콜 확인 실패: ' + i.id);
    if (i.adapter && affected(i, 'traffic-control', i.adapter.policy))
      requireActive('traffic-control', i.adapter.policy);
    if (i.api) {
      const a = i.api;
      const relevant =
        apiSourceIds(a).some(id => affected(i, 'adapters', id)) ||
        affected(i, 'adapters', a.targetId) ||
        (a.processingMode === 'ASYNC' && affected(i, 'communication-policies', a.asyncPolicyRef || ''));
      if (relevant) {
        // 상위 중지는 기존 통신 키를 보존한다. 신규 또는 교체한 경로에 중지된 Adapter를 지정할 수 없다.
        const original = items[key(i.route,i.id)]?.api;
        const adapterFor = (id:string,channel:string|undefined,inbound:boolean) => {
          const existing = original && (inbound
            ? apiSourceRefs(original).some(ref=>ref.id===id && ref.channel===channel)
            : original.targetId===id && original.targetChannel===channel);
          const adapter = next[key('adapters',id)];
          if (existing && adapter?.rev && !adapter.retired) return adapter;
          return requireActive('adapters',id);
        };
        const src = adapterFor(a.sourceId,a.sourceChannel,true),
          tgt = adapterFor(a.targetId,a.targetChannel,false),
          p = adapterFamily(src),
          q = adapterFamily(tgt),
          srcCh = channelOf(src.adapter, a.sourceChannel);
        if (!isProtocol(p) || !isProtocol(q)) throw Error('거래 Adapter 업무 프로토콜 확인 실패');
        const pair = channelPairError(next, a.sourceId, a.sourceChannel, a.targetId, a.targetChannel);
        if (pair) throw Error('적용 후 통신 설정 재검증 실패: ' + pair);
        for (const x of a.extraSources || []) {
          adapterFor(x.id,x.channel,true);
          const e = channelPairError(next, x.id, x.channel, a.targetId, a.targetChannel);
          if (e) throw Error('적용 후 추가 SRC 통신 설정 재검증 실패: ' + e);
        }
        const error = validateRoute(a, p, q) || validateApiSecurity(a.security, srcCh?.tls, p);
        if (error) throw Error('적용 후 거래 경로 재검증 실패: ' + error);
        if (a.virtualResponse !== undefined) {
          if (a.virtualResponse?.enabled && !virtualContext) throw Error('가상 응답 권위 미확인');
          const ve = validateVirtual(
            a.virtualResponse,
            virtualContext?.authority || {
              trusted: false,
              groupAllowed: false,
              allNodesMatch: false,
              generationValid: false
            },
            p,
            a.transferType || 'GENERAL',
            a.processingMode || 'SYNC',
            a.method,
            virtualContext?.clients || []
          );
          if (ve) throw Error(ve);
        }
        if (a.processingMode === 'ASYNC') {
          const pol = requireActive('communication-policies', a.asyncPolicyRef || '');
          if (!fixtures['communication-policies']?.some(r => r[0] === pol.id && r[2] === '비동기'))
            throw Error('적용 후 비동기 정책 유형 재검증 실패');
        }
        const combo = validateCombination(p, q, srcCh?.tcp?.ackHex);
        if (combo) throw Error('적용 후 재검증 실패: ' + combo);
        if (
          isMessaging(p) &&
          !(
            p === 'KAFKA'
              ? topicNames(srcCh?.messaging?.destination || '')
              : [srcCh?.messaging?.destination]
          ).includes(a.sourcePath)
        )
          throw Error('적용 후 원천 Topic/Queue 참조 재검증 실패: ' + a.sourcePath);
        if (routes.some(other => other !== i && other.api && routeConflict(a, other.api, p)))
          throw Error('적용 후 원천 경로 충돌: ' + i.id);
      }
    }
    if (i.policy && (i.route === 'value-validation' || i.route === 'value-assignment'))
      for (const r of i.policy.rules) {
        if (i.route === 'value-assignment' && r.source !== '등록 항목') continue;
        if (affected(i, 'value-extraction', r.item)) {
          const t = requireActive('value-extraction', r.item);
          const direction = t.policy?.direction || fixtures['value-extraction']?.find(x => x[0] === r.item)?.[2];
          if (direction !== i.policy.direction) throw Error('적용 후 값 추출 방향 재검증 실패: ' + r.item);
        }
      }
  }
  const missing = affectedApis(items, next, ids).filter(k => !changed.has(k));
  if (missing.length)
    throw Error(
      '영향 거래 재승인 및 동일 적용 필요: ' + missing.map(k => items[k]?.id || next[k]?.id || k).join(', ')
    );
  return next;
};
export const capacity = (nodes: NodeSample[], local: number, global: number) => {
  const limits = nodes.map(n => Math.min(n.capacity, local)),
    ready = nodes.filter(n => n.state === '정상').map(n => Math.min(n.capacity, local)),
    sum = (a: number[]) => a.reduce((x, y) => x + y, 0),
    cap = (n: number) => Math.min(n, global);
  return {
    normal: cap(sum(limits)),
    current: cap(sum(ready)),
    worst: cap(sum(limits) - Math.max(0, ...limits)),
    additional: cap(sum(ready) - Math.max(0, ...ready))
  };
};

/** Adapter 편집 모델. U79부터 모든 Adapter는 타입 있는 설정(공통 + 통신 설정)을 가진다. */
export function adapterSeed(i: Item | undefined): AdapterConfig | undefined {
  return i?.route === 'adapters' ? i.adapter : undefined;
}
/** 기존 표본 거래(목록 원천: Method 경로 · 'TGT참조 경로' · 'SRC참조 / SRC참조')의 편집 모델. 설정명은 내부 키로 바꾼다. */
export function apiSeed(i: Item | undefined, items: Record<string, Item> = {}): ApiRouteDraft | undefined {
  if (!i || i.api) return i?.api;
  if (i.route !== 'apis' || !i.displaySource) return undefined;
  const r = i.displaySource;
  const [method, ...path] = String(r[2] || '').split(' ');
  const row = parseTradeRow('apis', r);
  if (!method || !path.length || !row || !row.sources.length) return undefined;
  const tgt = resolveRef(items, row.target),
    sources = row.sources.map(x => resolveRef(items, x));
  return {
    id: i.id,
    name: i.name,
    transferType: 'GENERAL',
    processingMode: 'SYNC',
    asyncPolicyRef: '',
    sourceId: sources[0].id,
    sourceChannel: sources[0].channel,
    extraSources: sources.slice(1).map(x => ({id: x.id, channel: x.channel, allow: ''})),
    targetId: tgt.id,
    targetChannel: tgt.channel,
    method,
    sourcePath: path.join(' '),
    targetPath: row.targetPath,
    principalRef: '',
    description: '',
    mode: '수정'
  };
}

/** 이력·승인 표에 보일 결정 문구(04 U54: 즉시 승인·본인 승인·시스템 승인 구분). */
export function decisionText(c: Candidate): string {
  if (c.stage.includes('시스템')) return '시스템 승인(관리 메뉴)';
  if (c.instant) return `즉시 승인 · ${c.approvedBy || '시스템 관리자'}`;
  if (c.stage.includes('완료')) return `승인 · ${c.approvedBy || '승인 권한자'}${c.approvedBy && c.approvedBy === c.requestedBy ? '(본인 신청)' : ''}`;
  return c.stage;
}

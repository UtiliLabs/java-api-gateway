import type {ApiSecurity} from './tls-policy';
import type {VirtualConfig} from './virtual-response-model';
/** Stage A 검토 전용: 실제 broker 연결/송신/권위 API가 아니다. */
export const approvedProtocols = ['HTTP', 'KAFKA', 'RABBITMQ'] as const;
export type Protocol = (typeof approvedProtocols)[number];
export const isProtocol = (p: unknown): p is Protocol => approvedProtocols.some(x => x === p);
/** Persisted HTTP and HTTPS are both the HTTP family in this review model. Do not coerce other values. */
export function protocolFamily(code: unknown): Protocol | undefined {
  return code === 'HTTPS' ? 'HTTP' : isProtocol(code) ? code : undefined;
}
export interface MessagingFields {
  destination: string;
  group: string;
  offset: 'none' | 'earliest' | 'latest';
  workers: string;
  batch: string;
  prefetch: string;
  vhost: string;
  routingKey: string;
  keyMode: 'NONE' | 'APPROVED_POLICY';
  tls: boolean;
  credentialRef: string;
  certificateRef: string;
  timeout: string;
  retry: string;
  deadLetter: string;
  ordering: 'DEFAULT' | 'SERIAL';
}
export const protocolName = (p?: Protocol) =>
  p === 'KAFKA' ? 'Kafka' : p === 'RABBITMQ' ? 'RabbitMQ' : p === 'HTTP' ? 'HTTP/HTTPS' : '미확인/미지원';
export const defaultMessaging = (): MessagingFields => ({
  destination: '',
  group: '',
  offset: 'none',
  workers: '1',
  batch: '1',
  prefetch: '1',
  vhost: '/',
  routingKey: '',
  keyMode: 'NONE',
  tls: true,
  credentialRef: '',
  certificateRef: '',
  timeout: '30000',
  retry: '0',
  deadLetter: '',
  ordering: 'DEFAULT'
});
const positive = (v: string, max: number) => /^\d+$/.test(v) && Number(v) > 0 && Number(v) <= max;
export const topicNames = (raw: string) => raw.split(',').map(v => v.trim());
export const validTopic = (v: string) => /^[A-Za-z0-9._-]{1,249}$/.test(v) && v !== '.' && v !== '..';
export const validTopics = (raw: string, src: boolean) => {
  const names = topicNames(raw);
  return (src || names.length === 1) && names.every(validTopic) && new Set(names).size === names.length;
};
const clean = (v: string) => !!v.trim() && !/[\x00-\x1f\x7f]/.test(v);
/** 주소의 예제 형식만 확인. 동일 cluster/TLS/인가/실제 endpoint의 검증은 서버 책임. */
export function validateMessaging(p: Protocol, src: boolean, endpoint: string, m: MessagingFields): string | null {
  if (!isProtocol(p)) return '지원하지 않는 업무 프로토콜입니다.';
  if (p === 'HTTP') return null;
  if (
    typeof endpoint !== 'string' ||
    !m ||
    ![
      'destination',
      'group',
      'offset',
      'workers',
      'batch',
      'prefetch',
      'vhost',
      'routingKey',
      'keyMode',
      'credentialRef',
      'certificateRef',
      'timeout',
      'retry',
      'deadLetter',
      'ordering'
    ].every(k => typeof (m as unknown as Record<string, unknown>)[k] === 'string') ||
    typeof m.tls !== 'boolean' ||
    !['DEFAULT', 'SERIAL'].includes(m.ordering) ||
    (p === 'KAFKA' && src && !['none', 'earliest', 'latest'].includes(m.offset)) ||
    (p === 'KAFKA' && !src && !['NONE', 'APPROVED_POLICY'].includes(m.keyMode))
  )
    return '메시징 설정 유형을 확인하세요.';
  const addresses = endpoint.split(',').map(v => v.trim());
  if (
    !addresses.length ||
    addresses.length > 32 ||
    new Set(addresses).size !== addresses.length ||
    !addresses.every(v => {
      const r = /^(?:[A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\]):(\d{1,5})$/.exec(v);
      return !!r && Number(r[1]) > 0 && Number(r[1]) <= 65535;
    })
  )
    return 'Broker 주소는 중복 없이 host:port 형식으로 입력하세요. 자격 증명이나 URI는 입력하지 않습니다.';
  if ((p === 'KAFKA' || src) && !clean(m.destination)) return 'Topic 또는 Queue를 입력하세요.';
  if (p === 'KAFKA' && !validTopics(m.destination, src))
    return 'Topic 이름은 영문·숫자·점·언더바·하이픈 1~249자, . 및 .. 제외, 빈 항목·중복 금지입니다. TGT는 한 개만 허용합니다.';
  if (p === 'KAFKA' && src && (!clean(m.group) || !positive(m.workers, 1000) || !positive(m.batch, 10000)))
    return 'Consumer Group, 동시 소비자 수 및 Batch 수를 확인하세요.';
  if (p === 'RABBITMQ' && (!clean(m.vhost) || (src && (!positive(m.workers, 1000) || !positive(m.prefetch, 10000)))))
    return 'Virtual host 및 Consumer 수/Prefetch를 확인하세요.';
  if (
    p === 'RABBITMQ' &&
    !src &&
    [m.destination, m.routingKey].some(v => /[\x00-\x1f\x7f]/.test(v) || new TextEncoder().encode(v).length > 255)
  )
    return 'Exchange 및 routing key 형식을 확인하세요.';
  if (p === 'RABBITMQ' && m.ordering === 'SERIAL' && src && (m.workers !== '1' || m.prefetch !== '1'))
    return '직렬 순서 정책은 Consumer 수와 Prefetch를 1로 설정하세요. 실제 다중 노드 topology는 별도 검증합니다.';
  if (!positive(m.timeout, 3600000) || !/^\d+$/.test(m.retry) || Number(m.retry) > 100)
    return '확인 제한 시간 및 유한 재시도 횟수를 확인하세요.';
  if ([m.credentialRef, m.certificateRef].some(v => v && !/^[A-Za-z0-9_.:-]{1,128}$/.test(v)))
    return '인증·인증서 자산의 식별자만 입력하세요.';
  if (m.tls && !m.certificateRef.trim()) return 'TLS 인증서/Trust 자산 참조를 선택하세요.';
  return null;
}
/** 반대 프로토콜/방향 전용 값을 후보에 보존하지 않는다. */
export function normalizedMessaging(p: Protocol, src: boolean, m: MessagingFields): MessagingFields | undefined {
  if (!isProtocol(p)) throw Error('지원하지 않는 업무 프로토콜입니다.');
  if (p === 'HTTP') return undefined;
  const base = {
    ...defaultMessaging(),
    destination: p === 'KAFKA' ? topicNames(m.destination).join(',') : m.destination,
    tls: m.tls,
    credentialRef: m.credentialRef,
    certificateRef: m.tls ? m.certificateRef : '',
    timeout: m.timeout,
    retry: m.retry,
    deadLetter: m.deadLetter,
    ordering: m.ordering
  };
  return p === 'KAFKA'
    ? {
        ...base,
        ...(src ? {group: m.group, offset: m.offset, workers: m.workers, batch: m.batch} : {keyMode: m.keyMode})
      }
    : {...base, vhost: m.vhost, ...(src ? {workers: m.workers, prefetch: m.prefetch} : {routingKey: m.routingKey})};
}

export type TransferType = 'GENERAL' | 'UPLOAD' | 'DOWNLOAD';
export type ProcessingMode = 'SYNC' | 'ASYNC';
export interface ApiRouteDraft {
  security?: ApiSecurity;
  virtualResponse?: VirtualConfig;
  transferType?: TransferType;
  processingMode?: ProcessingMode;
  asyncPolicyRef?: string;
  id: string;
  name: string;
  /** 대표 수신 Adapter. 복수 SRC일 때 첫 번째 SRC(04 P15). */
  sourceId: string;
  /** 대표 SRC의 허용 호출 조건(시스템·채널·조직 조합). 빈 값은 제한 없음. */
  sourceAllow?: string;
  /** 추가 수신 Adapter(HTTP 계열만). Method·수신 경로는 대표 SRC와 공통이며 SRC별 허용 조건을 둔다. */
  extraSources?: readonly {readonly id: string; readonly allow: string}[];
  targetId: string;
  method: string;
  sourcePath: string;
  targetPath: string;
  principalRef: string;
  description: string;
  matchKind?: 'NONE' | 'HEADER' | 'KEY' | 'PROPERTY';
  matchName?: string;
  matchValue?: string;
  priority?: string;
  mode: '등록' | '수정' | '복사등록';
}
export const routeKey = (d: ApiRouteDraft, source: Protocol) => {
  if (!isProtocol(source)) throw Error('지원하지 않는 업무 프로토콜입니다.');
  return JSON.stringify(source === 'HTTP' ? [d.sourceId, d.method, d.sourcePath] : [d.sourceId, d.sourcePath]);
};
/** Stage A exact-match projection; richer approved policy semantics stay in the common compiler. */
export function routeConflict(a: ApiRouteDraft, b: ApiRouteDraft, source: Protocol): boolean {
  // HTTP는 같은 Method·수신 경로가 하나라도 같은 SRC에 걸리면 충돌(복수 SRC 포함).
  if (source === 'HTTP')
    return (
      a.method === b.method && a.sourcePath === b.sourcePath && apiSourceIds(a).some(id => apiSourceIds(b).includes(id))
    );
  if (routeKey(a, source) !== routeKey(b, source)) return false;
  const ak = a.matchKind || 'NONE',
    bk = b.matchKind || 'NONE';
  if (ak === 'NONE' || bk === 'NONE') return ak === bk;
  const sameField = ak === bk && (ak === 'KEY' || a.matchName === b.matchName);
  if (sameField) return a.matchValue === b.matchValue;
  return Number(a.priority || '100') === Number(b.priority || '100');
}
export const validateRoute = (d: ApiRouteDraft, source: Protocol, target: Protocol): string | null => {
  if (!isProtocol(source) || !isProtocol(target)) return '지원하지 않는 업무 프로토콜입니다.';
  if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(d.id) || !d.name.trim() || !d.sourceId || !d.targetId || !d.description.trim())
    return 'API ID, 이름, SRC/TGT 및 변경 사유를 입력하세요.';
  const transfer = d.transferType ?? 'GENERAL',
    mode = d.processingMode ?? 'SYNC';
  if (!['GENERAL', 'UPLOAD', 'DOWNLOAD'].includes(transfer) || !['SYNC', 'ASYNC'].includes(mode))
    return '전송 유형 및 처리 방식 확인 필요';
  if (transfer !== 'GENERAL' && (source !== 'HTTP' || target !== 'HTTP' || mode !== 'SYNC'))
    return '파일 전송은 HTTP/HTTPS 간 동기(SYNC)만 허용합니다.';
  if (source !== 'HTTP' && mode === 'ASYNC')
    return '메시징 원천의 HTTP 비동기 접수 방식은 허용하지 않습니다. 원천 완료 계약을 적용합니다.';
  if (mode === 'ASYNC' && !/^[A-Za-z0-9_.:-]{1,64}$/.test(d.asyncPolicyRef || ''))
    return '승인된 비동기 정책 참조를 선택하세요.';
  if (mode === 'SYNC' && d.asyncPolicyRef) return '동기 처리에는 비동기 정책 참조를 저장하지 않습니다.';
  if (
    source === 'HTTP' &&
    (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(d.method) ||
      !/^\/[^\x00-\x20]*$/.test(d.sourcePath) ||
      d.sourcePath.startsWith('//') ||
      /[#\\\x7f]|%(?![0-9a-fA-F]{2})/.test(d.sourcePath))
  )
    return 'HTTP 수신 Method와 상대 경로를 확인하세요.';
  if (
    target === 'HTTP' &&
    (!/^\/[^\x00-\x20]*$/.test(d.targetPath) ||
      d.targetPath.startsWith('//') ||
      /[#\\\x7f]|%(?![0-9a-fA-F]{2})/.test(d.targetPath))
  )
    return 'HTTP 대상은 승인 Endpoint의 상대 경로만 입력하세요.';
  if (source !== 'HTTP') {
    const k = d.matchKind || 'NONE';
    if (!d.sourcePath) return '등록된 Topic/Queue를 선택하세요.';
    if (!['NONE', 'HEADER', ...(source === 'KAFKA' ? ['KEY'] : ['PROPERTY'])].includes(k))
      return '수신 프로토콜에 맞는 조건 유형을 선택하세요.';
    if (
      k !== 'NONE' &&
      ((k !== 'KEY' &&
        (!clean(d.matchName || '') ||
          d.matchName !== d.matchName?.trim() ||
          /^(authorization|cookie|set-cookie|proxy-authorization|x-jag-virtual-response)$/i.test(
            (d.matchName || '').trim()
          ))) ||
        !clean(d.matchValue || '') ||
        !positive(d.priority || '', 1000000))
    )
      return '경로 조건 이름·값·우선순위를 확인하세요. 보호 Header는 사용할 수 없습니다.';
  }
  if (source !== 'HTTP' && !/^[A-Za-z0-9_.:-]{1,128}$/.test(d.principalRef))
    return '메시징 업무 주체/인가 정책 참조를 입력하세요. Broker 접속 자격은 업무 주체가 아닙니다.';
  return null;
};

/** API에 연결된 전체 수신 Adapter ID(대표 + 추가). */
export const apiSourceIds = (d: Pick<ApiRouteDraft, 'sourceId' | 'extraSources'>) => [
  d.sourceId,
  ...(d.extraSources || []).map(x => x.id)
].filter(Boolean);

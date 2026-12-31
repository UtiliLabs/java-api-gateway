/** Stage A offline policy model; no TLS/PKIX or actual identity authority. */
export type TlsMode = 'HTTP' | 'HTTPS' | 'MTLS';
export type ListenerMode = 'NONE' | 'OPTIONAL' | 'REQUIRED';
export interface TlsPolicy {
  mode: TlsMode;
  listener: ListenerMode;
  serverKey: string;
  trustCa: string;
  clientKey: string;
  oauth: boolean;
}
export interface ApiSecurity {
  mtls: boolean;
  oauth: boolean;
}
export const defaultTls = (): TlsPolicy => ({
  mode: 'HTTP',
  listener: 'NONE',
  serverKey: '',
  trustCa: '',
  clientKey: '',
  oauth: false
});
export const effectiveSecurity = (tls?: TlsPolicy, api?: ApiSecurity) => ({
  mtls: tls?.mode === 'MTLS' || api?.mtls === true,
  oauth: tls?.oauth === true || api?.oauth === true
});
const ref = (x: unknown) => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(x);
export function validateTls(
  t: TlsPolicy | undefined,
  source: boolean,
  protocol: string,
  endpoint: string
): string | null {
  if (t === undefined) return null; // preserve existing records without newly configured TLS fields
  if (
    !t ||
    typeof t.serverKey !== 'string' ||
    typeof t.trustCa !== 'string' ||
    typeof t.clientKey !== 'string' ||
    !['HTTP', 'HTTPS', 'MTLS'].includes(t.mode) ||
    !['NONE', 'OPTIONAL', 'REQUIRED'].includes(t.listener) ||
    typeof t.oauth !== 'boolean'
  )
    return 'TLS 보안 정책 형식 오류';
  if (protocol !== 'HTTP') return 'HTTP TLS 정책과 메시징 연결 보안을 혼용할 수 없습니다.';
  if (
    !source &&
    ((t.mode === 'HTTP' && !/^http:\/\//i.test(endpoint)) || (t.mode !== 'HTTP' && !/^https:\/\//i.test(endpoint)))
  )
    return '대상 Endpoint와 TLS 보안 방식이 일치해야 합니다.';
  if (t.mode === 'HTTP')
    return t.listener !== 'NONE' || t.serverKey || t.trustCa || t.clientKey
      ? 'HTTP에는 TLS 자산을 설정할 수 없습니다.'
      : null;
  if (source) {
    if (!ref(t.serverKey) || t.clientKey)
      return '수신 서버 인증서 자산 참조를 선택하세요. SRC 개인키는 등록하지 않습니다.';
    if (t.mode === 'MTLS' && t.listener !== 'REQUIRED') return '상위 mTLS 필수는 REQUIRED 리스너를 사용하세요.';
    if (t.mode === 'HTTPS' && t.listener === 'REQUIRED') return 'REQUIRED 리스너는 mTLS 보안 방식으로 설정하세요.';
    if (t.listener !== 'NONE' && !ref(t.trustCa)) return 'Client 검증용 신뢰 CA를 선택하세요.';
    if (t.listener === 'NONE' && t.trustCa) return '인증서를 요청하지 않는 리스너에 Client CA를 지정할 수 없습니다.';
  } else {
    if (t.listener !== 'NONE' || t.serverKey || !ref(t.trustCa)) return '송신 서버 검증용 신뢰 CA를 선택하세요.';
    if (t.mode === 'MTLS' && !ref(t.clientKey)) return '송신용 Client 인증서 자산을 선택하세요.';
    if (t.mode !== 'MTLS' && t.clientKey) return '송신 mTLS에서만 Client 인증서를 사용합니다.';
  }
  return null;
}
export function validateApiSecurity(
  a: ApiSecurity | undefined,
  t: TlsPolicy | undefined,
  protocol: string
): string | null {
  if (a === undefined) return null;
  if (!a || typeof a.mtls !== 'boolean' || typeof a.oauth !== 'boolean') return '거래 보안 정책 형식 오류';
  if (a.mtls && (protocol !== 'HTTP' || !t || t.mode === 'HTTP' || t.listener === 'NONE'))
    return 'mTLS 필수 거래는 인증서를 요청하는 HTTPS 리스너가 필요합니다.';
  return null;
}
export interface PeerEvidence {
  handshake: boolean;
  provenance: 'DIRECT' | 'PROXY' | 'HEADER';
  proxyApproved: boolean;
  proxyAuthenticated: boolean;
  headersClean: boolean;
  chain: boolean;
  valid: boolean;
  usage: boolean;
  revocation: 'GOOD' | 'REVOKED' | 'UNKNOWN' | 'STALE';
  mappingCount: number;
  clientMatch: boolean;
  grant: boolean;
  oauthValid: boolean;
  identityMatch: boolean;
  epochCurrent: boolean;
  nodeCurrent: boolean;
  present: boolean;
}
export function decideSecurity(t: TlsPolicy, a: ApiSecurity, e: PeerEvidence): 'HANDSHAKE_DENIED' | 'DENY' | 'ALLOW' {
  if (e.handshake !== true) return 'HANDSHAKE_DENIED';
  const x = effectiveSecurity(t, a);
  if (e.epochCurrent !== true || e.nodeCurrent !== true || e.grant !== true) return 'DENY';
  if (t.listener === 'REQUIRED' && e.present !== true) return 'DENY';
  if (
    t.listener !== 'NONE' &&
    e.present === true &&
    (e.chain !== true || e.valid !== true || e.usage !== true || e.revocation !== 'GOOD')
  )
    return 'DENY';
  if (x.mtls) {
    if (t.mode === 'HTTP' || t.listener === 'NONE' || e.present !== true) return 'DENY';
    if (
      e.provenance !== 'DIRECT' &&
      !(
        e.provenance === 'PROXY' &&
        e.proxyApproved === true &&
        e.proxyAuthenticated === true &&
        e.headersClean === true
      )
    )
      return 'DENY';
    if (
      e.chain !== true ||
      e.valid !== true ||
      e.usage !== true ||
      e.revocation !== 'GOOD' ||
      e.mappingCount !== 1 ||
      e.clientMatch !== true
    )
      return 'DENY';
  }
  if (x.oauth && (e.oauthValid !== true || (x.mtls && e.identityMatch !== true))) return 'DENY';
  return 'ALLOW';
}
/**
 * 업무 Connector(수신 listener) 하나. 포트·TLS 방식·인증서 요청 정책은 설치 때 Tomcat server.xml에서 정하며
 * 관리 콘솔은 포트를 새로 열지 않는다(C260·04 U87 BE-05). HTTP Server 통신 설정은 이 목록에서 Connector를 고르고,
 * 같은 Connector를 여러 설정이 함께 쓴다(요청은 거래 경로로 나뉜다). 실제 제품은 인스턴스가 보고한 Connector 목록을 서버가 준다.
 */
export interface BusinessConnector {
  /** 통신 설정에 저장되는 값(host:port). 기존 저장 형식과 같다. */
  endpoint: string;
  label: string;
  mode: TlsMode;
  listener: ListenerMode;
}
/** 검토 대역의 업무 Connector 보고값. 관리 Connector(9443)는 업무 수신에 쓸 수 없어 목록에 없다. */
export const businessConnectors: readonly BusinessConnector[] = [
  {endpoint: '0.0.0.0:8443', label: '업무 HTTPS 8443 · 인증서 요청 안 함', mode: 'HTTPS', listener: 'NONE'},
  {endpoint: '0.0.0.0:8444', label: '업무 HTTPS 8444 · 인증서 선택 검증(OPTIONAL)', mode: 'HTTPS', listener: 'OPTIONAL'},
  {endpoint: '0.0.0.0:8445', label: '업무 mTLS 8445 · 인증서 필수(REQUIRED)', mode: 'MTLS', listener: 'REQUIRED'},
  {endpoint: '0.0.0.0:8080', label: '업무 HTTP 8080 · 내부망 평문', mode: 'HTTP', listener: 'NONE'}
];
/** 관리 Connector 포트. TCP Server도 이 포트와 업무 Connector 포트는 열 수 없다. */
export const adminConnectorPort = '9443';
export const connectorOf = (endpoint: string) => businessConnectors.find(c => c.endpoint === endpoint.trim());
/**
 * HTTP Server 통신 설정과 Connector의 관계 검증. TLS를 따로 두지 않으면 Connector의 기본 인증서·정책을 그대로 쓴다.
 * 따로 두면 전송 방식·인증서 요청 정책이 Connector와 같아야 한다(handshake 정책은 Connector가 정한다).
 */
export function validateConnector(endpoint: string, t: TlsPolicy | undefined): string | null {
  const k = connectorOf(endpoint);
  if (!k) return '수신 Connector는 서버가 알려 준 업무 Connector 중에서 고르세요. 관리 콘솔은 수신 포트를 새로 열지 않습니다(설치 시 server.xml).';
  if (t && (t.mode !== k.mode || t.listener !== k.listener))
    return `전송 보안 방식·인증서 요청 정책이 수신 Connector(${k.label})와 다릅니다. Connector에 맞추거나 다른 Connector를 고르세요.`;
  return null;
}

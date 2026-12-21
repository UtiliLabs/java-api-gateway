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
  if (!a || typeof a.mtls !== 'boolean' || typeof a.oauth !== 'boolean') return 'API 보안 정책 형식 오류';
  if (a.mtls && (protocol !== 'HTTP' || !t || t.mode === 'HTTP' || t.listener === 'NONE'))
    return 'mTLS 필수 API는 인증서를 요청하는 HTTPS 리스너가 필요합니다.';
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

import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {
  TlsPolicy,
  ApiSecurity,
  defaultTls,
  effectiveSecurity,
  validateApiSecurity,
  TlsMode,
  ListenerMode,
  type BusinessConnector
} from './tls-policy';
export function TlsPolicyFields({
  value,
  source,
  connector,
  certificatesFor,
  onChange
}: {
  value?: TlsPolicy;
  source: boolean;
  /** HTTP Server가 고른 업무 Connector. 있으면 전송 방식·인증서 요청 정책은 Connector 값으로 고정된다(BE-05). */
  connector?: BusinessConnector;
  /** 용도별 인증서 ID 목록. 없으면 빈 선택지(검토 화면 외 사용처). */
  certificatesFor?: (use: 'server' | 'client' | 'callerCa' | 'targetCa') => readonly string[];
  onChange: (v: TlsPolicy | undefined) => void;
}) {
  const v = value || defaultTls();
  const change = (p: Partial<TlsPolicy>) => onChange({...v, ...p});
  /** 인증서는 [키·인증서 관리] 등록 목록에서 용도별로 고른다(직접 입력 금지, 04 U61). 목록에 없는 이전 저장값은 보존해 보인다. */
  const certSelect = (label: string, aria: string, val: string, use: 'server' | 'client' | 'callerCa' | 'targetCa', set: (v: string) => void) => (
    <label>
      {label}
      <select aria-label={aria} aria-required="true" value={val} onChange={e => set(e.target.value)}>
        <option value="">선택</option>
        {[...new Set([...(val ? [val] : []), ...(certificatesFor?.(use) || [])])].map(x => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="rv-panel tls-policy">
      <header className="rv-panel-head">
        <div>
          <h3>{source ? '수신' : '송신'} 전송 보안</h3>
          <p>전송 구간과 업무 인증 정책을 독립적으로 설정합니다.</p>
        </div>
      </header>
      <label>
        전송 보안 방식
        <select
          aria-label="전송 보안 방식"
          value={value?.mode || 'INHERIT'}
          onChange={e => {
            const m = e.target.value;
            if (m === 'INHERIT') onChange(undefined);
            else if (connector) onChange({...defaultTls(), mode: connector.mode, listener: connector.listener, oauth: v.oauth});
            else
              onChange({
                ...defaultTls(),
                mode: m as TlsMode,
                listener: source && m === 'MTLS' ? 'REQUIRED' : 'NONE',
                oauth: v.oauth
              });
          }}
        >
          <option value="INHERIT">{connector ? 'Connector 기본 인증서·정책 사용' : '기존 연결 정책 사용'}</option>
          <CodeOptions group="TLS_MODE" disabled={connector ? ['HTTP', 'HTTPS', 'MTLS'].filter(x => x !== connector.mode) : []} />
        </select>
      </label>
      {connector && (
        <p className="rv-caption">
          전송 방식과 인증서 요청 정책은 수신 Connector({connector.label})가 정합니다. 여기서는 이 설정만의 수신 서버 인증서·신뢰 CA를 고를 수 있으며, 같은 Connector를 쓰는 설정끼리는 같아야 합니다.
        </p>
      )}
      {value && (
        <div className="rv-grid two">
          {source && v.mode !== 'HTTP' && (
            <div className="rv-grid two rv-wide">
              <label>
                인증서 요청 정책
                <select
                  aria-label="인증서 요청 정책"
                  value={v.listener}
                  disabled={v.mode === 'MTLS' || !!connector}
                  onChange={e => change({listener: e.target.value as ListenerMode, trustCa: ''})}
                >
                  <CodeOptions group="CLIENT_CERT" disabled={v.mode === 'MTLS' ? [] : ['REQUIRED']} />
                </select>
              </label>
              {certSelect('수신 서버 인증서', '수신 서버 인증서 자산 ID', v.serverKey, 'server', x => change({serverKey: x}))}
            </div>
          )}
          {v.mode !== 'HTTP' && (!source || v.listener !== 'NONE') && (
            certSelect(source ? 'Client 검증용 신뢰 CA' : '대상 서버 검증용 신뢰 CA', '신뢰 CA 자산 ID', v.trustCa, source ? 'callerCa' : 'targetCa', x => change({trustCa: x}))
          )}
          {!source && v.mode === 'MTLS' && (
            certSelect('송신 Client 인증서', '송신 Client 인증서 자산 ID', v.clientKey, 'client', x => change({clientKey: x}))
          )}
          <label className="rv-check">
            <input type="checkbox" checked={v.oauth} onChange={e => change({oauth: e.target.checked})} /> OAuth 추가
            필수
          </label>
        </div>
      )}
      {value && v.mode !== 'HTTP' && (
        <p className="rv-caption">폐기 확인: HARD_FAIL · 인증서 자산의 용도·유효기간·참조 권한은 적용 시 확인됩니다.</p>
      )}
    </section>
  );
}
export function ApiSecurityFields({
  value,
  tls,
  protocol,
  onChange
}: {
  value?: ApiSecurity;
  tls?: TlsPolicy;
  protocol: string;
  onChange: (v: ApiSecurity) => void;
}) {
  const v = value || {mtls: false, oauth: false},
    x = effectiveSecurity(tls, v),
    error = validateApiSecurity(v, tls, protocol);
  return (
    <section className="rv-panel api-security">
      <header className="rv-panel-head">
        <div>
          <h3>수신 인증 정책</h3>
          <p>Adapter 필수 조건은 거래에서 완화할 수 없습니다.</p>
        </div>
      </header>
      <div className="rv-grid two">
        <label className="rv-check">
          <input
            type="checkbox"
            aria-label="거래 mTLS 추가 필수"
            disabled={tls?.mode === 'MTLS' || protocol !== 'HTTP'}
            checked={v.mtls || tls?.mode === 'MTLS'}
            onChange={e => onChange({...v, mtls: e.target.checked})}
          />{' '}
          mTLS 필수
        </label>
        <label className="rv-check">
          <input
            type="checkbox"
            aria-label="거래 OAuth 추가 필수"
            checked={v.oauth || tls?.oauth === true}
            disabled={tls?.oauth === true}
            onChange={e => onChange({...v, oauth: e.target.checked})}
          />{' '}
          OAuth 필수
        </label>
      </div>
      <p>
        적용되는 추가 요구: {x.mtls ? 'mTLS' : '기존 전송 정책'}
        {x.oauth ? ' + OAuth' : ''} · 기존 인증 정책 유지
      </p>
      {error && (
        <div role="alert" className="rv-alert">
          {error}
        </div>
      )}
    </section>
  );
}

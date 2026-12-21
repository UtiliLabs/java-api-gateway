import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {
  TlsPolicy,
  ApiSecurity,
  defaultTls,
  effectiveSecurity,
  validateApiSecurity,
  TlsMode,
  ListenerMode
} from './tls-policy';
export function TlsPolicyFields({
  value,
  source,
  onChange
}: {
  value?: TlsPolicy;
  source: boolean;
  onChange: (v: TlsPolicy | undefined) => void;
}) {
  const v = value || defaultTls();
  const change = (p: Partial<TlsPolicy>) => onChange({...v, ...p});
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
            else
              onChange({
                ...defaultTls(),
                mode: m as TlsMode,
                listener: source && m === 'MTLS' ? 'REQUIRED' : 'NONE',
                oauth: v.oauth
              });
          }}
        >
          <option value="INHERIT">기존 연결 정책 사용</option>
          <CodeOptions group="TLS_MODE" />
        </select>
      </label>
      {value && (
        <div className="rv-grid two">
          {source && v.mode !== 'HTTP' && (
            <div className="rv-grid two rv-wide">
              <label>
                인증서 요청 정책
                <select
                  aria-label="인증서 요청 정책"
                  value={v.listener}
                  disabled={v.mode === 'MTLS'}
                  onChange={e => change({listener: e.target.value as ListenerMode, trustCa: ''})}
                >
                  <CodeOptions group="CLIENT_CERT" disabled={v.mode === 'MTLS' ? [] : ['REQUIRED']} />
                </select>
              </label>
              <label>
                수신 서버 인증서 자산 ID
                <input
                  aria-label="수신 서버 인증서 자산 ID"
                  value={v.serverKey}
                  onChange={e => change({serverKey: e.target.value})}
                />
              </label>
            </div>
          )}
          {v.mode !== 'HTTP' && (!source || v.listener !== 'NONE') && (
            <label>
              {source ? 'Client 검증용 신뢰 CA' : '대상 서버 검증용 신뢰 CA'} 자산 ID
              <input aria-label="신뢰 CA 자산 ID" value={v.trustCa} onChange={e => change({trustCa: e.target.value})} />
            </label>
          )}
          {!source && v.mode === 'MTLS' && (
            <label>
              송신 Client 인증서 자산 ID
              <input
                aria-label="송신 Client 인증서 자산 ID"
                value={v.clientKey}
                onChange={e => change({clientKey: e.target.value})}
              />
            </label>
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
          <p>Adapter 필수 조건은 API에서 완화할 수 없습니다.</p>
        </div>
      </header>
      <div className="rv-grid two">
        <label className="rv-check">
          <input
            type="checkbox"
            aria-label="API mTLS 추가 필수"
            disabled={tls?.mode === 'MTLS' || protocol !== 'HTTP'}
            checked={v.mtls || tls?.mode === 'MTLS'}
            onChange={e => onChange({...v, mtls: e.target.checked})}
          />{' '}
          mTLS 필수
        </label>
        <label className="rv-check">
          <input
            type="checkbox"
            aria-label="API OAuth 추가 필수"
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

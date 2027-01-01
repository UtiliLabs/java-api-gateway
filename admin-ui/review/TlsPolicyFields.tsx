import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
import {FormGroup, FormSection} from '../src/shared/ui/forms/FormParts';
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
/** 통신 설정의 전송 보안 입력(C260). 업무 인증(OAuth 등)과 별개이며, 인증서는 [키·인증서 관리]의 등록 항목에서만 고른다. */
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
    <FormGroup
      title="전송 보안"
      note={
        connector
          ? '전송 방식과 인증서 요청 정책은 수신 Connector가 정합니다. 같은 Connector를 쓰는 설정끼리는 인증서가 같아야 합니다.'
          : undefined
      }
    >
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
      {value && source && v.mode !== 'HTTP' && (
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
      )}
      {value && source && v.mode !== 'HTTP' && certSelect('수신 서버 인증서', '수신 서버 인증서 자산 ID', v.serverKey, 'server', x => change({serverKey: x}))}
      {value &&
        v.mode !== 'HTTP' &&
        (!source || v.listener !== 'NONE') &&
        certSelect(source ? 'Client 신뢰 CA' : '대상 서버 신뢰 CA', '신뢰 CA 자산 ID', v.trustCa, source ? 'callerCa' : 'targetCa', x => change({trustCa: x}))}
      {value && !source && v.mode === 'MTLS' && certSelect('송신 Client 인증서', '송신 Client 인증서 자산 ID', v.clientKey, 'client', x => change({clientKey: x}))}
      {value && (
        <label className="check-field">
          OAuth 추가 필수
          <input type="checkbox" checked={v.oauth} onChange={e => change({oauth: e.target.checked})} />
        </label>
      )}
    </FormGroup>
  );
}
/** 거래 등록의 수신 인증 정책. Adapter가 요구하는 조건은 거래에서 풀 수 없으므로 그 칸은 잠근다. */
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
    <>
      <FormSection
        title="인증 · 호출 허용"
        note={`적용되는 추가 요구: ${[x.mtls && 'mTLS', x.oauth && 'OAuth'].filter(Boolean).join(' + ') || '없음'} · Adapter가 요구하는 조건은 거래에서 풀 수 없습니다.`}
      >
        <label className="check-field">
          mTLS 필수
          <input
            type="checkbox"
            aria-label="거래 mTLS 추가 필수"
            disabled={tls?.mode === 'MTLS' || protocol !== 'HTTP'}
            title={tls?.mode === 'MTLS' ? 'SRC 통신 설정이 이미 mTLS를 요구합니다.' : protocol !== 'HTTP' ? 'HTTP·HTTPS SRC에서만 쓸 수 있습니다.' : undefined}
            checked={v.mtls || tls?.mode === 'MTLS'}
            onChange={e => onChange({...v, mtls: e.target.checked})}
          />
        </label>
        <label className="check-field">
          OAuth 필수
          <input
            type="checkbox"
            aria-label="거래 OAuth 추가 필수"
            checked={v.oauth || tls?.oauth === true}
            disabled={tls?.oauth === true}
            title={tls?.oauth === true ? 'SRC 통신 설정이 이미 OAuth를 요구합니다.' : undefined}
            onChange={e => onChange({...v, oauth: e.target.checked})}
          />
        </label>
      </FormSection>
      {error && <Feedback kind="error">{error}</Feedback>}
    </>
  );
}

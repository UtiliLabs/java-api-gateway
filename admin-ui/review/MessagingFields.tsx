import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {FormGroup} from '../src/shared/ui/forms/FormParts';
import type {MessagingFields as Values, Protocol} from './messaging-model';
/** Kafka·RabbitMQ 통신 설정 입력. 안전 처리 계약(수동 확인·결과 불명 자동 재송신 금지)은 고정값이라 입력으로 받지 않는다. */
export function MessagingFields({
  protocol,
  source,
  value,
  credentials,
  certificates,
  onChange
}: {
  protocol: Protocol;
  source: boolean;
  value: Values;
  /** [키·인증서 관리]의 브로커 접속 계정 ID. */
  credentials: readonly string[];
  /** [키·인증서 관리]의 대상 신뢰 CA ID(TLS Trust). */
  certificates: readonly string[];
  onChange: (patch: Partial<Values>) => void;
}) {
  /** 등록 목록에서 고르는 참조(직접 입력 금지, 04 U61). 값이 목록에 없으면(이전 저장값) 그 값도 선택지로 보존한다. */
  const pick = (k: 'credentialRef' | 'certificateRef', label: string, list: readonly string[]) => (
    <label key={k}>
      {label}
      <select aria-label={label} aria-required={k === 'certificateRef'} value={value[k]} onChange={e => onChange({[k]: e.target.value})}>
        <option value="">{k === 'credentialRef' ? '선택 (인증 없음)' : '선택'}</option>
        {[...new Set([...(value[k] ? [value[k]] : []), ...list])].map(x => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </label>
  );

  const field = (k: keyof Values, label: string, placeholder = '', type = 'text') => (
    <label key={k}>
      {label}
      <input
        aria-label={label}
        type={type}
        value={String(value[k])}
        placeholder={placeholder}
        onChange={e => onChange({[k]: e.target.value})}
      />
    </label>
  );
  const kafka = protocol === 'KAFKA';
  return (
    <>
      <FormGroup title={source ? '메시지 수신' : '메시지 송신'}>
        {kafka ? (
          <label>
            Topic
            <input aria-label="Topic" value={value.destination} placeholder={source ? 'orders.v1,orders.v2' : 'orders.v1'} onChange={e => onChange({destination: e.target.value})} />
            {source && <span className="id-hint">여러 Topic은 쉼표로 구분합니다.</span>}
          </label>
        ) : (
          field('vhost', 'Virtual host', '/')
        )}
        {kafka && source && field('group', 'Consumer Group', 'jag-orders')}
        {!kafka && source && field('destination', 'Queue', 'orders.in')}
        {!kafka && !source && field('destination', 'Exchange (빈 값: 기본 Exchange)', 'orders.exchange')}
        {!kafka && !source && field('routingKey', 'Routing key', 'orders.created')}
        {source && field('workers', '한 대 Consumer 수', '1', 'number')}
        {kafka && source && (
          <label>
            Offset 초기 위치
            <select aria-label="Offset 초기 위치" value={value.offset} onChange={e => onChange({offset: e.target.value as Values['offset']})}>
              <CodeOptions group="OFFSET_RESET" />
            </select>
          </label>
        )}
        {kafka && source && field('batch', '최대 Batch 건수', '1', 'number')}
        {!kafka && source && field('prefetch', 'Consumer Prefetch', '1', 'number')}
        {kafka && !source && (
          <label>
            메시지 Key 정책
            <select aria-label="메시지 Key 정책" value={value.keyMode} onChange={e => onChange({keyMode: e.target.value as Values['keyMode']})}>
              <CodeOptions group="MESSAGE_KEY_MODE" />
            </select>
          </label>
        )}
      </FormGroup>
      <FormGroup title="접속 보안">
        <label>
          연결 보안
          <select
            aria-label="연결 보안"
            value={value.tls ? 'TLS' : 'PLAIN'}
            onChange={e =>
              onChange({
                tls: e.target.value === 'TLS',
                certificateRef: e.target.value === 'TLS' ? value.certificateRef : ''
              })
            }
          >
            <CodeOptions group="BROKER_SECURITY" />
          </select>
        </label>
        {pick('credentialRef', '브로커 접속 계정', credentials)}
        {value.tls && pick('certificateRef', 'TLS 신뢰 CA', certificates)}
      </FormGroup>
      <FormGroup title="고급 설정 · 재시도와 순서" folded note="결과를 알 수 없는 메시지는 자동으로 다시 보내지 않습니다.">
        {field('timeout', '확인 제한 시간 (ms)', '30000', 'number')}
        {field('retry', '최대 안전 재시도', '0', 'number')}
        {field('deadLetter', kafka ? 'DLT 참조 (선택)' : 'DLQ 참조 (선택)')}
        <label>
          처리 순서
          <select aria-label="처리 순서" value={value.ordering} onChange={e => onChange({ordering: e.target.value as Values['ordering']})}>
            <CodeOptions group="MESSAGE_ORDER" />
          </select>
        </label>
      </FormGroup>
    </>
  );
}

import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {MessagingFields as Values, Protocol, protocolName} from './messaging-model';
export function MessagingFields({
  protocol,
  source,
  value,
  onChange
}: {
  protocol: Protocol;
  source: boolean;
  value: Values;
  onChange: (patch: Partial<Values>) => void;
}) {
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
    <div className="rv-stack msg-config">
      <div className="msg-summary">
        <div>
          <b>
            {protocolName(protocol)} {source ? 'Consumer' : 'Producer'}
          </b>
          <small>
            {source ? '메시지 수신 · 대상 완료 확인 후 원천 완료' : '메시지 전송 · Broker 확인과 업무 완료 구분'}
          </small>
        </div>
        <span className="rv-status good">업무 연계 대상</span>
      </div>
      <div className="rv-grid two">
        {kafka
          ? field('destination', 'Topic', source ? 'orders.v1,orders.v2' : 'orders.v1')
          : field('vhost', 'Virtual host', '/')}
        {kafka && source && (
          <small className="rv-caption">여러 Topic은 쉼표로 구분합니다. 정확한 이름만 허용합니다.</small>
        )}
        {kafka && source && field('group', 'Consumer Group', 'jag-orders')}
        {!kafka && source && field('destination', 'Queue', 'orders.in')}
        {!kafka && !source && field('destination', 'Exchange (빈 값: 기본 Exchange)', 'orders.exchange')}
        {!kafka && !source && field('routingKey', 'Routing key', 'orders.created')}
        {source && field('workers', '한 대 Consumer 수', '1', 'number')}
        {kafka && source && (
          <label>
            Offset 초기 위치
            <select
              aria-label="Offset 초기 위치"
              value={value.offset}
              onChange={e => onChange({offset: e.target.value as Values['offset']})}
            >
              <CodeOptions group="OFFSET_RESET" />
            </select>
          </label>
        )}
        {kafka && source && field('batch', '최대 Batch 건수', '1', 'number')}
        {!kafka && source && field('prefetch', 'Consumer Prefetch', '1', 'number')}
        {kafka && !source && (
          <label>
            메시지 Key 정책
            <select
              aria-label="메시지 Key 정책"
              value={value.keyMode}
              onChange={e => onChange({keyMode: e.target.value as Values['keyMode']})}
            >
              <CodeOptions group="MESSAGE_KEY_MODE" />
            </select>
          </label>
        )}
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
        {field('credentialRef', '인증 자산 참조 (ID)', 'BROKER-CRED-01')}
        {value.tls && field('certificateRef', 'TLS Trust 자산 참조 (ID)', 'BROKER-TRUST-01')}
      </div>
      <div className="msg-safety">
        <b>안전 처리 기본 계약</b>
        <p>
          {kafka
            ? source
              ? '커밋된 메시지만 읽기(read_committed) · 처리 완료 위치만 수동 반영(offset commit)'
              : 'acks=all · idempotence · 확인 metadata'
            : source
              ? '수동 수신 확인(ACK) · 처리 미확정 메시지 확인 금지'
              : 'persistent · mandatory return · publisher confirm'}
        </p>
        <small>인증 자산은 참조 ID만 저장합니다. 실제 비밀, 접속 및 권한은 서버에서 확인합니다.</small>
      </div>
      <details className="rv-details">
        <summary>고급 설정 · 재시도 및 순서</summary>
        <div className="rv-grid two">
          {field('timeout', '확인 제한 시간 (ms)', '30000', 'number')}
          {field('retry', '최대 안전 재시도', '0', 'number')}
          {field('deadLetter', kafka ? 'DLT 참조 (선택)' : 'DLQ 참조 (선택)')}
          <label>
            처리 순서
            <select
              aria-label="처리 순서"
              value={value.ordering}
              onChange={e => onChange({ordering: e.target.value as Values['ordering']})}
            >
              <CodeOptions group="MESSAGE_ORDER" />
            </select>
          </label>
        </div>
        <p className="rv-caption">
          결과 불명 상태는 자동 재송신하지 않습니다. DLT/DLQ 확인 후에만 원천 완료할 수 있습니다. 실제 정책·토폴로지
          검증은 개발 인수입니다.
        </p>
      </details>
    </div>
  );
}

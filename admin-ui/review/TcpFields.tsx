import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import type {CodeGroupId} from '../src/shared/codes/code-book';
import {FormGroup} from '../src/shared/ui/forms/FormParts';
import type {TcpFields as Values} from './tcp-model';

/**
 * TCP 통신 설정 입력(04 U66 · 02 A.02~04 TCP 입력 · core-engine-design §2.2.2).
 *
 * - 선택 값은 공통 코드(TCP_*·TARGET_BALANCE·CHARSET·USE_YN)에서만 받고, 인증서·거래 ID 추출 항목은 등록 목록에서 고른다(04 U61).
 * - 꼭 정해야 하는 항목(전문 구분·형식·보안)만 펼쳐 두고, 시간·재연결·상태 확인은 권장 기본값을 둔 [고급 설정]에 접는다.
 * - 방식에 해당하지 않는 칸은 숨기며 저장 시 normalizedTcp가 반대 방향·다른 방식 값을 지운다.
 * @param source true면 SRC(수신 리스너), false면 TGT(송신 대상)
 * @param certificates [키·인증서 관리]의 TLS 인증서 ID(용도는 서버가 다시 검사)
 * @param extractions [값 추출 관리]의 항목 ID(거래 ID 응답 매핑 후보)
 */
export function TcpFields({
  source,
  value,
  certificates,
  extractions,
  onChange
}: {
  source: boolean;
  value: Values;
  certificates: readonly string[];
  extractions: readonly string[];
  onChange: (patch: Partial<Values>) => void;
}) {
  const field = (k: keyof Values, label: string, placeholder = '', type = 'text', required = true) => (
    <label key={k}>
      {label}
      <input
        aria-label={label}
        aria-required={required}
        type={type}
        value={String(value[k])}
        placeholder={placeholder}
        onChange={e => onChange({[k]: e.target.value})}
      />
    </label>
  );
  const select = (k: keyof Values, label: string, group: CodeGroupId, by: 'code' | 'name' = 'code') => (
    <label key={k}>
      {label}
      <select aria-label={label} aria-required="true" value={String(value[k])} onChange={e => onChange({[k]: e.target.value})}>
        {by === 'name' && <option value="">선택</option>}
        <CodeOptions group={group} by={by} />
      </select>
    </label>
  );
  const pick = (k: 'certificateRef' | 'peerRef' | 'transactionIdRef', label: string, list: readonly string[]) => (
    <label key={k}>
      {label}
      <select aria-label={label} aria-required="true" value={value[k]} onChange={e => onChange({[k]: e.target.value})}>
        <option value="">선택</option>
        {list.map(c => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </label>
  );
  const yes = (k: 'keepalive', label: string) => (
    <label key={k}>
      {label}
      <select aria-label={label} value={value[k] ? 'Y' : 'N'} onChange={e => onChange({[k]: e.target.value === 'Y'})}>
        <CodeOptions group="USE_YN" />
      </select>
    </label>
  );
  const len = value.framing === 'LENGTH';
  return (
    <>
      <FormGroup title="전문 구분과 형식" note="길이는 모두 바이트 단위입니다. 본문은 받은 바이트 그대로 중계합니다.">
        {select('framing', '전문 구분 방식', 'TCP_FRAMING')}
        {field('maxFrameBytes', '최대 전문 크기 (바이트)', '1048576', 'number')}
        {len && field('lengthOffset', '길이 필드 위치 (바이트)', '0', 'number')}
        {len && field('lengthBytes', '길이 필드 크기 (바이트)', '4', 'number')}
        {len && select('lengthFormat', '길이 필드 형식', 'TCP_LENGTH_FORMAT')}
        {len && value.lengthFormat === 'BINARY' && select('byteOrder', '바이트 순서', 'TCP_BYTE_ORDER')}
        {len && select('lengthScope', '길이 포함 범위', 'TCP_LENGTH_SCOPE')}
        {value.framing === 'DELIMITER' && field('delimiterHex', '종료 구분자 (16진수)', '0A')}
        {value.framing === 'FIXED' && field('fixedLength', '고정 길이 (바이트)', '512', 'number')}
        {select('payloadFormat', '전문 형식', 'TCP_PAYLOAD')}
        {value.payloadFormat !== 'BINARY' && select('charset', '문자셋', 'CHARSET', 'name')}
      </FormGroup>
      {source ? (
        <FormGroup title="거래 식별과 접근 통제">
          {field('codeOffset', '전문 코드 위치 (바이트)', '0', 'number')}
          {field('codeLength', '전문 코드 길이 (바이트)', '4', 'number')}
          {field('maxConnections', '동시 연결 상한', '200', 'number')}
          <label>
            접수 확인 응답 (16진수)
            <input aria-label="접수 확인 응답 (16진수, 메시징 대상일 때)" value={value.ackHex} placeholder="30303030" onChange={e => onChange({ackHex: e.target.value})} />
            <span className="id-hint">TGT가 Kafka·RabbitMQ일 때 호출자에게 돌려주는 전문입니다.</span>
          </label>
          {value.payloadFormat !== 'BINARY' && (
            <label className="wide">
              오류 응답 전문
              <input
                aria-label="오류 응답 전문 ({CODE}=오류 코드, 비우면 연결 종료)"
                value={value.errorTemplate}
                placeholder="0010ERR {CODE}"
                onChange={e => onChange({errorTemplate: e.target.value})}
              />
              <span className="id-hint">{'{CODE}'} 자리에 오류 코드가 들어갑니다. 비우면 연결을 끊습니다.</span>
            </label>
          )}
          <label className="wide">
            허용 IP/CIDR
            <textarea aria-label="허용 IP/CIDR" aria-required="true" rows={3} value={value.allowCidrs} placeholder={'10.20.0.0/16\n10.30.1.15'} onChange={e => onChange({allowCidrs: e.target.value})} />
          </label>
        </FormGroup>
      ) : (
        <FormGroup title="연결과 응답 매핑">
          {select('connection', '연결 방식', 'TCP_CONNECTION')}
          {value.connection === 'POOLED' && field('maxConnections', '대상 서버별 유지 연결 수', '20', 'number')}
          {select('balance', '대상 서버 분배', 'TARGET_BALANCE')}
          {select('responseMatch', '응답 매핑', 'TCP_MATCH')}
          {value.responseMatch === 'TRANSACTION_ID' && pick('transactionIdRef', '거래 ID 추출 항목', extractions)}
          {value.responseMatch === 'TRANSACTION_ID' && field('inflightPerConnection', '연결당 동시 진행 (건)', '8', 'number')}
        </FormGroup>
      )}
      <FormGroup title="연결 보안">
        {select('tls', '연결 보안', 'TCP_SECURITY')}
        {value.tls !== 'NONE' && pick('certificateRef', source ? '수신 서버 인증서' : '대상 신뢰 CA', certificates)}
        {value.tls === 'MTLS' && pick('peerRef', source ? '호출자 신뢰 CA' : '송신 Client 인증서', certificates)}
      </FormGroup>
      <FormGroup title="고급 설정 (권장 기본값 사용)" folded>
        {field('connectTimeout', '연결 제한 시간 (ms)', '3000', 'number')}
        {field('frameTimeout', '전문 완성 제한 시간 (ms)', '5000', 'number')}
        {!source && field('responseTimeout', '응답 대기 제한 시간 (ms)', '30000', 'number')}
        {field('idleSeconds', '유휴 연결 종료 (초)', '300', 'number')}
        {yes('keepalive', 'TCP Keepalive')}
        {!source && field('reconnectMinMs', '재연결 최소 간격 (ms)', '1000', 'number')}
        {!source && field('reconnectMaxMs', '재연결 최대 간격 (ms)', '30000', 'number')}
        {!source && select('health', '상태 확인 방식', 'TCP_HEALTH')}
        {!source && value.health === 'HEARTBEAT' && field('heartbeatRequestHex', 'Heartbeat 요청 (16진수)', '30303030')}
        {!source && value.health === 'HEARTBEAT' && field('heartbeatResponseHex', 'Heartbeat 기대 응답 (16진수)', '30303031')}
      </FormGroup>
    </>
  );
}

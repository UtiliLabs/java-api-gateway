import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import type {CodeGroupId} from '../src/shared/codes/code-book';
import type {HttpFields as Values} from './http-model';

/**
 * HTTP/HTTPS 통신 설정 세부 입력(04 U79 · 02 4.02~4.04).
 *
 * - Server: 요청 한도(본문·헤더)·유휴 종료·허용 IP/CIDR·요청 허용 조건(선택).
 * - Client: 단계별 제한 시간(빈 값 = 통신 정책 상속)·연결 풀·대상 서버 분배·상태 확인(Health)·송신 인증.
 * - 선택 값은 공통 코드(HTTP_VERSION·TARGET_BALANCE·HTTP_HEALTH·HTTP_METHOD·SEND_AUTH)에서만, 비밀·추출 항목은 등록 목록에서 고른다(04 U61).
 * - 방식에 해당하지 않는 칸은 숨기고 저장 시 normalizedHttp가 지운다. 비밀 원문은 입력받지 않는다(자산 ID 참조만).
 * @param source true면 Server(수신), false면 Client(송신)
 * @param secrets [키·인증서 관리]의 '송신 인증 비밀' ID
 * @param extractions [값 추출 관리] 항목 ID(요청 허용 조건 후보)
 */
export function HttpFields({
  source,
  value,
  secrets,
  extractions,
  onChange
}: {
  source: boolean;
  value: Values;
  secrets: readonly string[];
  extractions: readonly string[];
  onChange: (patch: Partial<Values>) => void;
}) {
  const field = (k: keyof Values, label: string, placeholder = '', required = true, type = 'text') => (
    <label key={k}>
      {label}
      <input aria-label={label} aria-required={required} type={type} value={String(value[k])} placeholder={placeholder} onChange={e => onChange({[k]: e.target.value})} />
    </label>
  );
  const select = (k: keyof Values, label: string, group: CodeGroupId, only?: string[]) => (
    <label key={k}>
      {label}
      <select aria-label={label} aria-required="true" value={String(value[k])} onChange={e => onChange({[k]: e.target.value})}>
        <CodeOptions group={group} only={only} />
      </select>
    </label>
  );
  const rules = value.allowRules;
  const setRule = (n: number, p: Partial<Values['allowRules'][number]>) => onChange({allowRules: rules.map((r, i) => (i === n ? {...r, ...p} : r))});
  const needsSecret = ['API_KEY', 'BASIC', 'OAUTH'].includes(value.auth);
  return (
    <div className="rv-stack msg-config http-config">
      <div className="msg-summary">
        <div>
          <b>HTTP {source ? '수신 리스너' : '송신 대상'}</b>
          <small>
            {source
              ? '받은 요청의 Method·경로로 거래를 찾습니다. 한도를 넘는 요청은 본문을 읽기 전에 거절합니다.'
              : '대상 서버로 요청을 전달합니다. 응답 전 제한 시간을 넘으면 결과 불명으로 남기며 자동 재송신하지 않습니다(재시도는 통신 정책).'}
          </small>
        </div>
        <span className="rv-status good">업무 연계 대상</span>
      </div>
      {source ? (
        <>
          <b className="rv-subhead">요청 한도</b>
          <div className="rv-grid three">
            {field('maxBodyBytes', '요청 본문 최대 크기 (바이트)', '10485760', true, 'number')}
            {field('maxHeaderBytes', '요청 헤더 최대 크기 (바이트)', '16384', true, 'number')}
            {field('idleSeconds', '유휴 연결 종료 (초)', '60', true, 'number')}
            {select('version', 'HTTP 버전', 'HTTP_VERSION')}
          </div>
          <b className="rv-subhead">접근 통제</b>
          <label>
            허용 IP/CIDR (선택)
            <textarea
              aria-label="허용 IP/CIDR"
              rows={2}
              value={value.allowCidrs}
              placeholder={'비우면 전체 허용 · 한 줄에 하나\n10.20.0.0/16'}
              onChange={e => onChange({allowCidrs: e.target.value})}
            />
          </label>
          <div className="http-allow">
            <div className="http-allow-head">
              <span>요청 허용 조건 (선택)</span>
              <button type="button" disabled={rules.length >= 8 || !extractions.length} title={!extractions.length ? '[값 추출 관리]에 등록된 항목이 없습니다.' : undefined} onClick={() => onChange({allowRules: [...rules, {item: '', values: ''}]})}>
                ＋ 조건 추가
              </button>
            </div>
            {rules.length ? (
              rules.map((r, n) => (
                <div className="http-allow-row" key={n}>
                  <select aria-label={`허용 조건 ${n + 1} 항목`} aria-required="true" value={r.item} onChange={e => setRule(n, {item: e.target.value})}>
                    <option value="">항목 선택</option>
                    {extractions.map(x => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                  <input aria-label={`허용 조건 ${n + 1} 허용값`} aria-required="true" value={r.values} placeholder="WEB,MOBILE" onChange={e => setRule(n, {values: e.target.value})} />
                  <button type="button" aria-label={`허용 조건 ${n + 1} 삭제`} onClick={() => onChange({allowRules: rules.filter((_, i) => i !== n)})}>
                    삭제
                  </button>
                </div>
              ))
            ) : (
              <small className="rv-caption">미사용 · 모든 요청을 거래 인증·인가로만 판단합니다.</small>
            )}
            {!!rules.length && <small className="rv-caption">같은 줄의 값은 하나만 맞으면 되고(OR), 줄끼리는 모두 맞아야 합니다(AND). 맞지 않으면 403·누락/형식 오류는 400으로 대상에 보내지 않습니다.</small>}
          </div>
        </>
      ) : (
        <>
          <b className="rv-subhead">제한 시간 (비우면 통신 정책 상속)</b>
          <div className="rv-grid three">
            {field('connectMs', '연결 제한 시간 (ms)', '통신 정책 상속', false, 'number')}
            {field('readMs', '응답 읽기 제한 시간 (ms)', '통신 정책 상속', false, 'number')}
            {select('version', 'HTTP 버전', 'HTTP_VERSION')}
          </div>
          <b className="rv-subhead">연결 풀과 분배</b>
          <div className="rv-grid three">
            {field('poolPerServer', '대상 서버별 최대 연결 수', '50', true, 'number')}
            {field('acquireMs', '연결 획득 대기 (ms)', '1000', true, 'number')}
            {field('idleSeconds', '유휴 연결 반납 (초)', '60', true, 'number')}
            {select('balance', '대상 서버 분배', 'TARGET_BALANCE')}
          </div>
          <b className="rv-subhead">상태 확인</b>
          <div className="rv-grid three">
            {select('health', '상태 확인 방식', 'HTTP_HEALTH')}
            {value.health === 'HTTP' && field('healthPath', '검사 경로', '/health')}
            {value.health === 'HTTP' && select('healthMethod', '검사 Method', 'HTTP_METHOD', ['GET', 'HEAD'])}
            {value.health === 'HTTP' && field('healthCodes', '정상 응답 코드', '200-299')}
            {value.health !== 'NONE' && field('healthIntervalSec', '검사 주기 (초)', '10', true, 'number')}
            {value.health !== 'NONE' && field('healthTimeoutMs', '검사 제한 시간 (ms)', '2000', true, 'number')}
            {value.health !== 'NONE' && field('healthFailures', '연속 실패 시 제외 (회)', '3', true, 'number')}
          </div>
          <b className="rv-subhead">송신 인증</b>
          <div className="rv-grid three">
            {select('auth', '송신 인증 방식', 'SEND_AUTH')}
            {value.auth === 'FORWARD' && field('forwardHeaders', '전달할 인증 Header', 'Authorization')}
            {value.auth === 'API_KEY' && field('apiKeyHeader', 'API Key Header 이름', 'X-API-Key')}
            {value.auth === 'BASIC' && field('basicUser', 'Basic 사용자명', 'jag-client')}
            {value.auth === 'OAUTH' && field('oauthTokenUrl', 'Token endpoint', 'https://auth.example.invalid/oauth2/token')}
            {value.auth === 'OAUTH' && field('oauthClientId', 'Client ID', 'jag-gateway')}
            {value.auth === 'OAUTH' && field('oauthScope', 'Scope (선택)', 'orders.write', false)}
            {needsSecret && (
              <label>
                {value.auth === 'API_KEY' ? 'API Key 비밀' : value.auth === 'BASIC' ? '비밀번호 비밀' : 'Client Secret 비밀'}
                <select aria-label="송신 인증 비밀" aria-required="true" value={value.secretRef} onChange={e => onChange({secretRef: e.target.value})}>
                  <option value="">선택</option>
                  {secrets.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <small className="rv-caption">
            {value.auth === 'NONE'
              ? 'mTLS 송신 인증은 위의 전송 보안에서 정합니다.'
              : value.auth === 'FORWARD'
                ? '호출자가 보낸 해당 Header만 대상에 넘깁니다. 그 밖의 인증 Header는 대상에 전달하지 않습니다.'
                : value.auth === 'OAUTH'
                  ? 'client_credentials로 받은 토큰을 만료 전까지 재사용합니다. 업무 요청마다 발급하지 않고, 발급 실패 시 미송신으로 거절합니다.'
                  : '비밀 원문은 [키·인증서 관리]에만 보관되며 화면·로그·엑셀에 다시 보이지 않습니다.'}
          </small>
        </>
      )}
    </div>
  );
}

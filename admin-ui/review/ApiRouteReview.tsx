import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {ApiRouteDraft, Protocol, protocolName, topicNames} from './messaging-model';
import {IdField} from '../src/shared/ui/forms/IdField';
export interface RouteOption {
  id: string;
  name: string;
  protocol: Protocol;
  destination?: string;
  routingKey?: string;
}
export function ApiRouteReview({
  draft,
  sourceOptions,
  targetOptions,
  asyncOptions,
  existingIds = [],
  showIdError,
  onChange
}: {
  draft: ApiRouteDraft;
  sourceOptions: RouteOption[];
  targetOptions: RouteOption[];
  asyncOptions: {id: string; name: string}[];
  existingIds?: readonly string[];
  showIdError?: boolean;
  onChange: (patch: Partial<ApiRouteDraft>) => void;
}) {
  const src = sourceOptions.find(x => x.id === draft.sourceId),
    tgt = targetOptions.find(x => x.id === draft.targetId);
  // 필수 칸은 aria-required로 표시한다(공통 CSS가 * 표시). 최종 검증은 validateRoute·서버.
  const input = (label: string, k: keyof ApiRouteDraft, disabled = false, placeholder = '', required = false) => (
    <label>
      {label}
      <input
        aria-label={label}
        aria-required={required && !disabled}
        value={typeof draft[k] === 'string' ? (draft[k] as string) : ''}
        disabled={disabled}
        placeholder={placeholder}
        onChange={e => onChange({[k]: e.target.value})}
      />
    </label>
  );
  return (
    <div className="rv-stack">
      <div className="rv-grid two">
        <IdField
          screen="apis"
          typeCode="API"
          value={draft.id}
          disabled={draft.mode === '수정'}
          existing={existingIds}
          showError={showIdError}
          onChange={v => onChange({id: v})}
        />
        {input('API 이름', 'name', false, '', true)}
      </div>
      <div className="rv-grid two">
        <section className="rv-edit msg-route">
          <div className="msg-route-head">
            <span className="rv-status good">SRC · 수신</span>
            <strong>{src ? protocolName(src.protocol) : '미선택'}</strong>
          </div>
          <label>
            수신 Adapter
            <select
              aria-label="수신 Adapter"
              aria-required="true"
              value={draft.sourceId}
              onChange={e => {
                const a = sourceOptions.find(x => x.id === e.target.value);
                const names = a?.protocol === 'KAFKA' ? topicNames(a.destination || '') : [a?.destination || ''];
                onChange({
                  sourceId: e.target.value,
                  // 대표 SRC가 바뀌면 중복된 추가 SRC를 빼고, HTTP가 아니면 추가 SRC를 비운다.
                  extraSources:
                    a?.protocol === 'HTTP' ? (draft.extraSources || []).filter(x => x.id !== e.target.value) : [],
                  transferType: 'GENERAL',
                  processingMode: 'SYNC',
                  asyncPolicyRef: '',
                  method: 'POST',
                  sourcePath: a?.protocol !== 'HTTP' && names.length === 1 ? names[0] : '',
                  principalRef: '',
                  matchKind: 'NONE',
                  matchName: '',
                  matchValue: '',
                  priority: '100'
                });
              }}
            >
              <option value="">활성 Adapter 선택</option>
              {sourceOptions.map(x => (
                <option key={x.id} value={x.id}>
                  {x.id} · {protocolName(x.protocol)} · {x.name}
                </option>
              ))}
            </select>
          </label>
          {src?.protocol === 'HTTP' && (
            <div className="multi-src" aria-label="수신 Adapter 목록">
              <div className="multi-src-head">
                <b>수신 Adapter 목록</b>
                <small>같은 API를 여러 수신 Adapter(포트)에서 받을 때 추가합니다. Method·수신 경로는 공통이며 SRC마다 허용 호출 조건을 둘 수 있습니다.</small>
              </div>
              <table className="multi-src-table">
                <thead>
                  <tr>
                    <th>수신 Adapter</th>
                    <th>허용 호출 조건</th>
                    <th aria-label="삭제" />
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <b>{draft.sourceId}</b> <span className="status neutral">대표</span>
                    </td>
                    <td>
                      <input
                        aria-label={`${draft.sourceId} 허용 호출 조건`}
                        value={draft.sourceAllow || ''}
                        placeholder="예: 시스템=SHOP, 채널=WEB (비우면 제한 없음)"
                        onChange={e => onChange({sourceAllow: e.target.value})}
                      />
                    </td>
                    <td />
                  </tr>
                  {(draft.extraSources || []).map((x, n) => (
                    <tr key={n}>
                      <td>
                        <select
                          aria-label={`추가 수신 Adapter ${n + 1}`}
                          value={x.id}
                          onChange={e =>
                            onChange({
                              extraSources: (draft.extraSources || []).map((y, m) => (m === n ? {...y, id: e.target.value} : y))
                            })
                          }
                        >
                          <option value="">HTTP·HTTPS SRC 선택</option>
                          {sourceOptions
                            .filter(o => o.protocol === 'HTTP' && o.id !== draft.sourceId)
                            .map(o => (
                              <option key={o.id} value={o.id}>
                                {o.id} · {o.name}
                              </option>
                            ))}
                        </select>
                      </td>
                      <td>
                        <input
                          aria-label={`추가 수신 Adapter ${n + 1} 허용 호출 조건`}
                          value={x.allow}
                          placeholder="예: 채널=APP (비우면 제한 없음)"
                          onChange={e =>
                            onChange({
                              extraSources: (draft.extraSources || []).map((y, m) => (m === n ? {...y, allow: e.target.value} : y))
                            })
                          }
                        />
                      </td>
                      <td>
                        <button
                          aria-label={`추가 수신 Adapter ${n + 1} 삭제`}
                          onClick={() => onChange({extraSources: (draft.extraSources || []).filter((_, m) => m !== n)})}
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                className="search-add"
                disabled={(draft.extraSources || []).length >= 9}
                onClick={() => onChange({extraSources: [...(draft.extraSources || []), {id: '', allow: ''}]})}
              >
                ＋ 수신 Adapter 추가
              </button>
            </div>
          )}
          {src?.protocol === 'HTTP' ? (
            <div className="rv-fragment">
              <label>
                HTTP Method
                <select
                  aria-label="HTTP Method"
                  aria-required="true"
                  value={draft.method}
                  onChange={e => onChange({method: e.target.value})}
                >
                  <CodeOptions group="HTTP_METHOD" />
                </select>
              </label>
              {input('수신 경로', 'sourcePath', false, '/v1/orders', true)}
            </div>
          ) : (
            src && (
              <div className="rv-fragment">
                <div className="msg-safety">등록된 원천: {src.destination || '원천 설정 확인 필요'}</div>
                {input('메시징 업무 인가 참조', 'principalRef', false, 'AUTH-BUSINESS-01', true)}
                <label>
                  수신 Topic/Queue
                  <select
                    aria-label="수신 Topic/Queue"
                    aria-required="true"
                    value={draft.sourcePath}
                    onChange={e => onChange({sourcePath: e.target.value})}
                  >
                    <option value="">원천 선택</option>
                    {(src.protocol === 'KAFKA' ? topicNames(src.destination || '') : [src.destination || ''])
                      .filter(Boolean)
                      .map(n => (
                        <option key={n}>{n}</option>
                      ))}
                  </select>
                </label>
                <label>
                  경로 조건
                  <select
                    aria-label="경로 조건"
                    value={draft.matchKind || 'NONE'}
                    onChange={e =>
                      onChange({
                        matchKind: e.target.value as ApiRouteDraft['matchKind'],
                        matchName: '',
                        matchValue: '',
                        priority: '100'
                      })
                    }
                  >
                    <CodeOptions group="ROUTE_MATCH" only={['NONE', 'HEADER', src.protocol === 'KAFKA' ? 'KEY' : 'PROPERTY']} />
                  </select>
                </label>
                {draft.matchKind && draft.matchKind !== 'NONE' && (
                  <div className="rv-fragment">
                    {draft.matchKind !== 'KEY' && input('조건 이름', 'matchName')}
                    {input('조건 값', 'matchValue')}
                    {input('우선순위 (작은 값 먼저)', 'priority')}
                  </div>
                )}
                <small>
                  조건을 먼저 평가하고 기본 경로는 마지막에 적용합니다. 미매칭은 승인된 실패 정책으로 처리하며 원본 메시지를
                  처리 완료로 확정하지 않습니다.
                </small>
              </div>
            )
          )}
        </section>
        <section className="rv-edit msg-route">
          <div className="msg-route-head">
            <span className="rv-status pending">TGT · 송신</span>
            <strong>{tgt ? protocolName(tgt.protocol) : '미선택'}</strong>
          </div>
          <label>
            송신 Adapter
            <select
              aria-label="송신 Adapter"
              aria-required="true"
              value={draft.targetId}
              onChange={e => onChange({targetId: e.target.value, targetPath: '', transferType: 'GENERAL'})}
            >
              <option value="">활성 Adapter 선택</option>
              {targetOptions.map(x => (
                <option key={x.id} value={x.id}>
                  {x.id} · {protocolName(x.protocol)} · {x.name}
                </option>
              ))}
            </select>
          </label>
          {tgt?.protocol === 'HTTP'
            ? input('대상 상대 경로', 'targetPath', false, '/orders/create', true)
            : tgt && (
                <div className="msg-safety">
                  등록된 송신 대상: {tgt.destination || '기본 Exchange / 등록 설정'}
                  {tgt.protocol === 'RABBITMQ' && <small> · Routing key: {tgt.routingKey || '(빈 값)'}</small>}
                </div>
              )}
        </section>
      </div>
      {src && tgt && (
        <section className="rv-edit">
          <div className="rv-grid two">
            {src.protocol === 'HTTP' && tgt.protocol === 'HTTP' && (
              <label>
                전송 유형
                <select
                  aria-label="전송 유형"
                  aria-required="true"
                  value={draft.transferType || 'GENERAL'}
                  onChange={e => onChange({transferType: e.target.value as ApiRouteDraft['transferType']})}
                >
                  <CodeOptions group="API_TRANSFER" />
                </select>
              </label>
            )}
            {src.protocol === 'HTTP' ? (
              <label>
                처리 방식
                <select
                  aria-label="처리 방식"
                  aria-required="true"
                  value={draft.processingMode || 'SYNC'}
                  onChange={e =>
                    onChange({processingMode: e.target.value as ApiRouteDraft['processingMode'], asyncPolicyRef: ''})
                  }
                >
                  <CodeOptions group="API_MODE" />
                </select>
              </label>
            ) : (
              <p>메시징 수신: 대상 결과와 안전 기록 확인 후 원천 완료</p>
            )}
            {src.protocol === 'HTTP' && draft.processingMode === 'ASYNC' && (
              <label>
                비동기 정책
                <select
                  aria-label="비동기 정책"
                  aria-required="true"
                  value={draft.asyncPolicyRef || ''}
                  onChange={e => onChange({asyncPolicyRef: e.target.value})}
                >
                  <option value="">활성 정책 선택</option>
                  {asyncOptions.map(x => (
                    <option key={x.id} value={x.id}>
                      {x.id} · {x.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {draft.transferType && draft.transferType !== 'GENERAL' && (
            <small>파일 전송은 동기만 허용하며 본문을 영속 저장하거나 로그에 남기지 않습니다.</small>
          )}
        </section>
      )}
      {src && tgt && (
        <div className="msg-summary">
          <div>
            <b>
              {protocolName(src.protocol)} → {protocolName(tgt.protocol)}
            </b>
            <small>
              {tgt.protocol === 'HTTP'
                ? '승인된 HTTP 응답 기준으로 대상 처리 결과를 판정'
                : 'Broker 수용 확인과 실제 업무 처리 완료를 구분'}
              {src.protocol !== 'HTTP' ? ' · 대상 처리 확정 및 기록 후 원본 메시지 처리 확정(ACK/commit)' : ''}
            </small>
          </div>
        </div>
      )}
      {input('변경 사유', 'description', false, '', true)}
      <p className="rv-caption">
        저장 후 승인·동기화해야 반영됩니다.
      </p>
    </div>
  );
}

import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {ApiRouteDraft, Protocol, protocolName, topicNames} from './messaging-model';
import {IdField} from '../src/shared/ui/forms/IdField';
/**
 * 거래 SRC/TGT 선택지 한 건 = 통신 설정 하나(04 U79). SRC 선택지는 수신 계열, TGT 선택지는 송신 계열 설정만 서버가 준다.
 * 화면은 Adapter → 통신 설정 순서로 **명시적으로** 고르게 하며, 첫 설정이나 전체 설정을 자동으로 쓰지 않는다.
 */
export interface RouteOption {
  id: string;
  name: string;
  /** 통신 설정 내부 키(불변). */
  channel: string;
  /** 통신 설정명(화면 표시). */
  channelName: string;
  /** 통신 기능 표시 이름(Server·Client 등). */
  fnLabel: string;
  protocol: Protocol;
  destination?: string;
  routingKey?: string;
  /** TCP SRC의 접수 확인 응답(16진수). 메시징 대상 거래 등록 가능 여부 판단에 쓴다. */
  ackHex?: string;
}
export function ApiRouteReview({
  draft,
  sourceOptions,
  targetOptions,
  asyncOptions,
  existingIds = [],
  showIdError,
  processOptions = [],
  onProcessSource,
  onChange
}: {
  draft: ApiRouteDraft;
  sourceOptions: RouteOption[];
  targetOptions: RouteOption[];
  asyncOptions: {id: string; name: string}[];
  existingIds?: readonly string[];
  showIdError?: boolean;
  /**
   * 처리 단계가 있는 SRC(파일·DB를 읽어 옴, TCP Polling) 후보(04 U89). 신규 등록에서만 SRC 선택지에 함께 보이며,
   * 고르면 같은 메뉴 안에서 처리 단계 입력으로 이어진다(실시간·배치 유형 선택 단계 없음).
   */
  processOptions?: readonly {ref: string; label: string}[];
  onProcessSource?: (ref: string) => void;
  onChange: (patch: Partial<ApiRouteDraft>) => void;
}) {
  const offerProcess = draft.mode === '등록' && !!onProcessSource && processOptions.length > 0;
  const srcA = sourceOptions.find(x => x.id === draft.sourceId),
    tgtA = targetOptions.find(x => x.id === draft.targetId),
    src = sourceOptions.find(x => x.id === draft.sourceId && x.channel === draft.sourceChannel),
    tgt = targetOptions.find(x => x.id === draft.targetId && x.channel === draft.targetChannel);
  // Adapter 선택지(중복 제거): 고를 수 있는 통신 설정이 하나라도 있는 Adapter만.
  const adapters = (o: RouteOption[]) => o.filter((x, n) => o.findIndex(y => y.id === x.id) === n);
  const extraValue = (x: {id: string; channel?: string}) => (x.id ? x.id + '#' + (x.channel || '') : '');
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
          typeCode="TRX"
          value={draft.id}
          disabled={draft.mode === '수정'}
          existing={existingIds}
          showError={showIdError}
          onChange={v => onChange({id: v})}
        />
        {input('거래 이름', 'name', false, '', true)}
      </div>
      <div className="rv-grid two">
        <section className="rv-edit msg-route">
          <div className="msg-route-head">
            <span className="rv-status good">SRC · 수신</span>
            <strong>{srcA ? protocolName(srcA.protocol) : '미선택'}</strong>
          </div>
          <label>
            SRC Adapter
            <select
              aria-label="수신 Adapter"
              aria-required="true"
              value={draft.sourceId}
              onChange={e => {
                if (e.target.value.startsWith('process:')) {
                  onProcessSource?.(e.target.value.slice('process:'.length));
                  return;
                }
                onChange({
                  sourceId: e.target.value,
                  // Adapter가 바뀌면 통신 설정을 다시 고르게 한다(이전 설정·첫 설정 자동 사용 금지).
                  sourceChannel: '',
                  extraSources: [],
                  transferType: 'GENERAL',
                  processingMode: 'SYNC',
                  asyncPolicyRef: '',
                  method: 'POST',
                  sourcePath: '',
                  principalRef: '',
                  matchKind: 'NONE',
                  matchName: '',
                  matchValue: '',
                  priority: '100'
                });
              }}
            >
              <option value="">활성 Adapter 선택</option>
              {offerProcess ? (
                <>
                  <optgroup label="요청·메시지를 받는 SRC">
                    {adapters(sourceOptions).map(x => (
                      <option key={x.id} value={x.id}>
                        {x.id} · {protocolName(x.protocol)} · {x.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="파일·DB를 읽어 오거나 Polling으로 받아 오는 SRC">
                    {processOptions.map(x => (
                      <option key={x.ref} value={'process:' + x.ref}>
                        {x.label}
                      </option>
                    ))}
                  </optgroup>
                </>
              ) : (
                adapters(sourceOptions).map(x => (
                  <option key={x.id} value={x.id}>
                    {x.id} · {protocolName(x.protocol)} · {x.name}
                  </option>
                ))
              )}
            </select>
            {offerProcess && !draft.sourceId && (
              <span className="id-hint">파일·DB·TCP Polling SRC를 고르면 이 화면에서 처리 단계(SQL·파일·실행 제어) 입력으로 이어집니다. 실행 시각은 [스케줄 관리]에서 정합니다.</span>
            )}
          </label>
          <label>
            SRC 통신 설정
            <select
              aria-label="수신 통신 설정"
              aria-required="true"
              disabled={!srcA}
              title={srcA ? undefined : 'SRC Adapter를 먼저 고르세요.'}
              value={draft.sourceChannel || ''}
              onChange={e => {
                const a = sourceOptions.find(x => x.id === draft.sourceId && x.channel === e.target.value);
                const names = a?.protocol === 'KAFKA' ? topicNames(a.destination || '') : [a?.destination || ''];
                onChange({
                  sourceChannel: e.target.value,
                  // 대표 SRC 설정과 같은 추가 SRC는 뺀다.
                  extraSources: a?.protocol === 'HTTP' ? (draft.extraSources || []).filter(x => !(x.id === draft.sourceId && x.channel === e.target.value)) : [],
                  sourcePath: (a?.protocol === 'KAFKA' || a?.protocol === 'RABBITMQ') && names.length === 1 ? names[0] : a?.protocol === 'HTTP' || a?.protocol === 'TCP' ? draft.sourcePath : ''
                });
              }}
            >
              <option value="">{srcA ? '수신 계열 설정 선택' : 'SRC Adapter 먼저 선택'}</option>
              {sourceOptions
                .filter(x => x.id === draft.sourceId)
                .map(x => (
                  <option key={x.channel} value={x.channel}>
                    {x.channelName} · {x.fnLabel}
                  </option>
                ))}
            </select>
          </label>
          {src?.protocol === 'HTTP' && (
            <div className="multi-src" aria-label="수신 Adapter 목록">
              <div className="multi-src-head">
                <b>SRC 통신 설정 목록</b>
                <small>같은 거래를 여러 Server 설정(포트)에서 받을 때 추가합니다. 다른 Adapter의 설정도, 같은 Adapter의 다른 Server 설정도 고를 수 있습니다. Method·SRC Endpoint는 공통이며 설정마다 허용 호출 조건을 둘 수 있습니다.</small>
              </div>
              <table className="multi-src-table">
                <thead>
                  <tr>
                    <th>SRC 통신 설정</th>
                    <th>허용 호출 조건</th>
                    <th aria-label="삭제" />
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <b>
                        {draft.sourceId} · {src?.channelName}
                      </b>{' '}
                      <span className="status neutral">대표</span>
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
                          value={extraValue(x)}
                          onChange={e => {
                            const [id, channel] = e.target.value.split('#');
                            onChange({
                              extraSources: (draft.extraSources || []).map((y, m) => (m === n ? {...y, id: id || '', channel: channel || ''} : y))
                            });
                          }}
                        >
                          <option value="">HTTP·HTTPS Server 설정 선택</option>
                          {sourceOptions
                            .filter(o => o.protocol === 'HTTP' && !(o.id === draft.sourceId && o.channel === draft.sourceChannel))
                            .map(o => (
                              <option key={o.id + '#' + o.channel} value={o.id + '#' + o.channel}>
                                {o.id} · {o.channelName} ({o.name})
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
                onClick={() => onChange({extraSources: [...(draft.extraSources || []), {id: '', channel: '', allow: ''}]})}
              >
                ＋ SRC 통신 설정 추가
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
              {input('수신 URI', 'sourcePath', false, '/v1/orders', true)}
            </div>
          ) : src?.protocol === 'TCP' ? (
            <div className="rv-fragment">
              <div className="msg-safety">SRC Adapter의 전문 코드 위치에서 읽은 값이 아래 전문 코드와 같으면 이 거래로 보냅니다.</div>
              {input('전문 코드', 'sourcePath', false, '0101', true)}
              {input('TCP 업무 인가 참조', 'principalRef', false, 'AUTH-BUSINESS-01', true)}
              <small>같은 SRC에서 전문 코드는 거래마다 하나만 씁니다. 등록되지 않은 코드는 TGT를 호출하지 않고 거절 응답·기록만 남깁니다.</small>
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
            <strong>{tgtA ? protocolName(tgtA.protocol) : '미선택'}</strong>
          </div>
          <label>
            TGT Adapter
            <select
              aria-label="송신 Adapter"
              aria-required="true"
              value={draft.targetId}
              onChange={e => onChange({targetId: e.target.value, targetChannel: '', targetPath: '', transferType: 'GENERAL'})}
            >
              <option value="">활성 Adapter 선택</option>
              {adapters(targetOptions).map(x => (
                <option key={x.id} value={x.id}>
                  {x.id} · {protocolName(x.protocol)} · {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            TGT 통신 설정
            <select
              aria-label="송신 통신 설정"
              aria-required="true"
              disabled={!tgtA}
              title={tgtA ? undefined : 'TGT Adapter를 먼저 고르세요.'}
              value={draft.targetChannel || ''}
              onChange={e => onChange({targetChannel: e.target.value})}
            >
              <option value="">{tgtA ? '송신 계열 설정 선택' : 'TGT Adapter 먼저 선택'}</option>
              {targetOptions
                .filter(x => x.id === draft.targetId)
                .map(x => (
                  <option key={x.channel} value={x.channel}>
                    {x.channelName} · {x.fnLabel}
                  </option>
                ))}
            </select>
          </label>
          {tgt?.protocol === 'HTTP'
            ? input('대상 URI', 'targetPath', false, '/orders/create', true)
            : tgt?.protocol === 'TCP'
            ? <div className="msg-safety">등록된 TCP 대상으로 요청 프레임을 보내고 같은 연결의 응답 프레임 1건을 받습니다.</div>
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
            ) : src.protocol === 'TCP' ? (
              <p>TCP 수신: 동기 처리 · 대상 결과를 같은 연결의 응답 프레임으로 반환</p>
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
                : tgt.protocol === 'TCP'
                  ? '응답 프레임 수신으로 대상 처리 결과를 판정 · 송신 후 응답 없음은 결과 불명'
                  : 'Broker 수용 확인과 실제 업무 처리 완료를 구분'}
              {src.protocol === 'KAFKA' || src.protocol === 'RABBITMQ' ? ' · 대상 처리 확정 및 기록 후 원본 메시지 처리 확정(ACK/commit)' : ''}
              {src.protocol === 'TCP' && (tgt.protocol === 'KAFKA' || tgt.protocol === 'RABBITMQ') ? ' · Broker 확인 후 SRC의 접수 확인 응답을 반환' : ''}
            </small>
          </div>
        </div>
      )}
      {input('변경 사유', 'description', false, '', true)}
      <p className="rv-caption">
        저장 후 승인·적용해야 반영됩니다.
      </p>
    </div>
  );
}

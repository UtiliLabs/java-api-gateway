import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {ApiRouteDraft, Protocol, protocolName, topicNames} from './messaging-model';
import {FormField, FormSection} from '../src/shared/ui/forms/FormParts';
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
  const input = (label: string, k: keyof ApiRouteDraft, placeholder = '', required = false, hint = '', wide = false) => (
    <label className={wide ? 'wide' : undefined}>
      {label}
      <input
        aria-label={label}
        aria-required={required}
        value={typeof draft[k] === 'string' ? (draft[k] as string) : ''}
        placeholder={placeholder}
        onChange={e => onChange({[k]: e.target.value})}
      />
      {hint && <span className="id-hint">{hint}</span>}
    </label>
  );
  const sourceOption = (x: RouteOption) => (
    <option key={x.id} value={x.id}>
      {x.id} · {protocolName(x.protocol)} · {x.name}
    </option>
  );
  const extras = draft.extraSources || [];
  const setExtra = (n: number, p: Partial<{id: string; channel: string; allow: string}>) => onChange({extraSources: extras.map((y, m) => (m === n ? {...y, ...p} : y))});
  const messaging = src?.protocol === 'KAFKA' || src?.protocol === 'RABBITMQ';
  return (
    <>
      <FormSection title="기본 정보">
        <IdField screen="apis" typeCode="TRX" value={draft.id} disabled={draft.mode === '수정'} existing={existingIds} showError={showIdError} onChange={v => onChange({id: v})} />
        {input('거래 이름', 'name', '', true)}
      </FormSection>
      <FormSection title="수신 (SRC)" caption={srcA && protocolName(srcA.protocol)}>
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
            <option value="">선택하세요</option>
            {offerProcess ? (
              <>
                <optgroup label="요청·메시지를 받는 SRC">{adapters(sourceOptions).map(sourceOption)}</optgroup>
                <optgroup label="파일·DB를 읽어 오거나 Polling으로 받아 오는 SRC">
                  {processOptions.map(x => (
                    <option key={x.ref} value={'process:' + x.ref}>
                      {x.label}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              adapters(sourceOptions).map(sourceOption)
            )}
          </select>
          {offerProcess && !draft.sourceId && <span className="id-hint">파일·DB·TCP Polling SRC를 고르면 처리 단계(SQL·파일·실행 제어) 입력으로 이어집니다.</span>}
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
                extraSources: a?.protocol === 'HTTP' ? extras.filter(x => !(x.id === draft.sourceId && x.channel === e.target.value)) : [],
                sourcePath: (a?.protocol === 'KAFKA' || a?.protocol === 'RABBITMQ') && names.length === 1 ? names[0] : a?.protocol === 'HTTP' || a?.protocol === 'TCP' ? draft.sourcePath : ''
              });
            }}
          >
            <option value="">{srcA ? '선택하세요' : 'SRC Adapter 먼저 선택'}</option>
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
          <>
            <label>
              HTTP Method
              <select aria-label="HTTP Method" aria-required="true" value={draft.method} onChange={e => onChange({method: e.target.value})}>
                <CodeOptions group="HTTP_METHOD" />
              </select>
            </label>
            {input('수신 URI', 'sourcePath', '/v1/orders', true)}
            <label className="wide">
              허용 호출 조건
              <input
                aria-label={`${draft.sourceId} 허용 호출 조건`}
                value={draft.sourceAllow || ''}
                placeholder="예: 시스템=SHOP, 채널=WEB (비우면 제한 없음)"
                onChange={e => onChange({sourceAllow: e.target.value})}
              />
            </label>
            <FormField name="추가 SRC 통신 설정" wide>
              {extras.map((x, n) => (
                <div className="form-line" key={n}>
                  <select
                    aria-label={`추가 수신 Adapter ${n + 1}`}
                    value={extraValue(x)}
                    onChange={e => {
                      const [id, channel] = e.target.value.split('#');
                      setExtra(n, {id: id || '', channel: channel || ''});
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
                  <input aria-label={`추가 수신 Adapter ${n + 1} 허용 호출 조건`} value={x.allow} placeholder="허용 호출 조건 (비우면 제한 없음)" onChange={e => setExtra(n, {allow: e.target.value})} />
                  <button type="button" aria-label={`추가 수신 Adapter ${n + 1} 삭제`} onClick={() => onChange({extraSources: extras.filter((_, m) => m !== n)})}>
                    삭제
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="form-add"
                disabled={extras.length >= 9}
                title={extras.length >= 9 ? '추가 SRC는 9개까지입니다.' : undefined}
                onClick={() => onChange({extraSources: [...extras, {id: '', channel: '', allow: ''}]})}
              >
                ＋ SRC 통신 설정 추가
              </button>
              {!extras.length && <span className="id-hint">같은 거래를 여러 Server 설정에서 받을 때만 추가합니다.</span>}
            </FormField>
          </>
        )}
        {src?.protocol === 'TCP' && (
          <>
            {input('전문 코드', 'sourcePath', '0101', true, '받은 전문의 코드가 이 값이면 이 거래로 처리합니다.')}
            {input('TCP 업무 인가 참조', 'principalRef', 'AUTH-BUSINESS-01', true)}
          </>
        )}
        {src && messaging && (
          <>
            <label>
              수신 Topic/Queue
              <select aria-label="수신 Topic/Queue" aria-required="true" value={draft.sourcePath} onChange={e => onChange({sourcePath: e.target.value})}>
                <option value="">선택하세요</option>
                {(src.protocol === 'KAFKA' ? topicNames(src.destination || '') : [src.destination || ''])
                  .filter(Boolean)
                  .map(n => (
                    <option key={n}>{n}</option>
                  ))}
              </select>
            </label>
            {input('메시징 업무 인가 참조', 'principalRef', 'AUTH-BUSINESS-01', true)}
            <label>
              경로 조건
              <select
                aria-label="경로 조건"
                value={draft.matchKind || 'NONE'}
                onChange={e => onChange({matchKind: e.target.value as ApiRouteDraft['matchKind'], matchName: '', matchValue: '', priority: '100'})}
              >
                <CodeOptions group="ROUTE_MATCH" only={['NONE', 'HEADER', src.protocol === 'KAFKA' ? 'KEY' : 'PROPERTY']} />
              </select>
            </label>
            {draft.matchKind && draft.matchKind !== 'NONE' && (
              <>
                {draft.matchKind !== 'KEY' && input('조건 이름', 'matchName')}
                {input('조건 값', 'matchValue')}
                {input('우선순위 (작은 값 먼저)', 'priority')}
              </>
            )}
          </>
        )}
      </FormSection>
      <FormSection title="송신 (TGT)" caption={tgtA && protocolName(tgtA.protocol)}>
        <label>
          TGT Adapter
          <select
            aria-label="송신 Adapter"
            aria-required="true"
            value={draft.targetId}
            onChange={e => onChange({targetId: e.target.value, targetChannel: '', targetPath: '', transferType: 'GENERAL'})}
          >
            <option value="">선택하세요</option>
            {adapters(targetOptions).map(sourceOption)}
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
            <option value="">{tgtA ? '선택하세요' : 'TGT Adapter 먼저 선택'}</option>
            {targetOptions
              .filter(x => x.id === draft.targetId)
              .map(x => (
                <option key={x.channel} value={x.channel}>
                  {x.channelName} · {x.fnLabel}
                </option>
              ))}
          </select>
        </label>
        {tgt?.protocol === 'HTTP' && input('대상 URI', 'targetPath', '/orders/create', true, '', true)}
        {tgt && tgt.protocol !== 'HTTP' && tgt.protocol !== 'TCP' && (
          <label className="wide">
            송신 대상
            <input aria-label="송신 대상" readOnly disabled value={(tgt.destination || '기본 Exchange') + (tgt.protocol === 'RABBITMQ' ? ` · Routing key ${tgt.routingKey || '(빈 값)'}` : '')} />
          </label>
        )}
      </FormSection>
      {src && tgt && (
        <FormSection
          title="처리"
          note={
            draft.transferType && draft.transferType !== 'GENERAL'
              ? '파일 전송은 동기로만 처리하며 본문은 저장하거나 로그에 남기지 않습니다.'
              : tgt.protocol === 'TCP'
                ? '보낸 뒤 응답이 없으면 결과 불명으로 남기고 자동으로 다시 보내지 않습니다.'
                : messaging
                  ? '대상 처리 결과를 기록한 뒤 원본 메시지를 처리 완료로 확정합니다.'
                  : undefined
          }
        >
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
                onChange={e => onChange({processingMode: e.target.value as ApiRouteDraft['processingMode'], asyncPolicyRef: ''})}
              >
                <CodeOptions group="API_MODE" />
              </select>
            </label>
          ) : (
            <label>
              처리 방식
              <input aria-label="처리 방식" readOnly disabled value={src.protocol === 'TCP' ? '동기 · 같은 연결로 응답' : '메시지 수신 · 대상 확인 후 완료'} />
            </label>
          )}
          {src.protocol === 'HTTP' && draft.processingMode === 'ASYNC' && (
            <label>
              비동기 정책
              <select aria-label="비동기 정책" aria-required="true" value={draft.asyncPolicyRef || ''} onChange={e => onChange({asyncPolicyRef: e.target.value})}>
                <option value="">선택하세요</option>
                {asyncOptions.map(x => (
                  <option key={x.id} value={x.id}>
                    {x.id} · {x.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </FormSection>
      )}
    </>
  );
}

/** 거래 저장에 필요한 변경 사유(승인자가 보는 문장). 모든 섹션 뒤, 저장 버튼 바로 위에 둔다. */
export function ApiReasonField({draft, onChange}: {draft: ApiRouteDraft; onChange: (patch: Partial<ApiRouteDraft>) => void}) {
  return (
    <FormSection title="변경 사유">
      <label className="wide">
        변경 사유
        <input aria-label="변경 사유" aria-required="true" value={draft.description} placeholder="승인자가 볼 변경 이유" onChange={e => onChange({description: e.target.value})} />
      </label>
    </FormSection>
  );
}

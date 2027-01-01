import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
import {FormBox, FormField, FormGroup, FormResult} from '../src/shared/ui/forms/FormParts';
import {Section} from '../src/shared/ui/pages/Section';
import {
  VirtualConfig,
  VirtualBody,
  newBody,
  newVirtual,
  previewFlow,
  virtualFlow,
  validateVirtual,
  VirtualAuthority,
  virtualGate
} from './virtual-response-model';
type Props = {
  value?: VirtualConfig;
  onChange: (v: VirtualConfig) => void;
  authority: VirtualAuthority;
  source: string;
  transfer: string;
  processing: string;
  method: string;
  clients: readonly string[];
};
/** 거래 등록의 가상 응답(비운영 전용, 04 U92). 켜면 실제 TGT를 부르지 않고 여기서 정한 응답을 돌려준다. */
export class VirtualResponseEditor extends React.Component<Props, {sample: string; result: string}> {
  state = {sample: '{}', result: ''};
  render() {
    const {value, onChange, authority, source, transfer, processing, method, clients} = this.props;
    const v = value || newVirtual();
    const flow = virtualFlow(source, transfer, processing);
    const blocked = virtualGate(authority) || (!flow ? 'SRC와 처리 방식을 먼저 고르세요.' : null);
    const statusLabel = source === 'HTTP' ? 'HTTP 상태 코드' : '모의 상태 코드';
    const {sample, result} = this.state;
    const setResult = (result: string) => this.setState({result});
    const change = (p: Partial<VirtualConfig>) => {
      setResult('');
      onChange({...v, ...p});
    };
    /** 응답 한 벌의 입력 표(기본 응답·조건별 응답 공통). */
    const bodyFields = (b: VirtualBody, update: (p: Partial<VirtualBody>) => void, prefix: string) => (
      <>
        <label>
          {statusLabel}
          <input aria-label={prefix + ' ' + statusLabel} aria-required="true" inputMode="numeric" value={b.status} onChange={e => update({status: e.target.value})} />
        </label>
        <label>
          Content-Type
          <select aria-label={prefix + ' Content-Type'} value={b.contentType} onChange={e => update({contentType: e.target.value})}>
            <CodeOptions group="CONTENT_TYPE" by="name" />
          </select>
        </label>
        <label>
          인코딩
          <select aria-label={prefix + ' 인코딩'} value={b.charset} onChange={e => update({charset: e.target.value})}>
            <CodeOptions group="CHARSET" by="name" only={['UTF_8']} />
          </select>
        </label>
        <label>
          응답 지연 (ms)
          <input aria-label={prefix + ' 응답 지연'} aria-required="true" inputMode="numeric" value={b.delayMs} onChange={e => update({delayMs: e.target.value})} />
        </label>
        <label className="check-field wide">
          시간 초과로 응답
          <input type="checkbox" aria-label="Timeout 모의 처리" checked={b.timeout} onChange={e => update({timeout: e.target.checked})} />
        </label>
        {(source === 'HTTP' || !!b.headers) && (
          <label className="wide">
            응답 Header
            <textarea aria-label={prefix + ' 응답 Header'} rows={2} placeholder="이름: 값 (한 줄에 하나)" value={b.headers} onChange={e => update({headers: e.target.value})} />
          </label>
        )}
        <label className="wide">
          응답 데이터
          <textarea aria-label={prefix + ' 응답 데이터'} rows={4} value={b.body} onChange={e => update({body: e.target.value})} />
        </label>
        <FormField name="요청 추출값 연결" wide>
          {b.bindings.map((x, i) => (
            <div key={i} className="form-line">
              <input
                aria-label={prefix + ' 추출 항목 ' + (i + 1)}
                placeholder="추출 항목 ID"
                value={x.item}
                onChange={e => update({bindings: b.bindings.map((z, j) => (j === i ? {...z, item: e.target.value} : z))})}
              />
              <input
                aria-label={prefix + ' JSON 필드 ' + (i + 1)}
                placeholder="JSON 필드"
                value={x.field}
                onChange={e => update({bindings: b.bindings.map((z, j) => (j === i ? {...z, field: e.target.value} : z))})}
              />
              <button type="button" onClick={() => update({bindings: b.bindings.filter((_, j) => j !== i)})}>
                연결 삭제
              </button>
            </div>
          ))}
          <button type="button" className="form-add" disabled={b.bindings.length >= 32} title={b.bindings.length >= 32 ? '값 연결은 최대 32개입니다.' : undefined} onClick={() => update({bindings: [...b.bindings, {item: '', field: ''}]})}>
            ＋ 값 연결
          </button>
        </FormField>
      </>
    );
    return (
      <Section title="가상 응답" caption="비운영 전용 · 켜면 실제 TGT를 부르지 않습니다.">
        <div className="form-grid virtual-response">
          <label className="check-field wide">
            가상 응답 사용
            <input
              aria-label="가상 응답 사용"
              type="checkbox"
              checked={v.enabled}
              disabled={!!blocked && !v.enabled}
              title={blocked || undefined}
              onChange={e => change({enabled: e.target.checked})}
            />
            {blocked && (
              <span className="id-hint" role="status">
                {blocked}
              </span>
            )}
          </label>
          {v.enabled && (
            <FormField name="허용 Client" wide required>
              {clients.length ? (
                <div className="form-checks">
                  {clients.map(c => (
                    <label key={c}>
                      <input type="checkbox" checked={v.clients.includes(c)} onChange={e => change({clients: e.target.checked ? [...v.clients, c] : v.clients.filter(x => x !== c)})} /> {c}
                    </label>
                  ))}
                </div>
              ) : (
                <span className="field-error">가상 응답을 허용한 Client가 없습니다. [Client 관리]에서 먼저 허용하세요.</span>
              )}
            </FormField>
          )}
        </div>
        {v.enabled && (
          <>
            <FormBox label="기본 응답" title={flow?.kind === 'async' ? '최종 결과 · 기본 응답' : '기본 응답'}>
              <div className="form-grid">{bodyFields(v.defaultResponse, p => change({defaultResponse: {...v.defaultResponse, ...p}}), '기본')}</div>
            </FormBox>
            {v.rules.map((r, i) => (
              <FormBox
                key={i}
                label={`조건 ${i + 1}`}
                title={`조건 ${i + 1}`}
                actions={
                  <button type="button" onClick={() => change({rules: v.rules.filter((_, j) => j !== i)})}>
                    조건 삭제
                  </button>
                }
              >
                <div className="form-grid">
                  <label>
                    요청 추출 항목
                    <input aria-required="true" value={r.item} onChange={e => change({rules: v.rules.map((x, j) => (j === i ? {...x, item: e.target.value} : x))})} />
                  </label>
                  <label>
                    정확 일치 값
                    <input aria-required="true" value={r.equals} onChange={e => change({rules: v.rules.map((x, j) => (j === i ? {...x, equals: e.target.value} : x))})} />
                  </label>
                </div>
                <FormGroup title="응답">
                  {bodyFields(r.response, p => change({rules: v.rules.map((x, j) => (j === i ? {...x, response: {...x.response, ...p}} : x))}), '조건 ' + (i + 1))}
                </FormGroup>
              </FormBox>
            ))}
            <div>
              <button type="button" className="form-add" disabled={v.rules.length >= 32} title={v.rules.length >= 32 ? '조건별 응답은 최대 32개입니다.' : undefined} onClick={() => change({rules: [...v.rules, {item: '', equals: '', response: newBody()}]})}>
                ＋ 조건별 응답
              </button>
            </div>
            <FormBox
              label="응답 미리보기"
              title="응답 미리보기"
              actions={
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const e = validateVirtual(v, authority, source, transfer, processing, method, clients);
                      if (e) throw Error(e);
                      if (new TextEncoder().encode(sample).length > 1048576) throw Error('샘플은 1MB까지 쓸 수 있습니다.');
                      const s = JSON.parse(sample);
                      if (!s || typeof s !== 'object' || Array.isArray(s)) throw Error('JSON 객체를 입력하세요.');
                      setResult(JSON.stringify(previewFlow(v, s, method, source, transfer, processing), null, 2));
                    } catch (e) {
                      setResult(e instanceof Error ? e.message : String(e));
                    }
                  }}
                >
                  응답 유효성 검증 및 미리보기
                </button>
              }
            >
              <div className="form-grid">
                <label className="wide">
                  요청 추출값 예시 (JSON)
                  <textarea
                    aria-label="요청 추출값 샘플"
                    aria-required="true"
                    rows={3}
                    value={sample}
                    onChange={e => this.setState({sample: e.target.value, result: ''})}
                  />
                </label>
              </div>
              <FormResult text={result} label="가상 응답 미리보기 결과" />
            </FormBox>
          </>
        )}
        {v.enabled && blocked && <Feedback kind="warning">{blocked}</Feedback>}
      </Section>
    );
  }
}

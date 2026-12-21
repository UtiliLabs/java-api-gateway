import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {
  VirtualConfig,
  VirtualBody,
  newBody,
  newVirtual,
  previewVirtual,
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
export class VirtualResponseEditor extends React.Component<Props, {sample: string; result: string}> {
  state = {sample: '{}', result: ''};
  render() {
    const {value, onChange, authority, source, transfer, processing, method, clients} = this.props;
    const v = value || newVirtual();
    const blocked =
      virtualGate(authority) ||
      (source !== 'HTTP' || transfer !== 'GENERAL' || processing !== 'SYNC'
        ? '일반 동기 HTTP 응답 계약만 현재 확인 가능합니다.'
        : null);
    const {sample, result} = this.state;
    const setSample = (sample: string) => this.setState({sample});
    const setResult = (result: string) => this.setState({result});
    const change = (p: Partial<VirtualConfig>) => {
      setResult('');
      onChange({...v, ...p});
    };
    const bodyEditor = (b: VirtualBody, update: (p: Partial<VirtualBody>) => void, prefix: string) => (
      <div className="rv-grid two">
        <label>
          HTTP 상태 코드
          <input
            aria-label={prefix + ' HTTP 상태 코드'}
            value={b.status}
            onChange={e => update({status: e.target.value})}
          />
        </label>
        <label>
          Content-Type
          <select
            aria-label={prefix + ' Content-Type'}
            value={b.contentType}
            onChange={e => update({contentType: e.target.value})}
          >
            <CodeOptions group="CONTENT_TYPE" by="name" />
          </select>
        </label>
        <label>
          인코딩
          <select aria-label={prefix + ' 인코딩'} value={b.charset} onChange={e => update({charset: e.target.value})}>
            <CodeOptions group="CHARSET" by="name" />
          </select>
        </label>
        <label>
          응답 지연(ms)
          <input
            aria-label={prefix + ' 응답 지연'}
            value={b.delayMs}
            onChange={e => update({delayMs: e.target.value})}
          />
        </label>
        <label className="rv-check">
          <input type="checkbox" checked={b.timeout} onChange={e => update({timeout: e.target.checked})} />
          Timeout 모의 처리
        </label>
        <label className="rv-wide">
          응답 Header (이름: 값, 한 줄씩)
          <textarea
            aria-label={prefix + ' 응답 Header'}
            rows={2}
            value={b.headers}
            onChange={e => update({headers: e.target.value})}
          />
        </label>
        <label className="rv-wide">
          응답 데이터
          <textarea
            aria-label={prefix + ' 응답 데이터'}
            rows={4}
            value={b.body}
            onChange={e => update({body: e.target.value})}
          />
        </label>
        <div className="rv-wide">
          <b>요청 추출값 연결</b>
          {b.bindings.map((x, i) => (
            <div key={i} className="rv-grid two">
              <label>
                추출 항목 ID
                <input
                  aria-label={prefix + ' 추출 항목 ' + (i + 1)}
                  value={x.item}
                  onChange={e =>
                    update({bindings: b.bindings.map((z, j) => (j === i ? {...z, item: e.target.value} : z))})
                  }
                />
              </label>
              <label>
                JSON 필드
                <input
                  aria-label={prefix + ' JSON 필드 ' + (i + 1)}
                  value={x.field}
                  onChange={e =>
                    update({bindings: b.bindings.map((z, j) => (j === i ? {...z, field: e.target.value} : z))})
                  }
                />
              </label>
              <button onClick={() => update({bindings: b.bindings.filter((_, j) => j !== i)})}>연결 삭제</button>
            </div>
          ))}
          <button
            disabled={b.bindings.length >= 32}
            onClick={() => update({bindings: [...b.bindings, {item: '', field: ''}]})}
          >
            ＋ 값 연결
          </button>
        </div>
      </div>
    );
    return (
      <section className="rv-panel virtual-response">
        <header className="rv-panel-head">
          <div>
            <h3>가상 응답</h3>
            <p>허용된 비운영 Client에 실제 TGT 호출 대신 응답을 반환합니다.</p>
          </div>
          <span className={'rv-status ' + (v.enabled ? 'pending' : 'good')}>{v.enabled ? '사용' : '미사용'}</span>
        </header>
        <label className="rv-check">
          <input
            aria-label="가상 응답 사용"
            type="checkbox"
            checked={v.enabled}
            disabled={!!blocked && !v.enabled}
            onChange={e => change({enabled: e.target.checked})}
          />
          가상 응답 사용
        </label>
        {blocked && (
          <div className="rv-alert" role="status">
            {blocked}
          </div>
        )}
        {v.enabled && (
          <div className="rv-stack">
            <div className="rv-edit">
              <b>허용 Client</b>
              <p>환경: {authority.registered || '미확인'} · 실제 TGT 경로 유지 · 미허용 접근 차단</p>
              {clients.length ? (
                clients.map(c => (
                  <label className="rv-check" key={c}>
                    <input
                      type="checkbox"
                      checked={v.clients.includes(c)}
                      onChange={e =>
                        change({clients: e.target.checked ? [...v.clients, c] : v.clients.filter(x => x !== c)})
                      }
                    />
                    {c}
                  </label>
                ))
              ) : (
                <div className="rv-alert">가상 응답 권한이 확인된 Client 없음</div>
              )}
            </div>
            <div className="rv-edit">
              <h4>기본 응답</h4>
              {bodyEditor(v.defaultResponse, p => change({defaultResponse: {...v.defaultResponse, ...p}}), '기본')}
            </div>
            {v.rules.map((r, i) => (
              <div className="rv-edit" key={i}>
                <h4>조건 {i + 1}</h4>
                <div className="rv-grid two">
                  <label>
                    요청 추출 항목
                    <input
                      value={r.item}
                      onChange={e =>
                        change({rules: v.rules.map((x, j) => (j === i ? {...x, item: e.target.value} : x))})
                      }
                    />
                  </label>
                  <label>
                    정확 일치 값
                    <input
                      value={r.equals}
                      onChange={e =>
                        change({rules: v.rules.map((x, j) => (j === i ? {...x, equals: e.target.value} : x))})
                      }
                    />
                  </label>
                </div>
                {bodyEditor(
                  r.response,
                  p => change({rules: v.rules.map((x, j) => (j === i ? {...x, response: {...x.response, ...p}} : x))}),
                  '조건 ' + (i + 1)
                )}
                <button onClick={() => change({rules: v.rules.filter((_, j) => j !== i)})}>조건 삭제</button>
              </div>
            ))}
            <button
              disabled={v.rules.length >= 32}
              onClick={() => change({rules: [...v.rules, {item: '', equals: '', response: newBody()}]})}
            >
              ＋ 조건별 응답
            </button>
            <div className="rv-edit">
              <h4>응답 미리보기</h4>
              <label>
                요청 추출값 샘플(JSON)
                <textarea
                  aria-label="요청 추출값 샘플"
                  rows={3}
                  value={sample}
                  onChange={e => {
                    setSample(e.target.value);
                    setResult('');
                  }}
                />
              </label>
              <button
                onClick={() => {
                  try {
                    const e = validateVirtual(v, authority, source, transfer, processing, method, clients);
                    if (e) throw Error(e);
                    if (new TextEncoder().encode(sample).length > 1048576) throw Error('샘플 크기 상한 초과');
                    const s = JSON.parse(sample);
                    if (!s || typeof s !== 'object' || Array.isArray(s)) throw Error('JSON 객체를 입력하세요.');
                    setResult(JSON.stringify(previewVirtual(v, s, method), null, 2));
                  } catch (e) {
                    setResult(String(e));
                  }
                }}
              >
                응답 유효성 검증 및 미리보기
              </button>
              {result && (
                <pre role="status" style={{whiteSpace: 'pre-wrap', overflowWrap: 'anywhere'}}>
                  {result}
                </pre>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }
}

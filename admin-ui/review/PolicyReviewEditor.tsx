import {IdField} from '../src/shared/ui/forms/IdField';
import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import type {CodeGroupId} from '../src/shared/codes/code-book';
import {
  PolicyRoute,
  PolicyDraft,
  Fields,
  labels,
  ruleDefaults,
  validatePolicy,
  previewPolicy,
  celOf,
  parseTerms,
  formatTerms,
  noValueOps,
  type Term
} from './policy-review-model';
import {Feedback} from '../src/shared/ui/feedback/Feedback';
/** 선택 값 원천: 공통 코드 그룹 ID 또는 등록된 항목 목록(값을 화면에 적지 않는다, 04 U61). */
type Choices = CodeGroupId | readonly string[];
/** 유형이 하나뿐인 정책 메뉴의 ID 유형 코드(04 U50). 입력 칸 앞에 고정 표시한다. */
const policyTypeCode: Readonly<Record<string, string>> = {'value-validation': 'VAL', 'value-assignment': 'FWD', 'response-mapping': 'RSP', 'traffic-control': 'TRF'};
interface Props {
  kind: PolicyRoute;
  draft: PolicyDraft;
  mode: '등록' | '수정' | '복사등록';
  revision: number;
  references: number;
  onDirty: () => void;
  onCancel: () => void;
  /** 화면 위쪽에 이미 목록 복귀 링크가 있으면 머리말의 [목록으로]를 숨긴다(같은 위치 복귀 버튼 하나만, 하단 [취소]는 유지). */
  hideBack?: boolean;
  onSave: (draft: PolicyDraft, mode?: 'save' | 'request' | 'instant') => void;
  /** 저장 버튼 묶음(역할별 [저장 후 즉시 승인]·[저장 후 승인 신청], 04 U54). 없으면 [후보 저장 확인]만 보인다. */
  actions?: (run: (mode: 'save' | 'request' | 'instant') => void) => React.ReactNode;
  /** 사용 가능한 값 추출 항목. rules는 샘플 시험에서 같은 추출 정의를 재사용하기 위한 추출 위치다. */
  items: {id: string; direction: string; rules?: readonly Fields[]}[];
  /** 같은 정책 유형의 기존 ID(중복·다음 번호 안내). */
  existingIds?: readonly string[];
}
interface State {
  draft: PolicyDraft;
  errors: string[];
  validated: boolean;
  preview: string;
}
/** Review-only form: common visual pieces, explicitly composed domain fields. The real server must validate/compile. */
export class PolicyReviewEditor extends React.Component<Props, State> {
  state: State = {draft: this.props.draft, errors: [], validated: false, preview: ''};
  private change = (patch: Partial<PolicyDraft>) => {
    this.props.onDirty();
    this.setState(s => ({draft: {...s.draft, ...patch}, validated: false, errors: [], preview: ''}));
  };
  private field = (key: string, value: string) => {
    const fields = {...this.state.draft.fields, [key]: value};
    if (key === 'scope') fields.target = '';
    if (key === 'retry' && value === '0') {
      fields.idempotency = '';
      fields.backoff = '100';
    }
    this.change({fields});
  };
  private rule = (index: number, key: string, value: string) => {
    const a = this.state.draft.rules.map((x, i) => (i === index ? {...x, [key]: value} : x));
    if (key === 'source' && this.props.kind === 'value-assignment') {
      a[index].item = '';
      a[index].fixed = '';
    }
    if (key === 'destination' && this.props.kind === 'value-assignment') {
      a[index].action = 'SET';
      a[index].selector = '';
      a[index].item = '';
      a[index].fixed = '';
      a[index].source = '등록 항목';
    }
    if (key === 'source' && this.props.kind === 'value-extraction') {
      const base = ruleDefaults(this.props.kind);
      a[index] = {...base, source: value, missing: a[index].missing, multiple: a[index].multiple};
    }
    this.change({rules: a});
  };
  private move = (i: number, delta: number) => {
    const a = [...this.state.draft.rules];
    [a[i], a[i + delta]] = [a[i + delta], a[i]];
    this.change({rules: a});
  };
  private input = (
    name: string,
    value: string,
    onChange: (v: string) => void,
    options?: Choices,
    only?: readonly string[],
    disabled = false,
    required = false
  ) => (
    <label>
      {name}
      {options ? (
        <select aria-label={name} aria-required={required && !disabled} disabled={disabled} value={value} onChange={e => onChange(e.target.value)}>
          {typeof options === 'string' ? (
            <CodeOptions group={options} by="name" only={only} />
          ) : (
            options.map(o => (
              <option value={o} key={o}>
                {o || '선택'}
              </option>
            ))
          )}
        </select>
      ) : (
        <input aria-label={name} aria-required={required && !disabled} disabled={disabled} value={value} onChange={e => onChange(e.target.value)} />
      )}
    </label>
  );
  private f = (key: string, name: string, options?: Choices, only?: readonly string[]) =>
    this.input(name, this.state.draft.fields[key] || '', v => this.field(key, v), options, only);
  private r = (index: number, key: string, name: string, options?: Choices, only?: readonly string[]) =>
    this.input(name, this.state.draft.rules[index][key] || '', v => this.rule(index, key, v), options, only);
  /** 현재 방향의 사용 가능한 값 추출 항목 ID. */
  private itemIds = () => this.props.items.filter(x => x.direction === this.state.draft.direction).map(x => x.id);
  /** 복합 조건 편집기: 항목·비교·값 줄을 2~5개 두고 모두/하나 이상 만족을 고른다(CEL 직접 작성 없음). */
  private termsEditor = (r: Fields, i: number) => {
    const terms: Term[] = parseTerms(r.terms);
    const set = (next: Term[]) => this.rule(i, 'terms', formatTerms(next));
    const edit = (j: number, patch: Partial<Term>) => set(terms.map((t, k) => (k === j ? {...t, ...patch} : t)));
    return (
      <div className="rv-wide rv-terms" role="group" aria-label={`규칙 ${i + 1} 복합 조건`}>
        {this.r(i, 'logic', '조건 결합', 'LOGIC_OP')}
        {terms.map((t, j) => (
          <div className="rv-grid three" key={j}>
            {this.input(`조건 ${j + 1} 항목`, t.item, v => edit(j, {item: v}), ['', ...this.itemIds()])}
            {this.input(`조건 ${j + 1} 비교`, t.op, v => edit(j, {op: v, value: noValueOps.includes(v) ? '' : t.value}), 'COMPARE_OP')}
            <div className="rv-actions">
              {!noValueOps.includes(t.op) && this.input(`조건 ${j + 1} 값`, t.value, v => edit(j, {value: v}))}
              <button aria-label={`조건 ${j + 1} 제거`} onClick={() => set(terms.filter((_, k) => k !== j))}>
                제거
              </button>
            </div>
          </div>
        ))}
        <button disabled={terms.length >= 5} title={terms.length >= 5 ? '복합 조건은 5줄까지입니다.' : undefined} onClick={() => set([...terms, {item: '', op: '같음', value: ''}])}>
          ＋ 조건 추가
        </button>
      </div>
    );
  };
  private refField = (index: number) =>
    this.r(index, 'item', '등록 값 추출 항목', [
      '',
      ...this.props.items.filter(x => x.direction === this.state.draft.direction).map(x => x.id)
    ]);
  private area = (name: string, value: string, onChange: (v: string) => void, required = false) => (
    <label className="rv-wide">
      {name}
      <textarea aria-label={name} aria-required={required} rows={3} value={value} onChange={e => onChange(e.target.value)} />
    </label>
  );
  private section = (title: string, desc: string, children: React.ReactNode) => (
    <section className="rv-panel">
      <header className="rv-panel-head">
        <div>
          <h3>{title}</h3>
          <p>{desc}</p>
        </div>
      </header>
      {children}
    </section>
  );
  private fields = () => {
    const d = this.state.draft,
      k = this.props.kind,
      f = d.fields;
    return k === 'value-extraction' ? (
      this.section(
        '추출 조건',
        '하나의 논리 항목에 여러 추출 위치를 순서대로 지정합니다.',
        <div className="rv-grid three">
          {this.f('type', '값 타입', 'VALUE_TYPE')}
          {this.f('maxLength', '최대 길이')}
          {this.f('required', '필수 여부', 'VALUE_REQUIRED')}
          {this.f('sensitivity', '민감도', 'VALUE_SENSITIVITY')}
          {this.f('purpose', '허용 용도 (대표 선택 예시)', 'VALUE_PURPOSE')}
          {this.f('override', '거래별 재정의', 'OVERRIDE_RULE')}
        </div>
      )
    ) : k === 'value-validation' ? (
      this.section(
        '검증 기준',
        '명령코드 항목을 고르면 규칙마다 적용할 명령코드를 정합니다. HTTP Header·TCP 전문 헤더·메시지 속성 어디서 읽든 값 추출 항목 하나로 같게 다룹니다. 조건은 고르기만 하면 CEL이 자동으로 만들어집니다.',
        <div className="rv-fragment">
          <div className="rv-grid two">
            {this.input(
              '명령코드 항목',
              f.commandItem || '',
              v => {
                this.field('commandItem', v);
                if (!v) this.change({fields: {...this.state.draft.fields, commandItem: ''}, rules: this.state.draft.rules.map(r => ({...r, commands: ''}))});
              },
              ['', ...this.itemIds()]
            )}
            {this.f('sampleProtocol', '샘플 프로토콜', 'PROTOCOL')}
          </div>
          <details className="rv-details">
            <summary>고급 설정</summary>
            <div className="rv-grid two">{this.f('cost', '비용 한도')}</div>
          </details>
        </div>
      )
    ) : k === 'value-assignment' ? (
      this.section(
        '기본 전달 정책',
        '정책이 없는 방향은 원본 전달. 보호 Header 차단은 정책과 무관합니다.',
        <div className="rv-grid two">
          {this.f('base', '기본 전달 방식', 'FORWARD_BASE')}
          {this.f('transfer', '전송 유형 가정', 'BODY_TRANSFER')}
        </div>
      )
    ) : k === 'response-mapping' ? (
      this.section(
        '객체 유형 및 범위',
        '메시지와 매핑은 서로 다른 객체이며 독립된 사용 여부를 가집니다.',
        <div className="rv-grid two">
          {this.f('kind', '객체 종류', 'RESPONSE_POLICY_KIND')}
          {f.kind === '오류 메시지' ? (
            <div className="rv-fragment">
              {this.f('language', '언어', 'LANGUAGE')}
              {this.f('status', 'HTTP 상태')}
              {this.f('variables', '허용 변수 (쉼표 구분)')}
              {this.area('메시지 템플릿', f.template, v => this.field('template', v))}
            </div>
          ) : (
            <div className="rv-fragment">
              {this.f('scope', '적용 범위', 'POLICY_SCOPE', ['SYSTEM', 'ADAPTER', 'API'])}
              {f.scope !== '시스템' && this.f('target', '범위 대상 ID (가정)')}
              {this.f('inherit', '상속 정책 ID (가정)')}
              {this.f('method', '샘플 HTTP Method', 'HTTP_METHOD', ['GET', 'POST', 'HEAD'])}
              {this.f('transfer', '전송 유형 가정', 'BODY_TRANSFER', ['HTTP', 'FILE', 'STREAM'])}
            </div>
          )}
        </div>
      )
    ) : (
      <div className="rv-fragment">
        {this.section(
          '제한 및 공유 용량',
          '기간·호출·동시성·대기는 서로 다른 단위입니다. 초기값은 비교용 가정이며 운영 기본값이 아닙니다.',
          <div className="rv-grid three">
            {this.f('scope', '적용 범위', 'POLICY_SCOPE', ['SYSTEM', 'SRC', 'TGT', 'API', 'CLIENT', 'GROUP'])}
            {f.scope !== '시스템' && this.f('target', '범위 대상 ID (가정)')}
            {this.f('shared', '공유 용량 그룹 ID (가정)')}
            {this.f('rate', '초당 호출 한도 (TPS)')}
            {this.f('minute', '60초 호출 한도 (건)')}
            {this.f('burst', 'Burst (건)')}
            {this.f('daily', '일 Quota (건, 선택)')}
            {this.f('monthly', '월 Quota (건, 선택)')}
            {this.f('timezone', 'Quota 시간대')}
            {this.f('local', '한 대 동시 처리 (건)')}
            {this.f('global', '서버군 동시 처리 (건)')}
            {this.f('queue', '대기열 상한 (건)')}
            {this.f('wait', '최대 대기 (ms)')}
            {this.f('requestBytes', '요청 최대 크기 (byte)')}
            {this.f('responseBytes', '응답 최대 크기 (byte)')}
            {this.f('headerBytes', 'Header 최대 크기 (byte)')}
          </div>
        )}
        <details className="rv-panel rv-details">
          <summary>고급 설정 · 장애 제어 및 복구</summary>
          <p className="rv-caption">송신 이후 결과 불명은 자동 재실행하지 않습니다.</p>
          <div className="rv-grid three">
            {this.f('connect', '연결 Timeout (ms)')}
            {this.f('idle', 'Idle Timeout (ms)')}
            {this.f('total', '전체 Timeout (ms)')}
            {this.f('thresholdType', '실패 임계 단위', 'THRESHOLD_UNIT')}
            {this.f('failure', '실패 임계')}
            {this.f('open', 'Open 시간 (ms)')}
            {this.f('probe', 'Half-open probe (건)')}
            {this.f('retry', '재시도 횟수')}
            {Number(f.retry) > 0 && (
              <div className="rv-fragment">
                {this.f('backoff', '재시도 백오프 (ms)')}
                {this.f('idempotency', '멱등 조건 (가정)')}
              </div>
            )}
            {this.f('warning', '경고 (%)')}
            {this.f('danger', '위험 (%)')}
            {this.f('recovery', '회복 (%)')}
            {this.f('observations', '연속 관측 (회)')}
            {this.f('minCalls', '최소 표본 (건)')}
            {this.f('cooldown', 'Cooldown (ms)')}
          </div>
        </details>
      </div>
    );
  };
  private ruleFields = (r: Fields, i: number) => {
    const k = this.props.kind;
    return k === 'value-extraction' ? (
      <div className="rv-fragment">
        {this.r(i, 'source', '출처', 'EXTRACT_SOURCE')}
        {!['고정길이', '구분자'].includes(r.source) && this.r(i, 'selector', '추출 위치 / Selector')}
        {r.source === 'XML' && this.r(i, 'namespace', 'XML Namespace')}
        {r.source === '고정길이' && (
          <div className="rv-fragment">
            {this.r(i, 'offset', '시작 위치')}
            {this.r(i, 'length', '길이')}
            {this.r(i, 'unit', '길이 단위', 'LENGTH_UNIT')}
          </div>
        )}
        {r.source === '구분자' && (
          <div className="rv-fragment">
            {this.r(i, 'delimiter', '구분자')}
            {this.r(i, 'index', '순번')}
            {this.r(i, 'escape', 'Escape')}
            {this.r(i, 'quote', 'Quote')}
          </div>
        )}
        {!['Header', '인증 정보'].includes(r.source) && this.r(i, 'encoding', '인코딩', 'EXTRACT_ENCODING')}
        {this.r(i, 'missing', '누락 처리', 'MISSING_ACTION')}
        {this.r(i, 'multiple', '다중값 처리', 'MULTIPLE_ACTION')}
      </div>
    ) : k === 'value-validation' ? (
      <div className="rv-fragment">
        {this.state.draft.fields.commandItem && this.r(i, 'commands', '적용 명령코드 (쉼표 구분, 비우면 전체)')}
        {this.refField(i)}
        {this.r(i, 'condition', '검사 유형', 'CONDITION_KIND')}
        {r.condition === '허용값' && this.r(i, 'allowed', '허용값 (쉼표 구분)')}
        {r.condition === '데이터 타입' && this.r(i, 'dataType', '데이터 타입', 'VALIDATION_TYPE')}
        {r.condition === '정확한 길이' && (
          <div className="rv-fragment">
            {this.r(i, 'exact', '정확한 길이')}
            {this.r(i, 'unit', '길이 단위', 'LENGTH_UNIT')}
          </div>
        )}
        {r.condition === '길이 범위' && (
          <div className="rv-fragment">
            {this.r(i, 'min', '최소 길이')}
            {this.r(i, 'max', '최대 길이')}
            {this.r(i, 'unit', '길이 단위', 'LENGTH_UNIT')}
          </div>
        )}
        {r.condition === '정규식' && this.r(i, 'regex', '정규식 패턴 (RE2)')}
        {r.condition === '복합' && this.termsEditor(r, i)}
        {r.condition === 'CEL 직접 작성 (고급)' && this.area('CEL 조건식', r.expression, v => this.rule(i, 'expression', v), true)}
        <div className="rv-fragment rv-when">
          {this.r(i, 'whenItem', '적용 조건 항목 (선택)', ['', ...this.itemIds()])}
          {r.whenItem && this.r(i, 'whenOp', '적용 조건 비교', 'COMPARE_OP')}
          {r.whenItem && !noValueOps.includes(r.whenOp) && this.r(i, 'whenValue', '적용 조건 값')}
        </div>
        {this.r(i, 'errorCode', '오류 코드')}
        {this.r(i, 'message', '실패 메시지')}
        {r.condition !== 'CEL 직접 작성 (고급)' && r.item && (
          <label className="rv-wide">
            CEL (자동 생성 · 읽기 전용)
            <textarea aria-label={`규칙 ${i + 1} CEL`} readOnly rows={2} value={celOf(r)} />
          </label>
        )}
      </div>
    ) : k === 'value-assignment' ? (
      <div className="rv-fragment">
        {this.r(i, 'destination', '목적지', 'ASSIGN_TARGET')}
        {this.r(i, 'selector', '목적지 위치')}
        {this.r(
          i,
          'action',
          '동작',
          r.destination === 'HTTP Header'
            ? 'HEADER_ACTION'
            : 'BODY_ACTION'
        )}
        {this.r(i, 'source', '값 출처', 'ASSIGN_SOURCE')}
        {r.source === '등록 항목' && this.refField(i)}
        {r.source === '고정값' && this.r(i, 'fixed', '고정값 (비민감 예시)')}
        {this.r(i, 'condition', '적용 조건 (가정)')}
        {this.r(i, 'conflict', '충돌 처리', 'ASSIGN_CONFLICT')}
      </div>
    ) : (
      <div className="rv-fragment">
        {this.r(i, 'stage', '오류 발생 위치', 'ERROR_STAGE')}
        {this.r(i, 'original', '원본 코드 / 오류 코드')}
        {this.r(i, 'final', '최종 HTTP 코드')}
        {this.r(i, 'internal', '내부 코드 / 버전 참조')}
        {this.r(i, 'message', '메시지 참조 / 안전 문구')}
        {this.r(i, 'headers', '필수 Header (가정)')}
      </div>
    );
  };
  private referenceErrors = () => {
    const d = this.state.draft;
    return d.rules.flatMap((r, i) =>
      (this.props.kind === 'value-validation' ||
        (this.props.kind === 'value-assignment' && r.source === '등록 항목')) &&
      r.item &&
      !this.props.items.some(x => x.id === r.item && x.direction === d.direction)
        ? [`규칙 ${i + 1}: 현재 사용 가능한 동일 방향 등록 항목을 다시 선택하세요.`]
        : []
    );
  };
  private run = (save = false, mode: 'save' | 'request' | 'instant' = 'save') => {
    const e = [...validatePolicy(this.props.kind, this.state.draft), ...this.referenceErrors()];
    this.setState({errors: e, validated: !e.length, preview: ''});
    if (!e.length && save) this.props.onSave(this.state.draft, mode);
  };
  render() {
    const d = this.state.draft,
      k = this.props.kind,
      f = d.fields;
    const showRules = k !== 'traffic-control' && !(k === 'response-mapping' && f.kind === '오류 메시지');
    return (
      <div className="rv-stack" aria-label="정책 편집 시안">
        <div className="rv-panel">
          <header className="rv-panel-head">
            <div>
              <h3>
                {labels[k]} {this.props.mode}
              </h3>
              <p>입력·시험·저장·승인·적용을 구분합니다. * 표시는 필수 입력 항목입니다.</p>
            </div>
            {!this.props.hideBack && <button onClick={this.props.onCancel}>목록으로</button>}
          </header>
          {d.example && (
            <Feedback kind="warning">
              목록에는 요약 정보만 있습니다. 저장된 세부값이 없는 항목은 예시값으로 채워지며 현재 적용 설정이
              아닙니다.
            </Feedback>
          )}
          <div className="rv-grid two">
            <IdField
              screen={k}
              typeCode={policyTypeCode[k]}
              value={d.id}
              disabled={this.props.mode === '수정'}
              existing={this.props.existingIds}
              onChange={v => this.change({id: v})}
            />
            {this.input('명칭', d.name, v => this.change({name: v}), undefined, undefined, false, true)}
            {(k === 'value-extraction' || k === 'value-validation' || k === 'value-assignment') &&
              this.input(
                '방향',
                d.direction,
                v => this.change({direction: v, rules: d.rules.map(r => ({...r, item: ''}))}),
                ['요청', '응답']
              )}
            {this.input('사용 여부', d.enabled ? '사용' : '미사용', v => this.change({enabled: v === '사용'}), [
              '사용',
              '미사용'
            ])}
            {this.area('설명', d.description, v => this.change({description: v}))}
          </div>
          <p className="rv-caption">
            편집 기준 변경 버전 {this.props.revision || '신규'} · 사용처{' '}
            {this.props.mode === '복사등록' ? 0 : this.props.references}건 (가정) · 복사 시 사용처/승인/시험 결과 제외
          </p>
        </div>
        {this.fields()}
        {showRules &&
          this.section(
            '상세 규칙',
            '순서는 입력 버퍼에서만 변경되며 편집 후 기존 검증은 무효화됩니다.',
            <div className="rv-fragment">
              {d.rules.map((r, i) => (
                <div className="rv-edit" key={i}>
                  <div className="rv-panel-head">
                    <b>규칙 {i + 1}</b>
                    <div className="rv-actions">
                      <button aria-label={`규칙 ${i + 1} 위로`} disabled={i === 0} onClick={() => this.move(i, -1)}>
                        위로
                      </button>
                      <button
                        aria-label={`규칙 ${i + 1} 아래로`}
                        disabled={i === d.rules.length - 1}
                        onClick={() => this.move(i, 1)}
                      >
                        아래로
                      </button>
                      <button
                        aria-label={`규칙 ${i + 1} 제거`}
                        onClick={() => this.change({rules: d.rules.filter((_, j) => j !== i)})}
                      >
                        제거
                      </button>
                    </div>
                  </div>
                  <div className="rv-grid two">{this.ruleFields(r, i)}</div>
                </div>
              ))}
              <button onClick={() => this.change({rules: [...d.rules, ruleDefaults(k)]})}>＋ 규칙 추가</button>
            </div>
          )}
        {this.section(
          '샘플 시험 및 예상 결과',
          '실제 호출 없이 입력 예시로 처리 결과를 미리 확인합니다.',
          <div className="rv-fragment">
            {k === 'traffic-control' ? (
              <div className="rv-grid three">
                {this.f('sampleApi', '시험 거래 코드 (가정)')}
                {this.f('sampleClient', '시험 Client ID (가정)')}
                {this.f('sampleNodes', '정상 노드 수 가정')}
                {this.f('sampleRate', '현재 호출량 가정 (TPS)')}
                {this.f('sampleActive', '현재 동시 처리 가정 (건)')}
                {this.f('sampleQueue', '대기 중 가정 (건)')}
              </div>
            ) : (
              this.area(
                k === 'response-mapping' && f.kind !== '오류 메시지'
                  ? '샘플 원본 HTTP 상태'
                  : k === 'value-validation'
                    ? '샘플 전문 (Header 줄 · 빈 줄 · Body)'
                    : '가상 입력 (비민감 샘플)',
                d.sample,
                v => this.change({sample: v})
              )
            )}
            {this.area('예상 결과', d.expected, v => this.change({expected: v}))}
            <button
              onClick={() => {
                const errors = this.referenceErrors();
                this.setState({
                  preview: errors.length
                    ? '입력 검증 필요: ' + errors.join(' / ')
                    : previewPolicy(k, d, Object.fromEntries(this.props.items.map(x => [x.id, x])))
                });
              }}
            >
              {k === 'value-validation' ? '샘플 시험' : '샘플 결과 미리보기'}
            </button>
            {this.state.preview && (
              <pre className="rv-path" role="status" style={{whiteSpace: 'pre-wrap', overflowWrap: 'anywhere'}}>
                {this.state.preview}
              </pre>
            )}
          </div>
        )}
        {this.section(
          '변경 확인 및 후보 저장',
          '현재 활성 설정은 유지됩니다. 서버 검증·승인·적용은 별도의 권위 절차입니다.',
          <div className="rv-fragment">
            {this.area('변경 사유', d.reason, v => this.change({reason: v}), true)}
            {this.state.errors.length > 0 && (
              <Feedback kind="error">
                <ul>
                  {this.state.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </Feedback>
            )}
            {this.state.validated && (
              <Feedback kind="warning">입력 구조 검토 완료 · 서버 컴파일·권한·참조·운영 검증 미실행</Feedback>
            )}
            <div className="rv-actions">
              <button onClick={this.props.onCancel}>취소</button>
              <button onClick={() => this.run()}>입력 검증</button>
              {this.props.actions ? (
                this.props.actions(m => this.run(true, m))
              ) : (
                <button className="primary" onClick={() => this.run(true)}>
                  후보 저장 확인
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
}

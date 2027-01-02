import {usesAssignmentValue} from './policy-review-model';
import {IdField} from '../src/shared/ui/forms/IdField';
import * as React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import type {CodeGroupId} from '../src/shared/codes/code-book';
import {
  PolicyRoute,
  PolicyDraft,
  Fields,
  labels,
  policyIdLabels,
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
import {FormBox, FormField, FormResult, FormSection} from '../src/shared/ui/forms/FormParts';
import {RequiredNote} from '../src/shared/ui/forms/RequiredNote';
import {RecordFrame} from '../src/shared/ui/pages/RecordFrame';
import {Section} from '../src/shared/ui/pages/Section';
/** 선택 값 원천: 공통 코드 그룹 ID 또는 등록된 항목 목록(값을 화면에 적지 않는다, 04 U61). */
type Choices = CodeGroupId | readonly string[];
/** 유형이 하나뿐인 정책 메뉴의 ID 유형 코드(04 U50). 입력 칸 앞에 고정 표시한다. */
const policyTypeCode: Readonly<Record<string, string>> = {'value-validation': 'VAL', 'value-assignment': 'FWD', 'response-mapping': 'RSP', 'traffic-control': 'TRF'};
interface Props {
  kind: PolicyRoute;
  draft: PolicyDraft;
  mode: '등록' | '수정' | '복사등록';
  onDirty: () => void;
  onCancel: () => void;
  onSave: (draft: PolicyDraft, mode?: 'save' | 'request' | 'instant') => void;
  /** 저장 버튼 묶음(역할별 [저장]·[저장 후 즉시 승인]·[저장 후 승인 신청], 04 U54). */
  actions: (run: (mode: 'save' | 'request' | 'instant') => void) => React.ReactNode;
  /** 진행 중인 변경을 이어서 고치는 화면이면 머리글 아래에 보일 안내. */
  note?: string;
  /** 저장이 거절된 이유(서버·저장 단계). */
  error?: string;
  /** 사용 가능한 값 추출 항목. rules는 샘플 시험에서 같은 추출 정의를 재사용하기 위한 추출 위치다. */
  items: {id: string; direction: string; rules?: readonly Fields[]}[];
  /** 같은 정책 유형의 기존 ID(중복·다음 번호 안내). */
  existingIds?: readonly string[];
}
interface State {
  draft: PolicyDraft;
  errors: string[];
  preview: string;
}
/** 정책 7종의 등록·수정 화면(검토 대역). 틀과 입력 표는 공통이고 메뉴마다 입력 칸만 다르다. 서버가 같은 규칙으로 다시 검증한다. */
export class PolicyReviewEditor extends React.Component<Props, State> {
  state: State = {draft: this.props.draft, errors: [], preview: ''};
  private change = (patch: Partial<PolicyDraft>) => {
    this.props.onDirty();
    this.setState(s => ({draft: {...s.draft, ...patch}, errors: [], preview: ''}));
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
    if (key==='action' && this.props.kind==='value-assignment') {
      const row=a[index];
      row.rename='';
      if (!usesAssignmentValue(value)) {
        row.source='없음';row.item='';row.fixed='';
      } else if (row.source==='없음') row.source='등록 항목';
    }
    if (key === 'destination' && this.props.kind === 'value-assignment') {
      a[index].rename='';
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
      <>
        {this.r(i, 'logic', '조건 결합', 'LOGIC_OP')}
        <FormField name="조건" wide>
          {terms.map((t, j) => (
            <div className="form-line" key={j}>
              <select aria-label={`조건 ${j + 1} 항목`} value={t.item} onChange={e => edit(j, {item: e.target.value})}>
                <option value="">항목 선택</option>
                {this.itemIds().map(x => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
              <select aria-label={`조건 ${j + 1} 비교`} value={t.op} onChange={e => edit(j, {op: e.target.value, value: noValueOps.includes(e.target.value) ? '' : t.value})}>
                <CodeOptions group="COMPARE_OP" by="name" />
              </select>
              {!noValueOps.includes(t.op) && <input aria-label={`조건 ${j + 1} 값`} placeholder="값" value={t.value} onChange={e => edit(j, {value: e.target.value})} />}
              <button type="button" aria-label={`조건 ${j + 1} 제거`} onClick={() => set(terms.filter((_, k) => k !== j))}>
                삭제
              </button>
            </div>
          ))}
          <button
            type="button"
            className="form-add"
            disabled={terms.length >= 5}
            title={terms.length >= 5 ? '복합 조건은 5줄까지입니다.' : undefined}
            onClick={() => set([...terms, {item: '', op: '같음', value: ''}])}
          >
            ＋ 조건 추가
          </button>
        </FormField>
      </>
    );
  };
  private refField = (index: number) =>
    this.r(index, 'item', '등록 값 추출 항목', [
      '',
      ...this.props.items.filter(x => x.direction === this.state.draft.direction).map(x => x.id)
    ]);
  private area = (name: string, value: string, onChange: (v: string) => void, required = false) => (
    <label className="wide">
      {name}
      <textarea aria-label={name} aria-required={required} rows={3} value={value} onChange={e => onChange(e.target.value)} />
    </label>
  );
  /** 기본 정보에 이어지는 정책 종류별 값. 항목 이름·순서는 상세(policy-detail)와 같다(04 U124). */
  private basics = () => {
    const d = this.state.draft,
      k = this.props.kind,
      f = d.fields;
    if (k === 'value-extraction')
      return (
        <>
          {this.f('type', '값 타입', 'VALUE_TYPE')}
          {this.f('maxLength', '최대 길이')}
          {this.f('required', '필수 여부', 'VALUE_REQUIRED')}
          {this.f('sensitivity', '민감도', 'VALUE_SENSITIVITY')}
          {this.f('purpose', '허용 용도', 'VALUE_PURPOSE')}
          {this.f('override', '거래별 재정의', 'OVERRIDE_RULE')}
        </>
      );
    if (k === 'value-validation')
      return (
        <>
          <label>
            명령코드 항목
            <select
              aria-label="명령코드 항목"
              value={f.commandItem || ''}
              onChange={e => {
                const v = e.target.value;
                // 명령코드 항목을 비우면 규칙마다 적어 둔 적용 명령코드도 함께 비운다.
                if (v) this.field('commandItem', v);
                else this.change({fields: {...this.state.draft.fields, commandItem: ''}, rules: this.state.draft.rules.map(r => ({...r, commands: ''}))});
              }}
            >
              <option value="">선택 안 함</option>
              {this.itemIds().map(x => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
            <span className="id-hint">고르면 규칙마다 적용할 명령코드를 정할 수 있습니다.</span>
          </label>
          {this.f('cost', '검사 비용 한도')}
        </>
      );
    if (k === 'value-assignment')
      return (
        <>
          {this.f('base', '기본 전달 방식', 'FORWARD_BASE')}
          {this.f('transfer', '전송 유형', 'BODY_TRANSFER')}
        </>
      );
    if (k === 'response-mapping')
      return (
        <>
          {this.f('kind', '종류', 'RESPONSE_POLICY_KIND')}
          {f.kind === '오류 메시지' ? (
            <>
              {this.f('language', '언어', 'LANGUAGE')}
              {this.f('status', 'HTTP 상태')}
              {this.f('variables', '허용 변수 (쉼표 구분)')}
              {this.area('메시지 템플릿', f.template, v => this.field('template', v))}
            </>
          ) : (
            <>
              {this.f('scope', '적용 범위', 'POLICY_SCOPE', ['SYSTEM', 'ADAPTER', 'API'])}
              {f.scope !== '시스템' && this.f('target', '범위 대상 ID')}
              {this.f('inherit', '상속 정책 ID')}
              {this.f('transfer', '전송 유형', 'BODY_TRANSFER', ['HTTP', 'FILE', 'STREAM'])}
            </>
          )}
        </>
      );
    return (
      <>
        {this.f('scope', '적용 범위', 'POLICY_SCOPE', ['SYSTEM', 'SRC', 'TGT', 'API', 'CLIENT', 'GROUP'])}
        {f.scope !== '시스템' && this.f('target', '범위 대상 ID')}
        {this.f('shared', '공유 용량 그룹 ID')}
      </>
    );
  };
  /** 호출량·부하 정책의 한도 묶음(상세와 같은 세 묶음). */
  private limits = () => {
    const f = this.state.draft.fields;
    return (
      <>
        <FormSection title="호출 한도">
          {this.f('rate', '초당 호출 한도 (TPS)')}
          {this.f('minute', '60초 호출 한도 (건)')}
          {this.f('burst', '순간 허용량 (건)')}
          {this.f('daily', '일 Quota (건, 선택)')}
          {this.f('monthly', '월 Quota (건, 선택)')}
          {this.f('timezone', 'Quota 시간대')}
        </FormSection>
        <FormSection title="동시 처리와 크기">
          {this.f('local', '한 대 동시 처리 (건)')}
          {this.f('global', '서버군 동시 처리 (건)')}
          {this.f('queue', '대기열 상한 (건)')}
          {this.f('wait', '최대 대기 (ms)')}
          {this.f('requestBytes', '요청 최대 크기 (byte)')}
          {this.f('responseBytes', '응답 최대 크기 (byte)')}
          {this.f('headerBytes', 'Header 최대 크기 (byte)')}
        </FormSection>
        <FormSection title="장애 제어" note="보낸 뒤 결과를 알 수 없는 거래는 자동으로 다시 보내지 않습니다.">
          {this.f('connect', '연결 제한 시간 (ms)')}
          {this.f('idle', '유휴 연결 종료 (ms)')}
          {this.f('total', '전체 제한 시간 (ms)')}
          {this.f('thresholdType', '차단 기준 단위', 'THRESHOLD_UNIT')}
          {this.f('failure', '차단 기준')}
          {this.f('open', '차단 유지 시간 (ms)')}
          {this.f('probe', '재개 확인 호출 (건)')}
          {this.f('minCalls', '판정 최소 호출 (건)')}
          {this.f('retry', '재시도 횟수')}
          {Number(f.retry) > 0 && this.f('backoff', '재시도 간격 (ms)')}
          {Number(f.retry) > 0 && this.f('idempotency', '멱등 조건')}
          {this.f('warning', '경고 기준 (%)')}
          {this.f('danger', '위험 기준 (%)')}
          {this.f('recovery', '회복 기준 (%)')}
          {this.f('observations', '회복 연속 확인 (회)')}
          {this.f('cooldown', '재통제 대기 (ms)')}
        </FormSection>
      </>
    );
  };
  private ruleFields = (r: Fields, i: number) => {
    const k = this.props.kind;
    return k === 'value-extraction' ? (
      <>
        {this.r(i, 'source', '출처', 'EXTRACT_SOURCE')}
        {!['고정길이', '구분자'].includes(r.source) && this.r(i, 'selector', '추출 위치')}
        {r.source === 'XML' && this.r(i, 'namespace', 'XML Namespace')}
        {r.source === '고정길이' && (
          <>
            {this.r(i, 'offset', '시작 위치')}
            {this.r(i, 'length', '길이')}
            {this.r(i, 'unit', '길이 단위', 'LENGTH_UNIT')}
          </>
        )}
        {r.source === '구분자' && (
          <>
            {this.r(i, 'delimiter', '구분자')}
            {this.r(i, 'index', '순번')}
            {this.r(i, 'escape', 'Escape')}
            {this.r(i, 'quote', 'Quote')}
          </>
        )}
        {!['Header', '인증 정보'].includes(r.source) && this.r(i, 'encoding', '인코딩', 'EXTRACT_ENCODING')}
        {this.r(i, 'missing', '누락 처리', 'MISSING_ACTION')}
        {this.r(i, 'multiple', '다중값 처리', 'MULTIPLE_ACTION', ['ERROR'])}
      </>
    ) : k === 'value-validation' ? (
      <>
        {this.state.draft.fields.commandItem && this.r(i, 'commands', '적용 명령코드 (쉼표 구분, 비우면 전체)')}
        {this.refField(i)}
        {this.r(i, 'condition', '검사 유형', 'CONDITION_KIND')}
        {r.condition === '허용값' && this.r(i, 'allowed', '허용값 (쉼표 구분)')}
        {r.condition === '데이터 타입' && this.r(i, 'dataType', '데이터 타입', 'VALIDATION_TYPE')}
        {r.condition === '정확한 길이' && (
          <>
            {this.r(i, 'exact', '정확한 길이')}
            {this.r(i, 'unit', '길이 단위', 'LENGTH_UNIT')}
          </>
        )}
        {r.condition === '길이 범위' && (
          <>
            {this.r(i, 'min', '최소 길이')}
            {this.r(i, 'max', '최대 길이')}
            {this.r(i, 'unit', '길이 단위', 'LENGTH_UNIT')}
          </>
        )}
        {r.condition === '정규식' && this.r(i, 'regex', '정규식 패턴 (RE2)')}
        {r.condition === '복합' && this.termsEditor(r, i)}
        {r.condition === 'CEL 직접 작성 (고급)' && this.area('CEL 조건식', r.expression, v => this.rule(i, 'expression', v), true)}
        <>
          {this.r(i, 'whenItem', '적용 조건 항목 (선택)', ['', ...this.itemIds()])}
          {r.whenItem && this.r(i, 'whenOp', '적용 조건 비교', 'COMPARE_OP')}
          {r.whenItem && !noValueOps.includes(r.whenOp) && this.r(i, 'whenValue', '적용 조건 값')}
        </>
        {this.r(i, 'errorCode', '오류 코드')}
        {this.r(i, 'message', '실패 메시지')}
        {r.condition !== 'CEL 직접 작성 (고급)' && r.item && (
          <label className="wide">
            CEL (자동 생성)
            <textarea aria-label={`규칙 ${i + 1} CEL`} readOnly rows={2} value={celOf(r)} />
          </label>
        )}
      </>
    ) : k === 'value-assignment' ? (
      <>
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
        {r.action==='RENAME' && this.r(i,'rename','새 Header 이름')}
        {usesAssignmentValue(r.action) && this.r(i, 'source', '값 출처', 'ASSIGN_SOURCE',['ITEM','TRACE_ID','GID','UID','FIXED'])}
        {r.source === '등록 항목' && this.refField(i)}
        {r.source === '고정값' && this.r(i, 'fixed', '고정값')}
        {this.r(i, 'condition', '적용 조건')}
        {this.r(i, 'conflict', '충돌 처리', 'ASSIGN_CONFLICT')}
      </>
    ) : (
      <>
        {this.r(i, 'stage', '오류 발생 위치', 'ERROR_STAGE')}
        {this.r(i, 'original', '원본 코드')}
        {this.r(i, 'final', '최종 HTTP 코드')}
        {this.r(i, 'internal', '내부 코드')}
        {this.r(i, 'message', '메시지')}
        {this.r(i, 'headers', '필수 Header')}
      </>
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
  private run = (mode: 'save' | 'request' | 'instant') => {
    const e = [...validatePolicy(this.props.kind, this.state.draft), ...this.referenceErrors()];
    this.setState({errors: e, preview: ''});
    if (!e.length) this.props.onSave(this.state.draft, mode);
  };
  render() {
    const d = this.state.draft,
      k = this.props.kind,
      f = d.fields;
    const showRules = k !== 'traffic-control' && !(k === 'response-mapping' && f.kind === '오류 메시지');
    const title = `${labels[k]} ${this.props.mode}${this.props.mode === '수정' ? ` · ${d.id}` : ''}`;
    const cancel = <button onClick={this.props.onCancel}>취소</button>;
    return (
      <RecordFrame
        title={title}
        label={title}
        footer={
          <>
            {cancel}
            <div className="grow" />
            {this.props.actions(this.run)}
          </>
        }
      >
        <RequiredNote text={this.props.note || '저장한 뒤 승인·적용해야 운영에 반영됩니다.'} />
        <FormSection title="기본 정보">
          <IdField
            screen={k}
            typeCode={policyTypeCode[k]}
            value={d.id}
            disabled={this.props.mode === '수정'}
            existing={this.props.existingIds}
            onChange={v => this.change({id: v})}
          />
          {this.input(policyIdLabels[k][1], d.name, v => this.change({name: v}), undefined, undefined, false, true)}
          {this.input('사용 여부', d.enabled ? '사용' : '미사용', v => this.change({enabled: v === '사용'}), ['사용', '미사용'])}
          {(k === 'value-extraction' || k === 'value-validation' || k === 'value-assignment') &&
            this.input('방향', d.direction, v => this.change({direction: v, rules: d.rules.map(r => ({...r, item: ''}))}), ['요청', '응답'])}
          {this.basics()}
          {this.area('설명', d.description, v => this.change({description: v}))}
        </FormSection>
        {k === 'traffic-control' && this.limits()}
        {showRules && (
          <Section
            title={k === 'value-extraction' ? '추출 위치' : k === 'value-validation' ? '검증 규칙' : k === 'value-assignment' ? '설정 규칙' : '응답 변환'}
            caption={d.rules.length > 1 ? '위에서부터 차례로 적용합니다.' : undefined}
            action={<button onClick={() => this.change({rules: [...d.rules, ruleDefaults(k)]})}>＋ 규칙 추가</button>}
          >
            {!d.rules.length && <p className="section-empty">규칙이 없습니다. [＋ 규칙 추가]로 추가하세요.</p>}
            {d.rules.map((r, i) => (
              <FormBox
                key={i}
                label={`규칙 ${i + 1}`}
                title={`규칙 ${i + 1}`}
                actions={
                  <>
                    <button aria-label={`규칙 ${i + 1} 위로`} disabled={i === 0} title={i === 0 ? '맨 위 규칙입니다.' : '순서를 한 칸 올립니다(위 규칙부터 먼저 적용).'} onClick={() => this.move(i, -1)}>
                      위로
                    </button>
                    <button aria-label={`규칙 ${i + 1} 아래로`} disabled={i === d.rules.length - 1} title={i === d.rules.length - 1 ? '맨 아래 규칙입니다.' : '순서를 한 칸 내립니다.'} onClick={() => this.move(i, 1)}>
                      아래로
                    </button>
                    <button aria-label={`규칙 ${i + 1} 제거`} onClick={() => this.change({rules: d.rules.filter((_, j) => j !== i)})}>
                      삭제
                    </button>
                  </>
                }
              >
                <div className="form-grid">{this.ruleFields(r, i)}</div>
              </FormBox>
            ))}
          </Section>
        )}
        <Section
          title="시험"
          caption="실제로 호출하지 않고 입력한 예시로 결과를 확인합니다."
          action={
            <button
              onClick={() => {
                const errors = this.referenceErrors();
                this.setState({
                  preview: errors.length ? '입력을 먼저 확인하세요: ' + errors.join(' / ') : previewPolicy(k, d, Object.fromEntries(this.props.items.map(x => [x.id, x])))
                });
              }}
            >
              {k === 'value-validation' ? '샘플 시험' : '샘플 결과 미리보기'}
            </button>
          }
        >
          <div className="form-grid">
            {k === 'traffic-control' ? (
              <>
                {this.f('sampleApi', '시험 거래 코드')}
                {this.f('sampleClient', '시험 Client ID')}
                {this.f('sampleNodes', '정상 인스턴스 수')}
                {this.f('sampleRate', '현재 호출량 (TPS)')}
                {this.f('sampleActive', '현재 동시 처리 (건)')}
                {this.f('sampleQueue', '대기 중 (건)')}
              </>
            ) : (
              <>
                {k === 'value-validation' && this.f('sampleProtocol', '시험 프로토콜', 'PROTOCOL')}
                {k === 'response-mapping' && f.kind !== '오류 메시지' && this.f('method', '시험 HTTP Method', 'HTTP_METHOD', ['GET', 'POST', 'HEAD'])}
                {this.area(
                k === 'response-mapping' && f.kind !== '오류 메시지' ? '원본 HTTP 상태' : k === 'value-validation' ? '시험 전문' : '시험 입력',
                d.sample,
                v => this.change({sample: v})
                )}
              </>
            )}
            {this.area('예상 결과', d.expected, v => this.change({expected: v}))}
          </div>
          <FormResult text={this.state.preview} label="정책 시험 결과" />
        </Section>
        <FormSection title="변경 사유">
          <label className="wide">
            변경 사유
            <input aria-label="변경 사유" aria-required="true" value={d.reason} placeholder="승인자가 볼 변경 이유" onChange={e => this.change({reason: e.target.value})} />
          </label>
        </FormSection>
        {(this.state.errors.length > 0 || this.props.error) && (
          <Feedback kind="error">
            {this.state.errors.length > 1 ? (
              <ul>
                {this.state.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            ) : (
              this.state.errors[0] || this.props.error
            )}
          </Feedback>
        )}
      </RecordFrame>
    );
  }
}

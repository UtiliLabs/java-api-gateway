import * as React from 'react';
import {DateField} from './DateField';
import {IdField} from './IdField';
import {ReferencePicker} from './ReferencePicker';
import {CodeBookContext, missingCodeReason} from '../../codes/code-book';
import {FieldSpec, Lists, Values, optionsOf, visibleFields} from './record-spec';
import {FormSection} from './FormParts';

interface Props {
  screen: string;
  fields: readonly FieldSpec[];
  values: Values;
  errors: Record<string, string>;
  lists: Lists;
  /** 수정 모드(fixedOnEdit 필드 잠금). */
  editing?: boolean;
  disabled?: boolean;
  existingIds?: readonly string[];
  /** 조치 입력처럼 이미 상자 안에 있는 곳: 묶음 제목·상자 없이 칸만 한 표로 그린다(상자 속 상자 금지). */
  inline?: boolean;
  onChange: (key: string, value: string) => void;
  /** 파일 칸(kind 'file')에서 고른 파일. 값(onChange)에는 파일 이름만 들어가고 내용은 이 통로로 조치 요청에 함께 보낸다. */
  onFile?: (key: string, file: File | null) => void;
}

/**
 * 명세 기반 입력 칸 묶음(등록·수정 화면 공통). 묶음마다 글자 제목 + 입력 표이고, 표 한 칸은 '항목 이름 | 입력'이다.
 * 이름 없는 첫 묶음은 '기본 정보'로 보인다(상세 화면의 섹션 이름과 같다). 필드마다 이름·필수 여부·단위·설명·오류를 같은 형태로 보인다.
 * 다중 선택은 체크 목록, 비밀값은 저장·재표시하지 않는 입력(password)으로 받는다.
 */
export function SpecFields({screen, fields, values, errors, lists, editing, disabled, existingIds, inline, onChange, onFile}: Props) {
  // 묶음(section)을 지정하지 않은 칸은 바로 앞 칸의 묶음을 따른다(명세 순서 = 화면 순서).
  let current = '';
  const shown = visibleFields(fields, values).map(f => {
    current = f.section ?? current;
    return {...f, section: current};
  });
  const sections = [...new Set(shown.map(f => f.section))];
  const field = (f: (typeof shown)[number]) => (
    <Field
      key={f.key}
      screen={screen}
      f={f}
      value={values[f.key] ?? ''}
      values={values}
      error={errors[f.key]}
      lists={lists}
      locked={!!disabled || (!!editing && !!f.fixedOnEdit)}
      editing={editing}
      existingIds={existingIds}
      onChange={v => onChange(f.key, v)}
      onFile={onFile && (file => onFile(f.key, file))}
    />
  );
  if (inline) return <div className="form-grid">{shown.map(field)}</div>;
  return (
    <>
      {sections.map(sec => (
        <FormSection key={sec || 'main'} title={sec || '기본 정보'}>
          {shown.filter(f => (f.section || '') === sec).map(field)}
        </FormSection>
      ))}
    </>
  );
}

/** 입력 종류별 HTML input type(나머지는 text). */
const inputType: Partial<Record<FieldSpec['kind'], string>> = {number: 'number', secret: 'password', file: 'file'};

function Field(props: {
  screen: string;
  f: FieldSpec;
  value: string;
  /** 같은 양식의 전체 값(ID 유형 코드 판정 등). */
  values?: Values;
  error?: string;
  lists: Lists;
  locked: boolean;
  editing?: boolean;
  existingIds?: readonly string[];
  onChange: (v: string) => void;
  onFile?: (file: File | null) => void;
}) {
  const {f, value, error, onChange} = props;
  // 선택 상자 값은 공통 코드에서 온다. 그룹이 비면 칸을 잠그고 사유를 보인다(값을 지어내지 않는다).
  const codes = React.useContext(CodeBookContext);
  const opts = f.kind === 'select' || f.kind === 'multi' ? optionsOf(f, props.lists, codes, props.values) : [];
  const missing = f.codeGroup && !opts.length ? missingCodeReason(f.codeGroup) : '';
  const locked = props.locked || !!missing;
  /** 필수 표시는 aria-required로만 한다(공통 CSS가 * 를 붙임). 잠긴 칸은 입력 대상이 아니므로 표시하지 않는다. */
  // 조건부 필수(requiredWhen)도 조건이 맞으면 필수로 표시한다.
  const req = (!!f.required || (!!props.values && !!f.requiredWhen?.(props.values))) && !locked;
  if (f.kind === 'id')
    return (
      <IdField
        screen={props.screen}
        label={f.label}
        value={value}
        disabled={locked || props.editing}
        existing={props.existingIds}
        showError={!!error}
        typeCode={(props.values && f.typeCode?.(props.values)) || undefined}
        onChange={onChange}
      />
    );
  const head = (
    <>
      {f.label}
      {f.unit && <small>{f.unit}</small>}
    </>
  );
  const hint = f.hint && <span className="id-hint">{f.hint}</span>;
  const err = error && <span className="field-error">{error}</span>;
  const cls = (f.wide || f.kind === 'textarea' || f.kind === 'multi' ? 'wide ' : '') + (error ? 'invalid' : '');
  if (f.kind === 'readonly')
    return (
      <label className={cls}>
        {head}
        <input aria-label={f.label} value={value} disabled />
        {hint}
      </label>
    );
  // 체크 칸도 '항목 이름 | 체크 상자'로 다른 칸과 줄을 맞춘다.
  if (f.kind === 'check')
    return (
      <label className={'check-field ' + cls}>
        {f.label}
        <input type="checkbox" aria-label={f.label} aria-required={req} checked={value === 'Y'} disabled={locked} onChange={e => onChange(e.target.checked ? 'Y' : '')} />
        {hint}
        {err}
      </label>
    );
  // 등록 목록에서 고르는 칸(공통 코드가 아닌 선택)은 수백~수천 건이 될 수 있어 검색 선택을 쓴다(04 U83).
  if ((f.kind === 'select' || f.kind === 'multi') && !f.codeGroup)
    return (
      <div className={'form-field ' + cls + (f.kind === 'select' ? ' ref-field' : '')} role="group" aria-label={f.label}>
        <span className="form-name" aria-required={req}>
          {head}
          {f.kind === 'multi' && <> <small>{value ? value.split(', ').length : 0}개 선택</small></>}
        </span>
        <div className="form-control">
          <ReferencePicker
            label={f.label}
            value={value}
            options={opts}
            describe={o => describeReference(props.lists, o)}
            multiple={f.kind === 'multi'}
            disabled={locked}
            required={req}
            invalid={!!error}
            onChange={v => onChange(f.kind === 'multi' ? v.split(', ').filter(x => opts.includes(x)).join(', ') : v)}
          />
          {!opts.length && !locked && <span className="fine">고를 수 있는 등록 항목이 없습니다. 먼저 해당 메뉴에서 등록·적용하세요.</span>}
          {hint}
          {err}
        </div>
      </div>
    );
  if (f.kind === 'select')
    return (
      <label className={cls}>
        {head}
        <select aria-label={f.label} aria-invalid={!!error} aria-required={req} value={value} disabled={locked} title={missing || undefined} onChange={e => onChange(e.target.value)}>
          <option value="">선택하세요</option>
          {opts.map(o => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        {/* 등록 목록을 참조하는 선택(거래·Adapter 등)이 비면 막힌 이유와 할 일을 바로 보인다(04 U76: 등록된 거래만 실행 대상). */}
        {!f.codeGroup && !opts.length && !locked && <span className="fine">고를 수 있는 등록 항목이 없습니다. 먼저 해당 메뉴에서 등록·적용하세요.</span>}
        {hint}
        {err}
      </label>
    );
  if (f.kind === 'multi') {
    const picked = value ? value.split(', ') : [];
    return (
      <div className={'form-field multi-field ' + cls} role="group" aria-label={f.label} aria-required={req}>
        <span className="form-name" aria-required={req}>
          {head} <small>{picked.length}개 선택</small>
        </span>
        <div className="form-control">
          <div className="form-checks">
            {opts.map(o => (
              <label key={o} className={picked.includes(o) ? 'on' : ''}>
                <input
                  type="checkbox"
                  checked={picked.includes(o)}
                  disabled={locked}
                  onChange={e => onChange((e.target.checked ? [...picked, o] : picked.filter(x => x !== o)).filter(x => opts.includes(x)).join(', '))}
                />
                {o}
              </label>
            ))}
            {!opts.length && <span className="fine">선택할 수 있는 항목이 없습니다.</span>}
          </div>
          {hint}
          {err}
        </div>
      </div>
    );
  }
  if (f.kind === 'textarea')
    return (
      <label className={cls}>
        {head}
        <textarea
          aria-label={f.label}
          aria-invalid={!!error}
          aria-required={req}
          rows={3}
          value={value}
          maxLength={f.maxLength}
          placeholder={f.placeholder}
          disabled={locked}
          onChange={e => onChange(e.target.value)}
        />
        {hint}
        {err}
      </label>
    );
  // 날짜·일시는 공통 달력 칸([적용]·[닫기])을 쓴다.
  if (f.kind === 'date' || f.kind === 'datetime')
    return (
      <label className={cls}>
        {head}
        <DateField kind={f.kind} label={f.label} value={value} required={req} invalid={!!error} disabled={locked} placeholder={f.placeholder} onChange={onChange} />
        {hint}
        {err}
      </label>
    );
  return (
    <label className={cls}>
      {head}
      <input
        aria-label={f.label}
        aria-invalid={!!error}
        aria-required={req}
        type={inputType[f.kind] || 'text'}
        autoComplete={f.kind === 'secret' ? 'new-password' : 'off'}
        value={f.kind === 'file' ? undefined : value}
        min={f.min}
        max={f.max}
        maxLength={f.maxLength}
        placeholder={f.placeholder}
        disabled={locked}
        onChange={e => {
          if (f.kind === 'file') props.onFile?.(e.target.files?.[0] || null);
          onChange(f.kind === 'file' ? e.target.files?.[0]?.name || '' : e.target.value);
        }}
      />
      {f.kind === 'file' && value && <span className="id-hint">선택한 파일: {value}</span>}
      {hint}
      {err}
    </label>
  );
}

/** 참조 목록 행 [ID, 이름, …]에서 값의 이름을 찾는 표(목록 객체마다 한 번만 만든다). */
const nameIndex = new WeakMap<Lists, Map<string, string>>();
/** 선택 후보 설명: 등록 ID의 이름. 'ID · 설정명' 같은 참조 값은 그 자체가 설명을 담아 빈 문자열이다. */
export function describeReference(lists: Lists, option: string): string {
  let m = nameIndex.get(lists);
  if (!m) {
    m = new Map();
    for (const rows of Object.values(lists)) for (const r of rows) if (r[0] && r[1] && !m.has(r[0])) m.set(r[0], r[1]);
    nameIndex.set(lists, m);
  }
  return option.includes(' · ') ? '' : m.get(option) || '';
}

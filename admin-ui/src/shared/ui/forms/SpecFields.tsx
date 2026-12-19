import * as React from 'react';
import {IdField} from './IdField';
import {CodeBookContext, missingCodeReason} from '../../codes/code-book';
import {FieldSpec, Lists, Values, optionsOf, visibleFields} from './record-spec';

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
  onChange: (key: string, value: string) => void;
}

/**
 * 명세 기반 입력 칸 묶음. 필드마다 이름·필수 여부·단위·설명·오류를 같은 형태로 보여 준다.
 * 다중 선택은 체크 목록, 비밀값은 저장·재표시하지 않는 입력(password)으로 받는다.
 */
export function SpecFields({screen, fields, values, errors, lists, editing, disabled, existingIds, onChange}: Props) {
  // 묶음(section)을 지정하지 않은 칸은 바로 앞 칸의 묶음을 따른다(명세 순서 = 화면 순서).
  let current = '';
  const shown = visibleFields(fields, values).map(f => {
    current = f.section ?? current;
    return {...f, section: current};
  });
  const sections = [...new Set(shown.map(f => f.section))];
  return (
    <>
      {sections.map(sec => (
        <fieldset key={sec || 'main'} className="form-section">
          {sec && <legend>{sec}</legend>}
          <div className="form-grid spec-grid">
            {shown
              .filter(f => (f.section || '') === sec)
              .map(f => (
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
                />
              ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}

/** 입력 종류별 HTML input type(나머지는 text). */
const inputType: Partial<Record<FieldSpec['kind'], string>> = {number: 'number', date: 'date', datetime: 'datetime-local', secret: 'password', file: 'file'};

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
}) {
  const {f, value, error, onChange} = props;
  // 선택 상자 값은 공통 코드에서 온다. 그룹이 비면 칸을 잠그고 사유를 보인다(값을 지어내지 않는다).
  const codes = React.useContext(CodeBookContext);
  const opts = f.kind === 'select' || f.kind === 'multi' ? optionsOf(f, props.lists, codes) : [];
  const missing = f.codeGroup && !opts.length ? missingCodeReason(f.codeGroup) : '';
  const locked = props.locked || !!missing;
  /** 필수 표시는 aria-required로만 한다(공통 CSS가 * 를 붙임). 잠긴 칸은 입력 대상이 아니므로 표시하지 않는다. */
  const req = !!f.required && !locked;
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
  if (f.kind === 'check')
    return (
      <label className={'check-field ' + cls}>
        <span>
          <input type="checkbox" aria-label={f.label} aria-required={req} checked={value === 'Y'} disabled={locked} onChange={e => onChange(e.target.checked ? 'Y' : '')} />{' '}
          {f.label}
        </span>
        {hint}
        {err}
      </label>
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
        {hint}
        {err}
      </label>
    );
  if (f.kind === 'multi') {
    const picked = value ? value.split(', ') : [];
    return (
      <div className={'multi-field ' + cls} role="group" aria-label={f.label} aria-required={req}>
        <span className="multi-head">
          {head} <small>{picked.length}개 선택</small>
        </span>
        <div className="multi-options">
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
        onChange={e => onChange(f.kind === 'file' ? e.target.files?.[0]?.name || '' : e.target.value)}
      />
      {f.kind === 'file' && value && <span className="id-hint">선택한 파일: {value}</span>}
      {hint}
      {err}
    </label>
  );
}

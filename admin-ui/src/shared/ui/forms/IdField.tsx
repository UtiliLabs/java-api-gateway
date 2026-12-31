import * as React from 'react';
import {idError, idStandards, nextId, typeNames} from '../../config/id-standards';

interface Props {
  /** 대상 메뉴 route id(id-standards 키). */
  screen: string;
  value: string;
  onChange: (value: string) => void;
  /** 수정 화면 등 ID 변경 불가. */
  disabled?: boolean;
  /** 같은 대상의 기존 ID(다음 번호 제안·중복 안내). */
  existing?: readonly string[];
  /** 저장 시도 후에만 오류를 보여 준다(입력 중에는 형식 안내만). */
  showError?: boolean;
  label?: string;
  /**
   * 다른 입력값으로 정해지는 ID 앞부분(유형 코드). 예: Adapter는 프로토콜로 ADH·ADT 등이 정해진다(04 U79).
   * 주면 입력 칸 앞에 고정 표시하고 사용자는 나머지(번호 등)만 입력한다. 유형이 바뀌면 앞부분만 바꾼다.
   */
  typeCode?: string;
}

/** 유형 코드가 붙은 ID에서 사용자가 입력하는 나머지 부분. */
const restOf = (value: string, typeCode: string) => {
  if (value.startsWith(typeCode + '-')) return value.slice(typeCode.length + 1);
  if (value === typeCode) return '';
  // 프로토콜을 바꾼 직후나 전체 ID를 붙여 넣은 경우처럼 다른 유형 코드가 붙어 있으면 그 부분만 떼어 낸다.
  // 뒤에 시스템 코드가 이어질 때만 유형 코드로 본다(시스템 코드 'ORD-' 입력 중에는 떼지 않는다).
  const m = /^([A-Z]{3})-(?=[A-Z]{2,4}(-|$))/.exec(value);
  return m && typeNames[m[1]] ? value.slice(4) : value;
};

/**
 * 등록 ID 공통 입력 칸. 짧은 형식 한 줄만 보여 주고(자세한 규칙은 [도움말]), 올바른 ID는 뜻을 한 줄로 풀어 보여 준다.
 * 일련번호형은 필요할 때만 다음 번호를 제안한다(빈 칸·접두어만 입력·중복일 때). 이미 올바른 값이면 같은 값을 다시 보여 주지 않는다.
 * 영문은 입력 즉시 표준 대소문자로 맞춘다(Scope·로그인 ID는 소문자, 그 외 대문자).
 */
export function IdField({screen, value, onChange, disabled, existing = [], showError, label, typeCode}: Props) {
  const s = idStandards[screen];
  const lower = screen === 'scopes' || screen === 'admin-accounts';
  const locked = !disabled && !!typeCode;
  // 유형 코드가 바뀌면(프로토콜 변경) 저장 값의 앞부분만 새 코드로 맞춘다. 사용자가 입력한 나머지는 보존한다.
  React.useEffect(() => {
    if (locked && value && !value.startsWith(typeCode + '-')) onChange(typeCode + '-' + restOf(value, typeCode!));
  }, [typeCode]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = idError(screen, value, locked ? typeCode : undefined);
  const dup = !disabled && value && existing.includes(value) ? '이미 사용 중인 ID입니다.' : '';
  const done = !err && !dup && !!value;
  // 빈 칸이어도 이미 정해진 유형 코드(프로토콜)로 다음 번호를 제안한다. 브라우저 값은 예상 번호이고 최종 번호는 서버가 확정한다.
  const candidate = !disabled && !done ? nextId(screen, value || (locked ? typeCode! : ''), existing) : null;
  const next = candidate && candidate !== value ? candidate : null;
  const meaning = done && s?.explain ? s.explain(value) : '';
  const id = React.useId();
  const name = label || s?.label || 'ID';
  const shown = locked ? restOf(value, typeCode!) : value;
  return (
    <label className={'id-field' + ((showError && err) || dup ? ' invalid' : '')}>
      {name} <small>{disabled ? '변경 불가' : '등록 후 변경 불가'}</small>
      <span className="id-input">
        {locked && (
          <span className="id-type" title="선택한 프로토콜로 정해지는 유형 코드">
            {typeCode}-
          </span>
        )}
        <input
          aria-label={name}
          aria-describedby={id}
          aria-invalid={!!((showError && err) || dup)}
          aria-required={!disabled}
          value={shown}
          disabled={disabled}
          placeholder={s ? `예: ${locked ? s.example.slice(4) : s.example}` : undefined}
          maxLength={64}
          spellCheck={false}
          autoComplete="off"
          onChange={e => {
            const v = lower ? e.target.value.toLowerCase() : e.target.value.toUpperCase();
            onChange(locked ? (v ? typeCode + '-' + restOf(v, typeCode!) : '') : v);
          }}
        />
        {next && (
          <button type="button" className="id-next" onClick={() => onChange(next)} title="같은 접두어의 마지막 번호 다음 값을 입력합니다">
            {locked ? restOf(next, typeCode!) : next} 입력
          </button>
        )}
      </span>
      {s && !disabled && (
        <span className="id-hint" id={id}>
          {meaning ? (
            <>
              <b>{value}</b> = {meaning}
            </>
          ) : (
            <>
              형식 <b>{locked ? `${typeCode}-${s.format.split('-').slice(1).join('-')}` : s.format}</b>
            </>
          )}
        </span>
      )}
      {((showError && err) || dup) && <span className="field-error">{dup || err}</span>}
    </label>
  );
}

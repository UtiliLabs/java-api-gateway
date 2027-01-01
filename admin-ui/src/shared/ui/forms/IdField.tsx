import * as React from 'react';
import {idAdvice, idError, idStandards, idTaken, nextId} from '../../config/id-standards';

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
   * 다른 입력값으로 정해지는 추천 앞부분(유형 코드). 예: Adapter는 프로토콜로 ADH·ADT 등이 추천된다(04 U79).
   * 예시·다음 번호 제안에만 쓰고 입력을 고정하지 않는다(04 U97).
   */
  typeCode?: string;
}

/**
 * 등록 ID 공통 입력 칸(04 U97: 형식은 추천, 강제는 안전 최소한).
 * - 추천 형식을 예시·다음 번호 제안으로 보여 주되, 다른 형식도 그대로 저장한다(추천과 다르면 안내 한 줄, 오류 아님).
 * - 저장을 막는 것은 허용 문자·길이·공백, 대소문자 무시 중복뿐이다.
 * - 입력한 대소문자를 바꾸지 않는다(추천은 대문자, Scope·로그인 ID는 소문자 관례).
 */
export function IdField({screen, value, onChange, disabled, existing = [], showError, label, typeCode}: Props) {
  const s = idStandards[screen];
  const err = value ? idError(screen, value) : showError ? idError(screen, value) : '';
  const dup = !disabled && idTaken(value, existing) ? '이미 사용 중인 ID입니다(대소문자만 다른 ID도 같은 ID로 봅니다).' : '';
  const advice = !disabled && !err && !dup ? idAdvice(screen, value, typeCode) : '';
  const meaning = !disabled && value && !err && !dup && !advice && s?.explain ? s.explain(value) : '';
  // 다음 번호 제안: 빈 칸이면 정해진 추천 앞부분(프로토콜 등)으로, 입력 중이면 그 앞부분으로 찾는다. 최종 번호는 서버가 확정한다.
  const candidate = !disabled && !meaning ? nextId(screen, value || typeCode || '', existing) : null;
  const next = candidate && candidate !== value ? candidate : null;
  const id = React.useId();
  const name = label || s?.label || 'ID';
  const example = s ? (typeCode ? typeCode + s.example.slice(3) : s.example) : '';
  return (
    <label className={'id-field' + ((showError && err) || dup ? ' invalid' : '')}>
      {name} {!disabled && <small>등록 후 변경 불가</small>}
      <span className="id-input">
        <input
          aria-label={name}
          aria-describedby={id}
          aria-invalid={!!((showError && err) || dup)}
          aria-required={!disabled}
          value={value}
          disabled={disabled}
          title={disabled ? '등록한 뒤에는 바꿀 수 없습니다.' : undefined}
          placeholder={example ? `추천 예: ${example}` : undefined}
          maxLength={64}
          spellCheck={false}
          autoComplete="off"
          onChange={e => onChange(e.target.value)}
        />
        {next && (
          <button type="button" className="id-next" onClick={() => onChange(next)} title="추천 형식에서 같은 앞부분의 마지막 번호 다음 값을 입력합니다(다른 ID를 직접 써도 됩니다)">
            {next} 입력
          </button>
        )}
      </span>
      {s && !disabled && (
        <span className="id-hint" id={id}>
          {meaning ? (
            <>
              <b>{value}</b> = {meaning}
            </>
          ) : advice ? (
            advice
          ) : (
            <>
              추천 형식 <b>{typeCode ? `${typeCode}-${s.format.split('-').slice(1).join('-')}` : s.format}</b> · 다른 형식도 저장할 수 있습니다
            </>
          )}
        </span>
      )}
      {((showError && err) || dup) && <span className="field-error">{dup || err}</span>}
    </label>
  );
}

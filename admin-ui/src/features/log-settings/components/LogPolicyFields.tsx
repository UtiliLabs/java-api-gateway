import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {Capture, LogMode} from '../model/db-policy';
import {Override} from '../model/db-exception';
import {FormField} from '../../../shared/ui/forms/FormParts';

interface SelectProps<T extends string> {
  label: string;
  value: T;
  required?: boolean;
  disabled?: boolean;
  inherit?: boolean;
  onChange: (value: T) => void;
}

/** 로그 모드 선택은 한 곳에서 렌더링한다. 공통 정책에 상속 옵션을 노출하지 않는다. */
export function LogModeField<T extends Override<LogMode>>(p: SelectProps<T>) {
  return (
    <label>
      {p.label}
      <select value={p.value} disabled={p.disabled} aria-required={!!p.required} onChange={e => p.onChange(e.target.value as T)}>
        {p.inherit && <option value="INHERIT">상속</option>}
        <CodeOptions group="LOG_STORE" />
      </select>
    </label>
  );
}

/** 저장 OFF 방향의 수집 선택은 비활성화하되 기존 선택값을 임의 삭제하지 않는다. */
export function LogCaptureField<T extends Override<Capture>>(p: SelectProps<T>) {
  return (
    <label>
      {p.label}
      <select value={p.value} disabled={p.disabled} aria-required={!!p.required} onChange={e => p.onChange(e.target.value as T)}>
        {p.inherit && <option value="INHERIT">상속</option>}
        <CodeOptions group="LOG_CAPTURE" />
      </select>
    </label>
  );
}

interface IntegerProps {
  label: string;
  value: number | null;
  required?: boolean;
  /** 허용 범위. 입력 칸 아래에 '최소~최대'로 보인다. */
  range?: readonly [number, number];
  onChange: (value: number | null) => void;
}

/** 빈 값의 의미(상속 또는 필수 오류)는 호출 업무가 결정한다. 실제 한도 검사는 모델/서버에 둔다. */
export function LogIntegerField(p: IntegerProps) {
  return (
    <label>
      {p.label}
      <input
        type="number"
        aria-required={!!p.required}
        min={p.range ? p.range[0] : 1}
        max={p.range?.[1]}
        value={p.value !== null && Number.isFinite(p.value) ? p.value : ''}
        onChange={e => p.onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
      {p.range && (
        <small className="fine">
          {p.range[0].toLocaleString('ko-KR')}~{p.range[1].toLocaleString('ko-KR')}
        </small>
      )}
    </label>
  );
}

interface RetentionProps {
  label: string;
  /** null = 무기한(allowUnlimited일 때만). */
  value: number | null;
  /** 빠른 선택(일, 표시 이름). */
  presets: readonly (readonly [number, string])[];
  max: number;
  /** 무기한 허용(04 U84: 최소 거래 이력만). */
  allowUnlimited?: boolean;
  hint?: string;
  onChange: (value: number | null) => void;
}

/**
 * 보존 기간 입력(04 U84): 일수 직접 입력 + 빠른 선택 + (허용 시) 무기한. 무기한을 고르면 용량 주의를 칸 아래에 바로 보인다.
 * 범위·상하 관계 검사는 모델(validateDbLog)과 서버가 한다.
 */
export function RetentionField(p: RetentionProps) {
  const unlimited = p.value === null;
  return (
    <FormField name={p.label} wide required>
      <div className="form-line">
        <input
          type="number"
          aria-label={`${p.label} (일)`}
          aria-required="true"
          min="1"
          max={p.max}
          disabled={unlimited}
          value={unlimited || !Number.isFinite(p.value) ? '' : (p.value as number)}
          onChange={e => p.onChange(e.target.value === '' ? NaN : Number(e.target.value))}
        />
        <span className="unit">일</span>
        {p.presets.map(([d, name]) => (
          <button key={d} type="button" className="chip" aria-pressed={p.value === d} onClick={() => p.onChange(d)}>
            {name}
          </button>
        ))}
        {p.allowUnlimited && (
          <label className="inline-check">
            <input type="checkbox" checked={unlimited} onChange={e => p.onChange(e.target.checked ? null : 365)} />
            무기한
          </label>
        )}
      </div>
      {/* 무기한은 자동 정리가 없어 용량이 계속 늘어난다. 그 사실과 할 일 한 가지만 알린다(자세한 기준은 도움말). */}
      <small className={unlimited ? 'fine warning' : 'fine'} role={unlimited ? 'note' : undefined}>
        {unlimited
          ? '자동으로 지우지 않아 DB 사용량이 계속 늘어납니다. [알림 설정 관리]의 DB 저장 용량 임계 알림을 켜 두세요.'
          : p.hint || `1~${p.max.toLocaleString('ko-KR')}일`}
      </small>
    </FormField>
  );
}

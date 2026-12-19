import * as React from 'react';
import {Capture, LogMode, captureLabel, captures, logModes, modeLabel} from '../model/db-policy';
import {Override} from '../model/db-exception';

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
        {logModes.map(mode => (
          <option key={mode} value={mode}>
            {modeLabel[mode]}
          </option>
        ))}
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
        {captures.map(capture => (
          <option key={capture} value={capture}>
            {captureLabel[capture]}
          </option>
        ))}
      </select>
    </label>
  );
}

interface IntegerProps {
  label: string;
  value: number | null;
  required?: boolean;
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
        min="1"
        value={p.value !== null && Number.isFinite(p.value) ? p.value : ''}
        onChange={e => p.onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
    </label>
  );
}

import {displayTimestamp} from '../timestamp-display';
import * as React from 'react';

interface Props {
  fields: ReadonlyArray<readonly [string, React.ReactNode]>;
  className?: string;
}

/** 읽기 전용 필드 표출을 통일한다. 민감정보 마스킹과 필드 선택은 호출 업무에서 완료해야 한다. */
export function DetailFields({fields, className = 'details'}: Props) {
  return (
    <dl className={className}>
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {value == null || value === '' ? '—' : typeof value === 'string' ? displayTimestamp(value, label) : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

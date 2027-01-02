import {RecordPortError} from '../src/shared/api/record-port';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {secretLiteral} from '../src/app/router/record-specs';

/** 예약과 독립적인 입력만 검증한다. 이력에는 값이 아닌 이름만 남긴다. */
export function manualParameters(input: Values, definition: Values, source: string): string {
  const process = source === 'PROCESS';
  const text = (process ? input.params : input.reqParams) || '';
  const declarations = new Map((definition.params || '').split('\n').map(line => {
    const [name, type] = line.trim().split(/\s+/);
    return [name, type] as const;
  }));
  if ([text, input.reqHeaders, input.reqBody].some(value => value && (value.includes('{scheduleId}') || secretLiteral(value))))
    throw new RecordPortError(422, '예약 ID와 비밀 원문을 사용할 수 없습니다.');
  const names = new Set<string>();
  for (const line of text.split('\n').map(value => value.trim()).filter(Boolean)) {
    const at = line.indexOf('=');
    const name = line.slice(0, at);
    const value = line.slice(at + 1);
    if (at <= 0 || !value || names.has(name)) throw new RecordPortError(422, '이름=값 형식과 중복을 확인하세요.');
    if (process) {
      const type = declarations.get(name);
      if (!type || name === 'bizDate') throw new RecordPortError(422, '업무일자 외에 선언된 파라미터만 입력하세요.');
      if (type === '숫자' && !/^-?\d+(?:\.\d+)?$/.test(value)) throw new RecordPortError(422, '숫자 값을 확인하세요.');
      if (type === '날짜' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value)) throw new RecordPortError(422, '날짜 값을 확인하세요.');
    }
    names.add(name);
  }
  return [...names].join(', ');
}

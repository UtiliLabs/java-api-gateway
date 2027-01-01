import {DbLogSnapshot, DbLogError, logModes, captures, validateDbLog, effectiveMode} from './db-policy';
import type {ExceptionValues, ExceptionCommand, ExceptionSnapshot, Override} from '../../../shared/api/contracts/db-exception';
export {
  type ScopeKind,
  type Override,
  type ExceptionTarget,
  type ExceptionValues,
  type ExceptionRecord,
  type ExceptionSnapshot,
  type ExceptionCommand,
  type DbExceptionPort,
  unavailableDbException
} from '../../../shared/api/contracts/db-exception';

export const emptyException = (): ExceptionValues => ({
  id: '',
  kind: 'ADAPTER',
  targetId: '',
  requestMode: 'INHERIT',
  responseMode: 'INHERIT',
  requestCapture: 'INHERIT',
  responseCapture: 'INHERIT',
  retentionDays: null,
  maxBytes: null
});
/** 후보 공통값을 기준으로 미리보기한다. 활성 정책으로 해석하지 않는다. */
export function resolveException(v: ExceptionValues, common: DbLogSnapshot) {
  const base = common.candidate || common.active;
  const choose = <T>(x: Override<T>, fallback: T): T => (x === 'INHERIT' ? fallback : (x as T));
  return {
    ...base,
    requestMode: choose(v.requestMode, base.requestMode),
    responseMode: choose(v.responseMode, base.responseMode),
    requestCapture: choose(v.requestCapture, base.requestCapture),
    responseCapture: choose(v.responseCapture, base.responseCapture),
    retentionDays: v.retentionDays ?? base.retentionDays,
    maxBytes: v.maxBytes ?? base.maxBytes
  };
}
export function validateException(cmd: ExceptionCommand, s: ExceptionSnapshot) {
  const v = cmd.values,
    keys = Object.keys(emptyException());
  if (!v || Object.keys(v).length !== keys.length || Object.keys(v).some(k => !keys.includes(k)))
    throw new DbLogError(422, '허용되지 않은 예외 입력입니다.');
  if (cmd.revision !== s.revision || cmd.commonRevision !== s.common.revision)
    throw new DbLogError(409, '공통 또는 예외 설정이 변경되었습니다. 다시 조회하세요.');
  if (typeof v.id !== 'string' || !v.id.trim() || v.id !== v.id.trim() || v.id === 'LOG-DEFAULT')
    throw new DbLogError(422, '신규 정책 ID를 확인하세요.');
  if (!s.targets.some(t => t.kind === v.kind && t.id === v.targetId))
    throw new DbLogError(422, '허용된 Adapter/거래 대상을 선택하세요.');
  if (cmd.previousId !== null) {
    const old = s.records.find(r => r.values.id === cmd.previousId);
    if (!old) throw new DbLogError(409, '기존 예외가 없습니다.');
    if (old.values.id !== v.id || old.values.kind !== v.kind || old.values.targetId !== v.targetId)
      throw new DbLogError(422, '기존 정책 ID와 대상은 변경할 수 없습니다.');
  }
  if (
    s.records.some(
      r =>
        r.values.id !== cmd.previousId &&
        (r.values.id === v.id || (r.values.kind === v.kind && r.values.targetId === v.targetId))
    )
  )
    throw new DbLogError(422, '동일 정책 ID 또는 대상의 예외가 이미 등록되어 있습니다.');
  if (
    ![v.requestMode, v.responseMode].every(x => x === 'INHERIT' || logModes.includes(x)) ||
    ![v.requestCapture, v.responseCapture].every(x => x === 'INHERIT' || captures.includes(x))
  )
    throw new DbLogError(422, '저장 방식 또는 수집 범위를 확인하세요.');
  if ([v.retentionDays, v.maxBytes].some(x => x !== null && !Number.isSafeInteger(x)))
    throw new DbLogError(422, '상속 또는 정수 값을 입력하세요.');
  validateDbLog(resolveException(v, s.common), s.common.limits);
}
export function effectiveException(v: ExceptionValues, common: DbLogSnapshot) {
  const resolved = resolveException(v, common);
  return {
    request: effectiveMode(resolved.mode, resolved.requestMode),
    response: effectiveMode(resolved.mode, resolved.responseMode),
    resolved
  };
}

import {
  Capture,
  DbLogError,
  DbLogSnapshot,
  LogMode,
  captures,
  logModes,
  effectiveMode,
  validateDbLog
} from './db-policy';
/** A.17 LGC-06/07/10/11/COPY. 공통 모드·정리 시간은 입력 DTO에 포함하지 않는다. */
/** 적용 범위 코드(공통 코드 LOG_SCOPE의 ADAPTER·API). 표시 이름은 [공통 코드 관리]가 정한다. */
export type ScopeKind = 'ADAPTER' | 'API';
export type Override<T> = T | 'INHERIT';
export interface ExceptionTarget {
  kind: ScopeKind;
  id: string;
  label: string;
}
export interface ExceptionValues {
  id: string;
  kind: ScopeKind;
  targetId: string;
  requestMode: Override<LogMode>;
  responseMode: Override<LogMode>;
  requestCapture: Override<Capture>;
  responseCapture: Override<Capture>;
  retentionDays: number | null;
  maxBytes: number | null;
}
export interface ExceptionRecord {
  values: ExceptionValues;
  revision: number;
}
export interface ExceptionSnapshot {
  common: DbLogSnapshot;
  revision: number;
  permissions: readonly string[];
  targets: readonly ExceptionTarget[];
  records: readonly ExceptionRecord[];
}
export interface ExceptionCommand {
  revision: number;
  commonRevision: number;
  previousId: string | null;
  values: ExceptionValues;
}
export interface DbExceptionPort {
  read(): Promise<ExceptionSnapshot>;
  validate(command: ExceptionCommand): Promise<void>;
  save(command: ExceptionCommand): Promise<ExceptionSnapshot>;
}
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
export const unavailableDbException: DbExceptionPort = {
  async read() {
    throw new DbLogError(503, '예외 조회 API 미연결');
  },
  async validate() {
    throw new DbLogError(503, '예외 검증 API 미연결');
  },
  async save() {
    throw new DbLogError(503, '예외 저장 API 미연결');
  }
};

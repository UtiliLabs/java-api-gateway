import {Capture, DbLogError, DbLogSnapshot, LogMode} from './db-policy';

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
  sync?:boolean;
  common: DbLogSnapshot;
  revision: number;
  permissions: readonly string[];
  targets: readonly ExceptionTarget[];
  records: readonly ExceptionRecord[];
}
export interface ExceptionCommand {
  decision?:import('./db-policy').LogDecision;
  revision: number;
  commonRevision: number;
  previousId: string | null;
  values: ExceptionValues;
}
export interface DbExceptionPort {
  read(id?:string|null): Promise<ExceptionSnapshot>;
  search?:import('./validation').OptionSearch;
  prepare?(command:ExceptionCommand):Promise<import('./db-policy').LogDecision>;
  validate(command: ExceptionCommand): Promise<void>;
  save(command: ExceptionCommand): Promise<ExceptionSnapshot>;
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

import type {ListAbility, ListQuery} from '../list-query';
import type {CodeBook} from '../../codes/code-book';
import type {RecordAuditMetadata} from '../../ui/tables/audit-columns';
import {MessageMap} from '../../messages/catalog';

/** 코드 의미와 메시지 변수 계약은 배포에서 고정한다. 편집 가능한 표시 데이터와 분리한다. */
export type CatalogKind = 'code' | 'message';
export interface Entry {
  id: string;
  group: string;
  name: string;
  text: string;
  enabled: boolean;
  protected: boolean;
  variables: string[];
  references: number;
}
export interface CatalogItem {
  /** 개별 대상의 수정·사용 여부 변경 권한이다. 검토 대역에서 생략하면 메뉴 기본값을 쓴다. */
  canEdit?: boolean;
  canChangeStatus?: boolean;
  audit?: RecordAuditMetadata;
  active: Entry | null;
  candidate: Entry | null;
  revision: number;
}
export interface CatalogSnapshot {
  version?: number;
  generation?: number;
  items: CatalogItem[];
  canWrite: boolean;
  /** 파일 입출력은 메뉴 수정과 별도 권한이다. */
  canExport: boolean;
  canImport: boolean;
  canCreate?: boolean;
  canChangeStatus: boolean;
  total?: number;
}
export interface CatalogCommand {
  kind: CatalogKind;
  entry: Entry;
  version?: number;
  previousId: string | null;
  original?: Entry;
  /** 공통 코드는 그룹 변경 번호, 메시지는 항목 변경 번호를 사용한다. */
  revision?: number;
}
export type CatalogErrorCode = 'VALIDATION' | 'CONFLICT' | 'FORBIDDEN' | 'UNKNOWN' | 'PREPARE_FAILED';
export class CatalogError extends Error {
  constructor(readonly code: CatalogErrorCode, readonly detail?: string) {
    super(code);
    this.name = 'CatalogError';
  }
}
export type CatalogSaveResult = 'PENDING' | 'UNCHANGED' | 'APPLIED';
export interface CatalogPort {
  /** 서버 목록과 같은 조건·열로 전체 검색 결과를 내려받는다. */
  exportList?(kind: CatalogKind, query: ListQuery, columns: readonly string[], signal?: AbortSignal): Promise<{fileName: string; count: number}>;
  readonly ability?: ListAbility;
  read(kind: CatalogKind, query?: ListQuery, signal?: AbortSignal): Promise<CatalogSnapshot>;
  activeMessages(): Promise<MessageMap>;
  /** 활성·사용 중인 공통 코드 전체(선택 상자 값, 04 U61). 로그인한 모든 사용자가 읽는다(메뉴 조회 권한과 무관). */
  activeCodes(): Promise<CodeBook>;
  validate(command: CatalogCommand): Promise<void>;
  save(command: CatalogCommand): Promise<CatalogSaveResult>;
}
const denied = async (): Promise<never> => {
  throw new CatalogError('FORBIDDEN');
};
export const unavailableCatalog: CatalogPort = {
  read: denied,
  activeMessages: denied,
  activeCodes: denied,
  validate: denied,
  save: denied
};

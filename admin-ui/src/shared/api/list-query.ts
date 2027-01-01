import type {Row} from './ui-port';
import type {RecordAuditMetadata} from '../ui/tables/audit-columns';
import type {SearchFieldKind, SearchValue} from '../ui/search/search-conditions';

/**
 * 서버가 페이지 단위로 주는 목록의 질의와 응답 계약이다. 열과 검색 항목은 화면에 보이는 이름으로 가리키고,
 * 서버 항목 이름과 코드 값으로 바꾸는 일은 이 계약을 구현한 포트 한 곳에서만 한다.
 */
export interface ListCondition {
  /** 목록에 보이는 열 이름과 같은 검색 항목 이름. */
  readonly label: string;
  /** period는 이력의 필수 기간이다. 다른 범위와 달리 종료 시각을 포함하지 않는다. */
  readonly kind: SearchFieldKind | 'period';
  /** 비어 있지 않은 값. 범위는 화면 입력값(KST, 양 끝 포함) 그대로다. */
  readonly value: SearchValue;
}
export interface ListQuery {
  /** 1부터 시작한다. */
  readonly page: number;
  readonly size: number;
  /** 생략하면 서버가 정한 기본 순서다. */
  readonly sort?: {readonly column: string; readonly descending: boolean};
  /** 모두 만족해야 하는 조건. */
  readonly conditions: readonly ListCondition[];
}
/** 목록 한 줄과 등록·수정(이력은 저장) 시각. */
export interface ListItem {
  readonly row: Row;
  readonly audit?: RecordAuditMetadata;
}
export interface ListPage {
  readonly items: readonly ListItem[];
  /** 조건에 맞는 전체 건수. */
  readonly total: number;
}
/** 서버가 허용한 목록 조작. 화면은 여기에 없는 항목을 검색·정렬 대상으로 보이지 않는다. */
export interface ListAbility {
  readonly searchable: readonly string[];
  readonly sortable: readonly string[];
}
/** 페이지 단위 조회 포트. 연결되지 않은 화면은 supports가 거짓이고 {@link UiPort.list}를 쓴다. */
export interface PagePort {
  supports(screen: string): boolean;
  ability(screen: string): ListAbility;
  /** @throws Error 서버 거절·연결 실패. 문구는 화면에 그대로 보일 수 있다. signal로 취소하면 AbortError다 */
  page(screen: string, query: ListQuery, signal?: AbortSignal): Promise<ListPage>;
  /** 식별자가 정확히 같은 한 건. 삭제됐거나 볼 수 없으면 null이다. */
  find(screen: string, id: string): Promise<ListItem | null>;
}

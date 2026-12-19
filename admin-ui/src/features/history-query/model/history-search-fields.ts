import type {SearchField} from '../../../shared/ui/search/search-conditions';
import type {HistoryScreen} from './history-query';

/**
 * 이력·거래 조회의 추가(비기본) 검색 항목.
 *
 * 기간·식별 조건은 HistorySearch가 고정 제공하고, 결과·상태는 다른 메뉴와 같은 표준 조건 칸([조건명 ▾][값 ▾])으로 기본 노출한다(primary).
 * 여기서는 02 "검색 가능 항목과 표시 계약"
 * 표(인증 이력 288, 거래 로그 295, 관리자 작업 이력 373) 중 현재 목록 열로 확인 가능한 항목만 추가 조건으로 연결한다.
 * 열에 없는 항목(issuer, Trace ID, 전문 검색 위치 등)은 실제 조회 API·권한이 확정된 뒤 같은 방식으로 추가한다.
 */
const definitions: Record<HistoryScreen, readonly Omit<SearchField, 'column'>[]> = {
  'auth-history': [
    {label: '결과', kind: 'select', primary: true},
    {label: '이력 ID', kind: 'text', match: 'exact'},
    {label: '행위', kind: 'select'},
    {label: '호출 IP', kind: 'text', match: 'exact'},
    {label: '등록일시', kind: 'datetimeRange'}
  ],
  'transaction-logs': [
    {label: '처리 결과', kind: 'select', primary: true},
    {label: '거래 ID', kind: 'text', match: 'exact'},
    {label: '인스턴스 ID', kind: 'reference'},
    {label: 'API 이름', kind: 'text'},
    {label: '응답 코드', kind: 'select'},
    {label: 'SRC Adapter', kind: 'reference'},
    {label: 'TGT Adapter', kind: 'reference'},
    {label: '소요시간', kind: 'numberRange'},
    {label: '등록일시', kind: 'datetimeRange'}
  ],
  'admin-audit': [
    {label: '행위', kind: 'select', primary: true},
    {label: '감사 ID', kind: 'text', match: 'exact'},
    {label: '대상 ID', kind: 'text', match: 'exact'},
    {label: '결과', kind: 'select'},
    {label: '등록일시', kind: 'datetimeRange'}
  ]
};

/** 표시 열 이름으로 열 번호를 결박한다. 열이 없는 항목은 제외한다(빈 조건 생성 금지). */
export function historyExtraFields(screen: HistoryScreen, columns: readonly string[]): SearchField[] {
  return definitions[screen].flatMap(d => {
    const column = columns.indexOf(d.label);
    return column >= 0 ? [{...d, column}] : [];
  });
}

import {transactionInfoColumns} from './transaction-display';
import type {SearchField} from '../../../shared/ui/search/search-conditions';
import type {HistoryScreen} from './history-query';

/**
 * 이력·거래 조회의 추가(비기본) 검색 항목.
 *
 * 기간만 HistorySearch가 고정 제공하고, 나머지는 모두 다른 메뉴와 같은 표준 조건 칸([조건명 ▾][값])이다. 기본 노출은 primary.
 * 여기서는 02 "검색 가능 항목과 표시 계약"
 * 표(인증 이력 288, 거래 로그 295, 작업 이력 373) 중 현재 목록 열로 확인 가능한 항목만 추가 조건으로 연결한다.
 * 열에 없는 항목(issuer, Trace ID, 전문 검색 위치 등)은 실제 조회 거래·권한이 확정된 뒤 같은 방식으로 추가한다.
 */
const definitions: Record<HistoryScreen, readonly Omit<SearchField, 'column'>[]> = {
  'auth-history': [
    {label: 'Client ID', kind: 'reference', primary: true},
    {label: '결과', kind: 'select', codeGroup: 'AUTH_RESULT', primary: true},
    {label: '이력 ID', kind: 'text', match: 'prefix'},
    {label: '행위', kind: 'select', codeGroup: 'AUTH_ACTION'},
    {label: '호출 IP', kind: 'text', match: 'prefix'},
    {label: '등록일시', kind: 'datetimeRange'}
  ],
  'transaction-logs': [
    // 기본 항목: 목록에 보이는 거래 이름(포함 검색)과 처리 결과. 나머지는 [항목 ▾]에서 바꾸거나 + 조건 추가.
    {label: '거래 이름', kind: 'text', primary: true},
    {label: '처리 결과', kind: 'select', codeGroup: 'TX_RESULT', primary: true},
    {label: '거래 ID', kind: 'text', match: 'prefix'},
    {label: '외부 거래 ID(EID)', kind: 'text', match: 'exact'},
    {label: 'GID', kind: 'text', match: 'exact', placeholder: 'GID 전체 입력'},
    {label: 'GID 출처', kind: 'text', match: 'exact'},
    ...transactionInfoColumns.map(label => ({label, kind: 'text' as const, match: 'exact' as const})),
    {label: '인스턴스 ID', kind: 'reference'},
    {label: '거래 코드', kind: 'text'},
    {label: '프로토콜', kind: 'select', codeGroup: 'PROTOCOL'},
    {label: 'SRC Endpoint', kind: 'text'},
    // 응답 코드는 열린 값(HTTP 200·404·504…, TCP 응답 전문 코드)이라 고정 선택 목록이 아니라 입력 + 결과 코드 제안, 앞부분 일치(5 또는 5xx = 5xx 전체).
    {label: '응답 코드', kind: 'reference', match: 'prefix', digitWildcard: true, placeholder: '예: 504 · 5xx'},
    // 값은 'Adapter ID · 설정명'. 앞부분 일치라서 Adapter ID만 넣으면 그 Adapter의 모든 통신 설정(Adapter 기준)을, 전체를 넣으면 그 설정만(역할 기준) 찾는다(04 U79).
    {label: 'SRC 통신 설정', kind: 'reference', match: 'prefix', placeholder: '예: ADH-0001 · ADH-0001-IN01'},
    {label: 'TGT 통신 설정', kind: 'reference', match: 'prefix', placeholder: '예: ADH-0012 · ADH-0012-OUT01'},
    {label: '거래 구분', kind: 'select', codeGroup: 'TX_ORIGIN'},
    {label: 'Client ID', kind: 'text', match: 'prefix'},
    // 실행 방식별 조회(04 U89): 요청 수신·메시지 수신·스케줄·수동·On-Demand·Polling·선행 거래 연계·재처리.
    {label: '실행 계기', kind: 'select', codeGroup: 'TRIGGER_TYPE'},
    {label: '실행 주체', kind: 'text'},
    {label: '처리시간', kind: 'numberRange'},
    {label: '등록일시', kind: 'datetimeRange'}
  ],
  'admin-audit': [
    {label: '행위자', kind: 'text', primary: true},
    {label: '행위', kind: 'select', codeGroup: 'AUDIT_ACTION', primary: true},
    {label: '감사 ID', kind: 'text', match: 'prefix'},
    {label: '대상 ID', kind: 'text', match: 'prefix'},
    {label: '결과', kind: 'select', codeGroup: 'AUDIT_RESULT'},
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

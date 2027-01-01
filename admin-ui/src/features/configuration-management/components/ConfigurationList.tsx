import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import * as React from 'react';
import type {CodeGroupId} from '../../../shared/codes/code-book';
import {RecordsTable, TableViewState} from '../../../shared/ui/tables/RecordsTable';
import {ConfigurationListRow, displayRow} from '../model/configuration-list';
import {fieldKey} from '../../../shared/ui/search/search-conditions';
/** 상태 열 → 공통 코드 그룹(검색 선택 값, 04 U61). */
const stateGroups: Readonly<Record<string, CodeGroupId>> = {
  프로토콜: 'PROTOCOL',
  '사용 상태': 'USE_STATE',
  '진행 단계': 'CANDIDATE_STAGE',
  '노드 적용': 'INSTANCE_APPLY',
  '처리 방식': 'TRADE_KIND',
  '가상 응답': 'VIRTUAL_STATE'
};
/** 업무 열 뒤에 붙는 공통 상태 열. 처리 방식·가상 응답은 거래 등록 관리(모든 거래 한 목록)에서만 표시한다. */
const stateColumns = (virtual: boolean) => [
  ...(virtual ? ['처리 방식'] : []),
  '프로토콜',
  '사용 상태',
  '진행 단계',
  '노드 적용',
  ...(virtual ? ['가상 응답'] : [])
];
/** 거래 목록 행: 상태 열 앞에 처리 방식(동기 요청·응답·비동기·메시지 수신·처리 단계, 04 U89)을 넣는다. 처리 단계 거래 키는 `jobs|ID`다. */
const withKind = (r: ConfigurationListRow): readonly string[] => {
  const d = displayRow(r);
  const n = d.length - stateColumns(true).length + 1;
  return [...d.slice(0, n), r.tradeKind || (r.key.startsWith('jobs|') ? '처리 단계' : '동기 요청·응답'), ...d.slice(n)];
};
/** 공통 테이블의 검색·정렬·페이지·열 설정을 그대로 재사용하는 W03 단일 목록. */
export function ConfigurationList({
  columns,
  filters,
  rows,
  selected,
  onSelect: _onSelect,
  onExport,
  exportOptions,
  exportDisabled,
  onOpen,
  initialView,
  onViewChange,
  environment,
  preferences,
  actions,
  leadAction,
  searchControls,
  searchExtraLabel,
  protocolGroup = 'PROTOCOL',
  initialConditions
}: {
  /**
   * 다른 화면이 넘긴 검색 조건(표시 이름 = 목록 열 이름, 04 U61). 예: Adapter 상세의 '사용 거래 N건' → TGT = 통신 설정 ID.
   * 이 목록에 없는 조건 이름은 버린다.
   */
  initialConditions?: readonly {label: string; value: string}[];
  /** 프로토콜 열 검색 코드 그룹. Adapter 목록은 계열(ADAPTER_PROTOCOL: HTTP/HTTPS 등), 거래 목록은 실제 연결 방식(PROTOCOL). */
  protocolGroup?: CodeGroupId;
  /** 표시 열 밖 참조값 검색 조건의 표시명(예: TGT 개별 서버 주소). */
  searchExtraLabel?: string;
  actions?: React.ReactNode;
  /** 버튼 줄 맨 앞의 조회 버튼(자동 통제 현황). */
  leadAction?: React.ReactNode;
  searchControls?: React.ReactNode;
  preferences?: TablePreferenceContextValue;
  environment?: string;
  columns: string[];
  filters?: React.ComponentProps<typeof RecordsTable>['filters'];
  rows: readonly ConfigurationListRow[];
  initialView?: TableViewState;
  onViewChange?: (view: TableViewState) => void;
  selected: readonly string[];
  onSelect?: (key: string, checked: boolean) => void;
  /** 현재 조회 결과를 보이는 열 그대로 목록 엑셀로 내려받는다(설정 전체 엑셀과 별개, 04 U83). */
  onExport?: (keys: string[], table: {columns: readonly string[]; values: readonly (readonly string[])[]}) => void;
  /** [엑셀 다운로드 ▾]의 추가 항목(설정 전체·신규 등록 양식). 대상은 현재 조회 결과의 키 목록이다. */
  exportOptions?: readonly {label: string; help: string; disabledReason?: string; onSelect: (keys: string[]) => void}[];
  /** 엑셀 다운로드를 쓸 수 없는 이유(권한 등). 있으면 버튼을 비활성으로 보여 준다. */
  exportDisabled?: string;
  onOpen: (key: string) => void;
}) {
  const byId = new Map(rows.map(r => [r.id, r]));
  const virtual = rows.some(r => r.virtualStatus !== undefined);
  // 위험 상태는 조회 결과에 따라 열을 켜고 끄지 않는다(배치가 흔들림, 04 U83). 사용 상태 배지 옆에 고정 표시로 늘 보이고,
  // 인스턴스 적용·가상 응답 열은 [컬럼 설정]과 검색 조건으로 언제든 쓸 수 있다.
  const flags = (r: ConfigurationListRow) => [
    ...(/^사용|변경 후 사용/.test(r.virtualStatus || '')
      ? [{label: '가상 응답', tone: 'warning' as const, title: '가상 응답 ' + r.virtualStatus + ' · 실제 TGT를 호출하지 않는 응답이 있습니다'}]
      : []),
    ...(r.syncStatus === '적용 실패'
      ? [{label: '적용 실패', tone: 'danger' as const, title: '일부 인스턴스에 적용하지 못했습니다 · 상세에서 인스턴스별 결과 확인'}]
      : ['부분 적용', '미확인'].includes(r.syncStatus)
        ? [{label: r.syncStatus === '미확인' ? '적용 미확인' : '부분 적용', tone: 'warning' as const, title: '인스턴스 적용 ' + r.syncStatus + ' · 상세에서 인스턴스별 결과 확인'}]
        : [])
  ];
  const linked = (initialConditions || []).flatMap(a => {
    const f = (filters || []).find(x => x.label === a.label);
    return f && a.value ? [{field: fieldKey(f), value: a.value}] : [];
  });
  return (
    <RecordsTable
      actions={actions}
      leadAction={leadAction}
      searchControls={searchControls}
      preferences={preferences}
      preferenceEnvironment={environment}
      auditFor={r => byId.get(r[0])?.audit}
      // 연관 조회로 조건이 넘어오면 저장된 목록 보기 대신 그 조건으로 연다.
      initialView={linked.length ? undefined : initialView}
      initialConditions={linked.length ? linked : undefined}
      onViewChange={onViewChange}
      columns={[...columns, ...stateColumns(virtual)]}
      filters={[
        ...(filters || []),
        // 목록 뒤에 붙는 운영 상태 열은 선택형 조건으로만 제공하고 기본 3개 조건에는 포함하지 않는다(02 표 424).
        ...stateColumns(virtual).map((label, index) => ({
          column: columns.length + index,
          label,
          kind: 'select' as const,
          codeGroup: label === '프로토콜' ? protocolGroup : stateGroups[label]
        }))
      ]}
      rows={rows.map(r => (virtual ? withKind(r) : displayRow(r)))}
      busy={false}
      error=""
      searchExtraLabel={searchExtraLabel}
      // 목록은 무엇을(식별) · 어디서 어디로(SRC·SRC Endpoint·TGT·TGT Endpoint) · 어떤 방식(프로토콜) · 쓰는지(사용 상태)를 기본으로 보인다(04 U80).
      // 흐름 열이 많은 거래 목록은 한 화면에 들어오도록 수정자를 기본 숨김으로 둔다(수정일시는 보인다).
      // 변경 후보·실효 제한·인스턴스 적용·가상 응답·등록자·수정자는 확인용이라 [컬럼 설정]에서 켜고 상세에서 늘 확인한다.
      // 등록일시·수정일시는 기본 표시(04 U82). 등록자·수정자는 상세 '등록 및 수정 정보'에서 보고 목록에서는 숨긴다(04 U83, 목록 단순화).
      defaultHidden={['노드', '응답 제한 시간', '진행 단계', '노드 적용', '가상 응답', '등록자', '수정자']}
      cellFlags={(column, r) => {
        const row = column === '사용 상태' ? byId.get(r[0]) : undefined;
        return row ? flags(row) : [];
      }}
      searchExtra={r => {
        const row = byId.get(r[0]);
        return row ? [...row.referenceSearch, ...(row.candidateFields || [])] : [];
      }}
      // 일반 설정 목록은 일괄 처리 행위가 없어 행 선택을 두지 않는다. 엑셀 다운로드는 현재 조회 결과 전체가 대상이다.
      onExport={onExport ? (r, table) => onExport(r.map(x => byId.get(x[0])!.key), table) : undefined}
      exportOptions={exportOptions?.map(o => ({...o, onSelect: (r: readonly (readonly string[])[]) => o.onSelect(r.map(x => byId.get(x[0])!.key))}))}
      exportDisabled={exportDisabled}
      onOpen={r => onOpen(byId.get(r[0])!.key)}
    />
  );
}

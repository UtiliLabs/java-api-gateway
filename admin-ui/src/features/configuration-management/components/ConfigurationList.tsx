import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import * as React from 'react';
import type {CodeGroupId} from '../../../shared/codes/code-book';
import {RecordsTable, TableViewState} from '../../../shared/ui/tables/RecordsTable';
import {ConfigurationListRow, displayRow} from '../model/configuration-list';
/** 상태 열 → 공통 코드 그룹(검색 선택 값, 04 U61). */
const stateGroups: Readonly<Record<string, CodeGroupId>> = {
  프로토콜: 'PROTOCOL',
  '사용 상태': 'USE_STATE',
  '변경 후보': 'CANDIDATE_STAGE',
  '노드 적용': 'INSTANCE_APPLY',
  '가상 응답': 'VIRTUAL_STATE'
};
/** 업무 열 뒤에 붙는 공통 상태 열. 가상 응답은 API 등록 관리에서만 표시한다. */
const stateColumns = (virtual: boolean) => [
  '프로토콜',
  '사용 상태',
  '변경 후보',
  '노드 적용',
  ...(virtual ? ['가상 응답'] : [])
];
/** 공통 테이블의 검색·정렬·페이지·열 설정을 그대로 재사용하는 W03 단일 목록. */
export function ConfigurationList({
  columns,
  filters,
  rows,
  selected,
  onSelect: _onSelect,
  onExport,
  exportDisabled,
  onOpen,
  initialView,
  onViewChange,
  environment,
  preferences,
  actions,
  searchControls,
  searchExtraLabel
}: {
  /** 표시 열 밖 참조값 검색 조건의 표시명(예: TGT 개별 서버 주소). */
  searchExtraLabel?: string;
  actions?: React.ReactNode;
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
  /** 조회 결과 전체(키 목록)를 엑셀 양식으로 내려받는다. */
  onExport?: (keys: string[]) => void;
  /** 엑셀 다운로드를 쓸 수 없는 이유(권한 등). 있으면 버튼을 비활성으로 보여 준다. */
  exportDisabled?: string;
  onOpen: (key: string) => void;
}) {
  const byId = new Map(rows.map(r => [r.id, r]));
  const virtual = rows.some(r => r.virtualStatus !== undefined);
  return (
    <RecordsTable
      actions={actions}
      searchControls={searchControls}
      preferences={preferences}
      preferenceEnvironment={environment}
      auditFor={r => byId.get(r[0])?.audit}
      initialView={initialView}
      onViewChange={onViewChange}
      columns={[...columns, ...stateColumns(virtual)]}
      filters={[
        ...(filters || []),
        // 목록 뒤에 붙는 운영 상태 열은 선택형 조건으로만 제공하고 기본 3개 조건에는 포함하지 않는다(02 표 424).
        ...stateColumns(virtual).map((label, index) => ({
          column: columns.length + index,
          label,
          kind: 'select' as const,
          codeGroup: stateGroups[label]
        }))
      ]}
      rows={rows.map(displayRow)}
      busy={false}
      error=""
      searchExtraLabel={searchExtraLabel}
      // 목록은 식별·핵심 상태 위주. 실행 인스턴스·송신 경로·SRC·실효 제한은 상세와 컬럼 설정에서 확인한다.
      defaultHidden={['노드', 'TGT / 송신 URI', 'SRC', '응답 제한 시간']}
      searchExtra={r => {
        const row = byId.get(r[0]);
        return row ? [...row.referenceSearch, ...(row.candidateFields || [])] : [];
      }}
      // 일반 설정 목록은 일괄 처리 행위가 없어 행 선택을 두지 않는다. 엑셀 다운로드는 현재 조회 결과 전체가 대상이다.
      onExport={onExport ? r => onExport(r.map(x => byId.get(x[0])!.key)) : undefined}
      exportDisabled={exportDisabled}
      onOpen={r => onOpen(byId.get(r[0])!.key)}
    />
  );
}

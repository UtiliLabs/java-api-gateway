import {TablePreferenceContextValue} from './table-preferences';
import {RecordAuditMetadata} from './audit-columns';
import type {MessageMap} from '../../messages/catalog';
import * as React from 'react';
import type {ListAbility, ListQuery} from '../../api/list-query';
import type {Row} from '../../api/ui-port';
import {SearchField, SearchSlot} from '../search/search-conditions';

/** 화면별 검색 항목 정의. 공통 선택형 검색 모델을 그대로 사용한다. */
export type ColumnFilter = SearchField;
/** 목록 복귀 시 복원하는 표 상태. 검색은 적용된 조건만 보관한다(입력 초안 제외). */
export interface TableViewState {
  page: number;
  size: number;
  sort: number;
  asc: boolean;
  hidden: number[];
  order?: readonly string[];
  followColumns?: boolean;
  columnOpen: boolean;
  /** 엑셀 다운로드 선택 메뉴 열림. */
  exportOpen?: boolean;
  conditions: SearchSlot[];
}
/** 공통 표의 조작과 표시 계약이다. 업무 변경은 화면에서 주입한 콜백만 호출한다. */
export interface RecordsTableProps {
  actions?: React.ReactNode;
  /** 버튼 줄 맨 앞의 조회 버튼(자동 통제 현황 등). 엑셀 내려받기·올리기 짝을 가르지 않게 따로 받는다. */
  leadAction?: React.ReactNode;
  searchControls?: React.ReactNode;
  preferences?: TablePreferenceContextValue;
  preferenceScreen?: string;
  preferenceEnvironment?: string;
  className?: string;
  storedFor?: (row: Row) => RecordAuditMetadata | undefined;
  auditFor?: (row: Row) => RecordAuditMetadata | undefined;
  identityColumn?: number;
  hideSearch?: boolean;
  /**
   * 행 선택. 일괄 처리 행위가 있는 화면에서만 사용한다(엑셀 다운로드는 선택 없이 조회 결과 전체).
   * label은 선택 열 제목(예: 동기화 대상)으로 선택 용도를 화면에 드러낸다.
   */
  selection?: {
    isSelected: (row: Row) => boolean;
    onChange: (row: Row, checked: boolean) => void;
    label?: string;
    /** 이 행을 고를 수 없는 이유(예: 이미 결정된 변경). 있으면 체크 상자를 잠그고 이유를 보인다. */
    blocked?: (row: Row) => string;
  };
  /** 엑셀 다운로드: 현재 검색·정렬 결과 전체(모든 페이지)를 대상으로 한다. */
  /** 검색 결과 전체와 목록이 보이는 열·표시값(감사·저장 시각 열 포함, 일시는 날짜까지)을 넘긴다. */
  onExport?: (rows: readonly Row[], table: {columns: readonly string[]; values: readonly (readonly string[])[]}) => void;
  /**
   * 엑셀 다운로드의 추가 선택(04 U83). 있으면 [엑셀 다운로드 ▾]가 메뉴가 되어 '목록(보이는 열·조회용)'과 이 선택들을 함께 보인다.
   * 예: 설정 전체(상세·1:N, 올리기 양식) · 신규 등록 양식. rows는 현재 검색 결과 전체다.
   */
  exportOptions?: readonly {label: string; help: string; disabledReason?: string; onSelect: (rows: readonly Row[]) => void}[];
  /** 다운로드 버튼 설명(메뉴별: 올리기 양식 겸용 / 기록 내려받기 전용). */
  exportHelp?: string;
  /** 다운로드를 쓸 수 없는 사유(서버 미연결 등). 있으면 버튼을 비활성화하고 사유를 보여 준다. */
  exportDisabled?: string;
  messages?: MessageMap;
  initialView?: TableViewState;
  onViewChange?: (state: TableViewState) => void;
  /** 바뀌면 첫 페이지로 돌아간다(상위 검색 패널의 [조회]). 서버 목록은 다시 묻는다. */
  searchRevision?: number;
  /**
   * 서버가 한 페이지씩 주는 목록. 있으면 rows는 지금 페이지의 행이고 검색·정렬·페이지 이동을 서버가 처리한다.
   * onQuery는 처음과 표 상태가 바뀔 때마다 불린다. 마지막 질의를 다시 실행하는 일은 화면이 맡는다.
   */
  remote?: {readonly total: number; readonly ability: ListAbility; readonly onQuery: (query: ListQuery) => void};
  /** 표시 열 밖의 참조값(연결 Client·Scope·후보 값 등)을 선택형 추가 조건으로 제공한다. */
  searchExtra?: (row: Row) => readonly string[];
  /** searchExtra 조건의 표시명. */
  searchExtraLabel?: string;
  /** 화면별 검색 항목(기본 노출은 primary 최대 3개). */
  filters?: readonly ColumnFilter[];
  /** 상위 검색 패널(이력 기간 검색 등)이 적용한 추가 조건. hideSearch와 함께 사용한다. */
  externalConditions?: readonly SearchSlot[];
  /** 다른 화면의 연관 조회로 넘겨받은 첫 검색 조건(예: 처리 단계 거래 상세 → 이 거래의 실행 현황). 목록 복귀 상태가 있으면 그것이 우선이다. */
  initialConditions?: readonly SearchSlot[];
  /** 02 표시 계약상 정렬 금지 열(마스킹·암호화 검색 필드 등)의 표시명. */
  unsortableColumns?: readonly string[];
  /** 기본 숨김 열(원본 열 이름). 목록은 식별·핵심 상태 위주로 보이고, 나머지는 컬럼 설정과 상세에서 확인한다. */
  defaultHidden?: readonly string[];
  /** 기존 개인 설정에 없던 신규 선택 열만 첫 전환 때 숨긴다. */
  addedHidden?: Readonly<Record<string,number>>;
  /** 값에 따라 셀을 강조할 추가 클래스(예: 오류 응답 코드·느린 처리시간). 색 외에 값 자체도 함께 표시된다. */
  /** 셀 강조 클래스. cell(열 이름)로 같은 행의 다른 열 값(숨긴 열 포함)을 읽을 수 있다. */
  cellClass?: (column: string, value: string, cell: (name: string) => string | undefined) => string | undefined;
  /**
   * 셀 값 뒤에 붙이는 고정 표시(예: 사용 상태 옆 '가상 응답'·'부분 적용' 경고). 열을 늘리거나 줄이지 않고
   * 위험 상태를 늘 보이게 한다(04 U83). 셀 값·검색·정렬·엑셀에는 영향이 없다.
   */
  cellFlags?: (column: string, row: Row) => readonly {label: string; tone: 'warning' | 'danger'; title?: string}[];
  columns: readonly string[];
  rows: readonly Row[];
  onOpen: (row: Row) => void;
  /** [조회] 시 서버 최신 데이터 재조회(별도 새로고침 버튼 없음). 서버 목록(remote)은 onQuery가 대신한다. */
  onSearch?: () => void;
  busy: boolean;
  error: string;
}

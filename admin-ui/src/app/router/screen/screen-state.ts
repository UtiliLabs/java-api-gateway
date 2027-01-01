import type {Permissions} from '../permissions';
import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
import type {WorkbookKind} from '../../../shared/api/settings-workbook-port';
import {MessageMap} from '../../../shared/messages/catalog';
import {ChangeFlowCounts} from '../../../shared/ui/pages/ChangeFlow';
import * as React from 'react';
import {ApiReference, Row, UiPort} from '../../../shared/api/ui-port';
import {ColumnFilter, TableViewState} from '../../../shared/ui/tables/RecordsTable';
import {type SearchSlot} from '../../../shared/ui/search/search-conditions';
import {HistoryContext, HistoryQuery} from '../../../features/history-query/model/history-query';
import {DeploymentEvidence} from '../../../features/deployment-history/model/deployment-display';
import type {DetailView, RouteTo} from '../../../shared/ui/pages/detail-view';

interface ScreenMeta {
  id: string;
  title: string;
  columns: string[];
  editable: boolean;
  filters?: ColumnFilter[];
}
/** 라우터가 메뉴에 공급하는 조회·조치·복귀 계약이다. */
export interface ScreenProps {
  preferences?: TablePreferenceContextValue;
  environment?: string;
  /** 목록 '＋ 신규 등록'(전용 입력 화면이 있는 설정 메뉴). */
  onCreate?: () => void;
  /** 유형별 등록 버튼(예: 점검 등록·긴급 차단, 내보내기·가져오기). 있으면 '＋ 신규 등록' 대신 표시한다. */
  createActions?: readonly {label: string; danger?: boolean; disabledReason?: string; run: () => void}[];
  /** 로그인 세션 실효 권한(04 U52). 없으면 버튼을 제한하지 않는다(서버가 최종 판단). */
  permissions?: Permissions;
  /** 로그인 ID(본인 신청 승인 금지 판정). */
  user?: string;
  /**
   * 다른 화면에서 넘어올 때 미리 채울 이력 추가 조건(예: 거래 통계 → 거래 로그 조회, 04 U55).
   * 조건 이름은 검색 항목 표시 이름이며, 없는 항목은 무시한다. 기간은 기본(최대 24시간) 그대로 둔다.
   */
  initialConditions?: readonly {label: string; value: string}[];
  /** 첫 조회 뒤 바로 열 상세 키(알림 종의 처리할 일). 없으면(이미 처리·삭제) 목록에 안내한다. */
  openId?: string;
  /** 업무 상세 섹션 뒤에 이어 붙일 전용 섹션(권한 그룹의 메뉴·버튼 권한 표). */
  detailContent?: (row: Row) => React.ReactNode;
  /** 상세 맨 위 '변경 중인 내용' 렌더러(저장 → 승인 → 적용을 거치는 메뉴). */
  detailChange?: (row: Row) => React.ReactNode;
  /** 상세 맨 아래 '업무 조치' 섹션 렌더러. */
  detailOperations?: (row: Row) => React.ReactNode;
  /** 상세 조치·입력 저장 후 증가. 변경되면 목록과 열린 상세를 다시 조회한다(검색·페이지 상태는 유지). */
  revision?: number;
  messages?: MessageMap;
  initialView?: TableViewState;
  onViewChange?: (state: TableViewState) => void;
  screen: ScreenMeta;
  port: UiPort;
  route: RouteTo;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  children?: (rows: readonly Row[]) => React.ReactNode;
  /** 목록 버튼 줄 맨 앞에 더할 조회 버튼(자동 통제 현황 등). */
  listAction?: React.ReactNode;
  /** 탭 화면을 이 설치·사용자가 쓸 수 있는가(기능 모듈, 04 U71·U76). 없으면 모두 보인다. */
  tabAvailable?: (id: string) => boolean;
  /** 상세를 닫았을 때 이 화면 대신 보일 상위 목록으로 이동(하위 화면 전용). */
  onListReturn?: () => void;
}
/** 현재 화면 안에서만 유지되는 목록과 상세·내보내기 상태다. */
export interface ScreenState {
  /** [엑셀 업로드]로 고른 파일(설정 전체 엑셀 작업창이 이어받아 바로 검증). */
  excelFile?: File | null;
  /** [엑셀 다운로드 ▾]에서 고른 설정 전체·신규 양식 내려받기. */
  workbookKind?: WorkbookKind | null;
  /** 설정 전체 내려받기 대상(목록 검색 결과 전체의 ID). */
  workbookIds?: readonly string[];
  /** 사유가 필요한 내려받기의 대상 식별자(사유 입력 중). */
  exportAsk?: readonly string[];
  exportReason?: string;
  exportError?: string;
  exportBusy?: boolean;
  deployment: {environment: string; records: readonly DeploymentEvidence[]} | null;
  /** 변경 처리 흐름 띠 건수(승인·적용 관리, 04 U85). */
  flow?: ChangeFlowCounts | null;
  /** 파일 로그 환경 공통 보존·정리 요약(목록 위 안내). */
  fileRetention?: string;
  audit: ReadonlyMap<Row, RecordAuditMetadata | undefined>;
  excelOpen: boolean;
  exceptionCreate: boolean;
  exceptionCopy: boolean;
  exceptionCanCreate: boolean;
  history: HistoryContext | null;
  historyQuery: HistoryQuery | null;
  historyReset: number;
  historyRevision: number;
  /** 이력 검색 패널에서 적용한 추가 조건. */
  historyExtra: SearchSlot[];
  /** 다른 화면이 넘긴 원래 기간이 24시간을 넘을 때 그 기간(구간 선택 표시용, 04 U83). */
  linkedRange?: {from: string; to: string} | null;
  references: readonly ApiReference[];
  /** 받은 행 전체. 서버 목록은 지금 페이지뿐이다. */
  rows: readonly Row[];
  /** 조건에 맞는 전체 건수(서버 목록에서 쪽수와 건수 표시에 쓴다). */
  total: number;
  busy: boolean;
  error: string;
  message: string;
  dialog: null | {mode: 'detail' | 'create' | 'edit' | 'copy'; row: Row | null};
  /** 열린 상세의 업무 읽기 모델(서버 제공). 실패·미제공이면 기본 상세를 사용한다. */
  detailView?: DetailView | null;
  /** 상세 조회 상태. loading·error는 행 요약으로 조용히 대신하지 않고 그대로 보인다. */
  detailStatus?: 'idle' | 'loading' | 'error';
  detailError?: string;
}

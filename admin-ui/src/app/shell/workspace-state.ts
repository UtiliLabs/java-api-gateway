import {type CodeBook} from '../../shared/codes/code-book';
import type {TablePreferenceContextValue} from '../../shared/ui/tables/table-preferences';
import {MessageMap} from '../../shared/messages/catalog';
import * as React from 'react';
import {Session} from '../../shared/api/ui-port';
import type {SettingsWorkbookPort} from '../../shared/api/settings-workbook-port';
import type {ExcelPort} from '../../shared/api/excel-port';
import {MenuNode} from '../../features/menu-management/model/menu-contract';
import {type CreateVariant} from '../../shared/ui/forms/record-spec';
import {Permissions} from '../router/permissions';
import type {RouteTo} from '../../shared/ui/pages/detail-view';

interface Confirmation {
  title: string;
  message: string;
  label: string;
  run: () => void;
}
export interface ReviewViewProps {
  /** 로그인 세션 실효 권한(04 U52). */
  permissions?: Permissions;
  /** 로그인 ID(본인 신청 승인 금지 판정). */
  user?: string;
  preferences?: TablePreferenceContextValue;
  navigationRevision?: number;
  id: string;
  active: boolean;
  selectedRow?: readonly string[];
  /** 다른 화면의 ID 링크로 넘어왔을 때 목록에서 바로 열 항목 ID. */
  openId?: string;
  /** 다른 화면에서 넘어온 검색 조건(표시 이름 = 목록 열 이름, 예: Adapter 상세의 '사용 거래' → 거래 등록 관리 TGT 조건). */
  initialConditions?: readonly {label: string; value: string}[];
  route: RouteTo;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /**
   * 공통 상세 화면 안의 한 부분으로만 표시(목록·머리말 없음). change는 맨 위 '변경 중인 내용', rows는 이미 있는 조치 표에 이어 붙일
   * '사용 중지 · 삭제' 줄, actions는 '업무 조치' 섹션과 머리말의 [복사등록]·[수정]까지다.
   */
  embedded?: 'change' | 'rows' | 'actions';
  /** 목록 버튼 줄에 더할 조회 버튼(자동 통제 현황). 상세에는 보이지 않는다. */
  listAction?: React.ReactNode;
  intent?: 'create' | 'edit' | 'copy';
  onEdit?: (intent: 'edit' | 'copy') => void;
  onExit?: () => void;
  /** 변경 취소·적용처럼 목록 행이 바뀌는 처리가 끝났을 때. 항목이 사라졌으면 목록에 보일 안내 문구를 함께 준다. */
  onChanged?: (removedNotice?: string) => void;
  /** 설정 전체 엑셀 포트(04 U83). */
  workbook?: SettingsWorkbookPort;
  /** 목록 엑셀 포트. */
  excel?: ExcelPort;
}
export interface ReviewDesign {
  columnList?:(id:string)=>import('../../shared/ui/tables/column-layout').ColumnList|undefined;
  integrated?: (id: string) => boolean;
  /** 입력 화면(신규 등록·수정·복사등록)을 제공하는 메뉴. */
  editable?: (id: string) => boolean;
  /** 저장 → 승인 → 적용을 거치는 메뉴(상세에 '변경 중인 내용'과 '사용 중지 · 삭제'를 둔다). */
  lifecycle?: (id: string) => boolean;
  /** 진행 중인 변경의 단계와 [수정]을 쓸 수 없는 이유. 진행 중인 변경이 없으면 null. */
  change?: (id: string, recordId: string) => {stage: string; editBlocked: string} | null;
  supports: (id: string) => boolean;
  View: React.ComponentType<ReviewViewProps>;
}
/** 로그인 세션이 끝날 때 함께 폐기하는 화면·탐색·입력 상태다. */
export interface WorkspaceState {
  /** 다른 화면에서 넘겨받은 거래 로그 추가 조건(거래 통계 → 거래 로그). 다음 이동에서 지운다. */
  linkConditions?: readonly {label: string; value: string}[];
  /** 알림 설정 관리로 이동할 때 열 탭(링크 대상에 따라). */
  notificationTab?: 'recipients' | 'rules';
  /** 이동 직후 열 상세 키(알림 종). */
  openId?: string;
  /**
   * 다른 화면의 링크(상세 열기·조건 조회)로 왔을 때 출발 화면(의견서 UI-14). 제목 옆 '○○로 복귀'로 출발 탭·넘겨받은 조건·
   * 스크롤 위치를 되살린다. 메뉴로 이동하거나 세션이 바뀌면 지운다.
   */
  returnTo?: {id: string; label: string; conditions?: readonly {label: string; value: string}[]; scrollY: number};
  navigationRevision?: number;
  design: boolean;
  operationRow?: readonly string[];
  /** 목록 '신규 등록'·상세 '수정/복사등록'으로 연 입력 화면 종류. */
  operationIntent?: 'create' | 'edit' | 'copy';
  messages: MessageMap;
  codes: CodeBook;
  dashboardSelection?: import('../../shared/api/contracts/dashboard').DashboardSelection;
  session: Session | null;
  id: string;
  error: string;
  confirmation: Confirmation | null;
  leaving: boolean;
  logoutFailed: boolean;
  loginNotice: string;
  menuNodes: readonly MenuNode[] | null;
  menuError: string;
  /** 관리자 계정 등록·수정·복사등록 입력 화면. 목록/상세는 숨김 상태로 유지해 복귀 시 검색·상세가 보존된다. */
  accountForm?: {intent: 'create' | 'edit' | 'copy'; source?: string};
  /** 명세 기반 등록·수정·복사등록 입력 화면(Client·Scope·인증 정책 등). 목록/상세는 숨겨 둔 채 복귀 시 보존한다. */
  specForm?: {screen: string; intent: 'create' | 'edit' | 'copy'; source?: string; variant?: CreateVariant};
  /** 입력 저장 후 목록 위에 보여 줄 결과 안내. */
  formNotice?: string;
  /** 상세 조치·입력 저장 후 목록·상세 재조회 신호. */
  dataRevision: number;
}
/** 세션이 끝나거나 바뀔 때 비우는 화면 상태(입력 화면·상세 대상·업무 조치·이동 조건·저장 안내). */
export const sessionScopedReset = {
  dashboardSelection: undefined,
  linkConditions: undefined,
  notificationTab: undefined,
  openId: undefined,
  operationRow: undefined,
  operationIntent: undefined,
  accountForm: undefined,
  specForm: undefined,
  formNotice: undefined,
  returnTo: undefined
} as const;

import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import * as React from 'react';
import {Row, UiPort} from '../../../shared/api/ui-port';
import type {Screen} from '../../../shared/config/screen-contract';
import {DashboardTrend, DashboardStatus, WindowMinutes, StatusView} from './dashboard-contract';

/** 대시보드에 주입할 조회 포트·화면 연동 계약이다. */
export interface DashboardProps {
  screen: (id: string) => Screen;
  transactionLogs: () => React.ReactNode;
  preferences?: TablePreferenceContextValue;
  port: UiPort;
  environment: string;
  initialWindow: WindowMinutes;
  maximum: number;
  historyMaximum: number;
  legendCount: number;
  selection?: import('../../../shared/api/contracts/dashboard').DashboardSelection;
  remember: (value: DashboardProps['selection']) => void;
  autoChart: boolean;
  autoStatus: boolean;
  display:import('../../../shared/api/contracts/dashboard-policy').DashboardPolicy;
  refreshSeconds: number;
  statusSeconds: number;
  months: number;
  exportAllowed: boolean;
  allowed: readonly string[];
  /** 화면 이동. openId를 주면 이동한 목록에서 그 상세를 바로 연다(장애 설정 → Adapter 상세, 의견서 UI-14). */
  route: (id: string, conditions?: readonly {label: string; value: string}[], openId?: string) => void;
}
/** 관측 시점과 팝업 선택 범위를 대시보드 안에서만 유지한다. */
export interface DashboardState {
  /** 수신과 송신은 다른 기준으로 선택하며 한 번에 같은 시각을 조회한다. */
  inspectable: ReadonlySet<string>;
  sources: readonly Row[];
  defaultSources: string[];
  defaultTargets: string[];
  incoming: string[];
  targets: readonly Row[];
  selected: string[];
  draft: string[];
  query: string;
  window: WindowMinutes;
  range?: import('../../../shared/api/contracts/dashboard').DashboardRange;
  trend: DashboardTrend | null;
  status: DashboardStatus | null;
  chartBusy: boolean;
  statusBusy: boolean;
  chartError: string;
  statusError: string;
  popup: string | null;
  detail: Row | null;
  popupRows: readonly Row[];
  popupBusy: boolean;
  popupError: string;
  autoChart: boolean;
  autoStatus: boolean;
  /** 'Adapter 서비스 상태' 표 보기 기준(역할 = 통신 설정 단위, Adapter = Adapter 단위 요약). */
  view: StatusView;
}

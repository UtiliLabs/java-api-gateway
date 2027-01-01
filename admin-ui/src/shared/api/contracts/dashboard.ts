/** MON/A.01: existing observation engine, never a transaction-log aggregate. Null = not observed. */
export type WindowMinutes = 1 | 3 | 5;
export interface Series {
  id: string;
  name: string;
  values: readonly (number | null)[];
}
export interface DashboardTrend {
  environment: string;
  observedAt: string;
  snapshotId: string;
  expectedNodes: number;
  observedNodes: number;
  window: WindowMinutes;
  points: readonly string[];
  targets: readonly {
    id: string;
    name: string;
    tps: readonly (number | null)[];
    completed: readonly (number | null)[];
  }[];
  nodes: readonly {
    id: string;
    name: string;
    cpu: readonly (number | null)[];
    memory: readonly (number | null)[];
    heap: readonly (number | null)[];
    disk: readonly (number | null)[];
  }[];
}
export interface DashboardStatus {
  environment: string;
  observedAt: string;
  snapshotId: string;
  total: number;
  observed: number;
  expectedNodes: number;
  observedNodes: number;
  rows: readonly (readonly string[])[];
}
/** 상태 표 보기 기준: 역할(통신 설정 단위) 또는 Adapter 단위(04 U79 §10). */
export type StatusView = 'role' | 'adapter';

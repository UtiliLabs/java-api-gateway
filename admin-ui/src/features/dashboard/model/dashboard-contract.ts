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
const nat = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
export function validDashboardTrend(
  value: unknown,
  environment: string,
  window: WindowMinutes,
  ids: readonly string[]
): value is DashboardTrend {
  const v = value as DashboardTrend;
  if (
    !v ||
    v.environment !== environment ||
    v.window !== window ||
    !v.snapshotId ||
    !Number.isFinite(Date.parse(v.observedAt)) ||
    !nat(v.expectedNodes) ||
    !nat(v.observedNodes) ||
    v.observedNodes > v.expectedNodes ||
    !Array.isArray(v.points) ||
    v.points.length !== window * 12 ||
    !Array.isArray(v.targets) ||
    !Array.isArray(v.nodes) ||
    v.targets.length > 6 ||
    v.nodes.length > 6
  )
    return false;
  const end = Date.parse(v.observedAt);
  if (
    v.points.some(
      (p, i) =>
        !Number.isFinite(Date.parse(p)) ||
        Date.parse(p) > end ||
        (i > 0 && Date.parse(p) - Date.parse(v.points[i - 1]) !== 5000)
    )
  )
    return false;
  const vals = (a: unknown, max = Infinity) =>
    Array.isArray(a) &&
    a.length === v.points.length &&
    a.every(n => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max));
  return (
    new Set(v.targets.map(t => t.id)).size === v.targets.length &&
    v.targets.length === ids.length &&
    v.targets.every(
      t =>
        ids.includes(t.id) &&
        typeof t.name === 'string' &&
        vals(t.tps) &&
        vals(t.completed) &&
        t.completed.every((x: number | null) => x === null || Number.isSafeInteger(x))
    ) &&
    new Set(v.nodes.map(t => t.id)).size === v.nodes.length &&
    v.nodes.every(
      t =>
        typeof t.id === 'string' &&
        typeof t.name === 'string' &&
        vals(t.cpu, 100) &&
        vals(t.memory, 100) &&
        vals(t.heap, 100) &&
        vals(t.disk, 100)
    )
  );
}
export function validDashboardStatus(value: unknown, environment: string): value is DashboardStatus {
  const v = value as DashboardStatus;
  return (
    !!v &&
    v.environment === environment &&
    !!v.snapshotId &&
    Number.isFinite(Date.parse(v.observedAt)) &&
    nat(v.total) &&
    nat(v.observed) &&
    v.observed <= v.total &&
    nat(v.expectedNodes) &&
    nat(v.observedNodes) &&
    v.observedNodes <= v.expectedNodes &&
    Array.isArray(v.rows) &&
    v.rows.length <= 20 &&
    v.rows.length <= v.total &&
    new Set(v.rows.map(r => r[0])).size === v.rows.length &&
    v.rows.every(r => Array.isArray(r) && r.length === 7 && r.every(x => typeof x === 'string'))
  );
}

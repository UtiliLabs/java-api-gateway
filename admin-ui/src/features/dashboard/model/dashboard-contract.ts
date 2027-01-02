import {observationSteps} from '../../../shared/api/contracts/dashboard';

import {type WindowMinutes, type DashboardTrend, type DashboardStatus} from '../../../shared/api/contracts/dashboard';
export {type WindowMinutes, type Series, type DashboardTrend, type DashboardStatus, type StatusView} from '../../../shared/api/contracts/dashboard';

const nat = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
export function validDashboardTrend(
  value: unknown,
  environment: string,
  window: WindowMinutes,
  ids: readonly string[],
  sources: readonly string[],
  period?: {start:number;end:number;count:number}
): value is DashboardTrend {
  const v = value as DashboardTrend;
  const step = observationSteps[window];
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
    v.points.length !== (period?.count ?? window * 60 / step) ||
    !Array.isArray(v.sources) ||
    !Array.isArray(v.targets) ||
    !Array.isArray(v.nodes) ||
    v.nodes.length > 6
  )
    return false;
  const end = Date.parse(v.observedAt);
  if (end % (step*1000) !== 0 || Date.parse(v.points[v.points.length-1]) !== end || (period && end !== period.end)) return false;
  if (
    v.points.some(
      (p, i) =>
        !Number.isFinite(Date.parse(p)) ||
        Date.parse(p) > end ||
        (i > 0 && Date.parse(p) - Date.parse(v.points[i - 1]) !== step * 1000)
    )
  )
    return false;
  const vals = (a: unknown, max = Infinity) =>
    Array.isArray(a) &&
    a.length === v.points.length &&
    a.every(n => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max));
  const incoming = new Set(sources), outgoing = new Set(ids);
  return (
    v.sources.length === sources.length &&
    new Set(v.sources.map(s => s.id)).size === sources.length &&
    v.sources.every(s => incoming.has(s.id) && typeof s.name === 'string' &&
      vals(s.tps) && vals(s.received) && s.received.every((count: number | null, i: number) =>
        count === null ? s.tps[i] === null : Number.isSafeInteger(count) && s.tps[i] === count / step)) &&
    new Set(v.targets.map(t => t.id)).size === v.targets.length &&
    v.targets.length === ids.length &&
    v.targets.every(
      t =>
        outgoing.has(t.id) &&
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
/** 상태 행 첫 열('Adapter ID · 설정명')에서 Adapter ID만 꺼낸다. */
export const statusAdapterId = (ref: string) => ref.split(' · ')[0];
/**
 * 통신 설정 단위 상태 행을 Adapter 단위로 묶는다.
 * 모든 설정이 장애면 '장애', 일부만 장애·주의면 '주의'(부분 장애), 나머지는 '정상'으로 요약한다.
 * 정상/전체·오류 건수는 합산하고, 서버가 준 관측 행만 쓴다(관측 없는 설정을 정상으로 추정하지 않는다).
 */
export function statusByAdapter(rows: readonly (readonly string[])[]): string[][] {
  const groups = new Map<string, (readonly string[])[]>();
  for (const r of rows) groups.set(statusAdapterId(r[0]), [...(groups.get(statusAdapterId(r[0])) || []), r]);
  const rank = (s: string) => (s === '장애' ? 0 : s === '주의' ? 1 : 2);
  return [...groups].map(([id, g]) => {
    const pair = g.map(r => r[4].replace(/\s/g, '').split('/').map(Number));
    const ok = pair.reduce((a, p) => a + (p[0] || 0), 0),
      all = pair.reduce((a, p) => a + (p[1] || 0), 0);
    const errors = g.reduce((a, r) => a + (Number(r[5].replace(/[^\d]/g, '')) || 0), 0);
    const down = g.filter(r => r[3] === '장애').length,
      warn = g.filter(r => r[3] === '주의').length;
    const state = down === g.length ? '장애' : down || warn ? '주의' : g.every(r => r[3] === '정상') ? '정상' : g[0][3];
    const roles = [...new Set(g.map(r => r[2]))].sort().join('·');
    const note =
      `통신 설정 ${g.length}개` +
      (down ? ` · 장애 ${down}` : '') +
      (warn ? ` · 주의 ${warn}` : '') +
      (down && down < g.length ? ' · 일부 장애' : '');
    return [id, g[0][1], roles, state, `${ok}/${all}`, String(errors), note];
  }).sort((a, b) => rank(a[3]) - rank(b[3]) || a[0].localeCompare(b[0]));
}

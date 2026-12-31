import {DashboardStatus, DashboardTrend, WindowMinutes} from '../src/features/dashboard/model/dashboard-contract';
import {fixtures} from './fixtures';
/** 송신 통신 설정(TGT) 처리량·노드 부하 시각 표본(04 U79: 차트 대상은 'Adapter ID · 설정명'). 실제 관측이나 다른 대상의 값으로 사용 금지. */
export function dashboardTrend(window: WindowMinutes, ids: readonly string[]): DashboardTrend {
  const end = Date.parse('2026-12-13T00:30:55+09:00'),
    n = window * 12;
  const all = Array.from({length: 60}, (_, i) => i);
  const points = all.slice(-n).map(i => new Date(end - (59 - i) * 5000).toISOString());
  const tps: Record<string, number[]> = {
    'ADH-0010 · 운영 서버군': [25, 28, 26, 33, 34, 38, 41, 36, 40, 46, 43, 47, 44],
    'ADH-0011 · 운영 서버군': [18, 20, 22, 19, 25, 28, 26, 29, 28, 31, 34, 32, 36],
    'ADH-0012 · 운영 서버군': [12, 14, 14, 13, 15, 17, 16, 17, 16, 12, 8, 3, 0],
    'ADT-0001 · 계정계 전문 송신': [30, 31, 29, 33, 32, 30, 18, 17, 19, 18, 20, 19, 21]
  };
  const series = (a: readonly number[]) =>
    all
      .map(i => {
        const x = (i * (a.length - 1)) / 59,
          j = Math.floor(x);
        return Math.round((a[j] + (a[Math.min(j + 1, a.length - 1)] - a[j]) * (x - j)) * 10) / 10;
      })
      .slice(-n);
  const targets = ids.map(id => {
    const a = tps[id];
    return {
      id,
      name: (fixtures['adapter-channels'] || []).find(r => r[0] === id)?.[2] || id,
      tps: a ? series(a) : points.map(() => null),
      completed: a ? series(a.map((x, i) => Math.round(x * 5 - (i % 3)))).map(Math.round) : points.map(() => null)
    };
  });
  // 인스턴스 관리 표본(JAG-01~03)과 같은 3대. 노드별로 부하 수준을 조금씩 달리해 차트 구분이 보이게 한다.
  const load = [
    {cpu: [20, 18, 20, 19, 20, 18], memory: [62, 61, 62, 62], heap: [52, 53, 51, 52], disk: 38},
    {cpu: [16, 15, 14, 16, 14, 15], memory: [57, 57, 58, 57], heap: [47, 46, 48, 47], disk: 34},
    {cpu: [11, 12, 10, 12, 11, 13], memory: [49, 50, 49, 51], heap: [41, 42, 40, 41], disk: 29}
  ];
  const nodes = ['JAG-01', 'JAG-02', 'JAG-03'].map((id, i) => ({
    id,
    name: id,
    cpu: series(load[i].cpu),
    memory: series(load[i].memory),
    heap: series(load[i].heap),
    disk: points.map((_, j) => (j % 6 === 0 || j === points.length - 1 ? load[i].disk : null))
  }));
  return {
    environment: '개발',
    observedAt: new Date(end).toISOString(),
    snapshotId: 'sample-mon-overview',
    window,
    expectedNodes: 3,
    observedNodes: 3,
    points,
    targets,
    nodes
  };
}
export function dashboardStatus(): DashboardStatus {
  const observed = fixtures.dashboard.map(r => [...r]);
  const known = new Set(observed.map(r => r[0]));
  const missing = [
    // 관측값이 없는 통신 설정(사용 중인 설정 전체 중 위 표본에 없는 것).
    ...(fixtures['adapter-channels'] || []).filter(r => r[8] !== '사용 중지').map(r => [r[0], r[2], r[5] === '수신' ? 'SRC' : 'TGT'])
  ]
    .filter(r => !known.has(r[0]))
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(r => [...r, '미관측', '0 / 0', '0건', '관측값 없음']);
  return {
    environment: '개발',
    observedAt: '2026-12-13T00:31:00+09:00',
    snapshotId: 'sample-mon-status',
    total: observed.length + missing.length,
    observed: observed.length,
    expectedNodes: 3,
    observedNodes: 3,
    rows: [...observed, ...missing].slice(0, 20)
  };
}

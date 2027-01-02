import {reportFor,plot} from './dashboard-excel/metrics';
import {overview,metricSheet} from './dashboard-excel/sheets';
import {chart} from './dashboard-excel/chart';
import {firstData} from './excel-report/drawing';
import {saveReport,type Tab} from './excel-report/workbook';
import {observationSteps, type TrendCursor, type DashboardRange} from '../src/shared/api/contracts/dashboard';
import {DashboardStatus, DashboardTrend, WindowMinutes} from '../src/features/dashboard/model/dashboard-contract';
import {fixtures} from './fixtures';
const sampleNodes = ['JAG-01','JAG-02','JAG-03'];
export const sampleNodeCount = sampleNodes.length;
/** 수신·송신 통신 설정 처리량·노드 부하 시각 표본(04 U79: 차트 대상은 'Adapter ID · 설정명'). 실제 관측이나 다른 대상의 값으로 사용 금지. */
export function dashboardTrend(window: WindowMinutes, ids: readonly string[], input: readonly string[], period?: {start:number;end:number;count:number},cursor?:TrendCursor): DashboardTrend {
  const step = observationSteps[window];
  const capacity = window * 60 / step;
  const end = period?.end ?? Math.floor(Date.now() / (step * 1000)) * step * 1000;
  const snapshotId = 'sample-mon-overview';
  const gap = cursor ? (end-Date.parse(cursor.observedAt))/(step*1000) : NaN;
  const partial = !period && cursor?.snapshotId === snapshotId && Number.isInteger(gap) && gap >= 0 && gap < capacity;
  const n = period?.count ?? (partial ? gap : capacity);
  const points = Array.from({length:n},(_,i) => new Date(end - (n-1-i)*step*1000).toISOString());
  const tps: Record<string, number[]> = {
    'ADH-0010 · 운영 서버군': [25, 28, 26, 33, 34, 38, 41, 36, 40, 46, 43, 47, 44],
    'ADH-0011 · 운영 서버군': [18, 20, 22, 19, 25, 28, 26, 29, 28, 31, 34, 32, 36],
    'ADH-0012 · 운영 서버군': [12, 14, 14, 13, 15, 17, 16, 17, 16, 12, 8, 3, 0],
    'ADT-0001 · 계정계 전문 송신': [30, 31, 29, 33, 32, 30, 18, 17, 19, 18, 20, 19, 21]
  };
  // 절대 시각으로 표본을 만든다. 기간을 바꿔도 겹치는 시점의 값은 같다.
  const times = points.map(Date.parse);
  const missing = Array<null>(n).fill(null);
  const sample = (base: readonly number[] | undefined, counter = false) => {
    if (!base) return missing;
    return times.map(ms => {
      const x = (((ms-1)%3600000+3600000)%3600000) / 3600000 * (base.length-1);
      const j = Math.floor(x);
      const value = Math.max(0,(base[j]+(base[j+1]-base[j])*(x-j))*(1+0.055*Math.sin(ms/16300+j)));
      return counter ? Math.round(value) : Math.round(value*10)/10;
    });
  };
  // 수신은 별도 관측 표본이다. 송신량에서 역산하거나 미관측을 0으로 처리하지 않는다.
  const counts: Record<string,number[]> = {
    'ADH-0001 · 내부 업무 수신': [180,194,200,210,238,220,245,267,248,245,226,231,230],
    'ADH-0001 · 외부 기관 수신': [90,85,93,108,119,135,124,142,139,148,154,169,178],
    'ADH-0002 · 모바일 업무 수신': [36,45,40,51,52,53,62,70,72,69,78,71,80]
  };
  const sources = input.map(id => {
    const received = sample(counts[id],true);
    return {id,name: fixtures['adapter-channels'].find(r => r[0] === id)?.[2] || id,
      received,tps:received === missing ? missing : received.map(v => v===null ? null : v/step)};
  });
  const targets = ids.map(id => {
    const attempts = sample(tps[id]?.map(v => v*step),true);
    return {id,name:fixtures['adapter-channels'].find(r => r[0] === id)?.[2] || id,tps:attempts === missing ? missing : attempts.map(v => v===null ? null : v/step),
      completed:attempts === missing ? missing : attempts.map(v => v===null ? null : Math.max(0,v-1))};
  });
  // 인스턴스 관리 표본(JAG-01~03)과 같은 3대. 노드별로 부하 수준을 조금씩 달리해 차트 구분이 보이게 한다.
  const load = [
    {cpu: [20, 18, 20, 19, 20, 18], memory: [62, 61, 62, 62], heap: [52, 53, 51, 52], disk: 38},
    {cpu: [16, 15, 14, 16, 14, 15], memory: [57, 57, 58, 57], heap: [47, 46, 48, 47], disk: 34},
    {cpu: [11, 12, 10, 12, 11, 13], memory: [49, 50, 49, 51], heap: [41, 42, 40, 41], disk: 29}
  ];
  const nodes = sampleNodes.map((id,i) => {
    const {cpu,memory,heap,disk} = load[i];
    return {id,name:id,cpu:sample(cpu),memory:sample(memory),heap:sample(heap),disk:sample([disk,disk])};
  });
  return {
    environment: '개발',
    observedAt: new Date(end).toISOString(),
    snapshotId, after:partial ? cursor?.observedAt : undefined,
    window,
    expectedNodes: 3,
    observedNodes: 3,
    points,
    sources, targets,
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
    observedAt: new Date().toISOString(),
    snapshotId: 'sample-mon-status',
    total: observed.length + missing.length,
    observed: observed.length,
    expectedNodes: 3,
    observedNodes: 3,
    rows: [...observed, ...missing].slice(0, 20)
  };
}

/** 검토용 파일은 표본임을 파일명과 안내 시트에 명시해 실제 관측 근거와 구분한다. */
export function downloadSampleTrend(trend:DashboardTrend,range:DashboardRange,step:number) {
  const report = reportFor(trend,range,step);
  const tabs:Tab[] = [{name:'조회 요약',sheet:overview(report)}];
  for (const m of report.metrics) {
    const p = plot(report,m);
    const start = p.grouped ? firstData+report.times.length+2 : firstData;
    tabs.push({name:m.name,sheet:metricSheet(report,m,p),chart:p.series.length ? chart(m,p,start,step) : undefined});
  }
  saveReport(tabs,'JAG_dashboard_sample_'+range.start.slice(0,10)+'_'+range.end.slice(0,10)+'.xlsx');
}

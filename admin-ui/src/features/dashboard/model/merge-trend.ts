import {observationSeconds, type DashboardTrend} from '../../../shared/api/contracts/dashboard';
import {validDashboardTrend} from './dashboard-contract';

/** 같은 세대의 연속 구간만 병합한다. 대상·세대 변경이나 시간 역전은 전체 창으로 복구한다. */
export function mergeTrend(base:DashboardTrend,next:DashboardTrend,ids:readonly string[],sources:readonly string[]):DashboardTrend|null {
  if (next.after !== base.observedAt || next.snapshotId !== base.snapshotId ||
      next.environment !== base.environment || next.window !== base.window) return null;
  const start = Date.parse(base.observedAt), end = Date.parse(next.observedAt);
  const count = (end-start)/(observationSeconds*1000);
  if (count === 0 && next.points?.length === 0) return base;
  if (!Number.isInteger(count) || count <= 0 || count >= base.points.length ||
      !validDashboardTrend(next,base.environment,base.window,ids,sources,{start,end,count})) return null;
  const inputs = new Map(base.sources.map(r => [r.id,r]));
  const outputs = new Map(base.targets.map(r => [r.id,r]));
  const nodes = new Map(base.nodes.map(r => [r.id,r]));
  if (nodes.size !== next.nodes.length || next.nodes.some(n => !nodes.has(n.id)) ||
      next.sources.some(r => !inputs.has(r.id)) || next.targets.some(r => !outputs.has(r.id))) return null;
  // 새 응답에는 이전 창 참조를 남기지 않는다. 미관측 배열은 동일한 경우 재사용한다.
  const append = <T,>(prior:readonly T[],delta:readonly T[]) => {
    if (delta.every(x => x === null) && prior.every(x => x === null)) return prior;
    const result = new Array<T>(prior.length);
    const length = prior.length-count;
    for (let i=0;i<length;i++) result[i] = prior[i+count];
    for (let i=0;i<count;i++) result[length+i] = delta[i];
    return result;
  };
  return {...next,after:undefined,points:append(base.points,next.points),
    sources:next.sources.map(row => {
      const old = inputs.get(row.id)!;
      return {...row,tps:append(old.tps,row.tps),received:append(old.received,row.received)};
    }),
    targets:next.targets.map(row => {
      const old = outputs.get(row.id)!;
      return {...row,tps:append(old.tps,row.tps),completed:append(old.completed,row.completed)};
    }),
    nodes:next.nodes.map(row => {
      const old = nodes.get(row.id)!;
      return {...row,cpu:append(old.cpu,row.cpu),memory:append(old.memory,row.memory),
        heap:append(old.heap,row.heap),disk:append(old.disk,row.disk)};
    })
  };
}

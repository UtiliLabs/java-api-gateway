import {graph} from '../excel-report/graph';
import type {Metric,Plot} from './metrics';

/** 각 지표 탭의 관측값이 있는 선만 그린다. */
export function chart(m:Metric,p:Plot,start:number,step:number) {
  const title = m.name+' ('+m.unit+') · '+step+'초 '+(p.grouped ? '평균' : '실측')+' · 한국 시각';
  return graph(m.name,title,start,p.axis.length,p.series.map(s=>({index:s.index,label:s.label,single:s.stats.count===1})),true,m.unit==='%');
}

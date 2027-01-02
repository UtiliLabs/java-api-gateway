import {summarize} from '../model/trend-samples';
import * as React from 'react';
import type {Series} from '../model/dashboard-contract';

/** 공통 색을 순환하며 한 차트에서 색이 겹치는 계열은 선 모양도 바꾼다. */
const colors = ['var(--chart-1)','var(--chart-2)','var(--chart-3)','var(--chart-4)','var(--chart-5)','var(--chart-6)'];
const patterns = [undefined,'7 3','2 3','8 3 2 3','5 2 2 2','10 3 3 3 3 3'];
/** 선과 범례의 색을 동일하게 유지한다. */
export const seriesColor = (index:number) => colors[index % colors.length];
/** 첫 색상 묶음은 실선으로 표시한다. */
export const seriesDash = (index:number) => patterns[Math.floor(index/colors.length) % patterns.length];

interface LegendProps {
  label:string; series:readonly Series[]; limit?:number;
  highlighted?:string; highlight?:(id?:string) => void;
  onOpen?:(id:string) => void; mayOpen?:(id:string) => boolean;
}

/** 모든 선은 유지하고 이름만 요약한다. 관측 가능한 계열부터 보여 주며 전체 목록에서 키보드로 강조할 수 있다. */
export function TrendLegend({label,series,limit,highlighted,highlight,onOpen,mayOpen}:LegendProps) {
  const panel = React.useRef<HTMLDetailsElement>(null);
  const entries = series.map((s,index) => ({s,index,missing:s.values.length > 0 && !summarize(s.values).count}));
  const summary = [...entries].sort((a,b) => Number(a.missing)-Number(b.missing)).slice(0,limit ?? entries.length);
  const focused = entries.find(entry => entry.s.id === highlighted);
  if (focused && summary.length && !summary.includes(focused)) summary[summary.length-1] = focused;
  const render = ({s,index,missing}:typeof entries[number]) => {
    const inspect = onOpen && (!mayOpen || mayOpen(s.id));
    const attrs = {
      title:s.id+' · '+s.name, 'data-active':highlighted === s.id,
      onMouseEnter:() => highlight?.(s.id), onMouseLeave:() => highlight?.(),
      onFocus:() => highlight?.(s.id), onBlur:() => highlight?.()
    };
    const name = <>
      <svg width="16" height="6" aria-hidden="true"><path d="M0 3H16" stroke={seriesColor(index)} strokeWidth="3" strokeDasharray={seriesDash(index)}/></svg>
      <span className="mon-series-label">{s.id}</span>{missing && <small>N/A</small>}
    </>;
    return inspect ? <button key={s.id} {...attrs} onClick={() => {
      if (panel.current) panel.current.open = false;
      highlight?.(); onOpen(s.id);
    }}>{name}</button> : <span key={s.id} className="mon-legend-item" tabIndex={highlight ? 0 : undefined} {...attrs}>{name}</span>;
  };
  return <div className="mon-legend">
    {summary.map(render)}
    {summary.length < entries.length && <details className="mon-all-series" ref={panel}
      onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}
      onKeyDown={e => {if (e.key === 'Escape') {
        e.currentTarget.open = false; e.currentTarget.querySelector('summary')?.focus(); highlight?.();
      }}}>
      <summary aria-label={label+' 전체 범례'}>전체 {entries.length}개</summary>
      <div>{entries.map(render)}</div>
    </details>}
  </div>;
}

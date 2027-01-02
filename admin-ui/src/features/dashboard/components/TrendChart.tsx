import {useId} from 'react';
import {summarize,trace} from '../model/trend-samples';
import {TrendLegend,seriesColor,seriesDash} from './TrendLegend';
import {Series} from '../model/dashboard-contract';
import {time} from '../model/observation-time';

// 자정을 넘는 관측에서 양쪽 끝의 같은 시각을 날짜로 구별한다.
const stamp = (iso: string) => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(5,10) + ' ' + time(iso);
const fmt = (n: number) => n.toLocaleString('ko-KR', {maximumFractionDigits: 1});
/** 관측하지 않은 구간은 비워 두고 실측값만 선과 점으로 연결한다. */
export function TrendChart({
  label,step,
  points,
  series,
  percent = false,
  onOpen,
  mayOpen, legendCount, highlighted, highlight,
  description,
  legend = true
}: {
  label: string; step:number;
  points: readonly string[];
  series: readonly Series[];
  percent?: boolean;
  onOpen?: (id: string) => void;
  legendCount?: number; highlighted?: string; highlight?: (id?:string) => void;
  mayOpen?: (id:string) => boolean;
  description?: string;
  legend?: boolean;
}) {
  const chartId = useId();
  const max = series.reduce((highest,s) => Math.max(highest,summarize(s.values).high),1);
  const ceiling = percent
    ? 100
    : Math.ceil(max / Math.pow(10, Math.floor(Math.log10(max)))) * Math.pow(10, Math.floor(Math.log10(max)));
  const has = series.some(s => summarize(s.values).count > 0);
  const y = (n: number) => 100 - (n / ceiling) * 100;
  return (
    <div className="mon-chart">
      <div className="mon-chart-head">
        <h3 title={description ?? label}>{label}</h3>
        {legend && (
          <TrendLegend series={series} label={label} limit={legendCount} highlighted={highlighted}
            highlight={highlight} onOpen={onOpen} mayOpen={mayOpen}/>
        )}
      </div>
      {has ? (
        <div className="mon-plot">
          <div className="mon-y-axis">
            {[1, 0.5, 0].map(v => (
              <span key={v}>{fmt(ceiling * v)}</span>
            ))}
          </div>
          <svg role="img" aria-label={label + ' 추이'} viewBox="0 0 1000 100" preserveAspectRatio="none">
            {[0, 0.5, 1].map(v => (
              <line
                key={v}
                x1="0"
                x2="1000"
                y1={y(ceiling * v)}
                y2={y(ceiling * v)}
                className="mon-grid-line"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {series.map((s, i) => {
              if (!summarize(s.values).count) return null;
              const {path,lone,bars,buckets} = trace(s.values,ceiling,step,points[0]);
              return (
                <g key={s.id} opacity={highlighted && highlighted !== s.id ? 0.16 : 1}>
                  {bars && <path d={bars} fill="none" style={{stroke:seriesColor(i)}} strokeOpacity=".35" strokeWidth="4" vectorEffect="non-scaling-stroke" />}
                  {lone && <path d={lone} style={{stroke: seriesColor(i)}} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
                  <defs><path id={chartId+i} d={path} vectorEffect="non-scaling-stroke"/></defs>
                  <use href={'#'+chartId+i} fill="none" style={{stroke:seriesColor(i)}} strokeDasharray={seriesDash(i)}
                    strokeWidth={highlighted === s.id ? 3 : 2} vectorEffect="non-scaling-stroke"/>
                  {/* 구간마다 DOM을 만들지 않고 현재 가리키는 선의 표본만 읽는다. */}
                  <use href={'#'+chartId+i} stroke="transparent" strokeWidth="8" fill="none" pointerEvents="stroke"
                    onPointerEnter={() => highlight?.(s.id)} onPointerLeave={() => highlight?.()}
                    onClick={onOpen && (!mayOpen || mayOpen(s.id)) ? () => onOpen(s.id) : undefined}
                    onPointerMove={event => {
                      const rect = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
                      const pos = Math.round((event.clientX-rect.left)/rect.width*(points.length-1));
                      const bucket = buckets.find(b => pos >= b.first && pos <= b.last);
                      const title = event.currentTarget.firstElementChild;
                      if (title) title.textContent = !bucket?.count ? s.id : pointTitle(s,bucket,points,percent);
                    }}><title>{s.id}</title></use>
                </g>
              );
            })}
          </svg>
          <div className="mon-x-axis">
            <span>{stamp(points[0])}</span>
            <span>{stamp(points[points.length - 1])}</span>
          </div>
        </div>
      ) : (
        <div className="mon-na">{series.length ? 'N/A · 관측값 없음' : '표시할 Adapter를 선택해 주세요.'}</div>
      )}
    </div>
  );
}

/** 최저와 최고가 발생한 실제 시각을 보여 준다. 관측이 빠진 구간은 표본 수와 함께 읽는다. */
function pointTitle(series:Series,r:ReturnType<typeof trace>['buckets'][number],points:readonly string[],percent:boolean):string {
  const unit = percent ? '%' : '';
  const all = summarize(series.values);
  const label = r.first === r.last ? stamp(points[r.last])+' · ' : stamp(points[r.first])+' ~ '+stamp(points[r.last])+' · 평균 ';
  const extrema = (b:ReturnType<typeof summarize>) => '최저 '+fmt(b.low)+unit+' ('+stamp(points[b.minIndex])+') · 최고 '+fmt(b.high)+unit+' ('+stamp(points[b.maxIndex])+')';
  return series.id+' · '+label+fmt(r.average)+unit+
    (r.first === r.last ? '' : '\n구간 '+extrema(r)+' · 표본 '+r.count+'/'+(r.last-r.first+1))+
    '\n기간 평균 '+fmt(all.average)+unit+' · 표본 '+all.count+'/'+points.length+'\n기간 '+extrema(all);
}

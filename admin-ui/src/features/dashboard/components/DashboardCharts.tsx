import * as React from 'react';
import {summarize} from '../model/trend-samples';
import {Row} from '../../../shared/api/ui-port';
import {Series} from '../model/dashboard-contract';
import type {DashboardProps as Props, DashboardState as State} from '../model/dashboard-state';
import {TrendChart} from './TrendChart';
import {observationSeconds} from '../../../shared/api/contracts/dashboard';
import {DashboardControls} from './DashboardControls';

interface ChartProps {
  display:import('../../../shared/api/contracts/dashboard-policy').DashboardPolicy;
  refreshSeconds:number;
  download?: Props['port']['exportDashboard'];
  s: Readonly<State>; maximum: number; historyMaximum:number; legendCount: number; months: number; exportAllowed: boolean;
  can: (id: string,ref?:string) => boolean;
  open: (id: string, row?: Row) => void;
  adapter: (id: string) => void;
  update: React.Component<Props, State>['setState'];
  node: (id: string) => void;
  loadChart: (force?: boolean) => Promise<void>;
  selectChart: (patch: Partial<State>) => void;
}

/** 차트 선택·조회와 수신·송신·노드 자원 추이를 표시한다. */
export function DashboardCharts(props:ChartProps) {
  const {s,legendCount,can,open,adapter,node} = props;
  const [highlight,mark] = React.useState<{src:boolean;id:string}>();
  const t = s.trend;
  const minutes = t ? t.points.length*observationSeconds/60 : s.window;
  const seconds = props.display.tiers.find(r => r.minutes >= minutes)!.step;
  const unit = (seconds%60 ? seconds+'초' : seconds/60+'분')+(seconds > observationSeconds ? ' 평균 · 최저~최고' : ' 구간');
  const points = t?.points || [];
  const ns = (k: 'cpu' | 'memory' | 'heap' | 'disk'): Series[] =>
    t?.nodes.map(r => ({id: r.id, name: r.name, values: r[k]})) || [];
  const directions = (['수신','송신'] as const).map(label => {
    const src = label === '수신';
    const ids = src ? s.incoming : s.selected;
    const order = new Map(ids.map((id,i) => [id,i]));
    const rows = src ? t?.sources : t?.targets;
    const measured = rows?.filter(row => summarize(row.tps).count > 0).length ?? 0;
    const series = (rate: boolean): Series[] => {
      if (!rows) return ids.map(id => ({id, name: id, values: []}));
      // 같은 통신 설정은 서버 응답 순서가 바뀌어도 위·아래 차트에서 같은 색을 유지한다.
      return [...rows].sort((a,b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)).map(row => ({
        id: row.id, name: row.name, values: rate ? row.tps : 'received' in row ? row.received : row.completed
      }));
    };
    const focus = {
      legendCount, highlighted: highlight?.src === src && order.has(highlight.id) ? highlight.id : undefined,
      highlight: (id?:string) => mark(id ? {src,id} : undefined)
    };
    const onOpen = can('adapters') ? adapter : undefined;
    return <section key={label} aria-label={label + ' 관측'} className="mon-tgt">
      <div className="mon-chart-tools">
        <button aria-label={label + ' 통신 설정 선택'} onClick={() => open(src ? 'source-selection' : 'selection')}>
          {label} 통신 설정 · {ids.length}/{src ? s.sources.length : s.targets.length} 선택 ▾
        </button>
        {rows && ids.length > 0 && <small title="현재 관측 기간에 TPS 표본이 하나라도 있는 통신 설정 수입니다.">
          관측 {measured}개{measured < ids.length && <> · 미관측 {ids.length-measured}개</>}
        </small>}
      </div>
      <TrendChart step={seconds} {...focus} label={label + ' 통신 설정별 TPS'+(seconds>observationSeconds ? ' ('+unit+')' : '')} points={points} series={series(true)} onOpen={onOpen} mayOpen={id => can('adapters',id)}
        description={(src ? '수신 요청 수' : '송신 시도 수') + ' ÷ 5초 · 선에 마우스를 올리면 실측값과 기간 최저·최고를 표시합니다.'} />
      <TrendChart step={seconds} {...focus} label={(src ? '수신 요청 건수' : '송신 처리 건수') + ' (' + unit + ')'} points={points}
        series={series(false)} onOpen={onOpen} mayOpen={id => can('adapters',id)} description={src ? '수신 통신 설정이 식별된 요청' : '송신 측 종결 거래 · 재시도는 별도 거래로 세지 않습니다.'} />
    </section>;
  });
  return (
    <>
      <DashboardControls {...props}/>
      <div className="mon-charts">
        <div className="mon-directions">{directions}</div>
        <div className="mon-resources">
          {(
            [
              ['CPU (%)', 'cpu'],
              ['시스템 Memory (%)', 'memory'],
              ['JVM Heap (%)', 'heap'],
              ['Disk (%)', 'disk']
            ] as const
          ).map(([label, key]) => (
            <TrendChart
              step={seconds} key={key}
              label={label}
              points={points}
              series={ns(key)}
              percent
              onOpen={can('instances') ? id => node(id) : undefined}
            />
          ))}
        </div>
      </div>
    </>
  );
}

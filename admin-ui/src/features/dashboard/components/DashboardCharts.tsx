import * as React from 'react';
import {Row} from '../../../shared/api/ui-port';
import {WindowMinutes, Series} from '../model/dashboard-contract';
import type {DashboardProps as Props, DashboardState as State} from '../model/dashboard-state';
import {TrendChart} from './TrendChart';
import {time} from '../model/observation-time';

interface ChartProps {
  s: Readonly<State>;
  can: (id: string) => boolean;
  open: (id: string, row?: Row) => void;
  adapter: (id: string) => void;
  update: React.Component<Props, State>['setState'];
  node: (id: string) => void;
  loadChart: (force?: boolean) => Promise<void>;
  selectChart: (patch: Partial<State>) => void;
}

/** 차트 선택·조회와 송신·노드 자원 추이를 표시한다. */
export function DashboardCharts({s, can, open, adapter, update, node, loadChart, selectChart}: ChartProps) {
  const t = s.trend;
  const points = t?.points || [];
  const series = (k: 'tps' | 'completed'): Series[] =>
    t?.targets.map(r => ({id: r.id, name: r.name, values: r[k]})) ||
    s.selected.slice(s.group * 6, s.group * 6 + 6).map(id => ({id, name: id, values: []}));
  const ns = (k: 'cpu' | 'memory' | 'heap' | 'disk'): Series[] =>
    t?.nodes.map(r => ({id: r.id, name: r.name, values: r[k]})) || [];
  const pages = Math.max(1, Math.ceil(s.selected.length / 6));
  return (
    <>
      <section className="panel mon-controls">
        <label>
          관측 기간{' '}
          <select
            aria-label="관측 기간"
            value={s.window}
            onChange={e => selectChart({window: Number(e.target.value) as WindowMinutes})}
          >
            <option value={1}>최근 1분</option>
            <option value={3}>최근 3분</option>
            <option value={5}>최근 5분</option>
          </select>
        </label>
        <span className="mon-select">
          송신 통신 설정{' '}
          <button onClick={() => open('selection')}>
            {s.selected.length
              ? s.selected[0] + (s.selected.length > 1 ? ' 외 ' + (s.selected.length - 1) + '개' : '')
              : '선택 없음'}{' '}
            ▾
          </button>
          <small>
            {s.selected.length}/{s.targets.length} 선택
          </small>
        </span>
        <label className="mon-auto">
          <input type="checkbox" checked={s.autoChart} onChange={e => update({autoChart: e.target.checked})} />
          자동 갱신
        </label>
        <button className="primary" disabled={s.chartBusy} onClick={() => void loadChart()}>
          새로고침
        </button>
      </section>
      <div className="mon-charts">
        <div className="mon-tgt">
          <div className="mon-chart-tools">
            <span>
              {s.chartBusy
                ? '조회 중…'
                : s.chartError ||
                  (t ? `관측 ${t.observedNodes}/${t.expectedNodes} · ${time(t.observedAt)}` : '미관측')}
            </span>
            <div>
              <button
                aria-label="이전 범례"
                disabled={s.group === 0}
                onClick={() => selectChart({group: s.group - 1})}
              >
                ‹
              </button>
              <small>
                {s.group + 1}/{pages}
              </small>
              <button
                aria-label="다음 범례"
                disabled={s.group + 1 >= pages}
                onClick={() => selectChart({group: s.group + 1})}
              >
                ›
              </button>
            </div>
          </div>
          <TrendChart
            label="송신 통신 설정별 TPS"
            points={points}
            series={series('tps')}
            onOpen={id => adapter(id)}
          />
          <TrendChart
            label="송신 통신 설정별 처리 건수 (5초 구간)"
            points={points}
            series={series('completed')}
            onOpen={id => adapter(id)}
          />
        </div>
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
              key={key}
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

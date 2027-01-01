import {Series} from '../model/dashboard-contract';
import {time} from '../model/observation-time';

/** 계열 색은 공통 차트 토큰(theme.css --chart-1~6)을 순서대로 쓴다. SVG 속성은 CSS 변수를 못 읽으므로 style로 넘긴다. */
const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];
const fmt = (n: number) => n.toLocaleString('ko-KR', {maximumFractionDigits: 1});
/** 관측하지 않은 구간은 비워 두고 실측값만 선과 점으로 연결한다. */
export function TrendChart({
  label,
  points,
  series,
  percent = false,
  onOpen,
  legend = true
}: {
  label: string;
  points: readonly string[];
  series: readonly Series[];
  percent?: boolean;
  onOpen?: (id: string) => void;
  legend?: boolean;
}) {
  const max = Math.max(1, ...series.flatMap(p => p.values.filter((x): x is number => x !== null)));
  const ceiling = percent
    ? 100
    : Math.ceil(max / Math.pow(10, Math.floor(Math.log10(max)))) * Math.pow(10, Math.floor(Math.log10(max)));
  const has = series.some(s => s.values.some(x => x !== null));
  const x = (i: number) => (i * 1000) / Math.max(1, points.length - 1);
  const y = (n: number) => 100 - (n / ceiling) * 100;
  return (
    <div className="mon-chart">
      <div className="mon-chart-head">
        <h3 title={label.includes('TPS') ? '최근 완료된 5초 구간의 TGT 송신 시도 건수 ÷ 5' : label}>{label}</h3>
        {legend && (
          <div className="mon-legend">
            {series.map((s, i) =>
              // 인스턴스 조회 권한이 없으면 범례는 글자로만 보인다(누를 수 없는 버튼을 두지 않는다, 04 U88).
              onOpen ? (
                <button key={s.id} title={s.id + ' · ' + s.name} onClick={() => onOpen(s.id)}>
                  <i style={{background: colors[i]}} />
                  {s.id}
                  {s.values.every(v => v === null) ? ' · N/A' : ''}
                </button>
              ) : (
                <span key={s.id} className="mon-legend-item" title={s.id + ' · ' + s.name}>
                  <i style={{background: colors[i]}} />
                  {s.id}
                  {s.values.every(v => v === null) ? ' · N/A' : ''}
                </span>
              )
            )}
          </div>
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
              let path = '',
                previous = -1;
              const interval = percent && label === 'Disk (%)' ? 6 : 1;
              s.values.forEach((v, j) => {
                if (v === null) return;
                path += (previous >= 0 && j - previous <= interval ? ' L' : ' M') + x(j) + ',' + y(v);
                previous = j;
              });
              // 앞뒤로 이어질 관측이 없는 점만 둥근 점으로 보인다(늘어나는 그림이라 circle은 찌그러진다).
              const lone = s.values
                .map((v, j) =>
                  v !== null && !s.values.some((w, k) => w !== null && k !== j && Math.abs(k - j) <= interval) ? `M${x(j)},${y(v)}h0` : ''
                )
                .join('');
              return (
                <g key={s.id}>
                  {lone && <path d={lone} style={{stroke: colors[i]}} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
                  <path d={path} fill="none" style={{stroke: colors[i]}} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  {s.values.map((v, j) =>
                    v === null ? null : (
                      <circle key={j} cx={x(j)} cy={y(v)} r="3" fill="transparent">
                        <title>{s.id + ' · ' + time(points[j]) + ' · ' + fmt(v) + (percent ? '%' : '')}</title>
                      </circle>
                    )
                  )}
                </g>
              );
            })}
          </svg>
          <div className="mon-x-axis">
            <span>{time(points[0]).slice(0, 5)}</span>
            <span>{time(points[points.length - 1]).slice(0, 5)}</span>
          </div>
        </div>
      ) : (
        <div className="mon-na">{series.length ? 'N/A · 관측값 없음' : '표시할 Adapter를 선택해 주세요.'}</div>
      )}
    </div>
  );
}

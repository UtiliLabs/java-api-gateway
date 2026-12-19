import * as React from 'react';
import {rate, type StatHour} from '../model/statistics';

/**
 * 시간대별 분포(0~23시, 04 U60). 조회 기간에서 각 시각의 하루 평균 건수를 막대로 보이고,
 * 가장 바쁜 시간(폭주 시간대)과 가장 한가한 시간(작업 창 후보)을 문장과 막대 색으로 짚어 준다.
 * TPS는 그 시간의 평균 초당 건수(하루 평균 ÷ 3,600)이며 순간 최대 TPS가 아니다(순간 값은 [대시보드]).
 */
interface Props {
  hours: readonly StatHour[];
  /** 하루만 조회한 시간별 추이는 그 자체가 시간대 분포이므로 요약 문장만 보인다(같은 막대를 두 번 그리지 않는다). */
  summaryOnly?: boolean;
}

const n = (v: number) => Math.round(v).toLocaleString('ko-KR');
const compact = new Intl.NumberFormat('ko-KR', {notation: 'compact', maximumFractionDigits: 1});
const tps = (perHour: number) => {
  const v = perHour / 3600;
  return v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2);
};
const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(m => m * e >= v) || 10) * e;
};
const span = (h: number) => `${String(h).padStart(2, '0')}시~${String((h + 1) % 24).padStart(2, '0')}시`;

export function HourProfile({hours, summaryOnly}: Props) {
  const avg = hours.map(h => (h.days ? h.total / h.days : 0));
  const filled = hours.filter(h => h.days > 0);
  if (!filled.length) return <p className="muted stat-hours-none">조회 기간에 집계된 거래가 없습니다.</p>;
  const peak = avg.indexOf(Math.max(...avg));
  // 한가한 시간은 거래가 집계된 시각 중에서 고른다(아직 오지 않은 오늘 시각 제외).
  const quiet = filled.reduce((q, h) => (avg[h.hour] < avg[q] ? h.hour : q), filled[0].hour);
  const top = niceMax(avg[peak]);
  const summary = (
      <p className="hprof-summary">
        <span>
          <i className="hprof-dot peak" aria-hidden="true" />
          가장 바쁜 시간 <b>{span(peak)}</b> · {summaryOnly ? '' : '하루 평균 '}<b>{n(avg[peak])}건</b> · 약 <b>{tps(avg[peak])} TPS</b>
        </span>
        <span>
          <i className="hprof-dot quiet" aria-hidden="true" />
          가장 한가한 시간 <b>{span(quiet)}</b> · {summaryOnly ? '' : '하루 평균 '}{n(avg[quiet])}건
        </span>
      </p>
  );
  if (summaryOnly) return summary;
  return (
    <div className="hprof">
      {summary}
      <div className="trend hprof-chart">
        <div className="trend-axis" aria-hidden="true">
          <div className="trend-axis-vol">
            <span style={{top: '0%'}}>{compact.format(top)}</span>
            <span style={{top: '50%'}}>{compact.format(top / 2)}</span>
            <span style={{top: '100%'}}>0</span>
          </div>
        </div>
        <div className="trend-plot">
          <div className="trend-grid" aria-hidden="true">
            <i style={{top: '0%'}} />
            <i style={{top: '50%'}} />
            <i className="base" style={{top: '100%'}} />
          </div>
          <ol className="trend-cols" aria-label="시각별 하루 평균 거래 건수">
            {hours.map(h => {
              const v = avg[h.hour];
              const cls = h.hour === peak ? ' is-peak' : h.hour === quiet ? ' is-quiet' : '';
              const end = h.hour >= 19 ? ' at-end' : '';
              return (
                <li
                  key={h.hour}
                  className={'trend-col' + cls + end}
                  tabIndex={0}
                  aria-label={`${span(h.hour)} 하루 평균 ${n(v)}건, 약 ${tps(v)} TPS, 실패율 ${rate(h.fail, h.total)}%`}
                >
                  <div className="trend-vol">
                    <span className="trend-bar" style={{height: `${(v / top) * 100}%`}} />
                  </div>
                  <small className="trend-tick">{h.hour % 3 === 0 ? `${h.hour}시` : ''}</small>
                  <div className="trend-tip" aria-hidden="true">
                    <strong>
                      {span(h.hour)}
                      {h.hour === peak && <em>가장 바쁨</em>}
                    </strong>
                    <dl>
                      <dt>하루 평균</dt>
                      <dd>{n(v)}건</dd>
                      <dt>평균 TPS</dt>
                      <dd>{tps(v)}</dd>
                      <dt className="fail">실패율</dt>
                      <dd>{rate(h.fail, h.total)}%</dd>
                    </dl>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}

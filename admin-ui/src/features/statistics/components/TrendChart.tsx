import * as React from 'react';
import {rate, type StatPeriod, type StatTrend} from '../model/statistics';

/**
 * API 사용 통계의 기간 추이 차트(04 U55). 한 차트에 축을 두 개 두지 않는다:
 * 위는 거래 건수, 아래는 실패 건수를 각자의 축으로 그린 두 개의 작은 차트이며 같은 칸(일·월·연)을 공유한다.
 * 진행 중인 칸(오늘·이번 달·올해)은 빗금으로 구분해 "줄어든 것"으로 오해하지 않게 하고, 평균선은 완료된 칸만으로 낸다.
 * 값은 칸에 마우스를 올리거나 키보드로 초점을 옮기면 보인다(칸마다 읽기 이름 포함).
 */
interface Props {
  trend: readonly StatTrend[];
  period: StatPeriod;
  /** 진행 중인 칸의 라벨(시간별 YYYY-MM-DD HH, 일별 YYYY-MM-DD, 월별 YYYY-MM, 연별 YYYY). */
  current: string;
}

const n = (v: number) => v.toLocaleString('ko-KR');
const compact = new Intl.NumberFormat('ko-KR', {notation: 'compact', maximumFractionDigits: 1});
/** 축 최댓값을 읽기 좋은 값(1·1.2·1.5·2·2.5·3·4·5·6·8 × 10^k)으로 올린다. */
const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(m => m * e >= v) || 10) * e;
};
/** 칸 아래 라벨: 시간별 10시(자정은 12.06) · 일별 12.06 · 월별 26.01 · 연별 2026. */
const tick = (p: StatPeriod, label: string) =>
  p === 'hour'
    ? label.slice(11, 13) === '00'
      ? label.slice(5, 10).replace('-', '.')
      : `${Number(label.slice(11, 13))}시`
    : p === 'day'
      ? label.slice(5).replace('-', '.')
      : p === 'month'
        ? label.slice(2).replace('-', '.')
        : label;
const full = (p: StatPeriod, label: string) =>
  p === 'hour'
    ? `${label.slice(0, 10)} ${label.slice(11, 13)}시`
    : p === 'day'
      ? label
      : p === 'month'
        ? `${label.slice(0, 4)}년 ${Number(label.slice(5))}월`
        : `${label}년`;

export function TrendChart({trend, period, current}: Props) {
  const totals = trend.map(t => t.success + t.fail);
  const volMax = niceMax(Math.max(0, ...totals));
  const failMax = niceMax(Math.max(0, ...trend.map(t => t.fail)));
  const done = trend.filter(t => t.label !== current);
  const avg = done.length ? done.reduce((a, t) => a + t.success + t.fail, 0) / done.length : 0;
  // 칸이 많으면(일별 최대 93칸·시간별 최대 168칸) 라벨이 겹치므로 일정 간격으로만 적는다. 시간별은 3·6·12시간 단위.
  const step = Math.max(1, Math.ceil(trend.length / 16));
  const hourStep = trend.length <= 24 ? 3 : trend.length <= 72 ? 6 : 12;
  const showTick = (i: number) => (period === 'hour' ? Number(trend[i].label.slice(11, 13)) % hourStep === 0 : i % step === 0);
  // 가장 많은 칸 하나에만 값을 직접 적는다(모든 막대에 숫자를 달지 않음).
  const peak = trend.length > 1 ? totals.indexOf(Math.max(...totals)) : -1;
  const edge = Math.max(2, Math.ceil(trend.length / 6));
  return (
    <div className="trend" style={{'--trend-cols': trend.length} as React.CSSProperties}>
      <div className="trend-axis" aria-hidden="true">
        <div className="trend-axis-vol">
          <span style={{top: '0%'}}>{compact.format(volMax)}</span>
          <span style={{top: '50%'}}>{compact.format(volMax / 2)}</span>
          <span style={{top: '100%'}}>0</span>
        </div>
        <div className="trend-axis-fail">
          <span style={{top: '0%'}}>{compact.format(failMax)}</span>
          <span style={{top: '100%'}}>0</span>
        </div>
      </div>
      <div className="trend-plot">
        <div className="trend-grid" aria-hidden="true">
          <i style={{top: '0%'}} />
          <i style={{top: '50%'}} />
          <i className="base" style={{top: '100%'}} />
        </div>
        <div className="trend-grid fail" aria-hidden="true">
          <i style={{top: '0%'}} />
          <i className="base" style={{top: '100%'}} />
        </div>
        {avg > 0 && (
          <div className="trend-grid avg" aria-hidden="true">
            <div className="trend-avg" style={{bottom: `${(avg / volMax) * 100}%`}}>
              <span>평균 {compact.format(Math.round(avg))}</span>
            </div>
          </div>
        )}
        <span className="trend-caption vol" aria-hidden="true">
          거래 건수
        </span>
        <span className="trend-caption fail" aria-hidden="true">
          실패 건수
        </span>
        <ol className="trend-cols" aria-label="기간별 거래 건수와 실패 건수">
          {trend.map((t, i) => {
            const total = totals[i];
            const live = t.label === current;
            const side = i >= trend.length - edge ? ' at-end' : '';
            return (
              <li
                key={t.label}
                className={'trend-col' + (live ? ' is-live' : '') + side}
                tabIndex={0}
                aria-label={`${full(period, t.label)}${live ? '(집계 중)' : ''} 거래 ${n(total)}건, 성공 ${n(t.success)}건, 실패 ${n(t.fail)}건(${rate(t.fail, total)}%)`}
              >
                <div className="trend-vol">
                  <span className="trend-bar" style={{height: `${(total / volMax) * 100}%`}} />
                  {i === peak && (
                    <span className="trend-peak" style={{bottom: `${(total / volMax) * 100}%`}} aria-hidden="true">
                      최대 {compact.format(total)}
                    </span>
                  )}
                </div>
                <div className="trend-fail">
                  <span className="trend-bar" style={{height: `${(t.fail / failMax) * 100}%`}} />
                </div>
                <small className="trend-tick">{showTick(i) ? tick(period, t.label) : ''}</small>
                <div className="trend-tip" aria-hidden="true">
                  <strong>
                    {full(period, t.label)}
                    {live && <em>집계 중</em>}
                  </strong>
                  <dl>
                    <dt>거래</dt>
                    <dd>{n(total)}</dd>
                    <dt>성공</dt>
                    <dd>{n(t.success)}</dd>
                    <dt className="fail">실패</dt>
                    <dd>
                      {n(t.fail)} <small>{rate(t.fail, total)}%</small>
                    </dd>
                  </dl>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

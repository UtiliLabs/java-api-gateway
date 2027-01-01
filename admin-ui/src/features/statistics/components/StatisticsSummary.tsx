import {TrendChart} from './TrendChart';
import {HourProfile} from './HourProfile';
import {periodLabels, rate, type UsageQuery, type UsageResult} from '../model/statistics';
import {n, ms} from '../model/stat-format';

const bytes = (v: number) => (v >= 1 << 30 ? `${(v / (1 << 30)).toFixed(1)} GB` : v >= 1 << 20 ? `${(v / (1 << 20)).toFixed(1)} MB` : `${Math.round(v / 1024)} KB`);
/** 표시 시간대(Asia/Seoul) 현재 시 'HH'. 시간별 추이의 진행 중 칸을 표시한다. */
const kstHour = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(11, 13);
/** 응답 코드 계열(첫 자리) 묶음. 1xx·3xx는 중계에서 드물어 따로 묶지 않는다. */
const codeClasses = [
  {digit: '2', label: '정상 응답 (2xx)', tone: 'ok'},
  {digit: '4', label: '요청 오류 (4xx)', tone: 'warn'},
  {digit: '5', label: '서버·대상 오류 (5xx)', tone: 'fail'}
] as const;
const toneOf = (code: string) => (code.startsWith('2') ? 'ok' : code.startsWith('4') ? 'warn' : 'fail');
/** 비율(%) — 0.1% 미만은 '0.1% 미만'으로 보여 0으로 오해하지 않게 한다. */
const pct = (v: number, total: number) => {
  const r = (v / Math.max(1, total)) * 100;
  return v && r < 0.1 ? '0.1% 미만' : `${r >= 10 ? r.toFixed(0) : r.toFixed(1)}%`;
};

/** 조회된 기간의 관측치·시계열·응답 코드 분포를 같은 결과에서 계산한다. */
export function StatisticsSummary({result, q, today}: {result: UsageResult; q: UsageQuery; today: string}) {
  const s = result?.summary;
  // 진행 중인 칸(오늘·이번 달·올해): 아직 다 쌓이지 않았음을 차트에 표시한다.
  const current =
    q.period === 'hour' ? `${today} ${kstHour()}` : q.period === 'day' ? today : q.period === 'month' ? today.slice(0, 7) : today.slice(0, 4);
  // 하루만 본 시간별 조회: 추이가 곧 시간대 분포다(분포 패널 대신 추이 패널에 요약 문장).
  const oneDay = q.period === 'hour' && q.from === q.to;
  const codeTotal = Math.max(1, (result?.codes || []).reduce((a, c) => a + c.count, 0));
  return (
    <>
      {s && (
        <div className="dash-metrics stat-metrics" aria-label="기간 합계">
          <div className="dash-metric">
            <span>총 거래</span>
            <strong>{n(s.total)}</strong>
            <span className="metric-detail">요청 {bytes(s.inBytes)} · 응답 {bytes(s.outBytes)}</span>
          </div>
          <div className="dash-metric">
            <span>성공</span>
            <strong>{n(s.success)}</strong>
            <span className="metric-detail">성공률 {rate(s.success, s.total)}%</span>
          </div>
          <div className={'dash-metric' + (s.fail ? ' stat-warn' : '')}>
            <span>실패</span>
            <strong>{n(s.fail)}</strong>
            <span className="metric-detail">실패율 {rate(s.fail, s.total)}%</span>
          </div>
          <div className={'dash-metric' + (s.blocked ? ' stat-warn' : '')} title="게이트웨이가 TGT를 호출하기 전에 막은 거래: 인증·인가 거절, 호출량 제한, 차단(Circuit·서비스 통제·Client 차단), 요청 검증 실패">
            <span>차단·제한</span>
            <strong>{n(s.blocked)}</strong>
            <span className="metric-detail">실패 중 {rate(s.blocked, s.fail)}% · TGT 미호출</span>
          </div>
          <div className="dash-metric">
            <span>응답시간</span>
            <strong>{ms(s.p95Ms)}</strong>
            <span className="metric-detail">
              P95 · 평균 {ms(s.avgMs)} · 최대 {ms(s.maxMs)}
            </span>
          </div>
        </div>
      )}

      {result && (
        <section className="panel stat-trend" aria-label="기간 추이">
          <div className="stat-head">
            <h2>{periodLabels[q.period]} 추이</h2>
            <span className="trend-keys">
              {result.trend.some(t => t.label === current) && (
                <span>
                  <i className="trend-key live" aria-hidden="true" />
                  집계 중
                </span>
              )}
              <span>
                <i className="trend-key avg" aria-hidden="true" />
                평균(완료된 {q.period === 'hour' ? '시간' : q.period === 'day' ? '날' : q.period === 'month' ? '달' : '해'})
              </span>
            </span>
          </div>
          {oneDay && result.hours && <HourProfile hours={result.hours} summaryOnly />}
          <TrendChart trend={result.trend} period={q.period} current={current} />
        </section>
      )}

      {/* 시간대 분포(0~23시): 폭주 시간대·피크 TPS. 시간 집계 보존(35일) 안의 시간별·일별 조회에만 서버가 준다.
          하루만 본 시간별 조회는 위 추이가 곧 분포이므로 요약 문장을 추이 패널에 두고 이 패널은 그리지 않는다. */}
      {result && !oneDay && (q.period === 'hour' || q.period === 'day') && (
        <section className="panel stat-hours" aria-label="시간대별 분포">
          <div className="stat-head">
            <h2>시간대별 분포</h2>
          </div>
          {result.hours ? (
            <HourProfile hours={result.hours} />
          ) : (
            <p className="muted stat-hours-none">
              시간대 분포는 최근 35일 안의 기간만 볼 수 있습니다(시간 집계 보존 35일). 기간을 최근으로 바꾸거나 시간별로 조회하세요.
            </p>
          )}
        </section>
      )}

      {result && (
        <section className="panel stat-codes-panel" aria-label="응답 코드 분포">
          <div className="stat-head">
            <h2>응답 코드 분포</h2>
          </div>
          {/* 2xx가 대부분이라 막대 한 줄로는 오류 코드가 보이지 않는다: 코드 계열 합계를 먼저 보이고, 코드별은 칩으로 나열한다. */}
          <div className="stat-classes">
            {codeClasses.map(k => {
              const count = result.codes.filter(c => c.code.startsWith(k.digit)).reduce((a, c) => a + c.count, 0);
              return (
                <div key={k.digit} className={'stat-class ' + k.tone}>
                  <span>{k.label}</span>
                  <small>{pct(count, codeTotal)}</small>
                  <strong>{n(count)}</strong>
                  {/* 전체 대비 비중 막대(가는 선). 1% 미만도 보이게 최소 폭을 둔다. */}
                  <i className="stat-share" aria-hidden="true">
                    <b style={{width: `${count ? Math.max(1.5, (count / codeTotal) * 100) : 0}%`}} />
                  </i>
                </div>
              );
            })}
          </div>
          <ul className="stat-chips" aria-label="응답 코드별 건수">
            {result.codes.map(c => (
              <li key={c.code} className={'stat-chip ' + toneOf(c.code)} title={`${c.code} ${c.meaning} · ${n(c.count)}건 · ${pct(c.count, codeTotal)}`}>
                <b>{c.code}</b>
                <span className="stat-chip-name">{c.meaning}</span>
                <span className="stat-chip-count">{n(c.count)}</span>
                <small>{pct(c.count, codeTotal)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

    </>
  );
}

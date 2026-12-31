import * as React from 'react';
import {tableAlign} from '../tables/column-align';
import {DetailFields} from './DetailFields';
import {stateTone} from '../display-labels';
import type {DetailView, RouteTo} from './detail-view';

/**
 * 공통 업무 상세 렌더러. 요약(제목·상태·핵심 수치) → 섹션(필드/표/안내) → 연관 메뉴 이동 순서로 배치한다.
 * 연관 이동은 메뉴, 특정 항목 상세(openId), 조건을 채운 조회(conditions) 세 가지다. 변경 행위는 각 업무 화면의 권한·확인 절차를 따른다.
 */
export function DetailSections({
  view,
  route,
  linkDenied,
  hideTitle
}: {
  view: DetailView;
  route?: RouteTo;
  /**
   * 연관 조회 대상 메뉴를 열 수 없는 사유(조회 권한 없음). 값이 있으면 그 링크는 보이지 않고 ID는 글자로만 남는다(04 U88).
   * 화면 숨김은 인가가 아니며 도착 화면이 다시 판정한다.
   */
  linkDenied?: (route: string) => string;
  /** 페이지 머리말이 이미 제목을 표시하면 요약에서 생략한다. */
  hideTitle?: boolean;
}) {
  // 조회 권한이 없는 메뉴로 가는 링크는 보이지 않는다(04 U88).
  const links = (view.links || []).filter(l => !linkDenied?.(l.route));
  return (
    <div className="detail-view">
      <section className="detail-summary" aria-label="요약">
        <div className="detail-title">
          {!hideTitle && <b>{view.title}</b>}
          {view.subtitle && <small>{view.subtitle}</small>}
          <span className="detail-badges">
            {(view.badges || []).map(b => (
              <span key={b.label} className={'status ' + (b.tone || stateTone(b.label))}>
                {b.label}
              </span>
            ))}
          </span>
        </div>
        {view.metrics && view.metrics.length > 0 && (
          <div className="detail-metrics">
            {view.metrics.map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
        )}
      </section>
      {view.sections.map(s => (
        <section
          key={s.title}
          className={'detail-section' + (s.accent ? ' accent-' + s.accent : '')}
          aria-label={s.title}
        >
          <h3>
            {s.title}
            {s.caption && <small className="muted">{s.caption}</small>}
          </h3>
          {s.fields && <DetailFields fields={s.fields} />}
          {s.table && (
            <div className="table-scroll">
              <table className="detail-table">
                <thead>
                  <tr>
                    {s.table.columns.map((c, j) => (
                      <th key={c} className={tableAlign(s.table!.columns, s.table!.rows)[j]}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.table.rows.length ? (
                    s.table.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((v, j) => (
                          <td key={j} className={tableAlign(s.table!.columns, s.table!.rows)[j]}>
                            {/(상태|결과)$/.test(s.table!.columns[j]) ? (
                              <span className={'status ' + stateTone(v)}>{v}</span>
                            ) : s.table!.open && s.table!.open.column === j && route && v && !linkDenied?.(s.table!.open.route) ? (
                              // 행 ID 열만 링크로 만든다(행 전체 클릭은 표 안 텍스트 선택·복사를 방해한다).
                              <button
                                type="button"
                                className="text-link"
                                onClick={() => route(s.table!.open!.route, false, undefined, v)}
                              >
                                {v}
                              </button>
                            ) : (
                              v
                            )}
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={s.table.columns.length} className="muted">
                        해당 정보가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {s.blocks && (
            <div className="detail-blocks">
              {s.blocks.map(b => (
                <figure key={b.label}>
                  <figcaption>
                    <b>{b.label}</b>
                    {b.caption && <small className="muted">{b.caption}</small>}
                    <button
                      className="text-link"
                      onClick={() => void navigator.clipboard?.writeText(b.content).catch(() => undefined)}
                    >
                      복사
                    </button>
                  </figcaption>
                  <pre tabIndex={0}>{b.content}</pre>
                </figure>
              ))}
            </div>
          )}
          {s.flow && (
            <ol className="detail-flow" aria-label={s.title + ' 단계'}>
              {s.flow.map((step, i) => (
                <li key={i} className={'flow-step ' + stateTone(step.state)}>
                  <b>{step.label}</b>
                  <span className={'status ' + stateTone(step.state)}>{step.state}</span>
                  {step.caption && <small className="muted">{step.caption}</small>}
                </li>
              ))}
            </ol>
          )}
          {s.months && (
            <div className="month-grids">
              {s.months.map(m => (
                <figure key={m.month}>
                  <figcaption>
                    <b>{`${Number(m.month.slice(0, 4))}년 ${Number(m.month.slice(5))}월`}</b>
                    {m.caption && <small className="muted">{m.caption}</small>}
                  </figcaption>
                  <MonthGrid {...m} />
                </figure>
              ))}
            </div>
          )}
          {s.note && <p className={s.noteTone === 'warning' ? 'warning-notice' : 'muted'}>{s.note}</p>}
        </section>
      ))}
      {route && links.length > 0 && (
        <nav className="detail-links" aria-label="연관 메뉴">
          <span className="muted">연관 조회</span>
          {links.map(l => (
            <button
              key={l.label}
              className="text-link"
              onClick={() => route(l.route, false, l.conditions, l.openId)}
            >
              {l.label} →
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

/** 날짜 구분(공통 코드 DAY_KIND) → 달력 칸 표시 등급. 휴일 이름은 칸 안에 글자로도 보인다(색만으로 구분하지 않는다). */
const dayClass = (kind: string, manual: boolean) => (kind === '휴일' ? 'holiday' : kind === '주말' ? 'weekend' : manual ? 'extra' : 'biz');

/**
 * 월 달력 격자(일~토). 날짜 구분이 없는 날은 평일=영업일, 토·일=주말로 계산해 보인다.
 * @param month 'YYYY-MM'
 * @param days 날짜별 구분('YYYY-MM-DD' → 구분 이름)
 * @param notes 날짜별 설명(공휴일 이름 등). 칸 안 작은 글자·title·화면 낭독기 이름에 쓴다.
 * @param manual 운영자가 직접 바꾼 날짜(임시 영업일·임시 휴일). 자동 갱신 대상이 아님을 표시한다.
 */
function MonthGrid({month, days, notes, manual}: {month: string; days: Readonly<Record<string, string>>; notes?: Readonly<Record<string, string>>; manual?: readonly string[]}) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({length: count}, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const key = (d: number) => `${month}-${String(d).padStart(2, '0')}`;
  const kindOf = (d: number, col: number) => days[key(d)] || (col === 0 || col === 6 ? '주말' : '영업일');
  return (
    <table className="month-grid" aria-label={`${y}년 ${m}월`}>
      <thead>
        <tr>
          {['일', '월', '화', '수', '목', '금', '토'].map(w => (
            <th key={w} scope="col">
              {w}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({length: cells.length / 7}, (_, r) => (
          <tr key={r}>
            {cells.slice(r * 7, r * 7 + 7).map((d, c) => {
              if (!d) return <td key={c} className="empty" />;
              const kind = kindOf(d, c);
              const note = notes?.[key(d)];
              return (
                <td
                  key={c}
                  className={dayClass(kind, !!manual?.includes(key(d)))}
                  title={[kind, note, manual?.includes(key(d)) ? '직접 지정' : ''].filter(Boolean).join(' · ')}
                  aria-label={`${m}월 ${d}일 ${kind}${note ? ' ' + note : ''}`}
                >
                  <b>{d}</b>
                  {note && kind !== '주말' && <small>{note}</small>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

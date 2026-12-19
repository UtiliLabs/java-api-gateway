import * as React from 'react';
import {tableAlign} from '../tables/column-align';
import {DetailFields} from './DetailFields';
import {stateTone} from '../display-labels';
import type {DetailView} from './detail-view';

/**
 * 공통 업무 상세 렌더러. 요약(제목·상태·핵심 수치) → 섹션(필드/표/안내) → 연관 메뉴 이동 순서로 배치한다.
 * 연관 메뉴 이동만 제공하며 변경 행위는 각 업무 화면의 권한·확인 절차를 따른다.
 */
export function DetailSections({
  view,
  route,
  hideTitle
}: {
  view: DetailView;
  route?: (id: string) => void;
  /** 페이지 머리말이 이미 제목을 표시하면 요약에서 생략한다. */
  hideTitle?: boolean;
}) {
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
          {s.note && <p className={s.noteTone === 'warning' ? 'warning-notice' : 'muted'}>{s.note}</p>}
        </section>
      ))}
      {route && view.links && view.links.length > 0 && (
        <nav className="detail-links" aria-label="연관 메뉴">
          <span className="muted">연관 메뉴</span>
          {view.links.map(l => (
            <button key={l.label} className="text-link" onClick={() => route(l.route)}>
              {l.label} →
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

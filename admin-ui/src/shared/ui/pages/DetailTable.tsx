import * as React from 'react';
import {tableAlign} from '../tables/column-align';
import {displayTimestamp} from '../timestamp-display';
import {stateTone} from '../display-labels';
import type {DetailRef, DetailStatus, DetailValue} from './detail-view';
import {valueText} from './detail-view';
import {LinkedText, RefText} from './record-links';
import {StatusChip} from './DetailFields';

/**
 * 상세 안 목록 표의 행 상한(04 U95). 표는 5행 높이로 고정하고 넘치면 표 안에서 스크롤한다(CSS).
 * 상세는 최대 100건만 받고, 그보다 많으면 표 아래 '전체 N건 · 목록에서 조회'로 그 메뉴 목록(조건 포함)을 연다.
 * 팝업 목록은 두지 않는다: 검색·정렬·페이지·엑셀은 이미 그 메뉴 목록 화면이 가진다.
 */
const CAP = 100;
/** 상태 칩으로 보이는 열. */
const STATUS = /(상태|결과|사용 여부|가능 여부)$/;
/** 표 칸 값: 상세 읽기 모델의 값 또는 화면이 직접 만든 요소(버튼 등). */
export type CellValue = DetailValue | React.ReactNode;
/** 읽기 모델 값(상태·다른 화면을 여는 값)인가. 화면 요소(React element)와 구분한다. */
const isModel = (v: CellValue): v is DetailStatus | readonly DetailStatus[] | DetailRef =>
  !!v && typeof v === 'object' && !React.isValidElement(v) && (Array.isArray(v) || 'status' in v || 'route' in v);
/** 정렬 판정·머리글에 쓰는 글자 값. */
const textOf = (v: CellValue) => (typeof v === 'string' || typeof v === 'number' ? String(v) : isModel(v) ? valueText(v) : '');

/**
 * 상세 화면의 목록 표(모든 메뉴 공통). 열 정렬(숫자 오른쪽)·상태 칩·ID 링크·빈 표 문구·더 보기를 한곳에서 정한다.
 * 화면별로 표 모양이나 정렬을 따로 만들지 않는다. 행을 고르거나 검색·정렬하는 업무 목록은 RecordsTable을 쓴다.
 */
export function DetailTable({
  columns,
  rows,
  open,
  empty = '해당 정보가 없습니다.',
  label,
  total,
  all
}: {
  columns: readonly string[];
  /** 값은 글자·상태·이동 값으로 준다. 버튼처럼 값이 아닌 칸만 요소로 준다. */
  rows: readonly (readonly CellValue[])[];
  /** ID 형식이 아닌 값(로그인 ID 등)을 링크로 만들 열. */
  open?: {readonly route: string; readonly column: number};
  empty?: string;
  label?: string;
  /** 서버가 아는 전체 건수(받은 행보다 많을 수 있다). */
  total?: number;
  /** 전체를 보는 목록(그 메뉴 + 조건). 행이 상한을 넘거나 total이 더 크면 표 아래에 링크로 보인다. */
  all?: DetailRef;
}) {
  const shown = Math.min(rows.length, CAP);
  const align = React.useMemo(() => tableAlign(columns, rows.map(r => r.map(textOf))), [columns, rows]);
  const cell = (v: CellValue, j: number): React.ReactNode => {
    if (isModel(v))
      return Array.isArray(v) ? (
        <span className="chips">{v.map((x: DetailStatus) => <StatusChip key={x.status} {...x} />)}</span>
      ) : 'status' in v ? (
        <StatusChip {...(v as DetailStatus)} />
      ) : (
        <RefText value={v as DetailRef} />
      );
    if (typeof v !== 'string') return v as React.ReactNode;
    if (!v) return '—';
    if (open?.column === j) return <RefText value={{text: v, route: open.route, openId: v}} />;
    // 상태 열은 칩으로 보인다. '실패 · 원인'처럼 설명이 붙은 값은 앞의 상태로 색을 정한다.
    if (STATUS.test(columns[j]) && v !== '—') return <StatusChip status={v} tone={stateTone(v.split(' · ')[0])} />;
    return <LinkedText text={displayTimestamp(v, columns[j])} />;
  };
  const count = Math.max(total ?? 0, rows.length);
  return (
    <div className="detail-table-box">
      <div className="table-scroll">
        <table className="detail-table" aria-label={label}>
          <thead>
            <tr>
              {columns.map((c, j) => (
                <th key={c} scope="col" className={align[j]}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j} className={align[j]}>
                    {cell(v, j)}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={columns.length} className="empty-row">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {count > shown && (
        <p className="detail-more-note">
          처음 {shown.toLocaleString()}건 · 전체 {count.toLocaleString()}건
          {all && (
            <>
              {' · '}
              <RefText value={{...all, text: all.text || '목록에서 조회'}} />
            </>
          )}
        </p>
      )}
    </div>
  );
}

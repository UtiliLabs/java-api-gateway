import {preferenceSizes} from './table-preferences';
import {headingLabel} from '../display-labels';
import * as React from 'react';
import type {Row} from '../../api/ui-port';
import type {RecordsTableProps as Props, TableViewState} from './records-table-contract';

interface ToolbarProps {
  props: Props;
  state: Readonly<TableViewState>;
  update: React.Component<Props, TableViewState>['setState'];
  shown: readonly Row[];
  columns: readonly string[];
  identity: number;
  pickable: (rows: readonly Row[]) => readonly Row[];
  /** 지금 다룰 수 있는 결과 행. 서버 목록은 현재 페이지뿐이다. */
  rows: readonly Row[];
  /** 조건에 맞는 전체 건수. */
  total: number;
  defaultHidden: () => number[];
  exportList: (rows: readonly Row[]) => void;
  chooseSize: (size: number) => void;
}

/** 검색 결과 선택·내려받기·열 설정과 페이지 크기 변경을 한곳에서 처리한다. */
export function RecordsToolbar({props, state, update, shown, columns, identity, pickable, rows, total, defaultHidden, exportList, chooseSize}: ToolbarProps) {
  return (
    <div className="list-meta">
      <span>
        검색 결과 <b>{total.toLocaleString()}</b>건
        {props.selection && (
          <span className="selection-info">
            · {props.selection.label || '선택'} <b>{rows.filter(props.selection.isSelected).length}</b>건
            {/* 머리글 체크박스는 현재 페이지만 고른다. 검색으로 좁힌 묶음(예: 같은 업무 시스템) 전체는 이 버튼으로 고른다. */}
            {rows.length > shown.length && !pickable(rows).every(props.selection.isSelected) && (
              <button
                className="text-link"
                onClick={() => pickable(rows).forEach(r => !props.selection!.isSelected(r) && props.selection!.onChange(r, true))}
              >
                검색 결과 {pickable(rows).length}건 모두 선택
              </button>
            )}
            {rows.some(props.selection.isSelected) && (
              <button
                className="text-link"
                onClick={() => rows.forEach(r => props.selection!.isSelected(r) && props.selection!.onChange(r, false))}
              >
                선택 해제
              </button>
            )}
          </span>
        )}
      </span>
      <div className="table-actions">
        {props.leadAction}
        {props.onExport && !props.exportOptions?.length && (
          <button
            disabled={!total || !!props.exportDisabled}
            title={props.exportDisabled || (!total ? '내려받을 검색 결과가 없습니다.' : props.exportHelp || '현재 검색 결과 전체를 같은 양식으로 내려받습니다.')}
            onClick={() => exportList(rows)}
          >
            엑셀 다운로드
          </button>
        )}
        {!!props.exportOptions?.length && (
          <div
            className="export-menu"
            // 메뉴 밖으로 초점이 나가면 닫는다(바깥 클릭·Tab 이동).
            onBlur={e => !e.currentTarget.contains(e.relatedTarget as Node | null) && update({exportOpen: false})}
          >
            <button
              aria-haspopup="menu"
              aria-expanded={state.exportOpen}
              disabled={!!props.onExport && !!props.exportDisabled}
              title={!props.onExport ? '신규 등록용 빈 양식을 받습니다.' : props.exportDisabled || '목록(조회용) 또는 설정 전체·신규 등록 양식(올리기용)을 고릅니다.'}
              onClick={() => update(s => ({exportOpen: !s.exportOpen}))}
              onKeyDown={e => e.key === 'Escape' && update({exportOpen: false})}
            >
              엑셀 다운로드 ▾
            </button>
            {state.exportOpen && (
              <div className="export-menu-pop" role="menu" onKeyDown={e => e.key === 'Escape' && update({exportOpen: false})}>
                {props.onExport && <button
                  role="menuitem"
                  disabled={!total}
                  title={!total ? '내려받을 검색 결과가 없습니다.' : undefined}
                  onClick={() => {
                    update({exportOpen: false});
                    exportList(rows);
                  }}
                >
                  <b>목록 ({total.toLocaleString()}건)</b>
                  <small>보이는 열 그대로 · 조회·보고용(올릴 수 없음)</small>
                </button>}
                {props.exportOptions.map(o => (
                  <button
                    key={o.label}
                    role="menuitem"
                    disabled={!!o.disabledReason}
                    title={o.disabledReason || undefined}
                    onClick={() => {
                      update({exportOpen: false});
                      o.onSelect(rows);
                    }}
                  >
                    <b>{o.label}</b>
                    <small>{o.help}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {props.actions}
        <div className="column-control">
          <button
            aria-expanded={state.columnOpen}
            onClick={() => update(s => ({columnOpen: !s.columnOpen}))}
          >
            컬럼 설정
          </button>
          {state.columnOpen && (
            <div className="column-menu">
              {columns.map((c, i) => (
                <label key={c}>
                  <input
                    type="checkbox"
                    checked={!state.hidden.includes(i)}
                    disabled={i === identity}
                    onChange={() =>
                      update(s => ({
                        hidden: s.hidden.includes(i) ? s.hidden.filter(x => x !== i) : [...s.hidden, i]
                      }))
                    }
                  />
                  {headingLabel(c)}
                </label>
              ))}
              <button onClick={() => update({hidden: defaultHidden(), columnOpen: false})}>기본 컬럼 복원</button>
            </div>
          )}
        </div>
        <label>
          페이지당{' '}
          <select
            aria-label="페이지당 건수"
            value={state.size}
            onChange={e => {
              chooseSize(Number(e.target.value));
            }}
          >
            {preferenceSizes.map(n => (
              <option key={n}>{n}</option>
            ))}
          </select>
          건
        </label>
      </div>
    </div>
  );
}

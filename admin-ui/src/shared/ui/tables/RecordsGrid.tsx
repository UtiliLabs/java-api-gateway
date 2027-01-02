import {headingStyle,columnStyle,tableList,choices,visibleIndices} from './column-layout';
import {CodeBookContext, codeLabel} from '../../codes/code-book';
import {displayTimestamp} from '../timestamp-display';
import {compactChannelRefs} from '../../config/adapter-channels';
import {headingLabel, stateLabel, stateTone} from '../display-labels';
import {Message} from '../../messages/Message';
import * as React from 'react';
import type {Row} from '../../api/ui-port';
import {alignClass, columnAlign, summarizeMulti} from './column-align';
import type {RecordsTableProps as Props, TableViewState} from './records-table-contract';

/** 상태 배지로 표시하는 업무 상태 어휘. */
const STATUS_WORDS = [
  '정상',
  '장애',
  '일부 장애',
  '설정 없음',
  '미관측',
  '적용 실패',
  '사용 중지',
  '주의',
  '성공',
  '실패',
  '거부',
  '차단',
  '사용',
  '미사용',
  '활성',
  '승인',
  '결과 불명',
  '부분 성공',
  '재처리 대기',
  '실행 중',
  '중지 요청',
  '건너뜀',
  '결과 미확인',
  '결과 전달 실패',
  '상태 미확인',
  '전체 적용 완료',
  '일부 적용 실패',
  '부분 적용',
  '롤백 완료',
  '예약 취소',
  '적용 진행 중',
  '적용 완료',
  '적용 대기',
  '적용 실패',
  '승인 신청 전',
  '승인 대기',
  '승인 완료',
  '반려',
  '검증 실패',
  '검증 대기',
  '예약',
  '종료',
  '잠금',
  '만료',
  '유효'
];

interface GridProps {
  props: Props;
  state: Readonly<TableViewState>;
  update: React.Component<Props, TableViewState>['setState'];
  shown: readonly Row[];
  columns: readonly string[];
  identity: number;
  pickable: (rows: readonly Row[]) => readonly Row[];
  values: (row: Row) => readonly string[];
}

/** 현재 페이지의 정렬 방향과 열 표시를 적용한다. 선택과 상세 이동은 원본 행을 전달한다. */
export function RecordsGrid({props, state, update, shown, columns, identity, pickable, values: rowValues}: GridProps) {
  // 현재 페이지 값 기준 컬럼 정렬(숫자 오른쪽, 일시·상태 가운데, 문자열 왼쪽). 머리글과 본문을 같은 기준으로 맞춘다.
  const shownValues = shown.map(r => rowValues(r));
  const align = (i: number) =>
    i === identity
      ? ''
      : alignClass(
          columnAlign(
            columns[i],
            shownValues.map(v => v[i]),
            v => stateLabel(v, columns[i]) !== v || STATUS_WORDS.includes(v)
          )
        );
  const indices = visibleIndices(props,state);
  const options = new Map(choices(tableList(props),state.order).map(item=>[item.name,item]));
  const styles=columns.map(name=>columnStyle(options.get(name)));
  // 머리글은 컬럼 설정의 머리글 맞춤 → 내용 맞춤 → 열 표준(값과 같은 클래스) 순서로 맞춘다.
  const heads=columns.map(name=>headingStyle(options.get(name)));
  // 공통 코드 열은 운영자가 바꾼 표시 이름으로 보인다. 정렬·비교·상태 색은 원래 값을 쓴다.
  const book = React.useContext(CodeBookContext);
  const labelOf = (i: number, value: string) => codeLabel(book, props.filters?.find(f => f.column === i)?.codeGroup, value);
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {props.selection && (
              <th scope="col" className="col-center select-col">
                <label className="select-all">
                  <input
                    type="checkbox"
                    aria-label={`현재 페이지 전체 ${props.selection.label || '선택'}`}
                    checked={!!pickable(shown).length && pickable(shown).every(props.selection.isSelected)}
                    disabled={!pickable(shown).length}
                    ref={el => {
                      if (el)
                        el.indeterminate =
                          shown.some(props.selection!.isSelected) && !pickable(shown).every(props.selection!.isSelected);
                    }}
                    onChange={e => pickable(shown).forEach(r => props.selection!.onChange(r, e.target.checked))}
                  />
                  <span>{props.selection.label || '선택'}</span>
                </label>
              </th>
            )}
            {indices.map(i =>
              props.unsortableColumns?.includes(columns[i]) ? (
                <th key={i} data-field={columns[i]} style={heads[i]} className={align(i)} title="정렬할 수 없는 항목입니다.">
                  <span style={{textAlign:heads[i].textAlign}} className="th-label">{headingLabel(columns[i])}</span>
                </th>
              ) : (
                <th key={i} data-field={columns[i]} style={heads[i]} className={align(i)} aria-sort={state.sort === i ? (state.asc ? 'ascending' : 'descending') : undefined}>
                  <button style={{textAlign:heads[i].textAlign}}
                    onClick={() => update(s => ({sort: i, asc: s.sort === i ? !s.asc : true, page: 1}))}
                  >
                    {headingLabel(columns[i])}
                    {state.sort === i ? (state.asc ? ' ↑' : ' ↓') : ''}
                  </button>
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((r, k) => {
            const values = rowValues(r);
            const cell = (name: string) => values[columns.indexOf(name)];
            return (
              <tr
                className="record-row"
                key={`${r[identity]}-${k}`}
                onClick={e => {
                  const el = e.target as HTMLElement;
                  if (el.closest('button,input,select,a,label') || window.getSelection()?.toString()) return;
                  e.currentTarget.querySelector<HTMLElement>('.identity-cell button')?.focus();
                  props.onOpen(r);
                }}
              >
                {props.selection && (
                  <td className="col-center">
                    <input
                      type="checkbox"
                      aria-label={`${r[identity]} 선택`}
                      checked={props.selection.isSelected(r)}
                      disabled={!!props.selection.blocked?.(r)}
                      title={props.selection.blocked?.(r) || undefined}
                      onChange={e => props.selection?.onChange(r, e.target.checked)}
                    />
                  </td>
                )}
                {indices.map(i => (
                  <td
                    key={i}
                    data-field={columns[i]} style={styles[i]}
                    className={
                      (i === identity ? 'identity-cell' : align(i)) +
                      (props.cellClass?.(columns[i], values[i], cell) ? ' ' + props.cellClass(columns[i], values[i], cell) : '')
                    }
                  >
                    {i === identity ? (
                      <button style={{textAlign:styles[i].textAlign}} className="record-identity" title={values[i]} onClick={() => props.onOpen(r)}>
                        {values[i]}
                      </button>
                    ) : stateLabel(values[i], columns[i]) !== values[i] ||
                      STATUS_WORDS.includes(values[i]) ? (
                      <span className="cell-with-flags">
                        <span className={'status ' + stateTone(stateLabel(values[i], columns[i]))}>
                          {labelOf(i, stateLabel(values[i], columns[i]))}
                        </span>
                        {props.cellFlags?.(columns[i], r).map(f => (
                          <span key={f.label} className={'status-flag ' + f.tone} title={f.title || f.label}>
                            {f.label}
                          </span>
                        ))}
                      </span>
                    ) : (
                      columns[i] === '처리시간' && /^\d+(?:\.\d+)?$/.test(values[i]) ? (
                        // 처리시간(초): 소수 셋째 자리로 맞춰 자릿수를 정렬하고 단위는 작은 회색 글자로 붙인다. 정렬·검색은 원래 값 기준.
                        <span className="num-unit">
                          {Number(values[i]).toFixed(3)}
                          <small>초</small>
                        </span>
                      ) : (
                        // 통신 설정 참조는 ID만 보이고 설정명은 마우스를 올리면 보인다(04 U80). 검색·정렬은 원래 값 기준.
                        <span title={values[i]}>{summarizeMulti(compactChannelRefs(displayTimestamp(labelOf(i, values[i]), columns[i])).text)}</span>
                      )
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!shown.length && (
        <div className="empty">
          <Message messages={props.messages} id="UI.EMPTY" />
        </div>
      )}
    </div>
  );
}

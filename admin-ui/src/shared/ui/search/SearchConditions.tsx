import * as React from 'react';
import {DateField} from '../forms/DateField';
import {maxDefaultConditions, type SearchDefaults} from '../tables/table-preferences';
import {CodeBookContext, codeLabel, codeNames, missingCodeReason, type CodeBook} from '../../codes/code-book';
import type {Row} from '../../api/ui-port';
import {
  SearchField,
  SearchSlot,
  SearchValue,
  RangeValue,
  defaultSlots,
  emptyValue,
  fieldKey,
  optionsFor,
  validateSlots
} from './search-conditions';

interface Props {
  /** 화면별 검색 항목 정의(기본 노출 3개 이하 + 추가 가능 항목). */
  readonly fields: readonly SearchField[];
  /** 현재 적용된 조건. 목록 복귀 시 이 값으로 입력을 복원한다. */
  readonly applied: readonly SearchSlot[];
  /** 선택지 산출용 현재 조회 행. */
  readonly rows: readonly Row[];
  readonly valueAt: (row: Row, column: number) => string;
  /** 조회(버튼·Enter) 시 적용 조건 전달. */
  readonly onApply: (slots: SearchSlot[]) => void;
  /** 초기화 시 기본 조건·빈 값으로 복귀. 페이지 크기 등 표 설정은 호출자가 유지한다. */
  readonly onReset: () => void;
  /** 검색 영역 접근성 이름. */
  readonly label?: string;
  /**
   * 다른 검색 패널(예: 필수 기간이 있는 이력 검색) 안에 추가 조건 칸만 삽입한다.
   * 이때 조회/초기화 버튼과 form은 상위 패널이 소유하고, 초안 변경은 onDraftChange로 전달한다.
   */
  readonly embedded?: boolean;
  readonly onDraftChange?: (slots: SearchSlot[]) => void;
  /** 사용자별 기본 검색 항목 저장소. 없으면 저장 단추를 보이지 않는다. */
  readonly defaults?: SearchDefaults;
}
interface State {
  readonly draft: SearchSlot[];
  readonly error: string;
  readonly resetToken: number;
}

/**
 * 목록 공통 선택형 검색 조건.
 *
 * 각 조건은 [조건명 선택][값 입력]이 하나로 붙은 단위이며 조건명에 따라 입력 형식이 자동으로 바뀐다
 * (문자열=텍스트, 코드성=셀렉트(전체 포함), 참조=검색형 선택, 날짜/일시/수치=시작·종료 범위).
 * 입력은 초안이며 [조회] 또는 Enter에서만 목록에 적용한다. [초기화]는 기본 조건과 빈 값으로 즉시 복귀한다.
 * 동일 조건 중복 선택을 막고, 조건명 변경 시 이전 값을 제거한다. 업무별 조건 정의는 각 화면/feature가 소유한다.
 */
export class SearchConditions extends React.Component<Props, State> {
  /** 활성 공통 코드(선택 상자 값의 단일 원천, 04 U61). */
  static contextType = CodeBookContext;
  state: State = {
    draft: this.props.applied.length ? [...this.props.applied] : this.initialSlots(),
    error: '',
    resetToken: 0
  };
  /** 내장 모드에서는 초안이 바뀔 때마다 상위 패널에 알린다. */
  componentDidUpdate(_prev: Props, previous: State) {
    if (this.props.embedded && previous.draft !== this.state.draft) this.props.onDraftChange?.(this.state.draft);
  }
  private listId = 'sc-' + Math.random().toString(36).slice(2, 9);

  /** 처음·초기화 때의 조건 칸: 사용자 기본 항목 → 화면 기본 항목. */
  private initialSlots(): SearchSlot[] {
    return defaultSlots(this.props.fields, this.props.defaults?.read(), this.props.embedded);
  }
  private labelsOf = (slots: readonly SearchSlot[]) => slots.map(s => this.field(s.field)?.label ?? '');
  /**
   * 기본 항목 단추. 지금 항목 구성이 기본과 다를 때만 [이 항목을 기본으로], 저장한 구성을 쓰는 중이면 [처음 구성으로]를 보인다.
   * 항목 이름만 저장하고 입력한 값은 저장하지 않는다.
   */
  private defaultButton() {
    const d = this.props.defaults;
    const {draft} = this.state;
    if (!d || !draft.length) return null;
    const saved = d.read();
    const same = this.labelsOf(draft).join('|') === this.labelsOf(this.initialSlots()).join('|');
    if (!same && draft.length <= maxDefaultConditions)
      return (
        <button
          type="button"
          className="search-default"
          title="지금 보이는 검색 항목을 이 화면의 내 기본값으로 저장합니다. 입력한 값은 저장하지 않습니다."
          onClick={() => {
            d.save(this.labelsOf(draft));
            this.forceUpdate();
          }}
        >
          이 항목을 기본으로
        </button>
      );
    if (same && saved)
      return (
        <button
          type="button"
          className="search-default"
          title="내 기본값을 지우고 화면의 처음 검색 항목으로 되돌립니다."
          onClick={() => {
            d.save(null);
            this.setState(s => ({draft: this.initialSlots(), error: '', resetToken: s.resetToken + 1}));
          }}
        >
          처음 구성으로
        </button>
      );
    return null;
  }
  private field = (key: string) => this.props.fields.find(f => fieldKey(f) === key);
  private update = (index: number, slot: SearchSlot) =>
    this.setState(s => ({draft: s.draft.map((x, i) => (i === index ? slot : x)), error: ''}));
  /** 조건명 변경: 새 유형의 빈 값으로 교체한다. */
  private changeField = (index: number, key: string) => {
    const f = this.field(key);
    if (f) this.update(index, {field: key, value: emptyValue(f.kind)});
  };
  private add = () => {
    const used = new Set(this.state.draft.map(s => s.field));
    const next = this.props.fields.find(f => !used.has(fieldKey(f)));
    if (next) this.setState(s => ({draft: [...s.draft, {field: fieldKey(next), value: emptyValue(next.kind)}]}));
  };
  private remove = (index: number) => this.setState(s => ({draft: s.draft.filter((_, i) => i !== index), error: ''}));
  private submit = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateSlots(this.state.draft, this.props.fields);
    this.setState({error});
    if (!error) this.props.onApply(this.state.draft);
  };
  private reset = () => {
    this.setState(s => ({draft: this.initialSlots(), error: '', resetToken: s.resetToken + 1}));
    this.props.onReset();
  };

  /** 조건 유형별 값 입력. 범위는 시작~종료 한 쌍으로 표시한다. */
  private valueInput(index: number, slot: SearchSlot, f: SearchField) {
    const label = f.label;
    const set = (value: SearchValue) => this.update(index, {field: slot.field, value});
    if (f.kind === 'select') {
      // 선택지는 공통 코드 그룹(또는 서버가 준 등록 목록)에서만 온다. 조회 결과 표본으로 만들지 않는다(04 U61).
      const options = f.codeGroup ? codeNames(this.context as CodeBook, f.codeGroup) : f.options || [];
      const missing = !options.length ? (f.codeGroup ? missingCodeReason(f.codeGroup) : '선택할 값 목록을 받지 못했습니다.') : '';
      return (
        <select
          className="search-value"
          aria-label={label + ' 값'}
          value={slot.value as string}
          disabled={!!missing}
          title={missing || undefined}
          onChange={e => set(e.target.value)}
        >
          <option value="">전체</option>
          {options.map(o => (
            <option key={o} value={o}>
              {codeLabel(this.context as CodeBook, f.codeGroup, o)}
            </option>
          ))}
        </select>
      );
    }
    if (f.kind === 'text' || f.kind === 'reference') {
      const list = f.kind === 'reference' ? `${this.listId}-${index}` : undefined;
      return (
        <>
          <input
            className="search-value"
            aria-label={label + ' 값'}
            type="search"
            list={list}
            placeholder={
              f.placeholder ??
              (f.kind === 'reference' ? '입력 또는 목록 선택' : f.match === 'exact' ? '정확히 입력' : f.match === 'prefix' ? '앞부분 일치' : '포함 검색')
            }
            value={slot.value as string}
            onChange={e => set(e.target.value)}
          />
          {list && (
            <datalist id={list}>
              {optionsFor(f, this.props.rows, this.props.valueAt).map(o => (
                <option key={o} value={o} />
              ))}
            </datalist>
          )}
        </>
      );
    }
    const range = slot.value as RangeValue;
    // 날짜·일시는 공통 달력 칸([적용]·[닫기])을 쓰고, 숫자 범위만 숫자 칸을 쓴다.
    if (f.kind === 'dateRange' || f.kind === 'datetimeRange') {
      const kind = f.kind === 'dateRange' ? 'date' : 'datetime';
      return (
        <span className="search-range">
          <DateField className="search-value" kind={kind} seconds label={label + ' 시작'} value={range.from} onChange={v => set({...range, from: v})} />
          <span aria-hidden="true">~</span>
          <DateField className="search-value" kind={kind} seconds label={label + ' 종료'} value={range.to} onChange={v => set({...range, to: v})} />
        </span>
      );
    }
    return (
      <span className="search-range">
        <input
          className="search-value"
          type="number"
          aria-label={label + ' 최소'}
          value={range.from}
          onChange={e => set({...range, from: e.target.value})}
        />
        <span aria-hidden="true">~</span>
        <input
          className="search-value"
          type="number"
          aria-label={label + ' 최대'}
          value={range.to}
          onChange={e => set({...range, to: e.target.value})}
        />
      </span>
    );
  }

  render() {
    const {fields} = this.props;
    const used = new Set(this.state.draft.map(s => s.field));
    const slots = (
      <div className={'search-slots' + (this.props.embedded ? ' is-embedded' : '')}>
        {this.state.draft.map((slot, index) => {
          const f = this.field(slot.field);
          if (!f) return null;
          return (
            <div
              className={'search-slot' + (f.kind.endsWith('Range') ? ' is-range' : '')}
              key={`${this.state.resetToken}-${index}`}
            >
              <select
                className="search-field"
                aria-label={`검색 항목 ${index + 1}`}
                value={slot.field}
                onChange={e => this.changeField(index, e.target.value)}
              >
                {fields.map(x => {
                  const key = fieldKey(x);
                  return (
                    <option key={key} value={key} disabled={key !== slot.field && used.has(key)}>
                      {x.label}
                    </option>
                  );
                })}
              </select>
              {this.valueInput(index, slot, f)}
              {(this.props.embedded || this.state.draft.length > 1) && (
                <button
                  type="button"
                  className="search-remove"
                  aria-label={`${f.label} 조건 삭제`}
                  title="조건 삭제"
                  onClick={() => this.remove(index)}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
        {used.size < fields.length && (
          <button type="button" className="search-add" onClick={this.add}>
            ＋ 조건 추가
          </button>
        )}
        {this.defaultButton()}
      </div>
    );
    if (this.props.embedded) return slots;
    return (
      <form
        className="search-conditions"
        role="search"
        aria-label={this.props.label || '검색 조건'}
        onSubmit={this.submit}
      >
        {slots}
        <div className="search-actions">
          <button type="button" onClick={this.reset}>
            초기화
          </button>
          <button type="submit" className="primary">
            조회
          </button>
        </div>
        {this.state.error && (
          <p className="search-error" role="alert">
            {this.state.error}
          </p>
        )}
      </form>
    );
  }
}

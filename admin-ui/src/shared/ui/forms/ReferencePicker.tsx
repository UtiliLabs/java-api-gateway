import * as React from 'react';

/** 한 번에 그리는 후보 상한. 등록 대상이 수천 건이어도 화면에는 검색어에 맞는 앞쪽 후보만 그린다. */
export const PICKER_LIMIT = 50;

/**
 * 등록 대상 검색 선택(04 U83). 거래·Adapter·Client·정책처럼 서버가 준 등록 목록에서 고르는 칸은 수백~수천 건이 될 수 있어
 * 기본 선택 상자 대신 이 검색 선택을 쓴다. ID·이름 일부를 입력하면 맞는 후보만 보이고, 키보드(↑·↓·Enter·Esc)로 고른다.
 * - 값은 등록 ID(또는 참조) 그대로다. 이름은 찾기·확인용 설명이며 저장하지 않는다.
 * - multiple이면 고른 값을 칩으로 보이고, '검색 결과 모두 추가'로 같은 조건의 여러 건을 한 번에 담는다.
 * - 제품에서는 서버가 같은 검색어로 권한 범위 안의 후보를 상한까지만 내려 준다(목록 전체를 내려받지 않음). 서버가 값을 다시 검증한다.
 * - 입력란과 저장 값이 어긋나지 않게 한다: 확정한 값을 고쳐 쓰기 시작하면 기존 값을 즉시 무효화하고, 후보에서 고르지 않은 채
 *   칸을 떠나면 입력한 글자를 그대로 값으로 넘긴다(등록 항목이 아니므로 저장 검증이 막는다). ID를 정확히 입력하면 그 후보로 확정한다.
 */
export function ReferencePicker({
  label,
  value,
  options,
  describe,
  multiple,
  disabled,
  required,
  invalid,
  onSearch,
  onChange
}: {
  label: string;
  /** 단일: 고른 값 1개. 복수: ', '로 이은 값. */
  value: string;
  options: readonly string[];
  /** 값 → 이름 등 설명(없으면 빈 문자열). */
  describe: (option: string) => string;
  multiple?: boolean;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  /** 원격 후보 조회 시 입력한 조건을 전달한다. */
  onSearch?: (text:string)=>void;
  onChange: (value: string) => void;
}) {
  const picked = multiple ? (value ? value.split(', ').filter(Boolean) : []) : value ? [value] : [];
  const [query, setQuery] = React.useState('');
  React.useEffect(()=>{onSearch?.(query.trim());},[query,onSearch]);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const listId = React.useId();
  const box = React.useRef<HTMLDivElement>(null);
  const q = query.trim().toLocaleLowerCase();
  const matches = React.useMemo(
    () =>
      options.filter(
        o => !(multiple && picked.includes(o)) && (!q || o.toLocaleLowerCase().includes(q) || describe(o).toLocaleLowerCase().includes(q))
      ),
    // picked는 value에서 나온다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options, q, value, multiple, describe]
  );
  const shown = matches.slice(0, PICKER_LIMIT);
  React.useEffect(() => {
    // 바깥을 누르면 후보 목록을 닫는다(값은 고른 것만 남는다).
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const choose = (o: string) => {
    if (multiple) onChange([...picked, o].join(', '));
    else {
      onChange(o);
      setOpen(false);
    }
    setQuery('');
    setActive(0);
  };
  const remove = (o: string) => onChange(picked.filter(x => x !== o).join(', '));
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive(a => Math.max(0, Math.min(a + 1, shown.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(a => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && open && shown[active]) {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === 'Escape' && open) {
      // 열린 후보 목록만 닫는다. 팝업 안에서도 팝업까지 닫히지 않게 한다.
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Backspace' && !query && multiple && picked.length) {
      remove(picked[picked.length - 1]);
    }
  };
  /** 칸을 떠날 때: 정확히 같은 ID면 확정, 아니면 미확정 글자를 남긴다(단일은 값으로 넘겨 저장 검증이 막는다). */
  const leave = () => {
    const typed = query.trim();
    if (!typed) return;
    const exact = options.find(o => o.toLocaleLowerCase() === typed.toLocaleLowerCase());
    if (exact && !(multiple && picked.includes(exact))) choose(exact);
    else if (!multiple) onChange(typed);
    setOpen(false);
  };
  const single = !multiple && picked[0];
  // 원격 검색 결과는 일부다. 기존 선택이 첫 페이지에 없어도 유효하며 직접 입력한 미확정 문구는 query로 구분한다.
  const unconfirmed = !onSearch && !multiple && !!single && !options.includes(single);
  const pending = !open && (!!query.trim() || unconfirmed);
  return (
    <div className={'ref-picker' + (invalid ? ' invalid' : '') + (disabled ? ' disabled' : '')} ref={box}>
      {multiple && picked.length > 0 && (
        <ul className="ref-chips" aria-label={label + ' 선택 값'}>
          {picked.map(o => (
            <li key={o} title={describe(o) ? o + ' · ' + describe(o) : o}>
              {o}
              {!disabled && (
                <button type="button" aria-label={o + ' 빼기'} onClick={() => remove(o)}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="ref-input">
        <input
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-required={required}
          aria-invalid={invalid}
          aria-activedescendant={open && shown[active] ? listId + '-' + active : undefined}
          disabled={disabled}
          value={query || (unconfirmed ? single : '')}
          placeholder={single ? '' : onSearch ? 'ID·이름으로 검색' : options.length ? `ID·이름으로 검색 (${options.length.toLocaleString()}건)` : '고를 수 있는 등록 항목이 없습니다'}
          onFocus={() => setOpen(true)}
          // Esc로 닫은 뒤 포커스가 남은 칸을 다시 누르면 목록을 다시 연다(포커스 이벤트가 다시 오지 않으므로).
          onClick={() => setOpen(true)}
          onChange={e => {
            setQuery(e.target.value);
            // 확정한 값을 고쳐 쓰기 시작하면 이전 값은 더 이상 선택이 아니다(입력란과 저장 값이 어긋나지 않게).
            if (!multiple && value) onChange('');
            setOpen(true);
            setActive(0);
          }}
          onBlur={leave}
          onKeyDown={key}
        />
        {single && !query && !unconfirmed && (
          <span className="ref-value" title={describe(single) ? single + ' · ' + describe(single) : single}>
            <b>{single}</b>
            {describe(single) && <small>{describe(single)}</small>}
          </span>
        )}
        {single && !disabled && !required && (
          <button type="button" className="ref-clear" aria-label={label + ' 지우기'} onClick={() => onChange('')}>
            ×
          </button>
        )}
      </div>
      {pending && !disabled && (
        <span className="field-error" role="status">
          목록에 없는 값입니다. 목록에서 골라야 저장됩니다.
        </span>
      )}
      {open && !disabled && (
        <div className="ref-pop">
          <ul id={listId} role="listbox" aria-label={label + ' 선택 목록'}>
            {shown.map((o, i) => (
              <li
                key={o}
                id={listId + '-' + i}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'active' : ''}
                onMouseEnter={() => setActive(i)}
                onMouseDown={e => {
                  e.preventDefault();
                  choose(o);
                }}
              >
                <b>{o}</b>
                {describe(o) && <small>{describe(o)}</small>}
              </li>
            ))}
            {!shown.length && <li className="ref-empty">{q ? '검색어에 맞는 등록 항목이 없습니다.' : '고를 수 있는 항목이 없습니다.'}</li>}
          </ul>
          <div className="ref-foot">
            <span>
              {matches.length > PICKER_LIMIT
                ? `${matches.length.toLocaleString()}건 중 ${PICKER_LIMIT}건 표시 · 검색어를 더 입력하세요`
                : `${matches.length.toLocaleString()}건`}
            </span>
            {multiple && q && matches.length > 1 && (
              <button
                type="button"
                className="text-link"
                onMouseDown={e => {
                  e.preventDefault();
                  onChange([...picked, ...matches].join(', '));
                  setQuery('');
                }}
              >
                검색 결과 {matches.length.toLocaleString()}건 모두 추가
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

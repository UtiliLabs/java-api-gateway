import * as React from 'react';
import {DateField} from '../../../shared/ui/forms/DateField';
import {parseKst} from '../model/history-query';

/** 이력 조회 한 번의 기간 상한(04 U56). */
export const HISTORY_WINDOW_MS = 24 * 3600_000;
const kst = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 19);
const show = (v: string) => v.replace('T', ' ');

/**
 * 원래 기간 [from, to)를 끝에서부터 24시간 구간(시작 포함·종료 제외)으로 나눈다. 0번이 마지막 24시간(기본 제안)이다.
 * 기간이 몇 년이어도 구간을 미리 다 만들지 않는다: 개수와 i번째 구간만 계산한다(의견서 UI-08: 400개 상한으로 앞 구간이 빠지던 문제).
 */
export function rangeWindowCount(from: string, to: string): number {
  const a = parseKst(from),
    b = parseKst(to);
  return !Number.isFinite(a) || !Number.isFinite(b) || a >= b ? 0 : Math.ceil((b - a) / HISTORY_WINDOW_MS);
}
export function rangeWindowAt(from: string, to: string, i: number): {from: string; to: string} {
  const a = parseKst(from),
    b = parseKst(to);
  const end = b - i * HISTORY_WINDOW_MS;
  return {from: kst(Math.max(a, end - HISTORY_WINDOW_MS)), to: kst(end)};
}
/** 날짜·시각이 들어 있는 구간 번호(기간 밖이면 -1). */
export function rangeWindowOf(from: string, to: string, at: string): number {
  const a = parseKst(from),
    b = parseKst(to),
    t = parseKst(at);
  if (!Number.isFinite(t) || t < a || t >= b) return -1;
  return Math.floor((b - 1 - t) / HISTORY_WINDOW_MS);
}
/** 호환용: 구간 목록(최대 limit개). 화면은 rangeWindowAt으로 필요한 구간만 계산한다. */
export function rangeWindows(from: string, to: string, limit = 400): {from: string; to: string}[] {
  const n = Math.min(rangeWindowCount(from, to), limit);
  return Array.from({length: n}, (_, i) => rangeWindowAt(from, to, i));
}
/** 목록에 한 번에 보이는 구간 수(현재 구간 앞뒤). 나머지는 이전·다음 이동과 날짜 이동으로 간다. */
const NEAR = 60;

/**
 * 연관 이동이 넘긴 기간이 조회 상한(24시간)보다 길 때, 원래 기간을 그대로 보이고 그 안에서 조회할 24시간 구간을 고르게 한다(04 U83).
 * 화면이 사용자 몰래 기간을 줄이지 않는다: 마지막 24시간은 기본 제안일 뿐이며 이전·다음 구간과 목록 선택으로 바꾼다.
 * 상태는 부모가 가진다(선택한 구간을 이력 검색 기간으로 적용).
 */
export function LinkedRangePicker({
  range,
  current,
  onPick,
  onClose
}: {
  /** 넘겨받은 원래 기간. */
  range: {from: string; to: string};
  /** 지금 조회 중인 기간. */
  current: {from: string; to: string};
  onPick: (window: {from: string; to: string}) => void;
  onClose: () => void;
}) {
  const count = rangeWindowCount(range.from, range.to);
  const at = (i: number) => rangeWindowAt(range.from, range.to, i);
  const guess = rangeWindowOf(range.from, range.to, current.from);
  const index = guess >= 0 && at(guess).from === current.from && at(guess).to === current.to ? guess : -1;
  const lo = Math.max(0, (index < 0 ? 0 : index) - NEAR),
    hi = Math.min(count, (index < 0 ? 0 : index) + NEAR + 1);
  const near = Array.from({length: hi - lo}, (_, k) => lo + k);
  const [jump, setJump] = React.useState('');
  const [jumpError, setJumpError] = React.useState('');
  const days = Math.round(((parseKst(range.to) - parseKst(range.from)) / HISTORY_WINDOW_MS) * 10) / 10;
  return (
    <section className="linked-range notice warning-notice" aria-label="넘겨받은 기간 구간 선택">
      <div className="linked-range-text">
        <strong>넘겨받은 기간 {show(range.from)} ~ {show(range.to)} (약 {days}일)</strong>
        <span>
          거래 로그는 한 번에 최대 24시간(시작 포함·종료 제외)을 조회합니다. 이 기간의 {count.toLocaleString()}개 구간 중 조회할 구간을 고르세요(기본 제안: 마지막 24시간).
          {index < 0 && ' 지금 조회 기간은 넘겨받은 구간과 다릅니다.'}
        </span>
      </div>
      <div className="linked-range-controls">
        <button
          type="button"
          disabled={index < 0 || index >= count - 1}
          title={index >= count - 1 ? '처음 구간입니다' : '바로 앞 24시간'}
          onClick={() => onPick(at(index + 1))}
        >
          이전 24시간
        </button>
        <select
          aria-label="조회 구간"
          value={index < 0 ? '' : String(index)}
          onChange={e => e.target.value !== '' && onPick(at(Number(e.target.value)))}
        >
          {index < 0 && <option value="">구간 선택</option>}
          {near.map(i => {
            const w = at(i);
            return (
              <option key={w.from} value={i}>
                {show(w.from)} ~ {show(w.to)}
                {i === 0 ? ' (마지막 24시간)' : ''}
              </option>
            );
          })}
        </select>
        {count > near.length && (
          <label className="inline-field">
            날짜로 이동
            <DateField
              kind="date"
              label="구간 날짜로 이동"
              value={jump}
              invalid={!!jumpError}
              onChange={v => {
                // 달력은 어느 날짜든 고르고 옮길 수 있다. 넘겨받은 기간 밖이면 고른 뒤 안내하고 조회 구간은 그대로 둔다.
                setJump(v);
                if (!v) return setJumpError('');
                const i = rangeWindowOf(range.from, range.to, v + 'T12:00:00');
                if (i < 0) return setJumpError(`넘겨받은 기간(${show(range.from)} ~ ${show(range.to)}) 안의 날짜를 고르세요.`);
                setJumpError('');
                onPick(at(i));
              }}
            />
            {jumpError && (
              <span className="field-error" role="alert">
                {jumpError}
              </span>
            )}
          </label>
        )}
        <button
          type="button"
          disabled={index <= 0}
          title={index <= 0 ? '마지막 구간입니다' : '바로 뒤 24시간'}
          onClick={() => onPick(at(index - 1))}
        >
          다음 24시간
        </button>
        <button type="button" className="text-link" onClick={onClose}>
          닫기
        </button>
      </div>
    </section>
  );
}

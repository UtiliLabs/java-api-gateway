import * as React from 'react';
import {DatePicker} from 'antd';
import koKR from 'antd/es/date-picker/locale/ko_KR';
import dayjs, {type Dayjs} from 'dayjs';
import 'dayjs/locale/ko';

/** 날짜 칸 종류: 날짜 · 일시(분 또는 초까지) · 월. */
export type DateKind = 'date' | 'datetime' | 'month';

/** 달력 아래 버튼 이름(모든 화면 공통): 고른 값은 [적용]을 눌러야 들어가고, [닫기]는 바꾸지 않고 닫는다. */
const locale = {...koKR, lang: {...koKR.lang, ok: '적용', now: '지금', today: '오늘'}};

/** 화면이 주고받는 값 형식(입력 칸 type=date·datetime-local·month와 같은 문자열). */
const valueFormat = (kind: DateKind, seconds: boolean) =>
  kind === 'month' ? 'YYYY-MM' : kind === 'date' ? 'YYYY-MM-DD' : seconds ? 'YYYY-MM-DDTHH:mm:ss' : 'YYYY-MM-DDTHH:mm';
/** 칸에 보이는 형식. 직접 입력할 때는 'T'를 넣은 값과 초를 뺀 값도 받는다. */
const shownFormats = (kind: DateKind, seconds: boolean): string[] =>
  kind === 'month'
    ? ['YYYY-MM']
    : kind === 'date'
      ? ['YYYY-MM-DD', 'YYYYMMDD']
      : seconds
        ? ['YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DDTHH:mm:ss', 'YYYY-MM-DD HH:mm', 'YYYY-MM-DDTHH:mm']
        : ['YYYY-MM-DD HH:mm', 'YYYY-MM-DDTHH:mm', 'YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DDTHH:mm:ss'];
const parse = (value: string, kind: DateKind): Dayjs | null => {
  if (!value) return null;
  const d = dayjs(kind === 'month' && /^\d{4}-\d{2}$/.test(value) ? value + '-01' : value);
  return d.isValid() ? d : null;
};

/**
 * 날짜·일시 입력 공통 부품(검색 조건·입력 화면 모든 날짜 칸). antd DatePicker를 감싸 버튼 이름·형식·시간대 표기를 한곳에서 정한다.
 * 값은 문자열로만 주고받으며 시각은 KST 기준 벽시계 값이다(시간대 변환은 서버 계약이 소유한다).
 * 달력에서 고른 값은 [적용]을 눌러야 들어가고, 칸에 직접 입력한 값은 Enter로 적용한다. [닫기]는 값을 바꾸지 않는다.
 */
export function DateField({
  kind,
  value,
  onChange,
  label,
  seconds = false,
  min,
  max,
  required,
  disabled,
  invalid,
  describedBy,
  id,
  placeholder,
  className = ''
}: {
  kind: DateKind;
  value: string;
  onChange: (value: string) => void;
  /** 화면 낭독기·시험이 찾는 칸 이름(aria-label). */
  label: string;
  /** 일시 칸에서 초까지 입력한다(이력 조회 기간). */
  seconds?: boolean;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  id?: string;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const formats = shownFormats(kind, seconds);
  return (
    <DatePicker
      className={`date-field is-${kind}${seconds ? ' has-seconds' : ''} ${className}`.trim()}
      classNames={{popup: {root: 'date-popup'}}}
      picker={kind === 'month' ? 'month' : 'date'}
      showTime={kind === 'datetime' ? {format: seconds ? 'HH:mm:ss' : 'HH:mm'} : false}
      format={formats}
      locale={locale}
      needConfirm
      open={open}
      onOpenChange={setOpen}
      // 달력이 열린 동안의 Enter는 날짜 확정만 한다. 브라우저 기본 동작(양식 제출)으로 번지면
      // 사유·비밀번호를 넣기 전에 조치가 제출되므로 막는다. 닫힌 상태의 Enter는 그대로 둔다(검색 조회 등).
      onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
        if (e.key === 'Enter' && open) e.preventDefault();
      }}
      value={parse(value, kind)}
      minDate={min ? parse(min, kind) ?? undefined : undefined}
      maxDate={max ? parse(max, kind) ?? undefined : undefined}
      onChange={(d: Dayjs | null) => onChange(d ? d.format(valueFormat(kind, seconds)) : '')}
      renderExtraFooter={() => (
        <button type="button" className="date-close" onClick={() => setOpen(false)}>
          닫기
        </button>
      )}
      placeholder={placeholder ?? formats[0]}
      disabled={disabled}
      id={id}
      aria-label={label}
      aria-required={required || undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
    />
  );
}

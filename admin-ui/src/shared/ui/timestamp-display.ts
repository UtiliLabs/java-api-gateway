/** 화면 시간대 KST. 원천의 정밀도를 넘는 숫자를 생성하지 않는다. */
export function formatTimestamp(
  value: string | null | undefined,
  precision: 'seconds' | 'milliseconds' = 'seconds'
): string {
  if (value === null) return '—';
  if (typeof value !== 'string' || !value.trim()) return '미확인';
  const m =
    /^(?:(\d{4}-\d{2}-\d{2}|\d{2}-\d{2})[T ])?(\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(
      value
    );
  if (!m) return value;
  const [, date, hm, ss, frac, zone] = m;
  let prefix = date ? date + ' ' : '';
  let clock = hm + (ss ? ':' + ss : '');
  if (zone && date?.length === 10 && ss) {
    const n = Date.parse(`${date}T${hm}:${ss}${frac ? '.' + frac : ''}${zone}`);
    if (!Number.isFinite(n)) return '미확인';
    const kst = new Date(n + 9 * 3600000).toISOString();
    prefix = kst.slice(0, 10) + ' ';
    clock = kst.slice(11, 19);
  }
  if (!ss) return prefix + clock + ' (초 미확인)';
  if (precision === 'milliseconds')
    return prefix + clock + (frac && frac.length >= 3 ? '.' + frac.slice(0, 3) : ' (밀리초 미확인)');
  return prefix + clock;
}
export function displayTimestamp(value: string, field: string): string {
  if (/^(등록일시|수정일시)$/.test(field)) return auditTimestamp(value);
  if (/^(거래일자|처리시간)$/.test(field)) return value;
  // 예정 시각은 운영자가 분 단위로 정한 값이라 정밀도 경고('초 미확인')를 붙이지 않는다.
  if (/예정/.test(field)) return value;
  if (/^(거래일시|요청시간|응답시간|송신시간|수신시간)$/.test(field)) return formatTimestamp(value, 'milliseconds');
  if (/일시$|^발생시간$|^적용시간$|^(?:발급|만료)시간$/.test(field)) return formatTimestamp(value);
  return value;
}

/** Display precision does not change ordering of underlying timestamps. Unknown last in both directions. */
export function compareDisplayValues(a: string, b: string, field: string, asc: boolean): number {
  const missing = (v: string) => !v || /^(?:—|-|미확인|상태 미확인)$/.test(v);
  if (missing(a) || missing(b)) return Number(missing(a)) - Number(missing(b));
  let n: number | undefined;
  if (field === '처리시간') {
    const x = /^(\d+(?:\.\d+)?)초?$/.exec(a),
      y = /^(\d+(?:\.\d+)?)초?$/.exec(b);
    if (x && y) n = Number(x[1]) - Number(y[1]);
  }
  if (/일시$|^(?:발생시간|요청시간|응답시간|수신시간|송신시간)$/.test(field)) {
    const parse = (v: string) => {
      if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(v)) {
        const raw = v.replace(' ', 'T');
        return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(raw) ? raw : raw + '+09:00');
      }
      if (/^\d{2}:\d{2}:\d{2}/.test(v)) return Date.parse('1970-01-01T' + v + '+09:00');
      return NaN;
    };
    const x = parse(a),
      y = parse(b);
    if (Number.isFinite(x) && Number.isFinite(y)) n = x - y;
  }
  return (n ?? a.localeCompare(b, 'ko', {numeric: true})) * (asc ? 1 : -1);
}

/** Audit dates require full date and seconds; never invent missing precision. */
export function auditTimestamp(value: string | null | undefined): string {
  const v = formatTimestamp(value);
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) || v === '—' ? v : '미확인';
}

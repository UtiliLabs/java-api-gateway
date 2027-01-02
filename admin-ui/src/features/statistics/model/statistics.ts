import {builtInCodes} from '../../../shared/codes/built-in-codes';
import type {CodeBook} from '../../../shared/codes/code-book';

import {type StatPeriod, type StatGroup, type StatOutcome, type UsageQuery, type StatPreset} from '../../../shared/api/contracts/statistics';
export {
  type StatPeriod,
  type StatGroup,
  type StatOutcome,
  type UsageQuery,
  type StatRow,
  type StatTrend,
  type StatCode,
  type UsageResult,
  type StatHour,
  type StatOptions,
  type StatisticsPort,
  type StatPreset
} from '../../../shared/api/contracts/statistics';

export const outcomeLabels: Readonly<Record<StatOutcome, string>> = {
  OK: '정상',
  TARGET_ERROR: '대상 시스템 오류',
  TIMEOUT: '대상 응답 시간 초과',
  UNKNOWN: '결과 불명',
  AUTH_REJECT: '인증·인가 거절',
  LIMITED: '호출량 제한',
  BLOCKED: '차단(Circuit·서비스 통제·Client 차단)',
  INVALID: '요청 검증 실패'
};
/** 게이트웨이가 TGT 호출 전에 막은 유형(차단·제한 현황). */
export const blockedOutcomes: ReadonlySet<StatOutcome> = new Set(['AUTH_REJECT', 'LIMITED', 'BLOCKED', 'INVALID']);

export const periodLabels: Readonly<Record<StatPeriod, string>> = {hour: '시간별', day: '일별', month: '월별', year: '연별'};
export const groupLabels: Readonly<Record<StatGroup, string>> = {
  api: '거래',
  src: 'SRC 통신 설정 (수신)',
  client: 'Client (호출 시스템)',
  tgt: 'TGT 통신 설정 (송신)',
  adapter: 'Adapter (역할 무관)',
  node: '인스턴스',
  trigger: '실행 계기',
  outcome: '처리 유형',
  code: '응답 코드'
};
/** 화면의 상위 그룹 표시 한도다. 전체 요약과 엑셀에는 적용하지 않는다. */
export let statViewRows: number;
export let HOURLY_RETENTION_DAYS: number;
export let statPresets: Readonly<Record<StatPeriod, readonly StatPreset[]>>;
export let defaultPresetKey: Readonly<Record<StatPeriod,string>>;
export let limits: Record<StatPeriod,number>;

/** 설치 기본값과 현재 서버 코드에 같은 해석기를 적용한다. 단위별 빠른 기간과 상한은 함께 교체한다. */
export function applyStatisticPolicy(book: CodeBook) {
  const rows = (group: 'STAT_POLICY'|'STAT_PRESET') => book[group] ?? builtInCodes[group].map(([code,name]) => ({code,name}));
  const values = Object.fromEntries(rows('STAT_POLICY').map(c => [c.code,c.name]));
  const presets: Record<StatPeriod,StatPreset[]> = {hour:[],day:[],month:[],year:[]};
  limits = {hour:Number(values.HOUR_DAYS),day:Number(values.DAY_DAYS),month:Number(values.MONTH_MONTHS),year:Number(values.YEAR_YEARS)};
  for (const entry of rows('STAT_PRESET')) {
    const key = entry.code.toLowerCase();
    const group = ({h:'hour',d:'day',m:'month',y:'year'} as const)[key[0] as 'h'|'d'|'m'|'y'];
    if (!group) continue;
    const amount = key === 'hy' || key === 'h0' ? 1 : Number(key.replace(/^dm?/, '').replace(/^[hmy]/,''));
    const unit = key.startsWith('dm') || group === 'month' ? 'months' : group === 'year' ? 'years' : 'days';
    if (amount > 0 && (key.startsWith('dm') ? amount * 31 : amount) <= limits[group])
      presets[group].push({key,label:entry.name,[unit]:amount});
  }
  statViewRows = Number(values.VIEW_ROWS);
  HOURLY_RETENTION_DAYS = Number(values.HOURLY_RETENTION);
  statPresets = presets;
  defaultPresetKey = {hour:values.HOUR.toLowerCase(),day:values.DAY.toLowerCase(),month:values.MONTH.toLowerCase(),year:values.YEAR.toLowerCase()};
}
applyStatisticPolicy({});

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * 빠른 기간의 기준일. 오늘 집계가 있으면 오늘, 아직 없으면(자정 직후·수집 중단) 어제다.
 * `latestDay`는 서버가 알려 주는 집계가 있는 가장 최근 일자이며 모르면(빈 값) 오늘로 둔다.
 */
export function anchorDay(today: string, latestDay?: string): string {
  if (!latestDay || latestDay >= today) return today;
  const [y, m, d] = today.split('-').map(Number);
  return ymd(Date.UTC(y, m - 1, d - 1));
}

/** 기준일(anchor)로 끝나는 빠른 기간. 기준일이 속한 날·달·해를 마지막 칸으로 포함한다. */
export function presetRange(period: StatPeriod, key: string, anchor: string): {from: string; to: string} {
  const p = statPresets[period].find(x => x.key === key) || statPresets[period].find(x => x.key === defaultPresetKey[period])!;
  const [y, m, d] = anchor.split('-').map(Number);
  if (period === 'year') return {from: String(y - (p.years || 1) + 1), to: String(y)};
  if (period === 'month') return {from: ymd(Date.UTC(y, m - (p.months || 1), 1)).slice(0, 7), to: anchor.slice(0, 7)};
  if (p.key === 'hy') {
    const y1 = ymd(Date.UTC(y, m - 1, d - 1));
    return {from: y1, to: y1};
  }
  if (p.months) {
    // 1개월 = 지난달 같은 날의 다음 날부터(예: 12-19 → 11-20 ~ 12-19). 지난달에 같은 날이 없으면 그 달 말일 기준.
    const last = new Date(Date.UTC(y, m - p.months, 0)).getUTCDate();
    return {from: ymd(Date.UTC(y, m - 1 - p.months, Math.min(d, last) + 1)), to: anchor};
  }
  return {from: ymd(Date.UTC(y, m - 1, d - (p.days || 1) + 1)), to: anchor};
}

/** 현재 기간이 어느 빠른 기간과 같은지(같은 것이 없으면 빈 문자열 = 직접 입력). */
export function presetOf(period: StatPeriod, from: string, to: string, anchor: string): string {
  return statPresets[period].find(p => {
    const r = presetRange(period, p.key, anchor);
    return r.from === from && r.to === to;
  })?.key || '';
}

/** 조회 단위별 기본 기간(기본 빠른 기간). */
export function defaultRange(period: StatPeriod, anchor: string): {from: string; to: string} {
  return presetRange(period, defaultPresetKey[period], anchor);
}

/**
 * 조회 기간 상한(서버와 같은 값): 시간별 7일(최근 35일 안), 일별 93일, 월별 36개월, 연별 10년. 넘으면 이유를 돌려준다.
 * `today`를 주면 시간별의 보존 기간(35일)도 검사한다(서버는 항상 검사).
 */
export function rangeProblem(period: StatPeriod, from: string, to: string, today?: string): string {
  if (!from || !to) return '조회 기간을 입력하세요.';
  const shape = period === 'day' || period === 'hour' ? /^\d{4}-\d{2}-\d{2}$/ : period === 'month' ? /^\d{4}-\d{2}$/ : /^\d{4}$/;
  if (!shape.test(from) || !shape.test(to) || (period !== 'year' && (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)))))
    return '조회 기간 형식이 올바르지 않습니다.';
  if (from > to) return '시작이 끝보다 늦습니다.';
  if (period === 'hour' && today) {
    const [y, m, d] = today.split('-').map(Number);
    if (from < ymd(Date.UTC(y, m - 1, d - HOURLY_RETENTION_DAYS + 1)))
      return `시간별은 최근 ${HOURLY_RETENTION_DAYS}일 안에서만 볼 수 있습니다(시간 집계 보존 ${HOURLY_RETENTION_DAYS}일). 더 이전은 일별로 보세요.`;
  }
  const span =
    period === 'day' || period === 'hour'
      ? (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
      : period === 'month'
        ? (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1
        : Number(to) - Number(from) + 1;
  const max = limits[period];
  const unit = period === 'hour' || period === 'day' ? '일' : period === 'month' ? '개월' : '년';
  const next = period === 'hour' ? '일별' : period === 'day' ? '월별' : '연별';
  return span > max ? `${periodLabels[period]} 조회는 최대 ${max}${unit}입니다. 더 긴 기간은 ${next}로 보세요.` : '';
}

/**
 * 서버 2차 검증과 같은 규칙(04 U56): 조회 단위·구분·결과는 허용 값만, 필터 ID는 길이·문자 제한, 기간은 상한 이내.
 * 화면도 같은 함수로 먼저 막지만 서버는 화면 검증을 믿지 않고 이 규칙을 다시 적용한다. 빈 문자열이면 통과.
 */
export function usageProblem(q: UsageQuery, today?: string): string {
  if (!(q.period in periodLabels)) return '조회 단위가 올바르지 않습니다.';
  if (!(q.group in groupLabels)) return '구분이 올바르지 않습니다.';
  if (!['', '성공', '실패'].includes(q.result)) return '처리 결과 값이 올바르지 않습니다.';
  // 통신 설정 키는 통신 설정 ID('ADH-0001-IN01') 형식이다.
  for (const v of [q.api, q.src, q.client, q.tgt, q.adapter ?? '', q.node]) if (typeof v !== 'string' || v.length > 64 || !/^[A-Za-z0-9._-]*$/.test(v)) return '필터 값이 올바르지 않습니다.';
  return rangeProblem(q.period, q.from, q.to, today);
}

/** 성공률(%) 소수 1자리. */
export const rate = (ok: number, total: number) => (total ? Math.round((ok / total) * 1000) / 10 : 0);

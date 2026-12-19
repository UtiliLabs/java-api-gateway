import {resultLabel} from './transaction-display';
import {Row} from '../../../shared/api/ui-port';
/** 조회 시점·기록 시각은 서버 계약의 값이다. 검토 데이터는 대역에서만 제공한다. */
export type HistoryScreen = 'auth-history' | 'transaction-logs' | 'admin-audit';
export interface TransactionHistoryMetadata {
  nodeId: string;
  apiName: string;
  srcAdapter: string;
  tgtAdapter: string | null;
}
export interface HistoryContext {
  transactionMetadata?: Readonly<Record<string, TransactionHistoryMetadata>>;
  screen: HistoryScreen;
  anchor: string;
  timestamps: Record<string, string>;
  apiRefs?: Record<string, {name: string; url: string}>;
}
export interface HistoryQuery {
  from: string;
  to: string;
  key: 'id' | 'name' | 'url';
  target: string;
  status: string;
}
export const isHistory = (id: string): id is HistoryScreen =>
  ['auth-history', 'transaction-logs', 'admin-audit'].includes(id);
/** 로컬 시간대를 임의로 적용하지 않고 원천 KST 고정 오프셋을 명시한다. */
export function parseKst(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value)) return NaN;
  const normalized =
    value.length === 16 ? value + ':00.000' : value.length === 19 ? value + '.000' : value.padEnd(23, '0');
  const n = Date.parse(normalized + '+09:00');
  if (!Number.isFinite(n) || new Date(n + 9 * 3600000).toISOString().slice(0, 23) !== normalized) return NaN;
  return n;
}
export function defaultHistory(c: HistoryContext): HistoryQuery {
  const t = parseKst(c.anchor);
  if (!Number.isFinite(t)) throw Error('조회 기준 시각이 올바르지 않습니다.');
  // 기본 검색 범위는 초 단위로 맞춘다(밀리초 입력은 받지 않는다).
  const len = c.anchor.length >= 19 ? 19 : 16;
  const start = new Date(t + 8 * 3600000).toISOString().slice(0, len);
  return {from: start, to: c.anchor.slice(0, len), key: 'id', target: '', status: ''};
}
export function validateHistory(q: HistoryQuery): string {
  const start = parseKst(q.from),
    end = parseKst(q.to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '시작과 종료 일시를 정확하게 입력하세요.';
  if (start >= end) return '종료 일시는 시작 일시보다 늦어야 합니다.';
  if (end - start > 86400000) return '조회 기간은 최대 24시간입니다.';
  return '';
}
/** Stored timestamps must carry a timezone. Reject normalized invalid dates as well. */
export function parseRecordedTime(raw: string): number {
  if (typeof raw !== 'string') return NaN;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?)(Z|[+-]\d{2}:\d{2})$/.exec(raw);
  if (!m || !Number.isFinite(parseKst(m[1]))) return NaN;
  return Date.parse(raw);
}
/** 목록 표시값을 기준으로 안전한 검토 조회만 수행한다. 실제 구현은 권한·기간을 서버에서 선제 제한한다. */
export function historyRows(rows: readonly Row[], c: HistoryContext, q: HistoryQuery): readonly Row[] {
  const error = validateHistory(q);
  if (error) throw Error(error);
  const from = parseKst(q.from),
    // 종료 시각은 입력한 단위(초·분) 전체를 포함한다: 12:31:00 → 12:31:00.999까지.
    to = parseKst(q.to) + (q.to.length === 16 ? 60000 : q.to.length === 19 ? 1000 : 0);
  return rows.filter(r => {
    const raw = c.timestamps[r[0]];
    if (!raw) throw Error('기록 시각이 누락되었습니다.');
    const t = parseRecordedTime(raw);
    if (!Number.isFinite(t)) throw Error('기록 시각이 올바르지 않습니다.');
    if (t < from || t >= to) return false;
    const target = q.target.trim();
    if (c.screen === 'auth-history') return (!target || r[2] === target) && (!q.status || r[5] === q.status);
    if (c.screen === 'admin-audit') return (!target || r[2] === target) && (!q.status || r[3] === q.status);
    const ref = c.apiRefs?.[r[1]];
    const match =
      q.key === 'id'
        ? r[1] === target
        : q.key === 'name'
          ? (ref?.name || '').toLocaleLowerCase().includes(target.toLocaleLowerCase())
          : (ref?.url || '').toLocaleLowerCase().includes(target.toLocaleLowerCase());
    return (!target || match) && (!q.status || resultLabel(r[6].split(' / ').slice(1).join(' / ')) === q.status);
  });
}

export function eventDisplay(r: Row, c: HistoryContext | null): Row {
  if (!c || c.screen === 'transaction-logs') return r;
  const stamp = c.timestamps[r[0]],
    match = stamp && /^(\d{4}-\d{2}-\d{2})T/.exec(stamp);
  if (!match) return r;
  const raw = r[1] || '',
    clock = raw.includes(' ') ? raw.split(' ').pop() : raw;
  if (!clock || !/^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(clock)) return r;
  return [r[0], match[1] + ' ' + clock, ...r.slice(2)];
}

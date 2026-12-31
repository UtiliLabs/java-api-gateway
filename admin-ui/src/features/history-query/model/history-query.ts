import {resultLabel} from './transaction-display';
import {Row} from '../../../shared/api/ui-port';
/** 조회 시점·기록 시각은 서버 계약의 값이다. 검토 데이터는 대역에서만 제공한다. */
export type HistoryScreen = 'auth-history' | 'transaction-logs' | 'admin-audit';
export interface TransactionHistoryMetadata {
  nodeId: string;
  apiName: string;
  srcAdapter: string;
  tgtAdapter: string | null;
  /** 실제 중계인지 가상 응답인지(VR-05). 근거가 없으면 '미확인'. */
  origin?: '실제' | '가상';
  /**
   * 거래를 받은 수신 프로토콜 표시값(HTTP·HTTPS·TCP·Kafka·RabbitMQ, 04 U66). 기록 당시 SRC 기준이며 현재 설정으로 추정하지 않는다.
   * 응답 코드의 뜻(HTTP 상태 / TCP 응답 전문 코드)이 이 값에 따라 달라진다.
   */
  protocol?: string;
  /** 기록 당시 인증된 호출 Client ID. Client 인증이 없는 수신(TCP 전문·배치)은 '—'. */
  clientId?: string;
  /** 실행 계기(공통 코드 TRIGGER_TYPE 표시 이름: 요청 수신·메시지 수신·스케줄·수동·On-Demand·Polling·선행 거래 연계·재처리, 04 U89). */
  trigger?: string;
  /** 실행 주체: 호출 Client, 스케줄 실행 주체(SCHEDULER · 스케줄 ID), 수동·재처리 관리자. 기록 당시 값이다. */
  actor?: string;
}
export interface HistoryContext {
  transactionMetadata?: Readonly<Record<string, TransactionHistoryMetadata>>;
  screen: HistoryScreen;
  anchor: string;
  timestamps: Record<string, string>;
  /** 거래 코드 → 이름·SRC Endpoint 표시값(`routeKeyLabel`로 만든 값: `POST /v1/orders`·`전문 0101`·`토픽 x`·`큐 x`). */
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
  // 기본 식별 조건은 목록에 보이는 거래 이름(거래 코드는 기본 열이 아니다).
  return {...recentHistory(c, 1), key: 'name', target: '', status: ''};
}
/** 빠른 기간 선택(시간). 최대값은 조회 상한 24시간과 같다(04 U56). */
export const HISTORY_PRESET_HOURS = [1, 3, 5, 12, 24] as const;
/** 빠른 기간 표시 이름: 24시간은 '1일'로 보인다. */
export const presetLabel = (h: number) => (h === 24 ? '최근 1일' : `최근 ${h}시간`);
/**
 * 기준 시각(조회 화면을 연 시점의 서버 시각)부터 h시간 전까지의 기간. 검색 시각은 항상 초 단위(yyyy-MM-ddTHH:mm:ss)로 맞춘다
 * (기록은 밀리초까지 있어도 입력·표시는 초까지, 04 U53).
 */
export function recentHistory(c: HistoryContext, hours: number): {from: string; to: string} {
  const t = parseKst(c.anchor);
  if (!Number.isFinite(t)) throw Error('조회 기준 시각이 올바르지 않습니다.');
  const kst = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 19);
  const end = Math.floor(t / 1000) * 1000;
  return {from: kst(end - hours * 3600000), to: kst(end)};
}
/**
 * 일시 입력값을 초 단위(yyyy-MM-ddTHH:mm:ss)로 맞춘다. 브라우저는 초가 00이면 값에서 초를 빼므로(`…T12:31`)
 * 비교·표시 전에 항상 이 함수로 맞춘다.
 */
export const withSeconds = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? v + ':00' : v.slice(0, 19));
/** 현재 기간이 빠른 기간 중 하나와 정확히 같으면 그 시간 수, 아니면 0(직접 입력). */
export function presetOf(c: HistoryContext, q: {from: string; to: string}): number {
  return HISTORY_PRESET_HOURS.find(h => {
    const r = recentHistory(c, h);
    return r.from === withSeconds(q.from) && r.to === withSeconds(q.to);
  }) ?? 0;
}
/** 거래 로그·대량 이력 조회 최대 구간(04 C40·U56). 서버도 같은 값으로 2차 검증하며 UI 값은 신뢰하지 않는다. */
export const HISTORY_MAX_SPAN_MS = 24 * 3600000;
/** KST 입력값을 ms만큼 옮긴 같은 형식(분/초 단위)의 KST 문자열. 해석 불가면 빈 문자열. */
export function shiftKst(value: string, ms: number): string {
  const t = parseKst(value);
  if (!Number.isFinite(t)) return '';
  return new Date(t + ms + 9 * 3600000).toISOString().slice(0, value.length >= 19 ? 19 : 16);
}
export function validateHistory(q: HistoryQuery): string {
  const start = parseKst(q.from),
    end = parseKst(q.to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '시작과 종료 일시를 정확하게 입력하세요.';
  if (start >= end) return '종료 일시는 시작 일시보다 늦어야 합니다.';
  if (end - start > HISTORY_MAX_SPAN_MS) return '조회 기간은 최대 24시간입니다. DB 부하를 막기 위해 서버도 24시간을 넘는 조회를 거절합니다.';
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
  // 조회 구간은 시작 포함·종료 제외 [from, to)다(의견서 UI-07). 종료 시각과 같은 기록은 다음 구간에 한 번만 나온다.
  // 서버도 같은 경계(received_at >= from AND received_at < to)로 조회·건수·내려받기를 한다.
  const from = parseKst(q.from),
    to = parseKst(q.to);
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
    // 세 조건 모두 포함 검색. 서버는 카탈로그(메모리 스냅샷)에서 일치하는 거래 코드 목록을 먼저 구해
    // 거래 로그를 `api_id = ANY(...)`(색인)로 읽는다 — 로그 본문에 LIKE를 걸지 않는다.
    const match =
      q.key === 'id'
        ? r[1].toLocaleLowerCase().includes(target.toLocaleLowerCase())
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

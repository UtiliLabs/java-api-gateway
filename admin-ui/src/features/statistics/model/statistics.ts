/**
 * 거래 통계(04 U55·U59) 화면 계약. 서버는 거래 기록 저널을 DB에 일괄 적재하는 같은 transaction에서 시간 집계를
 * 갱신하고(거래별 DB 쓰기 없음, 유실·중복 없음), 밤마다 일·월 집계로 굴린다. 화면은 일별·월별·연별 집계만 조회하며 거래 원본은 [거래 로그 조회]에서 본다.
 * 통계 수집이 꺼져 있으면(jag.stats.enabled=false) 메뉴가 보이지 않는다.
 * 별도 '시스템 성능 통계'는 만들지 않는다: 처리량·응답시간·오류율은 이 통계로, Adapter 장애는 TGT/SRC 기준으로 보고,
 * CPU·Heap 이력은 외부 모니터링(표준 JVM 지표) 영역이다(중복 기능 금지).
 *
 * 실시간 모니터링([대시보드])과의 경계(04 U57): 대시보드는 최근 5분~24시간의 메모리 관측(저장 안 함, 5초 갱신)으로
 * "지금 무슨 일이 있나"를 보고, 이 화면은 저장된 시간·일·월 집계로 "언제부터 얼마나"를 본다. 같은 값을 두 번 저장하지 않는다.
 */

/**
 * 조회 단위. 시간별은 시간 집계(보존 35일, 최대 7일 창), 일별은 일 집계, 월별은 월 집계, 연별은 월 집계를 더한 값이다.
 * 시간별은 폭주 시간·피크 TPS를 보기 위한 단위다(04 U60).
 */
export type StatPeriod = 'hour' | 'day' | 'month' | 'year';
/**
 * 나눠 볼 기준(집계 차원). 응답 코드는 거래별 상위 코드 외에는 '기타'로 묶어 저장한다.
 * Adapter는 두 가지로 본다(04 U79 §10): 역할 기준 = SRC 통신 설정(src)·TGT 통신 설정(tgt),
 * Adapter 기준(adapter) = 역할과 무관하게 그 Adapter가 SRC나 TGT로 관여한 거래(같은 거래가 SRC·TGT 두 Adapter 행에 모두 셈된다).
 * 통신 설정 차원 값은 불변 내부 키 'Adapter ID#설정 키'라서 설정명을 바꿔도 과거 집계가 끊기지 않는다. 화면은 현재 설정명으로 보인다.
 */
export type StatGroup = 'api' | 'src' | 'client' | 'tgt' | 'adapter' | 'node' | 'trigger' | 'outcome' | 'code';
/**
 * 처리 유형(고정 8종, 서버 enum). 응답 코드만으로는 "대상 시스템 오류"와 "게이트웨이가 막은 거래"를 구분할 수 없어
 * 거래 완료 시 게이트웨이가 판정한 유형을 함께 센다. 차단·제한(인증 거절·호출량 제한·차단·요청 검증 실패)은 TGT를 호출하지 않은 거래다.
 */
export type StatOutcome = 'OK' | 'TARGET_ERROR' | 'TIMEOUT' | 'UNKNOWN' | 'AUTH_REJECT' | 'LIMITED' | 'BLOCKED' | 'INVALID';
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

/** 거래 통계 조회 조건. 빈 값은 전체. */
export interface UsageQuery {
  period: StatPeriod;
  /** hour·day: YYYY-MM-DD · month: YYYY-MM · year: YYYY */
  from: string;
  to: string;
  group: StatGroup;
  api: string;
  src: string;
  client: string;
  tgt: string;
  /** Adapter ID(SRC·TGT 어느 쪽이든 이 Adapter가 관여한 거래). */
  adapter: string;
  /** 인스턴스 ID(게이트웨이 역할 노드). */
  node: string;
  /** 실행 계기(공통 코드 TRIGGER_TYPE 표시 이름: 요청 수신·메시지 수신·스케줄·수동·On-Demand·Polling·선행 거래 연계·재처리, 04 U89). */
  trigger: string;
  /** '' 전체 · 성공 · 실패 */
  result: '' | '성공' | '실패';
}

/** 집계 한 줄(기준 값별 또는 전체 합계). 응답시간 P95는 고정 구간 분포로 계산한 근삿값이다. */
export interface StatRow {
  key: string;
  name: string;
  total: number;
  success: number;
  fail: number;
  /** 실패 중 게이트웨이가 TGT 호출 전에 막은 건수(인증 거절·호출량 제한·차단·요청 검증 실패). */
  blocked: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  inBytes: number;
  outBytes: number;
}
/** 기간 추이 한 칸(시간 `YYYY-MM-DD HH`·일·월·연). */
export interface StatTrend {
  label: string;
  success: number;
  fail: number;
}
/** 응답 코드 분포. */
export interface StatCode {
  code: string;
  meaning: string;
  count: number;
}
export interface UsageResult {
  summary: StatRow;
  trend: StatTrend[];
  rows: StatRow[];
  codes: StatCode[];
  /** 집계에 들어간 마지막 시각(적재 주기만큼 늦게 반영, 기본 5초). */
  collectedUntil: string;
  /** 집계 한도를 넘어 '기타'로 묶인 조합이 있으면 안내. */
  overflow?: string;
  /**
   * 시간대별(0~23시) 합계. 시간 집계 보존(35일) 안의 시간별·일별 조회에만 있다(서버: hourly를 시각별로 GROUP BY).
   * 폭주 시간대·피크 TPS를 본다. 없으면 화면은 보존 기간 안내를 보인다.
   */
  hours?: readonly StatHour[];
}
/** 시간대 한 칸(0~23시) 합계. 하루 평균 = total ÷ days. */
export interface StatHour {
  hour: number;
  total: number;
  fail: number;
  /** 이 시각이 집계에 들어간 날 수(오늘은 지난 시각만 들어가므로 시각마다 다를 수 있다). */
  days: number;
}
/** 시간 집계 보존 일수(서버 api_usage_hourly 파티션 보존과 같은 값). 시간별 조회·시간대 분포는 이 안에서만 된다. */
export const HOURLY_RETENTION_DAYS = 35;

/** 조건 선택지(현재 등록된 거래·Adapter·Client). */
export interface StatOptions {
  apis: readonly (readonly [string, string])[];
  srcs: readonly (readonly [string, string])[];
  clients: readonly (readonly [string, string])[];
  tgts: readonly (readonly [string, string])[];
  /** Adapter 기준 선택지 [Adapter ID, 이름]. srcs·tgts는 [통신 설정 키, 'Adapter ID · 설정명'] 이다. */
  adapters: readonly (readonly [string, string])[];
  nodes: readonly (readonly [string, string])[];
  /** 집계가 있는 가장 최근 일자(YYYY-MM-DD, 표시 시간대). 빠른 기간의 기준일(오늘 집계가 없으면 어제)을 정한다. */
  latestDay?: string;
}

/** 통계 조회 포트. 서버는 조회 기간·결과 행 수를 제한하고 원본 거래를 읽지 않는다. */
export interface StatisticsPort {
  /** 통계 수집 사용 여부(기동 설정 jag.stats.enabled). */
  enabled(): boolean;
  options(): Promise<StatOptions>;
  usage(q: UsageQuery): Promise<UsageResult>;
  /**
   * 현재 조건의 집계를 엑셀로 내려받는다. 서버가 같은 조건으로 다시 집계해 파일을 만든다
   * (브라우저가 보낸 표 값은 믿지 않는다). 권한(`statistics:export`)·기간 상한을 서버가 다시 검사한다.
   */
  exportUsage?(q: UsageQuery): Promise<{fileName: string; count: number}>;
}

/**
 * 빠른 기간(04 U55 보강). 단위별로 자주 보는 기간만 고르게 하고 그 밖의 기간은 직접 입력한다.
 * 일별: 최근 7·10·14일·1개월 / 월별: 최근 1·2·3·6·12개월 / 연별: 최근 1·2·3·5·10년. 모두 조회 상한 이내다.
 */
export interface StatPreset {
  key: string;
  label: string;
  days?: number;
  months?: number;
  years?: number;
}
export const statPresets: Readonly<Record<StatPeriod, readonly StatPreset[]>> = {
  // 시간별은 '오늘'이 진행 중이어도 의미가 있으므로 기준일을 늘 오늘로 둔다(어제 = 기준일 하루 전 하루).
  hour: [
    {key: 'h0', label: '오늘', days: 1},
    {key: 'hy', label: '어제', days: 1},
    {key: 'h3', label: '최근 3일', days: 3},
    {key: 'h7', label: '최근 7일', days: 7}
  ],
  day: [
    {key: 'd7', label: '최근 7일', days: 7},
    {key: 'd10', label: '최근 10일', days: 10},
    {key: 'd14', label: '최근 14일', days: 14},
    {key: 'dm1', label: '최근 1개월', months: 1}
  ],
  month: [1, 2, 3, 6, 12].map(v => ({key: 'm' + v, label: `최근 ${v}개월`, months: v})),
  year: [1, 2, 3, 5, 10].map(v => ({key: 'y' + v, label: `최근 ${v}년`, years: v}))
};
/** 단위별 기본 빠른 기간: 일별 최근 14일, 월별 최근 12개월, 연별 최근 3년. */
export const defaultPresetKey: Readonly<Record<StatPeriod, string>> = {hour: 'h0', day: 'd14', month: 'm12', year: 'y3'};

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
  const max = period === 'hour' ? 7 : period === 'day' ? 93 : period === 'month' ? 36 : 10;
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

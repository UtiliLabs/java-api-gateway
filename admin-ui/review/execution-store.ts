/**
 * 거래 실행 관리(04 U69) 검토 대역의 등록 값·목록 행·조치 처리(운영 번들 제외).
 * 공통 등록 저장소(record-store)가 메뉴별 분기를 늘리지 않도록 처리 단계 거래·스케줄·캘린더·실행 건의 처리를 이 파일에 모은다.
 * 실제 제품은 A14 asyncjob(실행 엔진)·A15 관리 API가 같은 규칙을 서버에서 다시 판정한다(화면 판정은 안내).
 */
import type {Row} from '../src/shared/api/ui-port';
import {RecordPortError} from '../src/shared/api/record-port';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {sqlStageLabel} from '../src/shared/config/job-sql';
import {calendarYears, executionAnchor, jobOf, runOf, scheduleSamples, bizCount, startProtocol, type RunSample} from './execution-fixture';
import {createTxIdGenerator, generateCalendar, hasHolidayData, nextRuns, type BusinessCalendar, type ScheduleSpec} from './execution-model';
import {internalRunBlock, secretLiteral, targetSource} from '../src/app/router/record-specs';
import {manualParameters} from './manual-parameters';
import {buildSheets} from './xlsx-writer';

export const executionScreens = new Set(['jobs', 'schedules', 'calendars', 'executions']);
type Result = {message: string; tone?: 'success' | 'warning'; result?: [string, string][]};

const stageKey = {PRE: 'pre', CLAIM: 'claim', QUERY: 'query', APPLY: 'apply', POST_OK: 'postOk', POST_FAIL: 'postFail', UNKNOWN: 'unknown', END: 'end'} as const;

/** 목록 행 → 수정 양식 값(목록에 없는 정의는 표본 정의에서 채운다). */
export function executionValues(screen: string, r: Row): Values | undefined {
  if (screen === 'jobs') {
    const j = jobOf(r[0]);
    if (!j) return undefined;
    const v: Values = {overlap: j.overlap, chunk: String(j.chunk), maxRecords: String(j.maxRecords), timeoutMin: '60', claimMode: j.claim};
    for (const s of j.stages) v[stageKey[s.stage]] = s.sql;
    if (v.pre) v.usePre = 'Y';
    if (v.unknown) v.useUnknown = 'Y';
    if (v.end) v.useEnd = 'Y';
    if (j.writeBack) {
      v.writeBack = 'Y';
      v.recordKey = j.recordKey || '';
    }
    if (j.predecessors) {
      v.chain = 'Y';
      v.predecessors = j.predecessors.join(', ');
      v.chainCondition = '모두 성공';
    }
    if (j.onDemandClients) {
      v.onDemand = 'Y';
      v.onDemandClients = j.onDemandClients.join(', ');
    }
    if (j.params) v.params = j.params.map(([n, d]) => `${n} ${d.split(' · ')[0]} ${d.split(' · ')[1] || ''}`.trim()).join('\n');
    const opt = Object.fromEntries(j.fileOptions || []);
    if (j.format) {
      v.format = /EDI/.test(j.format) ? 'EDI' : /고정길이/.test(j.format) ? '고정길이' : '구분자';
      v.charset = /EUC-KR/.test(j.format) ? 'EUC-KR' : 'UTF-8';
    }
    if (opt['수집 대상']) v.pattern = opt['수집 대상'].split('/').pop() || '';
    if (opt['수집 완료 확인']) v.doneCheck = opt['수집 완료 확인'].startsWith('CHK') ? 'CHK 파일' : '크기 안정';
    if (opt['원본 처리']) v.sourceAction = opt['원본 처리'].startsWith('처리 확정 후') ? '이동' : '유지';
    if (v.sourceAction === '이동') v.moveTo = 'done';
    if (opt['파일 이름']) v.outName = opt['파일 이름'];
    if (opt['완료 표시 파일']) v.chk = 'Y';
    if (j.type === 'TCP Polling') v.pollCode = '0201';
    return v;
  }
  if (screen === 'schedules') {
    const s = scheduleSamples.find(x => x.id === r[0]);
    if (!s) return undefined;
    const kindName: Record<string, string> = {DAILY: '매일', INTERVAL: '일정 간격', FIRST_BIZ: '첫 근무일', MONTH_END: '매월 말일', WEEKLY: '매주'};
    return {
      kind: kindName[s.spec.kind] || '매일',
      times: (s.spec.times || []).join(', '),
      interval: String(s.spec.intervalSec || ''),
      dayOfMonth: String(s.spec.dayOfMonth || ''),
      minute: String(s.spec.minute ?? 0),
      nth: String(s.spec.nth || ''),
      weekdays: (s.spec.weekdays || []).map(d => '일월화수목금토'[d]).join(', '),
      window: s.spec.window ? s.spec.window.join('-') : '',
      zone: 'Asia/Seoul',
      calendar: s.calendarId || '',
      policy: s.policyName || '',
      misfire: s.misfire,
      reqHeaders: s.request?.headers || '',
      reqParams: s.request?.params || '',
      reqBody: s.request?.body || ''
    };
  }
  if (screen === 'calendars')
    return {weekend: '토, 일', zone: 'Asia/Seoul', extra: r[0] === 'CAL-FIN-0001' ? '12-31 금융기관 연말 휴무' : ''};
  return undefined;
}

/** 저장 값 → 목록 요약 열. */
export function executionRow(screen: string, v: Values, r: string[], rows: Rows): void {
  if (screen === 'jobs') r[6] = v.enabled;
  if (screen === 'schedules') {
    r[3] = scheduleCondition(v);
    r[4] = v.calendar ? `${v.calendar} · ${v.policy || '근무일 기준'}` : '사용 안 함';
    r[5] = v.enabled === '사용' ? previewOf(v, 1, rows)[0] || '—' : '—';
    r[6] = v.enabled;
  }
  if (screen === 'calendars') {
    r[3] = r[3] || '—';
    r[4] = r[4] || '0';
    r[5] = v.enabled;
  }
}
const kindCode: Record<string, ScheduleSpec['kind']> = {
  '특정 일시': 'ONCE', 매시간: 'HOURLY', 매일: 'DAILY', 매주: 'WEEKLY', 매월: 'MONTHLY', '일정 간격': 'INTERVAL', Cron: 'CRON',
  '매월 말일': 'MONTH_END', '첫 근무일': 'FIRST_BIZ', '마지막 근무일': 'LAST_BIZ', 'N번째 근무일': 'NTH_BIZ'
};
const policyCode: Record<string, ScheduleSpec['policy']> = {근무일만: 'BIZ_ONLY', 휴일만: 'HOLIDAY_ONLY', '직전 근무일로': 'PREV_BIZ', '다음 근무일로': 'NEXT_BIZ', '휴일 관계없이': 'ANY', '그 회차 건너뜀': 'SKIP'};
function scheduleCondition(v: Values): string {
  switch (v.kind) {
    case '일정 간격':
      return `일정 간격 ${Number(v.interval) % 60 ? v.interval + '초' : Number(v.interval) / 60 + '분'}${v.window ? ' · ' + v.window.replace('-', '~') : ''}`;
    case '매시간':
      return `매시간 ${v.minute}분`;
    case '매주':
      return `매주 ${v.weekdays} ${v.times}`;
    case '매월':
      return `매월 ${v.dayOfMonth}일 ${v.times}`;
    case 'N번째 근무일':
      return `${v.nth}번째 근무일 ${v.times}`;
    case 'Cron':
      return `Cron ${v.cron}`;
    case '특정 일시':
      return (v.at || '').replace('T', ' ');
    default:
      return `${v.kind} ${v.times || ''}`.trim();
  }
}
// 캘린더 표본은 불변으로 두고, 로그인한 검토 세션의 캘린더 목록에만 변경을 연결한다.
const yearChanges = new WeakMap<string[][], Map<string, Record<number, BusinessCalendar>>>();
// 방금 만든(또는 고친) 연도. 상세의 연간 달력이 그 연도를 먼저 연다(만든 결과를 바로 확인, 04 U99).
const lastYear = new WeakMap<string[][], Map<string, number>>();
/** 상세 연간 달력이 처음 열 연도: 방금 만들거나 고친 연도 → 없으면 undefined(상세가 기준 연도로 정한다). */
export function focusYear(rows: Rows, id: string): number | undefined {
  return lastYear.get(rows.calendars)?.get(id);
}
function markYear(rows: Rows, id: string, year: number) {
  const m = lastYear.get(rows.calendars) ?? new Map<string, number>();
  m.set(id, year);
  lastYear.set(rows.calendars, m);
}

/** 연도별 달력의 단일 원천. 달력과 다음 회차 계산에 같은 값을 준다. */
export function yearsFor(rows: Rows, id: string): Readonly<Record<number, BusinessCalendar>> {
  return yearChanges.get(rows.calendars)?.get(id) ?? calendarYears[id] ?? {};
}

/** 연도 범위 입력(시작·종료, 종료를 비우면 한 해). 서버 재검증: 최대 5년, 종료 ≥ 시작. */
function yearSpan(input: Values): number[] {
  const from = Number(input.from);
  const to = input.to ? Number(input.to) : from;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 2000 || to > 2100 || to < from || to - from > 4)
    throw new RecordPortError(422, '연도 범위를 확인하세요(한 번에 최대 5년).');
  return Array.from({length: to - from + 1}, (_, i) => from + i);
}
/** 목록의 등록 연도 열을 연도 원천에서 다시 만든다. */
function syncYears(rows: Rows, r: string[]) {
  r[3] = Object.values(yearsFor(rows, r[0])).map(c => c.year).sort((a, b) => a - b).join(' · ') || '—';
}

/* ── 캘린더 엑셀(04 U101): 인터넷이 없는 곳에서 연도 달력을 파일로 주고받는다. ── */
const dayName = {BIZ: '근무일', HOLIDAY: '휴일', WEEKEND: '주말'} as const;
const dayCode: Record<string, 'BIZ' | 'HOLIDAY' | 'WEEKEND'> = {근무일: 'BIZ', 휴일: 'HOLIDAY', 주말: 'WEEKEND'};
const calendarHead = ['날짜', '요일', '날짜 구분', '이름'];
/** 검토 브라우저에서 파일을 내려준다(실서버는 응답 본문으로 준다). */
function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/**
 * 엑셀로 올린 달력 시트를 연도별로 저장한다(있던 연도는 파일 내용으로 바꾼다). 행 검증(날짜 형식·날짜 구분 코드·이름 길이)을 모두 통과해야 저장한다.
 * 파일에 없는 날짜는 기본값(주말·법정 공휴일·추가 휴무)으로 채운다. 저장하면 바로 사용 스케줄의 회차를 다시 계산한다.
 */
export function importCalendar(rows: Rows, r: string[], sheet: readonly (readonly string[])[], readSchedule: (row: string[]) => Values) {
  const body = sheet.filter((x, i) => i > 0 && x.some(c => String(c ?? '').trim()));
  if (String(sheet[0]?.[0] ?? '').trim() !== '날짜') throw new RecordPortError(422, "첫 행이 '날짜 | 요일 | 날짜 구분 | 이름'인 달력 시트가 아닙니다. [엑셀 내려받기]로 받은 양식을 쓰세요.");
  if (body.length > 366 * 5) throw new RecordPortError(422, '한 번에 최대 5년(1,830행)까지 올릴 수 있습니다.');
  const problems: string[] = [];
  const byYear = new Map<number, Map<string, {kind: 'BIZ' | 'HOLIDAY' | 'WEEKEND'; reason: string}>>();
  body.forEach((x, i) => {
    const [date, , kind, name] = x.map(c => String(c ?? '').trim());
    const line = i + 2;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00Z')) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date) return void problems.push(`${line}행 날짜 '${date}'는 YYYY-MM-DD 형식이 아닙니다.`);
    if (!dayCode[kind]) return void problems.push(`${line}행 날짜 구분 '${kind}'는 근무일·휴일·주말 중 하나여야 합니다.`);
    if (name.length > 40) return void problems.push(`${line}행 이름은 40자 이내입니다.`);
    const y = Number(date.slice(0, 4));
    if (!byYear.has(y)) byYear.set(y, new Map());
    byYear.get(y)!.set(date, {kind: dayCode[kind], reason: name});
  });
  if (problems.length) throw new RecordPortError(422, `${problems.length}건을 고쳐 다시 올리세요: ${problems.slice(0, 3).join(' ')}${problems.length > 3 ? ' …' : ''}`);
  if (!byYear.size) throw new RecordPortError(422, '올릴 날짜 행이 없습니다.');
  const saved: number[] = [];
  const replaced = new Set(Object.keys(yearsFor(rows, r[0])).map(Number));
  for (const [y, days] of [...byYear.entries()].sort(([a], [b]) => a - b)) {
    const base = generateCalendar(r[0], y, r[0] === 'CAL-FIN-0001' ? [[`${y}-12-31`, '금융기관 연말 휴무']] : []);
    const merged = new Map(base.days);
    for (const [d, v] of days) {
      const cur = merged.get(d)!;
      // 기본값과 다른 날만 직접 지정으로 남긴다(달력의 점선 표시·직접 지정 목록과 같은 기준).
      const changed = cur.kind !== v.kind || (v.reason && v.reason !== cur.reason);
      merged.set(d, changed ? {date: d, kind: v.kind, reason: v.reason || dayName[v.kind], source: 'MANUAL'} : cur);
    }
    saveCalendar(rows, {id: r[0], year: y, days: merged}, readSchedule);
    saved.push(y);
  }
  syncYears(rows, r);
  markYear(rows, r[0], saved[0]);
  return {
    message: `${r[0]} ${saved.join('·')}년 달력을 올려 저장했습니다. 사용 스케줄의 다음 회차를 다시 계산했습니다. 아래 [연간 달력]에 ${saved[0]}년을 열었습니다.`,
    result: saved.map(y => {
      const c = yearsFor(rows, r[0])[y];
      const v = [...c.days.values()];
      return [`${y}년`, `${replaced.has(y) ? '바꿈' : '새로 등록'} · 근무일 ${bizCount(c)}일 · 휴일 ${v.filter(x => x.kind === 'HOLIDAY').length}일 · 기본값과 다른 날 ${v.filter(x => x.source === 'MANUAL').length}일`] as [string, string];
    })
  };
}

/** 연도 달력을 저장하고 이 캘린더를 쓰는 스케줄의 다음 회차를 바로 다시 계산한다(등록 = 사용, 04 U102). */
function saveCalendar(rows: Rows, cal: BusinessCalendar, readSchedule: (row: string[]) => Values) {
  const changes = yearChanges.get(rows.calendars) ?? new Map<string, Record<number, BusinessCalendar>>();
  changes.set(cal.id, {...yearsFor(rows, cal.id), [cal.year]: cal});
  yearChanges.set(rows.calendars, changes);
  for (const row of rows.schedules || []) {
    if (row[4].split(' · ')[0] !== cal.id || row[6] !== '사용' || row[5] === '일시 중지') continue;
    row[5] = previewOf(readSchedule(row), 1, rows)[0] || '—';
  }
}

/** 양식 값으로 다음 실행 10회 계산(캘린더는 등록된 연도만, 없는 연도의 회차는 없음). */
export function previewOf(v: Values, n = 10, rows?: Rows): string[] {
  const days = '일월화수목금토';
  const spec: ScheduleSpec = {
    kind: kindCode[v.kind] || 'DAILY',
    times: (v.times || '').split(',').map(x => x.trim()).filter(Boolean),
    at: (v.at || '').replace('T', ' ') || undefined,
    weekdays: (v.weekdays || '').split(',').map(x => days.indexOf(x.trim())).filter(x => x >= 0),
    dayOfMonth: Number(v.dayOfMonth) || undefined,
    intervalSec: Number(v.interval) || undefined,
    minute: Number(v.minute) || 0,
    nth: Number(v.nth) || undefined,
    cron: v.cron,
    start: v.start || undefined,
    end: v.end || undefined,
    window: v.window ? (v.window.split('-') as [string, string]) : undefined,
    exclude: (v.exclude || '').split('\n').map(x => x.trim()).filter(Boolean),
    policy: v.calendar ? policyCode[v.policy] || 'BIZ_ONLY' : undefined
  };
  const years = v.calendar ? (rows ? yearsFor(rows, v.calendar) : calendarYears[v.calendar] || {}) : undefined;
  if (years) {
    const daysMap = new Map();
    for (const c of Object.values(years)) for (const [k, d] of c.days) daysMap.set(k, d);
    spec.calendar = {id: v.calendar, year: 0, days: daysMap};
  }
  const from = v.zone === 'UTC' ? new Date(now).toISOString().slice(0, 16).replace('T', ' ') : executionAnchor;
  return nextRuns(spec, from, n);
}

// 이력 표본의 기준 시각과 같은 시계를 써야 새 실행이 기본 조회 기간에 들어간다.
const now = Date.parse(executionAnchor.replace(' ', 'T') + ':00+09:00');
const txIds = createTxIdGenerator({instanceId: 'JAG-01', now: () => now});
let runSeq = 20;
type Rows = Record<string, string[][]>;
type RecordedRun = RunSample & {name: string; src: string; tgt: string; protocol: string; process: boolean};
// 새로고침·세션 초기화 때 검토용 목록과 함께 폐기한다. 권한이나 요청 원문은 담지 않는다.
const recorded = new WeakMap<readonly string[], RecordedRun>();

/** 상세와 이력은 같은 실행·거래 행에 연결된 기록을 읽는다. */
export const recordedRun = (row: readonly string[]) => recorded.get(row);
/** 기존 표본과 사용자가 만든 실행을 같은 방법으로 읽는다. */
export const executionOf = (row: readonly string[]) => recordedRun(row) ?? runOf(row[0]);

/** 검토 대역의 실행 원장. 시작된 실행만 거래 로그를 한 번 만들고 대기·건너뜀은 실행 이력만 남긴다. */
function recordRun(rows: Rows, target: Row, trigger: string, bizDate: string, state: string, actor: string,
                   refs: Pick<RunSample, 'origin' | 'scheduleId' | 'blockedBy'> & {parameterNames?: string} = {}) {
  const id = `RUN-${executionAnchor.slice(0, 10).replace(/-/g, '')}-JAG-01-${String(++runSeq).padStart(4, '0')}`;
  const started = state !== '대기' && state !== '건너뜀';
  const tx = started ? txIds.next() : '';
  const process = targetSource(rows, target[0]) === 'PROCESS';
  const src = process ? target[3] : target[4]?.split(' / ')[0];
  const tgt = process ? target[4] : target[3]?.split(' /')[0];
  const start = executionAnchor + ':00';
  const done = state === '성공';
  const run: RecordedRun = {
    id, tx, job: target[0], name: target[1], trigger, bizDate, start, state, actor, node: 'JAG-01', ...refs,
    process, src: src || '', tgt: tgt || '', protocol: startProtocol(src || ''),
    version: '—', params: refs.parameterNames || '—', fence: started ? 1 : 0, total: done ? 1 : 0, failed: 0, unknown: 0,
    duration: '—', steps: [{label: '실행 상태', state, caption: trigger}]
  };
  const row = [id, run.job, run.name, trigger, bizDate, start, run.duration, String(run.total), '0', state, run.node];
  recorded.set(row, run);
  rows.executions.unshift(row);
  if (started) {
    const [date, time] = start.split(' ');
    const log = [tx, run.job, date, time + '.000', done ? time + '.000' : '—', '—', done ? '— / 정상' : '— / 처리 중'];
    recorded.set(log, run);
    (rows['transaction-logs'] ??= []).unshift(log);
  }
  return run;
}

/** 상세·미리보기·일시 중지 해제에서 저장한 조건과 동일한 다음 회차를 사용한다. */
export const scheduledTimes = (row: Row, values: Values, rows: Rows) =>
  row[6] === '사용' && row[5] !== '일시 중지' ? previewOf(values, 10, rows) : [];

/**
 * 스케줄 요청 값 계획(04 U89): 대상 거래 확인 → 내부 실행 가능 여부 → 변수 채우기 → 필수값·비밀 검증.
 * 서버는 실행 직전 적용된 거래 정의·사용 여부·실행 주체 권한으로 같은 판정을 다시 한다(화면 판정은 안내).
 */
function requestPlan(targetId: string, v: Values, rows: Rows, scheduleId = '', preview = false) {
  const source = targetSource(rows, targetId);
  const def = (rows.apis || []).find(x => x[0] === targetId);
  const job = (rows.jobs || []).find(x => x[0] === targetId);
  // 예약 시각은 스케줄 시간대의 벽시계이고 runAt만 UTC다. 즉시 실행에는 다음 회차 날짜를 쓰지 않는다.
  const utc = v.zone === 'UTC';
  const local = new Date(now + (utc ? 0 : 9 * 3600000)).toISOString().slice(0, 19);
  const next = preview ? previewOf(v, 1, rows)[0]?.replace(' ', 'T') : undefined;
  const at = next || local;
  const runAt = new Date(at + (utc ? 'Z' : '+09:00')).toISOString().replace('.000Z', 'Z');
  const ctx = {bizDate: scheduleId ? at.slice(0, 10) : v.bizDate, runAt, runId: 'RUN-(실행 때 발급)', scheduleId};
  // 비밀 참조는 값을 보이지 않는다(실행 때 비밀 저장소에서 읽어 메모리에서만 쓴다).
  const fill = (t: string) =>
    secretLiteral(t) ? '민감 항목 가림' : t.replace(/\{(bizDate|runAt|runId|scheduleId)\}/g, (_, k: keyof typeof ctx) => ctx[k]).replace(/\{secret:([A-Z0-9-]+)\}/g, '●●●● ($1 참조)');
  const problems: string[] = [];
  let block = '';
  if (!source) block = `대상 거래 ${targetId}이(가) 등록돼 있지 않습니다. [거래 등록 관리]에서 확인하세요.`;
  else if (job && job[6] === '미사용') block = `${targetId}이(가) 미사용입니다. 실행 시점에 사용 여부를 다시 확인하므로 실행하지 않습니다.`;
  else if (job && job[7] && job[7] !== '적용 완료') block = `${targetId}의 변경이 아직 적용되지 않았습니다(${job[7]}). 적용된 버전으로만 실행합니다.`;
  else block = internalRunBlock(rows, targetId);
  if (!block && def) {
    for (const name of (def[2].match(/\{(\w+)\}/g) || []).map(x => x.slice(1, -1)))
      if (!new RegExp(`^${name}=`, 'm').test(v.reqParams || '')) problems.push(`경로 변수 {${name}}가 요청 파라미터에 없습니다.`);
    if (['TCP', 'KAFKA', 'RABBITMQ'].includes(source) && !(v.reqBody || '').trim()) problems.push('요청 Body(전문·메시지 본문)가 필요합니다.');
    for (const [label, text] of [['요청 Header', v.reqHeaders], ['요청 파라미터', v.reqParams], ['요청 Body', v.reqBody]] as const)
      if (secretLiteral(text || '')) problems.push(`${label}에 비밀 값이 그대로 있습니다. {secret:SEC-…} 참조로 바꾸세요.`);
    if (problems.length) block = problems.join(' ');
  }
  const how =
    source === 'PROCESS'
      ? '처리 단계 거래 · 요청 값 없이 공통 실행 엔진이 실행'
      : source === 'TCP'
        ? '내부 실행 · TCP 연결 세션 문맥(로그온·연결별 순번)을 쓰지 않는 전문만 가능 — 이 거래는 요청·응답 1회 왕복이라 가능'
        : source === 'KAFKA' || source === 'RABBITMQ'
          ? '내부 실행 · 실제 Topic·Queue에서 소비하지 않음 → 원본 Offset·ACK 처리 없음'
          : '내부 실행 · 게이트웨이 자신에게 HTTP로 다시 보내지 않음';
  const result: [string, string][] = [
    ['대상 거래', `${targetId}${def ? ' · ' + def[1] + ' · ' + def[2] : job ? ' · ' + job[1] + ' · ' + job[2] : ''}`],
    ['내부 실행', block ? `불가 — ${block}` : how],
    ['인증·인가', `외부 호출자 인증(Client 토큰·인증서) 대신 실행 주체 ${scheduleId ? 'SYSTEM:' + scheduleId : '본인'}의 거래 실행 권한을 실행 직전 확인 · 사용자 가장 없음`],
    ...(source && source !== 'PROCESS'
      ? ([
          ['요청 Header', fill(v.reqHeaders || '') || '없음'],
          ['요청 파라미터', fill(v.reqParams || '') || '없음'],
          ['요청 Body', fill(v.reqBody || '') || '없음']
        ] as [string, string][])
      : []),
    ['업무일자 · 실행 시각', `${ctx.bizDate} · ${ctx.runAt}`]
  ];
  return {block, source, ctx, result, next, target: job || def};
}

/**
 * 같은 거래의 동시 실행 판정(04 U74). 서버의 `job_run` 원자 생성(실행 키·슬롯 부분 고유 색인)을 흉내 낸다.
 * 실행 방식(수동·스케줄 즉시 실행·재처리)과 무관하게 같은 규칙이며 화면에서 건너뛸 방법이 없다.
 * 막히면 '건너뜀' 실행 건을 남기고 409를 던진다. '대기 1건'은 대기 행이 없을 때만 대기로 만든다.
 */
function admit(rows: Rows, job: Row, trigger: string, bizDate: string, actor: string, scheduleId?: string): string {
  const executions = rows.executions;
  const jobId = job?.[0] || '';
  const def = jobOf(jobId);
  const live = executions.filter(x => x[1] === jobId && (x[9] === '실행 중' || x[9] === '중지 요청'));
  const slots = def?.overlap === '병렬' ? 2 : 1;
  if (live.length < slots) return '실행 중';
  if (def?.overlap === '대기 1건' && !executions.some(x => x[1] === jobId && x[9] === '대기')) return '대기';
  const {id} = recordRun(rows, job, trigger, bizDate, '건너뜀', actor, {blockedBy: live[0][0], scheduleId});
  throw new RecordPortError(409, `${jobId}은(는) 이미 실행 중입니다(실행 ID ${live[0][0]} · 인스턴스 ${live[0][10]}). 동시 실행 금지 업무라 새 실행을 만들지 않고 ${id}로 '건너뜀'을 기록했습니다. 실행 중인 건이 끝난 뒤 다시 실행하세요.`);
}

/**
 * 조치 처리. 해당 메뉴가 아니면 undefined(공통 저장소가 다른 메뉴 처리를 계속한다).
 * @param rows 검토 대역 목록 원천(실행 건 추가·상태 변경에 쓴다)
 */
export function executionAct(
  screen: string,
  action: string,
  r: string[],
  input: Values,
  rows: Record<string, string[][]>,
  user: string,
  stored: () => Values = () => ({}),
  readSchedule: (row: string[]) => Values = row => executionValues('schedules', row) || {},
  saveManual?: () => void
): Result | undefined {
  if (!executionScreens.has(screen) && !(screen === 'apis' && action === 'run-manual')) return undefined;
  const executions = rows.executions || (rows.executions = []);
  switch (screen + ':' + action) {
    case 'jobs:preflight': {
      const j = jobOf(r[0]);
      const running = executions.some(x => x[1] === r[0] && x[9] === '실행 중');
      const target = j?.type.startsWith('DB') ? `${(1180).toLocaleString('en-US')}건 (SRC 조회 SQL을 읽기 전용·제한 시간 10초로 COUNT만 실행)` : j?.type.startsWith('파일') ? '대상 파일 2개 · 완료 확인 2개' : '요청 전문 1건';
      return {
        message: `${r[0]} 실행 전 점검 결과입니다. 데이터는 바꾸지 않았습니다.`,
        result: [
          ['설정 검증', `통과 · 사용 단계 ${j ? j.stages.map(s => sqlStageLabel[s.stage]).join(', ') || '파일 단계' : '—'}`],
          ['대상 건수', target],
          ['겹치는 실행', running ? '있음 — 이전 실행 미완료 시 정책에 따라 처리' : '없음'],
          ['업무일자', `${input.bizDate} · ${['2026-12-12', '2026-12-13'].includes(input.bizDate) ? '주말(캘린더 CAL-COM-0001)' : '근무일'}`],
          ['연결 확인', `${r[3]} 정상 · ${r[4]} 정상`]
        ]
      };
    }
    case 'apis:run-manual':
    case 'jobs:run-manual': {
      const plan = requestPlan(r[0], input, rows);
      if (plan.block || plan.target !== r) throw new RecordPortError(409, plan.block || '등록 거래를 다시 확인하세요.');
      const definition = stored();
      if (definition.approvalRun === 'Y' || jobOf(r[0])?.approvalRun)
        throw new RecordPortError(409, '수동 실행 전 승인이 필요한 거래입니다. 실행하지 않았습니다.');
      const parameterNames = manualParameters(input, definition, plan.source);
      // 입력 검증과 적용본 확인이 끝나야 저장하며 저장 실패 시 실행을 접수하지 않는다.
      const saving = input.saveParams === 'Y';
      if (saving) {
        if (!saveManual) throw new RecordPortError(409, '실행값을 저장할 수 없습니다.');
        saveManual();
      }
      let state: string;
      try {
        state = admit(rows, r, '수동', input.bizDate, user);
      } catch (error) {
        if (saving && error instanceof RecordPortError)
          throw new RecordPortError(409, '내 실행 파라미터는 저장했습니다. ' + error.message);
        throw error;
      }
      const saved = saving ? '내 실행 파라미터를 저장했습니다. ' : '';
      const {id} = recordRun(rows, r, '수동', input.bizDate, state, user, {parameterNames});
      return state === '대기'
        ? {message: `${saved}${r[0]}이(가) 실행 중이라 ${id}을(를) 대기 1건으로 등록했습니다. 앞 실행이 끝나면 바로 시작합니다.`, tone: 'warning'}
        : {message: `${saved}${r[0]} 수동 실행을 시작했습니다. 실행 ID ${id} · 실행자 ${user}. [실행 현황 조회]에서 진행을 확인하세요.`};
    }
    case 'jobs:diagnose':
      return {message: `${r[0]} 진단 로그(DEBUG)를 ${input.until.replace('T', ' ')}까지 적용했습니다. 종료 시각이 지나면 각 인스턴스가 스스로 원래 수준으로 돌아갑니다.`, tone: 'warning'};
    case 'schedules:preview': {
      const list = scheduledTimes(r, stored(), rows);
      return {message: list.length ? `${r[0]} 다음 실행 ${list.length}회입니다(${executionAnchor} 기준, 캘린더 적용).` : '실행 예정 회차가 없습니다(미사용·일시 중지·종료일 경과).', result: list.map((t, i) => [`${i + 1}회`, t])};
    }
    case 'schedules:request-preview': {
      const plan = requestPlan(r[2], stored(), rows, r[0], true);
      return {
        message: plan.block
          ? `${r[2]}은(는) 지금 설정으로 실행할 수 없습니다. 사유를 확인하세요. 거래는 실행하지 않았습니다.`
          : `${r[0]} ${plan.next ? '다음 회차' : '기준 시각'}(${plan.ctx.runAt.replace('T', ' ').slice(0, 16)} UTC)의 요청 값입니다. 거래는 실행하지 않았습니다.`,
        ...(plan.block ? {tone: 'warning' as const} : {}),
        result: plan.result
      };
    }
    case 'schedules:test-run':
    case 'schedules:run-now': {
      // 시험과 즉시 실행은 같은 대상·요청 검증과 동시 실행 규칙을 통과한 뒤에만 실행 이력을 남긴다.
      const plan = requestPlan(r[2], stored(), rows, r[0]);
      if (plan.block || !plan.target) throw new RecordPortError(409, plan.block || '대상 거래를 확인하세요.');
      const state = admit(rows, plan.target, '수동', plan.ctx.bizDate, user, r[0]);
      const test = action === 'test-run';
      const {id, tx} = recordRun(rows, plan.target, '수동', plan.ctx.bizDate, test && state !== '대기' ? '성공' : state, user, {scheduleId: r[0]});
      if (state === '대기') return {message: `${r[2]} 실행 ${id}을(를) 대기 1건으로 등록했습니다. 아직 거래를 시작하지 않았습니다.`, tone: 'warning'};
      if (!test) return {message: `${r[2]}을(를) 지금 실행했습니다. 실행 ID ${id}. 정기 회차는 그대로 유지됩니다.`};
      return {
        message: `${r[0]} 요청 값으로 ${r[2]}을(를) 한 번 실행했습니다. 정기 회차는 바뀌지 않았습니다.`,
        result: [
          ['실행 ID', id], ['거래 ID', tx], ['실행 계기 · 주체', `수동(시험 실행) · ${user}`],
          ['결과', '처리 완료 · [실행 현황 조회]와 [거래 로그 조회]에서 확인하세요.']
        ]
      };
    }
    case 'schedules:pause':
      r[5] = '일시 중지';
      return {message: `${r[0]}을(를) 일시 중지했습니다. 재개할 때 누락 회차 처리 정책을 적용합니다.`, tone: 'warning'};
    case 'schedules:resume': {
      r[5] = previewOf(stored(), 1, rows)[0] || '—';
      return {message: `${r[0]}을(를) 재개했습니다. 다음 실행 ${r[5]}.`};
    }
    case 'calendars:generate': {
      // 시작~종료 연도(최대 5년)를 한 번에 만든다. 만들면 바로 쓰인다. 이미 있는 연도는 건너뛰고 결과에 그대로 알린다.
      const span = yearSpan(input);
      const made: number[] = [];
      const skipped: number[] = [];
      for (const year of span) {
        if (yearsFor(rows, r[0])[year]) {
          skipped.push(year);
          continue;
        }
        saveCalendar(rows, generateCalendar(r[0], year, r[0] === 'CAL-FIN-0001' ? [[`${year}-12-31`, '금융기관 연말 휴무']] : []), readSchedule);
        made.push(year);
      }
      if (!made.length) throw new RecordPortError(409, `${span.join('·')}년은 이미 등록되어 있습니다. [연간 달력]에서 연도를 골라 날짜를 고치세요.`);
      syncYears(rows, r);
      markYear(rows, r[0], made[0]);
      const years = yearsFor(rows, r[0]);
      return {
        message: `${r[0]} ${made.join('·')}년 달력을 만들었습니다${skipped.length ? `(${skipped.join('·')}년은 이미 있어 건너뜀)` : ''}. 바로 사용합니다. 아래 [연간 달력]에 ${made[0]}년을 열었습니다. 회사 휴무·임시 공휴일은 날짜를 눌러 고치세요.`,
        ...(made.some(y => !hasHolidayData(y)) ? {tone: 'warning' as const} : {}),
        result: made.map(y => [`${y}년`, `근무일 ${bizCount(years[y])}일 · 휴일 ${[...years[y].days.values()].filter(x => x.kind === 'HOLIDAY').length}일${hasHolidayData(y) ? '' : ' · 공휴일 자료에 음력 공휴일(설·부처님오신날·추석)이 없습니다. 달력에서 날짜를 눌러 추가하세요'}`])
      };
    }
    case 'calendars:year-download': {
      const year = Number(input.year);
      const cal = yearsFor(rows, r[0])[year] ?? generateCalendar(r[0], year, r[0] === 'CAL-FIN-0001' ? [[`${year}-12-31`, '금융기관 연말 휴무']] : []);
      const made = !!yearsFor(rows, r[0])[year];
      const lines = [...cal.days.values()].sort((a, b) => a.date.localeCompare(b.date)).map(d => [d.date, '일월화수목금토'[new Date(d.date + 'T00:00:00Z').getUTCDay()], dayName[d.kind], d.kind === 'BIZ' ? '' : d.reason]);
      saveFile(buildSheets([{name: '달력', rows: [calendarHead, ...lines], header: 1}]), `JAG_${r[0]}_${year}_달력.xlsx`);
      return {message: `${r[0]} ${year}년 달력(${lines.length}일)을 내려받았습니다${made ? '' : ' — 아직 만들지 않은 연도라 기본값(주말·법정 공휴일·추가 휴무)으로 채웠습니다'}. 날짜 구분·이름을 고쳐 [엑셀 올리기]로 올리면 그 연도가 바뀝니다.`};
    }
    case 'calendars:day-edit': {
      const cal = yearsFor(rows, r[0])[Number(input.date.slice(0, 4))];
      if (!cal?.days.has(input.date)) throw new RecordPortError(409, '그 연도 달력이 없습니다. 먼저 [연도 생성]을 하세요.');
      const days = new Map(cal.days);
      const kind = input.kind === '근무일' ? 'BIZ' : input.kind === '휴일' ? 'HOLIDAY' : 'WEEKEND';
      days.set(input.date, {date: input.date, kind, reason: input.note, source: 'MANUAL'});
      saveCalendar(rows, {...cal, days}, readSchedule);
      markYear(rows, r[0], cal.year);
      return {message: `${input.date}을(를) ${input.kind}(${input.note})로 지정했습니다. 사용 스케줄의 회차를 다시 계산했습니다.`};
    }
    case 'executions:stop':
      r[9] = '중지 요청';
      return {message: `${r[0]} 중지를 요청했습니다. 현재 청크가 끝나면 멈춥니다. 이미 보낸 외부 거래는 되돌리지 않습니다.`, tone: 'warning'};
    case 'executions:cancel':
      r[9] = '취소';
      return {message: `${r[0]}을(를) 취소했습니다.`};
    case 'executions:retry': {
      const src = executionOf(r);
      const target = [...(rows.jobs || []), ...(rows.apis || [])].find(x => x[0] === r[1]);
      if (!target) throw new RecordPortError(409, '대상 거래를 찾지 못했습니다.');
      if (r[9] === '결과 불명' && !input.scope.startsWith('결과 불명'))
        throw new RecordPortError(409, '결과 불명 확인(대사)을 선택하거나 [결과 불명 확인]에서 먼저 처리 여부와 근거를 기록하세요.');
      if (targetSource(rows, target[0]) === 'PROCESS' && (target[6] !== '사용' || target[7] !== '적용 완료'))
        throw new RecordPortError(409, '적용이 끝난 사용 중인 거래만 재처리할 수 있습니다.');
      const state = admit(rows, target, '재처리', r[4], user);
      const {id} = recordRun(rows, target, '재처리', r[4], state, user, {origin: r[0]});
      const what = input.scope.startsWith('SRC 갱신만') ? 'SRC 갱신(후행 SQL)만 다시 실행합니다. TGT는 다시 보내지 않습니다.' : input.scope.startsWith('CHK만') ? '완료 표시 파일(CHK)만 다시 만듭니다. 데이터 파일은 다시 보내지 않습니다.' : input.scope.startsWith('결과 불명') ? 'TGT 처리 근거를 대사합니다. 결과가 확인되지 않은 건은 다시 보내지 않습니다.' : `${input.scope} 범위만 다시 처리합니다.`;
      return {message: `${r[0]} 재처리 실행 ${id}을(를) 만들었습니다(원 실행 연결${src ? ' · 원 거래 ID ' + src.tx : ''}). ${what}`};
    }
    case 'executions:confirm-unknown':
      r[9] = input.result.startsWith('처리됨') ? '성공' : input.result.startsWith('처리 안 됨') ? '재처리 대기' : '결과 불명';
      return {message: `${r[0]} 확인 결과(${input.result})와 근거를 기록했습니다. 원 기록은 그대로 보존됩니다.`};
  }
  return undefined;
}

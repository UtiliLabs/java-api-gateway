/**
 * 거래 실행 관리(04 U69) 검토 대역의 등록 값·목록 행·조치 처리(운영 번들 제외).
 * 공통 등록 저장소(record-store)가 메뉴별 분기를 늘리지 않도록 처리 단계 거래·스케줄·캘린더·실행 건의 처리를 이 파일에 모은다.
 * 실제 제품은 A14 asyncjob(실행 엔진)·A15 관리 API가 같은 규칙을 서버에서 다시 판정한다(화면 판정은 안내).
 */
import type {Row} from '../src/shared/api/ui-port';
import {RecordPortError} from '../src/shared/api/record-port';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {sqlStageLabel} from '../src/shared/config/job-sql';
import {calendarYears, executionAnchor, jobOf, runOf, scheduleSamples, upcoming, bizCount} from './execution-fixture';
import {generateCalendar, nextRuns, type ScheduleSpec} from './execution-model';
import {internalRunBlock, secretLiteral, targetSource} from '../src/app/router/record-specs';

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
    const kindName: Record<string, string> = {DAILY: '매일', INTERVAL: '일정 간격', FIRST_BIZ: '첫 영업일', MONTH_END: '매월 말일', WEEKLY: '매주'};
    return {
      kind: kindName[s.spec.kind] || '매일',
      times: (s.spec.times || []).join(', '),
      interval: String(s.spec.intervalSec || ''),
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
    return {weekend: '토, 일', holidaySource: '제품 포함 공휴일 자료', zone: 'Asia/Seoul', extra: r[0] === 'CAL-FIN-0001' ? '12-31 금융기관 연말 휴무' : ''};
  return undefined;
}

/** 저장 값 → 목록 요약 열. */
export function executionRow(screen: string, v: Values, r: string[]): void {
  if (screen === 'jobs') r[6] = v.enabled;
  if (screen === 'schedules') {
    r[3] = scheduleCondition(v);
    r[4] = v.calendar ? `${v.calendar} · ${v.policy || '영업일 기준'}` : '사용 안 함';
    r[5] = v.enabled === '사용' ? previewOf(v)[0] || '—' : '—';
    r[6] = v.enabled;
  }
  if (screen === 'calendars') {
    r[3] = r[3] || '—';
    r[4] = r[4] || '미생성';
    r[5] = r[5] || '0';
    r[6] = v.enabled;
  }
}
const kindCode: Record<string, ScheduleSpec['kind']> = {
  '특정 일시': 'ONCE', 매시간: 'HOURLY', 매일: 'DAILY', 매주: 'WEEKLY', 매월: 'MONTHLY', '일정 간격': 'INTERVAL', Cron: 'CRON',
  '매월 말일': 'MONTH_END', '첫 영업일': 'FIRST_BIZ', '마지막 영업일': 'LAST_BIZ', 'N번째 영업일': 'NTH_BIZ'
};
const policyCode: Record<string, ScheduleSpec['policy']> = {영업일만: 'BIZ_ONLY', 휴일만: 'HOLIDAY_ONLY', '직전 영업일로': 'PREV_BIZ', '다음 영업일로': 'NEXT_BIZ', '휴일 관계없이': 'ANY', '그 회차 건너뜀': 'SKIP'};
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
    case 'N번째 영업일':
      return `${v.nth}번째 영업일 ${v.times}`;
    case 'Cron':
      return `Cron ${v.cron}`;
    case '특정 일시':
      return (v.at || '').replace('T', ' ');
    default:
      return `${v.kind} ${v.times || ''}`.trim();
  }
}
/** 양식 값으로 다음 실행 10회 계산(캘린더는 확정 연도만). */
export function previewOf(v: Values, n = 10): string[] {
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
  const years = v.calendar ? calendarYears[v.calendar] : undefined;
  if (years) {
    const daysMap = new Map();
    for (const c of Object.values(years)) if (c.state === 'CONFIRMED') for (const [k, d] of c.days) daysMap.set(k, d);
    spec.calendar = {id: v.calendar, year: 0, state: 'CONFIRMED', days: daysMap};
  }
  return nextRuns(spec, executionAnchor, n);
}

const stamp = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
let runSeq = 20;
/** 새 실행 건 ID(검토 대역). 서버는 인스턴스 ID + 그날 순번으로 만든다. */
const newRunId = (node = 'JAG-01') => `RUN-20261213-${node}-${String(++runSeq).padStart(4, '0')}`;
const runRow = (id: string, job: Row | undefined, trigger: string, bizDate: string, state: string) => [
  id, job?.[0] || '', job?.[1] || '', trigger, bizDate, stamp(), '—', '0', '0', state, 'JAG-01'
];

/**
 * 스케줄 요청 값 계획(04 U89): 대상 거래 확인 → 내부 실행 가능 여부 → 변수 채우기 → 필수값·비밀 검증.
 * 서버는 실행 직전 적용된 거래 정의·사용 여부·실행 주체 권한으로 같은 판정을 다시 한다(화면 판정은 안내).
 */
function requestPlan(r: string[], v: Values, rows: Record<string, string[][]>) {
  const source = targetSource(rows, r[2]);
  const def = (rows.apis || []).find(x => x[0] === r[2]);
  const job = (rows.jobs || []).find(x => x[0] === r[2]);
  const next = (r[5] && /^\d{4}-/.test(r[5]) ? r[5] : '2026-12-14 07:00').replace(' ', 'T') + ':00Z';
  const ctx = {bizDate: next.slice(0, 10), runAt: next, runId: 'RUN-(실행 때 발급)', scheduleId: r[0]};
  // 비밀 참조는 값을 보이지 않는다(실행 때 비밀 저장소에서 읽어 메모리에서만 쓴다).
  const fill = (t: string) =>
    t.replace(/\{(bizDate|runAt|runId|scheduleId)\}/g, (_, k: keyof typeof ctx) => ctx[k]).replace(/\{secret:([A-Z0-9-]+)\}/g, '●●●● ($1 참조)');
  const problems: string[] = [];
  let block = '';
  if (!source) block = `대상 거래 ${r[2]}이(가) 등록돼 있지 않습니다. [거래 등록 관리]에서 확인하세요.`;
  else if (job && job[6] === '미사용') block = `${r[2]}이(가) 미사용입니다. 실행 시점에 사용 여부를 다시 확인하므로 실행하지 않습니다.`;
  else if (job && job[7] && job[7] !== '적용 완료') block = `${r[2]}의 변경이 아직 적용되지 않았습니다(${job[7]}). 적용된 버전으로만 실행합니다.`;
  else block = internalRunBlock(rows, r[2]);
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
    ['대상 거래', `${r[2]}${def ? ' · ' + def[1] + ' · ' + def[2] : job ? ' · ' + job[1] + ' · ' + job[2] : ''}`],
    ['내부 실행', block ? `불가 — ${block}` : how],
    ['인증·인가', `외부 호출자 인증(Client 토큰·인증서) 대신 실행 주체 SYSTEM:${r[0]}의 거래 실행 권한을 실행 직전 확인 · 사용자 가장 없음`],
    ...(source && source !== 'PROCESS'
      ? ([
          ['요청 Header', fill(v.reqHeaders || '') || '없음'],
          ['요청 파라미터', fill(v.reqParams || '') || '없음'],
          ['요청 Body', fill(v.reqBody || '') || '없음']
        ] as [string, string][])
      : []),
    ['업무일자 · 실행 시각', `${ctx.bizDate} · ${ctx.runAt}`]
  ];
  return {block, source, ctx, result};
}

/**
 * 같은 거래의 동시 실행 판정(04 U74). 서버의 `job_run` 원자 생성(실행 키·슬롯 부분 고유 색인)을 흉내 낸다.
 * 실행 방식(수동·스케줄 즉시 실행·재처리)과 무관하게 같은 규칙이며 화면에서 건너뛸 방법이 없다.
 * 막히면 '건너뜀' 실행 건을 남기고 409를 던진다. '대기 1건'은 대기 행이 없을 때만 대기로 만든다.
 */
function admit(executions: string[][], job: Row | undefined, trigger: string, bizDate: string): string {
  const jobId = job?.[0] || '';
  const def = jobOf(jobId);
  const live = executions.filter(x => x[1] === jobId && (x[9] === '실행 중' || x[9] === '중지 요청'));
  const slots = def?.overlap === '병렬' ? 2 : 1;
  if (live.length < slots) return '실행 중';
  if (def?.overlap === '대기 1건' && !executions.some(x => x[1] === jobId && x[9] === '대기')) return '대기';
  const id = newRunId();
  executions.unshift(runRow(id, job, trigger, bizDate, '건너뜀'));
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
  stored: () => Values = () => ({})
): Result | undefined {
  if (!executionScreens.has(screen)) return undefined;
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
          ['업무일자', `${input.bizDate} · ${['2026-12-12', '2026-12-13'].includes(input.bizDate) ? '주말(캘린더 CAL-COM-0001)' : '영업일'}`],
          ['연결 확인', `${r[3]} 정상 · ${r[4]} 정상`]
        ]
      };
    }
    case 'jobs:run-manual': {
      const state = admit(executions, r, '수동', input.bizDate);
      const id = newRunId();
      executions.unshift(runRow(id, r, '수동', input.bizDate, state));
      return state === '대기'
        ? {message: `${r[0]}이(가) 실행 중이라 ${id}을(를) 대기 1건으로 등록했습니다. 앞 실행이 끝나면 바로 시작합니다.`, tone: 'warning'}
        : {message: `${r[0]} 수동 실행을 시작했습니다. 실행 ID ${id} · 실행자 ${user}. [실행 현황 조회]에서 진행을 확인하세요.`};
    }
    case 'jobs:diagnose':
      return {message: `${r[0]} 진단 로그(DEBUG)를 ${input.until.replace('T', ' ')}까지 적용했습니다. 종료 시각이 지나면 각 인스턴스가 스스로 원래 수준으로 돌아갑니다.`, tone: 'warning'};
    case 'schedules:preview': {
      const s = scheduleSamples.find(x => x.id === r[0]);
      const list = s ? upcoming(s, 10) : [];
      return {message: list.length ? `${r[0]} 다음 실행 ${list.length}회입니다(${executionAnchor} 기준, 확정 캘린더 적용).` : '실행 예정 회차가 없습니다(미사용·일시 중지·종료일 경과).', result: list.map((t, i) => [`${i + 1}회`, t])};
    }
    case 'schedules:request-preview': {
      const plan = requestPlan(r, stored(), rows);
      return {
        message: plan.block
          ? `${r[2]}은(는) 지금 설정으로 실행할 수 없습니다. 사유를 확인하세요. 거래는 실행하지 않았습니다.`
          : `${r[0]} 다음 회차(${plan.ctx.runAt.replace('T', ' ').slice(0, 16)} UTC)의 요청 값입니다. 거래는 실행하지 않았습니다.`,
        ...(plan.block ? {tone: 'warning' as const} : {}),
        result: plan.result
      };
    }
    case 'schedules:test-run': {
      const plan = requestPlan(r, stored(), rows);
      if (plan.block) throw new RecordPortError(409, plan.block);
      const job = (rows.jobs || []).find(x => x[0] === r[2]) || [r[2], (rows.apis || []).find(x => x[0] === r[2])?.[1] || r[2]];
      const state = admit(executions, job, '수동', plan.ctx.bizDate);
      const id = newRunId();
      executions.unshift(runRow(id, job, '수동', plan.ctx.bizDate, state === '대기' ? '대기' : '성공'));
      const tx = `${r[2].split('-')[1]}${plan.ctx.bizDate.replace(/-/g, '')}${String(runSeq).padStart(4, '0')}`;
      return {
        message: `${r[0]} 요청 값으로 ${r[2]}을(를) 한 번 실행했습니다. 정기 회차는 바뀌지 않았습니다.`,
        result: [
          ['실행 ID', id],
          ['거래 ID', state === '대기' ? '— (대기 중)' : tx],
          ['실행 계기 · 주체', `수동(시험 실행) · ${user}`],
          ['결과', state === '대기' ? '앞 실행이 끝나면 시작(대기 1건)' : plan.source === 'PROCESS' ? '처리 완료 · 상세는 [실행 현황 조회]' : '응답 수신 · 상세는 [거래 로그 조회]에서 거래 ID로 확인']
        ]
      };
    }
    case 'schedules:run-now': {
      const s = scheduleSamples.find(x => x.id === r[0]);
      const job = (rows.jobs || []).find(x => x[0] === (s?.target || r[2]));
      const target = job || [r[2], r[2]];
      const state = admit(executions, target, '수동', '2026-12-13');
      const id = newRunId();
      executions.unshift(runRow(id, target, '수동', '2026-12-13', state));
      return {message: `${r[2]}을(를) 지금 ${state === '대기' ? '대기 1건으로 등록' : '실행'}했습니다. 실행 ID ${id}. 정기 회차는 그대로 유지됩니다.`, ...(state === '대기' ? {tone: 'warning' as const} : {})};
    }
    case 'schedules:pause':
      r[5] = '일시 중지';
      return {message: `${r[0]}을(를) 일시 중지했습니다. 재개할 때 누락 회차 처리 정책을 적용합니다.`, tone: 'warning'};
    case 'schedules:resume': {
      const s = scheduleSamples.find(x => x.id === r[0]);
      r[5] = s ? upcoming({...s, paused: false}, 1)[0] || '—' : '—';
      return {message: `${r[0]}을(를) 재개했습니다. 다음 실행 ${r[5]}.`};
    }
    case 'calendars:generate': {
      const year = Number(input.year);
      const draft = generateCalendar(r[0], year, r[0] === 'CAL-FIN-0001' ? [[`${year}-12-31`, '금융기관 연말 휴무']] : []);
      r[4] = `${year} 초안`;
      return {message: `${r[0]} ${year}년 초안을 만들었습니다. 영업일 ${bizCount(draft)}일. 상세 달력에서 확인한 뒤 [연도 확정]하세요. 확정 전에는 스케줄이 쓰지 않습니다.`};
    }
    case 'calendars:confirm': {
      const y = r[4].slice(0, 4);
      r[3] = r[3] && r[3] !== '—' ? `${r[3]} · ${y}` : y;
      r[4] = `${Number(y) + 1} 미생성`;
      return {message: `${r[0]} ${y}년을 확정했습니다. 사용 스케줄 ${r[5]}개의 다음 회차를 다시 계산했습니다. 확정된 날짜는 자동으로 바뀌지 않습니다.`};
    }
    case 'calendars:day-edit':
      return {message: `${input.date}을(를) ${input.kind}(${input.note})로 지정했습니다. 직접 지정한 날짜는 공휴일 자료 대조로 바뀌지 않습니다. 사용 스케줄의 회차를 다시 계산했습니다.`};
    case 'calendars:compare':
      return {
        message: `${r[0]} 확정 날짜와 최신 공휴일 자료를 비교했습니다. 캘린더는 바꾸지 않았습니다.`,
        result: r[0] === 'CAL-COM-0001' ? [['2026-12-24', '직접 지정(창립기념일) · 자료는 영업일 → 유지(직접 지정 우선)'], ['변경 제안', '0건']] : [['변경 제안', '0건 · 자료와 일치']]
      };
    case 'executions:stop':
      r[9] = '중지 요청';
      return {message: `${r[0]} 중지를 요청했습니다. 현재 청크가 끝나면 멈춥니다. 이미 보낸 외부 거래는 되돌리지 않습니다.`, tone: 'warning'};
    case 'executions:cancel':
      r[9] = '취소';
      return {message: `${r[0]}을(를) 취소했습니다.`};
    case 'executions:retry': {
      const src = runOf(r[0]);
      const state = admit(executions, (rows.jobs || []).find(x => x[0] === r[1]) || [r[1], r[2]], '재처리', r[4]);
      const id = newRunId(r[10] || 'JAG-01');
      const row = [id, r[1], r[2], '재처리', r[4], stamp(), '—', '0', '0', state, r[10] || 'JAG-01'];
      executions.unshift(row);
      const what = input.scope.startsWith('SRC 갱신만') ? 'SRC 갱신(후행 SQL)만 다시 실행합니다. TGT는 다시 보내지 않습니다.' : input.scope.startsWith('CHK만') ? '완료 표시 파일(CHK)만 다시 만듭니다. 데이터 파일은 다시 보내지 않습니다.' : input.scope.startsWith('결과 불명') ? 'TGT에 존재 여부만 조회해 있는 건은 성공, 없는 건만 다시 반영합니다.' : `${input.scope} 범위만 다시 처리합니다.`;
      return {message: `${r[0]} 재처리 실행 ${id}을(를) 만들었습니다(원 실행 연결${src ? ' · 원 거래 ID ' + src.tx : ''}). ${what}`};
    }
    case 'executions:confirm-unknown':
      r[9] = input.result.startsWith('처리됨') ? '성공' : input.result.startsWith('처리 안 됨') ? '재처리 대기' : '결과 불명';
      return {message: `${r[0]} 확인 결과(${input.result})와 근거를 기록했습니다. 원 기록은 그대로 보존됩니다.`};
  }
  return undefined;
}

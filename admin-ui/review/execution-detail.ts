/**
 * 거래 실행 관리(04 U69) 상세 읽기 모델(검토 대역): 처리 단계 거래 · 스케줄 · 캘린더 · 실행 건.
 * 항목 이름·순서는 등록 화면과 같다(specSections). 실행 결과는 [실행 현황 조회]의 실행 건 상세 한 곳에서만 보인다.
 * 제품에서는 서버가 권한·마스킹을 적용한 같은 형태(DetailView)를 준다. SQL 원문은 업무 설정 조회 권한자에게만 보인다.
 */
import type {DetailField, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {sqlStageLabel} from '../src/shared/config/job-sql';
import {fmt, nameOf, specSections, type Row, type Rows} from './detail-parts';
import {bizCount, executionAnchor, jobOf} from './execution-fixture';
import {executionOf, focusYear, scheduledTimes, yearsFor} from './execution-store';

const titleOf = (r: Row) => `${r[1]} · ${r[0]}`;

/**
 * 처리 흐름을 실제 실행 순서로 만든다. 파일·TCP Polling이 SRC면 수집(요청) 단계가 먼저, SQL 단계, 원본 처리, 종료 처리 SQL 순.
 * DB가 SRC면 SQL 단계 뒤에 파일 생성·전송 단계, 마지막에 종료 처리 SQL. 정책 항목(같은 파일 재처리 등)은 단계가 아니라 제외한다.
 */
function jobFlow(j: ReturnType<typeof jobOf>) {
  if (!j) return [];
  const step = (label: string) => ({label, state: '사용'});
  const sql = j.stages.filter(s => s.stage !== 'END').map(s => step(sqlStageLabel[s.stage]));
  const end = j.stages.filter(s => s.stage === 'END').map(s => step(sqlStageLabel[s.stage]));
  // 설정 항목 → 실행 단계 이름(정책·안내 항목은 단계가 아니라 뺀다). 순서는 실제 처리 순서.
  const stepOf: Readonly<Record<string, string>> = {'Polling 요청 전문': 'Polling 요청', '수집 대상': '파일 수집', '수집 완료 확인': '수집 완료 확인', 'EDI 검증': 'EDI 검증', '파일 이름': '파일 생성', '전송 방식': '파일 전송', '완료 표시 파일': 'CHK 생성'};
  const order = ['Polling 요청', '파일 수집', '수집 완료 확인', 'EDI 검증', '파일 생성', '파일 전송', 'CHK 생성'];
  const opts = (j.fileOptions || []).map(([k]) => stepOf[k]).filter(Boolean).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const finish = (j.fileOptions || []).some(([k]) => k === '원본 처리') ? [step('원본 처리')] : [];
  const srcFirst = j.type.startsWith('파일') || j.type === 'TCP Polling';
  return srcFirst ? [...opts.map(step), ...sql, ...finish, ...end] : [...sql, ...opts.map(step), ...end];
}

/** 처리 단계 거래: 기본 정보 → 처리 흐름 → 등록 화면의 묶음(파일 · 처리 단계 · 실행 제어 · 실행 허용) → 실행 연결. */
export function jobDetail(r: Row, d: Rows, v: Values): DetailView {
  const [basic, ...rest] = specSections('jobs', v, {
    // SQL 사용 체크는 아래 SQL 원문이 있는지로 알 수 있어 따로 보이지 않는다.
    omit: ['usePre', 'useUnknown', 'useEnd'],
    extra: {'기본 정보': [['실행 계기', r[5]]]}
  });
  const links = [
    ...(d.schedules || []).filter(s => s[2] === r[0]).map(s => ['스케줄', s[0], s[1], s[3]]),
    ...(jobOf(r[0])?.predecessors || []).map(p => ['선행 거래', p, nameOf(d, 'jobs', p), '같은 업무일자에 모두 성공']),
    ...(d.jobs || []).filter(x => jobOf(x[0])?.predecessors?.includes(r[0])).map(x => ['후행 거래', x[0], x[1], '이 거래가 성공하면 시작'])
  ];
  const flow = jobFlow(jobOf(r[0]));
  return {
    title: titleOf(r),
    sections: [
      basic,
      ...(flow.length ? [{title: '처리 흐름', flow}] : []),
      ...rest,
      {title: '실행 연결', caption: `${links.length}건`, table: {columns: ['구분', 'ID', '이름', '조건'], rows: links}}
    ]
  };
}

/** 스케줄: 등록 화면의 묶음 + 다음 실행. 실행 결과는 [실행 현황 조회]에서 스케줄 ID로 찾는다. */
export function scheduleDetail(r: Row, d: Rows, v: Values): DetailView {
  const paused = r[5] === '일시 중지';
  const next = scheduledTimes([...r], v, d as Record<string, string[][]>);
  // 캘린더를 쓰는데 올해·내년 달력이 없으면 그 해 회차는 실행하지 않는다 — 미리 알린다.
  const anchorYear = Number(executionAnchor.slice(0, 4));
  const missing = v.calendar ? [anchorYear, anchorYear + 1].filter(y => !yearsFor(d as Record<string, string[][]>, v.calendar)[y]) : [];
  return {
    title: titleOf(r),
    sections: [
      ...specSections('schedules', v, paused ? {lead: [['실행 상태', {status: '일시 중지'}]]} : {}),
      {
        title: '다음 실행',
        actions: ['preview'],
        table: {columns: ['순서', '예정 일시'], rows: next.slice(0, 5).map((t, i) => [String(i + 1), t])},
        ...(paused
          ? {note: '일시 중지 상태입니다. [재개]하면 다음 회차부터 실행합니다.', noteTone: 'warning' as const}
          : missing.length
            ? {note: `${v.calendar}에 ${missing.join('·')}년 달력이 없습니다. [캘린더 관리]에서 만들지 않으면 그 해 회차는 실행하지 않습니다.`, noteTone: 'warning' as const}
            : {})
      }
    ]
  };
}

/** 캘린더: 등록 화면의 묶음 + 연도별 요약 + 연간 달력 + 직접 지정한 날짜 + 사용 스케줄. */
export function calendarDetail(r: Row, d: Rows, v: Values): DetailView {
  const years = yearsFor(d as Record<string, string[][]>, r[0]);
  const kindName = {BIZ: '근무일', HOLIDAY: '휴일', WEEKEND: '주말'} as const;
  const month = (m: string) => {
    const cal = years[Number(m.slice(0, 4))];
    const inMonth = [...(cal?.days || [])].filter(([k]) => k.startsWith(m));
    return {
      month: m,
      caption: cal ? '등록' : '미생성',
      days: Object.fromEntries(inMonth.map(([k, x]) => [k, kindName[x.kind]])),
      notes: Object.fromEntries(inMonth.filter(([, x]) => x.kind === 'HOLIDAY').map(([k, x]) => [k, x.reason])),
      manual: inMonth.filter(([, x]) => x.source === 'MANUAL').map(([k]) => k)
    };
  };
  const manual = Object.values(years).flatMap(c => [...c.days.values()].filter(x => x.source === 'MANUAL').map(x => [x.date, kindName[x.kind], x.reason]));
  const users = (d.schedules || []).filter(s => s[4].split(' · ')[0] === r[0]);
  const list = Object.values(years).sort((a, b) => a.year - b.year);
  return {
    title: titleOf(r),
    sections: [
      ...specSections('calendars', v),
      {
        title: '연도별 캘린더',
        caption: `${list.length}개 연도`,
        table: {
          columns: ['연도', '근무일 수', '휴일 수', '직접 지정'],
          rows: list.map(c => {
            const days = [...c.days.values()];
            return [`${c.year}년`, `${bizCount(c)}일`, `${days.filter(x => x.kind === 'HOLIDAY').length}일`, `${days.filter(x => x.source === 'MANUAL').length}일`];
          })
        },
      },
      // 연간 달력: 연도 선택 + 그 해 12개월·휴일 목록. 연도 생성·엑셀 왕복은 이 도구 줄에, 날짜 고치기는 날짜 누르기로(만든 연도가 없어도 보인다).
      {
        title: '연간 달력',
        months: list.flatMap(c => Array.from({length: 12}, (_, i) => month(`${c.year}-${String(i + 1).padStart(2, '0')}`))),
        monthsYear: focusYear(d as Record<string, string[][]>, r[0]) ?? (years[Number(executionAnchor.slice(0, 4))] ? Number(executionAnchor.slice(0, 4)) : list.at(-1)?.year) ?? Number(executionAnchor.slice(0, 4)),
        monthsActions: {generate: 'generate', day: 'day-edit', download: 'year-download', upload: 'year-upload'}
      },
      {title: '직접 지정한 날짜', caption: `${manual.length}일`, table: {columns: ['날짜', '날짜 구분', '이름'], rows: manual}},
      {title: '사용 스케줄', caption: `${users.length}건`, table: {columns: ['스케줄 ID', '스케줄 이름', '캘린더 정책'], rows: users.map(s => [s[0], s[1], s[4].split(' · ')[1] || '—'])}}
    ]
  };
}

/* ── 실행 건 ──────────────────────────────────────────────── */

/** 스케줄 회차로 만든 실행이면 스케줄 ID. 기존 표본은 실행 주체 설명에만, 새 실행은 별도 연결 값에 들어 있다. */
const scheduleOf = (run: ReturnType<typeof executionOf>) => run?.scheduleId || /SCH-[A-Z0-9]+-\d{4}/.exec(run?.actor || '')?.[0];
/** 실행 건: (실패일 때만) 원인 분석과 조치 → 기본 정보 → 처리 흐름 → 레코드·파일별 결과 → 소유권·인계 이력 → 재처리 이력. */
export function executionDetail(r: Row, d: Rows): DetailView {
  const [id, trade, name, trigger, bizDate, start, elapsed, total, failed, state, node] = r;
  const run = executionOf(r);
  const schedule = scheduleOf(run);
  const live = state === '실행 중' || state === '중지 요청';
  const retries = (d.executions || []).filter(x => executionOf(x)?.origin === id);
  const sections: DetailSection[] = [];
  if (run?.cause) sections.push({title: '원인 분석과 조치', alert: true, fields: run.cause});
  sections.push({
    title: '기본 정보',
    fields: [
      ['실행 ID', id],
      ['실행 상태', {status: state}],
      ['거래 코드', trade],
      ['거래 이름', name],
      ['시작일시', start],
      ['처리시간', elapsed || '—'],
      ['처리 건수', `${fmt(Number(total) || 0)}건`],
      ['실패·미확인 건수', `${fmt(Number(failed) || 0)}건`],
      ['업무일자', bizDate],
      ['실행 계기', trigger],
      ['실행 주체', run?.actor || '—'],
      ...(schedule ? [['스케줄 ID', schedule] as DetailField] : []),
      // 건너뜀·취소처럼 실행하지 않은 건은 거래 ID가 없다.
      ...(run?.tx && run.tx !== '—' ? [['거래 ID', {text: run.tx, route: 'transaction-logs', openId: run.tx}] as DetailField] : []),
      ...(run?.params && run.params !== '—' ? [['실행 파라미터', run.params] as DetailField] : []),
      ...(run?.version && run.version !== '—' ? [['적용 설정 버전', run.version.replace(/^v/, '')] as DetailField] : []),
      ['실행 인스턴스', node],
      // 실행 소유권(04 U74): 세대는 장애 인계마다 1씩 오르고, 막혀서 건너뛴 실행은 소유권 대신 막은 실행을 보인다.
      ...(run?.blockedBy
        ? [['막은 실행 ID', run.blockedBy] as DetailField]
        : [
            ['소유 세대', (run?.fence || 1) > 1 ? `${run!.fence} (장애 인계 ${run!.fence - 1}회)` : '1'] as DetailField,
            ...(live && run?.heartbeat ? [['마지막 Heartbeat 일시', run.heartbeat] as DetailField] : [])
          ]),
      ...(run?.origin ? [['원 실행 ID', run.origin] as DetailField] : [])
    ]
  });
  if (run?.steps.length) sections.push({title: '처리 흐름', flow: run.steps});
  if (run?.records?.length)
    sections.push({
      title: '레코드별 결과',
      caption: `${run.records.length}건`,
      table: {columns: ['레코드 키', '처리 상태', 'TGT 결과', 'SRC 결과', '상세'], rows: run.records.map(x => [x.key, x.state, x.tgt, x.src, x.detail])}
    });
  if (run?.files?.length)
    sections.push({title: '파일별 결과', caption: `${run.files.length}건`, table: {columns: ['파일 이름', '크기', '수집 확인', '처리 상태', 'Checksum'], rows: run.files}});
  if (run?.events?.length)
    sections.push({title: '소유권·인계 이력', caption: `${run.events.length}건`, table: {columns: ['발생일시', '사건', '인스턴스 ID', '세대', '내용'], rows: run.events}});
  if (retries.length) sections.push({title: '재처리 이력', caption: `${retries.length}건`, table: {columns: ['실행 ID', '시작일시', '실행 상태'], rows: retries.map(x => [x[0], x[5], x[9]])}});
  return {title: `${name} · ${id}`, sections};
}

/**
 * 거래 실행 관리(04 U69) 상세 읽기 모델(검토 대역, 운영 번들 제외).
 * 처리 단계 거래 ↔ 스케줄 ↔ 캘린더 ↔ 실행 건 ↔ Adapter ↔ 거래 로그를 서로 오갈 수 있게 연관 조회를 둔다.
 * 제품에서는 서버가 권한·마스킹을 적용한 같은 형태(DetailView)를 준다. SQL 원문은 업무 설정 조회 권한자에게만 보인다.
 */
import type {DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import {sqlStageLabel} from '../src/shared/config/job-sql';
import {parseChannelRef} from '../src/shared/config/adapter-channels';
import {calendarYears, executionAnchor, jobOf, manualDays, runOf, scheduleSamples, upcoming, bizCount} from './execution-fixture';

type Rows = Record<string, string[][]>;
/** SRC/TGT 참조('Adapter ID · 설정명')의 Adapter ID. Adapter 상세는 [Adapter 관리] 한 화면이다(04 U79). */
const adapterOf = (ref: string) => parseChannelRef(ref).adapter;
/** 참조의 Adapter 이름(서버가 준 Adapter 목록 행). */
const adapterName = (ref: string, d: Rows) => (d.adapters || []).find(r => r[0] === adapterOf(ref))?.[1] || '';
/** 거래의 실행 건(최신 시작일시 순). scheduleId를 주면 그 스케줄 회차로 만든 실행만 고른다. */
const runsOf = (jobId: string, d: Rows, scheduleId?: string) =>
  (d.executions || [])
    .filter(r => r[1] === jobId && (!scheduleId || (runOf(r[0])?.actor || '').includes(scheduleId)))
    .sort((a, b) => b[5].localeCompare(a[5]));
const recent = (jobId: string, d: Rows, scheduleId?: string) => runsOf(jobId, d, scheduleId).slice(0, 10);
/** 실행 주체에 스케줄 ID가 있으면 '스케줄 ID' 칸(스케줄·실행 건·거래 ID 상호 연결, 04 U89). */
const scheduleField = (actor?: string): [string, string][] => {
  const sch = /SCH-[A-Z]{2,4}-\d{4}/.exec(actor || '')?.[0];
  return sch ? [['스케줄 ID', sch]] : [];
};
/** 최근 실행 표. 실행 ID를 누르면 실행 건 상세(단계·레코드별·파일별 결과)를 연다. */
const runTable = (rows: string[][]) => ({
  columns: ['실행 ID', '실행 계기', '업무일자', '시작일시', '소요 시간', '처리 건수', '실패·미확인 건수', '실행 상태', '실행 인스턴스'],
  rows: rows.map(r => [r[0], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10]]),
  open: {route: 'executions', column: 0}
});
const runCaption = '최근 10회 · 실행 ID를 누르면 레코드·파일별 결과를 봅니다 · 전체는 [실행 현황 조회]';
/** 상단 '최근 실행' 값: 실행 중인 건이 있으면 그것(인스턴스 포함)을, 없으면 건너뜀을 뺀 가장 최근 실행 상태. */
function latestState(rows: string[][]): string {
  const live = rows.find(x => x[9] === '실행 중' || x[9] === '중지 요청');
  if (live) return `${live[9]} · ${live[10]}`;
  return rows.find(x => x[9] !== '건너뜀')?.[9] || '없음';
}
/** 기준일(업무 화면 기준 시각의 날짜) 실행 요약: 'N회 · 성공 a · 확인 필요 b'. 확인 필요 = 실패·부분 성공·결과 불명·재처리 대기. */
function todaySummary(rows: string[][]): string {
  const day = rows.filter(r => r[5].startsWith(executionAnchor.slice(0, 10)) && r[9] !== '건너뜀');
  if (!day.length) return '없음';
  const ok = day.filter(r => r[9] === '성공').length;
  const bad = day.filter(r => ['실패', '부분 성공', '결과 불명', '재처리 대기'].includes(r[9])).length;
  const live = day.filter(r => r[9] === '실행 중' || r[9] === '중지 요청').length;
  return `${day.length}회 · 성공 ${ok}${live ? ` · 실행 중 ${live}` : ''}${bad ? ` · 확인 필요 ${bad}` : ''}`;
}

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

/** 처리 단계 거래 상세: 무엇을(유형·SRC·TGT) → 어떻게(쓰는 단계만) → 언제(스케줄·선행·On-Demand) → 최근 실행. */
export function jobDetail(r: string[], d: Rows): DetailView {
  const j = jobOf(r[0]);
  const schedules = scheduleSamples.filter(s => s.target === r[0]);
  const successors = (d.jobs || []).filter(x => jobOf(x[0])?.predecessors?.includes(r[0]));
  const sections: DetailSection[] = [
    {
      title: '연계 구성',
      accent: 'in',
      fields: [
        ['거래 유형', r[2]],
        ['SRC 통신 설정', `${r[3]} (${adapterName(r[3], d)})`],
        ['TGT 통신 설정', `${r[4]} (${adapterName(r[4], d)})`],
        ['실행 계기', r[5]],
        ...(j?.format ? [['전문·파일 형식', j.format] as [string, string]] : [])
      ]
    },
    {
      title: '처리 흐름',
      caption: '쓰는 단계만 표시',
      flow: jobFlow(j),
      note: j?.writeBack ? `레코드 식별 열 ${j.recordKey}로 TGT 결과를 SRC 레코드에 반영합니다. TGT 성공 후 SRC 갱신만 실패하면 [실행 현황 조회]에서 "SRC 갱신만" 재처리합니다.` : undefined
    }
  ];
  if (j?.stages.length)
    sections.push({
      title: 'SQL',
      caption: '이름 바인딩만 · 단계별 허용 문만',
      blocks: j.stages.map(s => ({label: sqlStageLabel[s.stage], content: s.sql}))
    });
  if (j?.fileOptions?.length) sections.push({title: j.type === 'TCP Polling' ? 'TCP Polling' : '파일 처리', fields: j.fileOptions.map(([k, v]) => [k, v] as [string, string])});
  sections.push({
    title: '실행 제어',
    fields: [
      ['작업 선점 방식', j?.claim || '—'],
      ['이전 실행 미완료 시', j?.overlap || '—'],
      ['청크 크기 · 실행당 최대', j ? `${j.chunk.toLocaleString('en-US')}건 · ${j.maxRecords.toLocaleString('en-US')}건` : '—'],
      ['실행 파라미터', j?.params?.map(([n, t]) => `${n} (${t})`).join(', ') || '없음'],
      ['On-Demand', j?.onDemandClients ? `허용 · ${j.onDemandClients.join(', ')} · POST /jag/run/v1/jobs/${r[0]}/runs` : '허용 안 함']
    ]
  });
  sections.push({
    title: '실행 연결',
    table: {
      columns: ['구분', '대상', '조건'],
      rows: [
        ...schedules.map(s => ['스케줄', s.id, `${s.condition}${s.calendarId ? ' · ' + s.calendarId : ''}`]),
        ...(j?.predecessors || []).map(p => ['선행 거래', p, '같은 업무일자 모두 성공']),
        ...successors.map(x => ['후행 거래', x[0], '이 거래 성공 시 시작'])
      ]
    }
  });
  sections.push({title: '최근 실행', caption: runCaption, table: runTable(recent(r[0], d))});
  return {
    title: `${r[1]} · ${r[0]}`,
    subtitle: '거래 등록 관리 · 처리 단계 거래',
    badges: [{label: r[6]}, {label: r[7]}],
    metrics: [
      ['최근 실행', latestState(runsOf(r[0], d))],
      ['오늘 실행', todaySummary(runsOf(r[0], d))],
      ['다음 실행', schedules.map(s => upcoming(s, 1)[0]).filter(Boolean).sort()[0] || '—'],
      ['연결 스케줄', String(schedules.length)]
    ],
    sections,
    links: [
      {label: '이 거래의 실행 현황', route: 'executions', conditions: [{label: '거래 코드', value: r[0]}]},
      ...(schedules[0] ? [{label: '스케줄', route: 'schedules', openId: schedules[0].id}] : []),
      {label: `${adapterOf(r[3])} 상세`, route: 'adapters', openId: adapterOf(r[3])},
      ...(adapterOf(r[4]) !== adapterOf(r[3]) ? [{label: `${adapterOf(r[4])} 상세`, route: 'adapters', openId: adapterOf(r[4])}] : [])
    ]
  };
}

/** 스케줄 상세: 실행 조건 · 캘린더 정책 · 다음 10회 · 최근 실행. */
export function scheduleDetail(r: string[], d: Rows): DetailView {
  const s = scheduleSamples.find(x => x.id === r[0]);
  const next = s ? upcoming(s, 10) : [];
  // 대상이 처리 단계 거래인가(04 U89: 대상 구분 코드 없이 등록된 거래 정의로 판정).
  const process = (d.jobs || []).some(x => x[0] === r[2]);
  return {
    title: `${r[1]} · ${r[0]}`,
    subtitle: '스케줄 관리',
    badges: [{label: r[5] === '일시 중지' ? '일시 중지' : r[6]}, {label: r[7]}],
    metrics: [
      ['다음 실행', next[0] || (r[5] === '일시 중지' ? '일시 중지' : '—')],
      ['오늘 실행', s ? todaySummary(runsOf(s.target, d, s.id)) : '—'],
      ['최근 실행', s ? latestState(runsOf(s.target, d, s.id)) : '없음'],
      ['대상', r[2]]
    ],
    sections: [
      {
        title: '실행 조건',
        accent: 'in',
        fields: [
          ['대상 거래', `${r[2]} · ${process ? '처리 단계 거래(파일·DB·Polling)' : '요청을 받는 거래 — 아래 요청 값으로 같은 처리 로직을 내부 실행'}`],
          ['실행 조건', r[3]],
          ['캘린더', r[4]],
          ['시간대', 'Asia/Seoul(업무일자도 이 시간대 날짜)'],
          ['누락 회차 처리', s?.misfire || '—'],
          ['중복 실행 방지', `모든 인스턴스의 스케줄러가 돌지만 회차 키(스케줄 ID + 예정 시각)로 한 인스턴스만 실행 · 이전 실행 미완료 시 '${jobOf(s?.target || '')?.overlap || '건너뜀'}'(대상 업무 설정, 수동 실행과 같은 규칙)`]
        ]
      },
      ...(s?.request
        ? [
            {
              title: '요청 값',
              accent: 'in' as const,
              fields: [
                ['요청 Header', s.request.headers || '없음'],
                ['요청 파라미터', s.request.params || '없음'],
                ['요청 Body', s.request.body || '없음'],
                ['실행 방법', '게이트웨이 자신에게 HTTP로 다시 보내지 않고 같은 거래 처리 로직을 내부 실행 · 실행 주체 SYSTEM:' + r[0] + '의 거래 실행 권한을 실행 직전 다시 확인']
              ] as [string, string][],
              note: '변수 {bizDate}·{runAt}·{runId}·{scheduleId}는 실행 때 채웁니다. 비밀은 {secret:SEC-…} 참조로만 씁니다. [요청 미리보기]로 채워진 값을 확인하세요.'
            }
          ]
        : []),
      {title: '최근 실행', caption: runCaption, table: runTable(s ? recent(s.target, d, s.id) : [])},
      {
        title: '다음 실행 10회',
        caption: `${executionAnchor} 기준 · 확정된 캘린더 연도만 적용`,
        table: {columns: ['회차', '예정 시각'], rows: next.map((t, i) => [`${i + 1}`, t])},
        note: r[5] === '일시 중지' ? '일시 중지 중입니다. [재개]하면 다음 회차부터 실행합니다.' : s?.calendarId && calendarYears[s.calendarId]?.[2027]?.state === 'DRAFT' ? '2027년 캘린더가 아직 초안입니다. 확정하지 않으면 2027년 회차는 실행하지 않고 [스케줄 실행 누락] 알림을 보냅니다.' : undefined,
        noteTone: 'warning'
      },
    ],
    links: [
      {label: '대상 거래', route: process ? 'jobs' : 'apis', openId: r[2]},
      ...(s?.calendarId ? [{label: '영업일 캘린더', route: 'calendars', openId: s.calendarId}] : []),
      {label: '실행 현황', route: 'executions', conditions: [{label: '거래 코드', value: r[2]}]}
    ]
  };
}

/** 영업일 캘린더 상세: 연도별 상태 · 월 달력 · 휴일 목록 · 사용 스케줄. */
export function calendarDetail(r: string[]): DetailView {
  const years = calendarYears[r[0]] || {};
  const months = ['2026-12', '2027-01', '2027-02'];
  const month = (m: string) => {
    const cal = years[Number(m.slice(0, 4))];
    const days: Record<string, string> = {};
    const notes: Record<string, string> = {};
    const manual: string[] = [];
    for (const [k, v] of cal?.days || []) {
      if (!k.startsWith(m)) continue;
      days[k] = v.kind === 'BIZ' ? '영업일' : v.kind === 'HOLIDAY' ? '휴일' : '주말';
      if (v.kind === 'HOLIDAY') notes[k] = v.reason;
      if (v.source === 'MANUAL') manual.push(k);
    }
    return {month: m, caption: cal ? (cal.state === 'CONFIRMED' ? '확정' : '초안 · 스케줄 미사용') : '미생성', days, notes, manual};
  };
  const yearRows = Object.values(years).map(c => [String(c.year), c.state === 'CONFIRMED' ? '확정' : '초안', String(bizCount(c)), String([...c.days.values()].filter(x => x.kind === 'HOLIDAY').length)]);
  const users = scheduleSamples.filter(s => s.calendarId === r[0]);
  return {
    title: `${r[1]} · ${r[0]}`,
    subtitle: '영업일 캘린더 관리',
    badges: [{label: r[6]}, {label: r[4].includes('초안') ? '다음 연도 초안' : '다음 연도 ' + r[4].slice(5)}],
    metrics: yearRows.slice(-2).map(y => [`${y[0]} 영업일`, `${y[2]}일 · ${y[1]}`] as [string, string]),
    sections: [
      {title: '연도별 상태', table: {columns: ['연도', '상태', '영업일', '휴일'], rows: yearRows}, note: '확정된 연도의 날짜는 자동으로 바뀌지 않습니다. 최신 공휴일 자료와 다르면 [공휴일 자료 대조]에 변경 제안으로만 보입니다.', noteTone: 'muted'},
      {title: '월 달력', caption: '휴일은 빨간 글자와 이름으로 표시 · 직접 지정한 날은 점선 테두리', months: months.map(month)},
      {
        title: '직접 지정한 날짜',
        table: {columns: ['날짜', '날짜 구분', '이름'], rows: (manualDays[r[0]] || []).map(x => [...x])}
      },
      {title: '사용 스케줄', table: {columns: ['스케줄 ID', '스케줄 이름', '캘린더 정책'], rows: users.map(s => [s.id, s.name, s.policyName || '—'])}}
    ],
    links: users[0] ? [{label: '사용 스케줄', route: 'schedules', conditions: [{label: '캘린더', value: r[0]}]}] : []
  };
}

/**
 * 실행 소유권 필드(04 U74). 건너뜀 실행은 소유권이 없으므로 막은 실행 ID만, 실행 건은 세대·Heartbeat를 보인다.
 * @param fence 세대 번호(0 = 소유권 없음)
 */
function ownership(r: string[], fence = 1, heartbeat?: string, blockedBy?: string): [string, string][] {
  if (blockedBy) return [['막은 실행', `${blockedBy} — 같은 거래가 실행 중이라 새 실행을 만들지 않음`]];
  const live = r[9] === '실행 중' || r[9] === '중지 요청';
  return [
    ['소유 세대', fence > 1 ? `${fence} (장애 인계 ${fence - 1}회)` : String(fence)],
    ['마지막 Heartbeat', live ? heartbeat || '—' : '종료되어 갱신하지 않음']
  ];
}

/** 실행자 문구에서 스케줄 ID를 꺼낸다(스케줄 회차로 만든 실행만). */
const schedId = (actor?: string) => /SCH-[A-Z0-9]+-\d{4}/.exec(actor || '')?.[0];

/** 실행 건 상세: 단계 흐름 · 실행 정보(거래 ID·실행자·설정 버전) · 레코드/파일 결과 · 원인 분석 · 재처리 이력. */
export function executionDetail(r: string[], d: Rows): DetailView {
  const run = runOf(r[0]);
  const j = jobOf(r[1]);
  const sections: DetailSection[] = [];
  if (run?.steps) sections.push({title: '처리 흐름', flow: run.steps});
  sections.push({
    title: '실행 정보',
    accent: 'in',
    fields: [
      ['실행 ID', r[0]],
      ['거래 ID', run?.tx || '—'],
      ['실행 계기', r[3]],
      // 실행 주체(04 U89): 스케줄은 SYSTEM 실행 주체(스케줄 ID), 수동·재처리는 관리자, On-Demand는 호출 Client. 거래 로그에도 같은 값이 남는다.
      ['실행 주체', run?.actor || '—'],
      ...scheduleField(run?.actor),
      ['업무일자', r[4]],
      ['파라미터', run?.params || '—'],
      ['설정 버전', run?.version || '—'],
      ['실행 인스턴스', r[10]],
      ...ownership(r, run?.fence, run?.heartbeat, run?.blockedBy),
      ...(run?.origin ? [['원 실행 ID', run.origin] as [string, string]] : [])
    ]
  });
  if (run?.cause) sections.push({title: '원인 분석·조치', accent: 'alert', fields: run.cause.map(([k, v]) => [k, v] as [string, string])});
  if (run?.records?.length)
    sections.push({
      title: '레코드별 결과',
      caption: '실패·미확인 우선 표시 · 실행 단위 거래 로그는 아래 [해당 거래 로그]',
      accent: 'result',
      table: {columns: ['레코드 키', '처리 상태', 'TGT 결과', 'SRC 결과', '거래 ID', '상세'], rows: run.records.map(x => [x.key, x.state, x.tgt, x.src, x.tx, x.detail])}
    });
  if (run?.files?.length)
    sections.push({title: '파일별 결과', accent: 'result', table: {columns: ['파일 이름', '크기', '수집 확인', '처리 상태', 'Checksum'], rows: run.files.map(x => [...x])}});
  // 실행 소유권 사건(04 U74): 원인·결과를 먼저 보이고, 그 아래에서 생성·Heartbeat 실패·자기 정지·인계·세대 불일치 거절을 본다.
  if (run?.events?.length)
    sections.push({
      title: '실행 소유권·인계 이력',
      caption: '같은 거래는 한 인스턴스만 실행 · 인계 시 세대 번호가 올라 이전 인스턴스의 늦은 결과는 반영되지 않음',
      table: {columns: ['시각', '사건', '인스턴스', '세대', '내용'], rows: run.events.map(x => [...x])}
    });
  const retries = (d.executions || []).filter(x => runOf(x[0])?.origin === r[0] || (x[3] === '재처리' && x[1] === r[1] && x[0] !== r[0] && !runOf(x[0])));
  if (run?.retry?.length || retries.length)
    sections.push({title: '재처리 이력', table: {columns: ['실행 ID', '실행 상태'], rows: retries.map(x => [x[0], x[9]])}});
  return {
    title: `${r[2]} · ${r[0]}`,
    subtitle: '실행 현황 조회',
    badges: [{label: r[9]}, {label: r[3]}],
    metrics: [
      ['처리 건수', r[7]],
      ['실패·미확인', r[8]],
      ['소요 시간', r[6]],
      ['시작일시', r[5]]
    ],
    sections,
    links: [
      {label: '거래 상세', route: 'jobs', openId: r[1]},
      // 실행이 만든 거래 건(건너뜀·취소처럼 실행하지 않은 건은 거래 ID가 없어 링크도 없다).
      ...(run?.tx && run.tx !== '—' ? [{label: '해당 거래 로그', route: 'transaction-logs', openId: run.tx}] : []),
      ...(j ? [{label: `${adapterOf(j.src)} 상세`, route: 'adapters', openId: adapterOf(j.src)}, ...(adapterOf(j.tgt) !== adapterOf(j.src) ? [{label: `${adapterOf(j.tgt)} 상세`, route: 'adapters', openId: adapterOf(j.tgt)}] : [])] : []),
      ...(run?.origin ? [{label: '원 실행', route: 'executions', openId: run.origin}] : []),
      ...(schedId(run?.actor) ? [{label: '스케줄', route: 'schedules', openId: schedId(run?.actor)}] : [])
    ]
  };
}

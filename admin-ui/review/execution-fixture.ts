/**
 * 처리 단계 거래 실행 검토 데이터(04 U69·U70, 운영 번들 제외).
 *
 * 한 곳에서 다음을 정의하고 목록·상세·Adapter 편집기·검증 시험이 같은 값을 쓴다(중복 정의 금지).
 * - 파일·DB Adapter 표본(타입 있는 설정): Adapter 편집기 항목과 처리 단계 거래 선택지의 원천
 * - [거래 등록 관리](처리 단계 거래 행)·[스케줄 관리]·[실행 현황 조회]·[영업일 캘린더 관리] 목록 행
 * - 업무 정의(SQL 단계·선점·결과 반영)와 실행 건 상세(단계·레코드·파일 결과)
 * 제품에서는 서버가 config_version(업무·스케줄·캘린더)과 job_run·job_run_record·job_run_file 권위 기록을 준다.
 * 거래 ID는 공통 생성기 형식(yyyyMMddHHmmssSSS-인스턴스 ID-순번 5자리, 04 U70)이다.
 */
import {familyOfAdapterId, parseChannelRef} from '../src/shared/config/adapter-channels';
import {generateCalendar, nextRuns, type BusinessCalendar, type ScheduleSpec, type SqlStage} from './execution-model';


/** 표본 기준 시각(목록·이력 표본과 같은 2026-12-13 KST). */
export const executionAnchor = '2026-12-13 00:31';

/* ── 캘린더(초안·확정) ─────────────────────────────────────────────── */

/** 금융기관 캘린더 추가 휴무(연말 결산일). 공휴일 자료와 별도로 용도별로 더한다. */
const financeExtra = (y: number): [string, string][] => [[`${y}-12-31`, '금융기관 연말 휴무']];
const confirmed = (c: BusinessCalendar): BusinessCalendar => ({...c, state: 'CONFIRMED'});
/** 캘린더 표본: 연도별 확정·초안. 2027 회사 캘린더는 초안(확정 전에는 스케줄이 쓰지 않음). */
export const calendarYears: Readonly<Record<string, Readonly<Record<number, BusinessCalendar>>>> = {
  'CAL-COM-0001': {2026: confirmed(generateCalendar('CAL-COM-0001', 2026)), 2027: generateCalendar('CAL-COM-0001', 2027)},
  'CAL-FIN-0001': {
    2026: confirmed(generateCalendar('CAL-FIN-0001', 2026, financeExtra(2026))),
    2027: confirmed(generateCalendar('CAL-FIN-0001', 2027, financeExtra(2027)))
  }
};
/** 운영자가 직접 바꾼 날짜(자동 갱신 대상이 아님). */
export const manualDays: Readonly<Record<string, readonly (readonly [string, '영업일' | '휴일', string])[]>> = {
  'CAL-COM-0001': [['2026-12-24', '휴일', '창립기념일(회사 지정)']],
  'CAL-FIN-0001': []
};
for (const [id, list] of Object.entries(manualDays))
  for (const [date, kind, reason] of list) {
    const cal = calendarYears[id][Number(date.slice(0, 4))];
    cal?.days.set(date, {date, kind: kind === '휴일' ? 'HOLIDAY' : 'BIZ', reason, source: 'MANUAL'});
  }
/** 스케줄이 쓰는 캘린더: 연도별 확정본을 합친 보기(초안 연도는 넣지 않는다 — 확정 전 사용 금지). */
export function confirmedCalendar(id: string): BusinessCalendar | undefined {
  const years = calendarYears[id];
  if (!years) return undefined;
  const days = new Map();
  for (const c of Object.values(years)) if (c.state === 'CONFIRMED') for (const [k, v] of c.days) days.set(k, v);
  return {id, year: 0, state: 'CONFIRMED', days};
}
export const bizCount = (c: BusinessCalendar) => [...c.days.values()].filter(d => d.kind === 'BIZ').length;

/* ── 스케줄 ────────────────────────────────────────────────────────── */

export interface ScheduleSample {
  readonly id: string;
  readonly name: string;
  readonly target: string;
  /** 요청을 받는 거래를 부를 때 쓰는 요청 값(04 U89). 처리 단계 거래는 비어 있다. */
  readonly request?: {readonly headers?: string; readonly params?: string; readonly body?: string};
  readonly condition: string;
  readonly spec: Omit<ScheduleSpec, 'calendar'>;
  readonly calendarId?: string;
  readonly policyName?: string;
  readonly overlap: string;
  readonly misfire: string;
  readonly enabled: boolean;
  readonly paused?: boolean;
}
export const scheduleSamples: readonly ScheduleSample[] = [
  {id: 'SCH-DW-0001', name: '주문 DW 적재 · 매일', target: 'TRX-DW-0101', condition: '매일 00:10', spec: {kind: 'DAILY', times: ['00:10']}, calendarId: 'CAL-COM-0001', policyName: '휴일 관계없이', overlap: '건너뜀', misfire: '1회만 실행', enabled: true},
  {id: 'SCH-ORD-0001', name: '미전송 주문 송신 · 15분', target: 'TRX-ORD-0101', condition: '일정 간격 15분', spec: {kind: 'INTERVAL', intervalSec: 900}, overlap: '건너뜀', misfire: '건너뜀', enabled: true},
  {id: 'SCH-FIN-0001', name: '정산 파일 송신 · 영업일', target: 'TRX-FIN-0101', condition: '매일 00:20', spec: {kind: 'DAILY', times: ['00:20'], policy: 'ANY'}, calendarId: 'CAL-FIN-0001', policyName: '휴일 관계없이', overlap: '대기 1건', misfire: '1회만 실행', enabled: true},
  {id: 'SCH-FIN-0002', name: '월초 정산 집계 · 첫 영업일', target: 'TRX-FIN-0101', condition: '첫 영업일 07:00', spec: {kind: 'FIRST_BIZ', times: ['07:00']}, calendarId: 'CAL-FIN-0001', policyName: '영업일만', overlap: '건너뜀', misfire: '1회만 실행', enabled: true},
  {id: 'SCH-FIN-0003', name: '월말 정산 마감 · 말일(휴일이면 직전 영업일)', target: 'TRX-FIN-0101', condition: '매월 말일 18:00', spec: {kind: 'MONTH_END', times: ['18:00'], policy: 'PREV_BIZ'}, calendarId: 'CAL-FIN-0001', policyName: '직전 영업일로', overlap: '대기 1건', misfire: '1회만 실행', enabled: true},
  {id: 'SCH-ERP-0001', name: '은행 입금 파일 수집 · 매일', target: 'TRX-ERP-0101', condition: '매일 00:25', spec: {kind: 'DAILY', times: ['00:25'], policy: 'ANY'}, calendarId: 'CAL-FIN-0001', policyName: '휴일 관계없이', overlap: '건너뜀', misfire: '1회만 실행', enabled: true},
  {id: 'SCH-COR-0001', name: '계정계 잔액 Polling · 5분', target: 'TRX-COR-0101', condition: '일정 간격 5분 · 06:00~23:55', spec: {kind: 'INTERVAL', intervalSec: 300, window: ['06:00', '23:55']}, overlap: '건너뜀', misfire: '건너뜀', enabled: true, paused: true},
  {id: 'SCH-ORD-0002', name: '주문 시스템 일일 점검 호출', target: 'TRX-ORD-0002', request: {headers: 'X-Biz-Date: {bizDate}\nX-Run-Id: {runId}', params: 'id=DAILY-CHECK-{bizDate}'}, condition: '매주 월~금 07:00', spec: {kind: 'WEEKLY', times: ['07:00'], weekdays: [1, 2, 3, 4, 5]}, overlap: '건너뜀', misfire: '건너뜀', enabled: false}
];
/** 다음 실행 회차(스케줄 시간대 Asia/Seoul). 일시 중지·미사용은 계산하지 않는다. */
export function upcoming(s: ScheduleSample, n: number, from = executionAnchor): string[] {
  if (!s.enabled || s.paused) return [];
  const calendar = s.calendarId ? confirmedCalendar(s.calendarId) : undefined;
  return nextRuns({...s.spec, calendar, policy: s.spec.policy || (calendar ? 'ANY' : undefined)}, from, n);
}

/* ── 처리 단계 거래 정의 ────────────────────────────────────────────────── */

export interface JobSample {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly src: string;
  readonly tgt: string;
  readonly trigger: string;
  readonly enabled: boolean;
  readonly stages: readonly SqlStage[];
  readonly claim: string;
  readonly overlap: string;
  readonly chunk: number;
  readonly maxRecords: number;
  readonly writeBack: boolean;
  readonly recordKey?: string;
  readonly fileOptions?: readonly (readonly [string, string])[];
  readonly format?: string;
  readonly predecessors?: readonly string[];
  readonly onDemandClients?: readonly string[];
  readonly params?: readonly (readonly [string, string])[];
  readonly approvalRun?: boolean;
}
export const jobSamples: readonly JobSample[] = [
  {
    id: 'TRX-DW-0101',
    name: '주문 DW 적재',
    type: 'DB → DB',
    src: 'ADJ-0001 · ERP 주문 조회',
    tgt: 'ADJ-0002 · DW 적재',
    trigger: '스케줄',
    enabled: true,
    stages: [
      {stage: 'QUERY', sql: 'SELECT order_no, order_dt, amount, status FROM erp_order WHERE order_dt = :bizDate AND dw_sent = \'N\' ORDER BY order_no'},
      {stage: 'APPLY', sql: 'INSERT INTO dw_order (order_no, order_dt, amount, status, run_id) VALUES (:order_no, :order_dt, :amount, :status, :runId) ON CONFLICT (order_no) DO UPDATE SET amount = EXCLUDED.amount, status = EXCLUDED.status, run_id = EXCLUDED.run_id'},
      {stage: 'POST_OK', sql: 'UPDATE erp_order SET dw_sent = \'Y\', dw_tx_id = :txId, dw_sent_at = :now WHERE order_no = :order_no AND dw_owner_run = :runId AND dw_owner_fence = :fenceToken'},
      {stage: 'POST_FAIL', sql: 'UPDATE erp_order SET dw_sent = \'E\', dw_error = :errorCode WHERE order_no = :order_no AND dw_owner_run = :runId AND dw_owner_fence = :fenceToken'}
    ],
    claim: 'Row Lock',
    overlap: '건너뜀',
    chunk: 500,
    maxRecords: 100000,
    writeBack: true,
    recordKey: 'order_no',
    params: [['bizDate', '날짜 · 업무일자(기본: 직전 영업일)']]
  },
  {
    id: 'TRX-DW-0102',
    name: '일 마감 집계',
    type: 'DB → DB',
    src: 'ADJ-0001 · ERP 주문 조회',
    tgt: 'ADJ-0002 · DW 적재',
    trigger: '선행 거래 연계',
    enabled: true,
    stages: [
      {stage: 'QUERY', sql: 'SELECT order_dt, COUNT(*) AS cnt, SUM(amount) AS total FROM erp_order WHERE order_dt = :bizDate GROUP BY order_dt'},
      {stage: 'APPLY', sql: 'INSERT INTO dw_daily_close (biz_date, cnt, total, run_id) VALUES (:order_dt, :cnt, :total, :runId) ON CONFLICT (biz_date) DO UPDATE SET cnt = EXCLUDED.cnt, total = EXCLUDED.total, run_id = EXCLUDED.run_id'}
    ],
    claim: '선점 없음(단일 실행)',
    overlap: '건너뜀',
    chunk: 100,
    maxRecords: 1000,
    writeBack: false,
    predecessors: ['TRX-DW-0101']
  },
  {
    id: 'TRX-ORD-0101',
    name: '미전송 주문 송신',
    type: 'DB → 송신',
    src: 'ADJ-0001 · ERP 주문 조회',
    tgt: 'ADH-0010 · 운영 서버군',
    trigger: '스케줄',
    enabled: true,
    stages: [
      {stage: 'CLAIM', sql: 'UPDATE erp_order_out SET send_status = \'CLAIMED\', owner_run = :runId, owner_fence = :fenceToken, claimed_at = :now WHERE send_status = \'READY\' AND out_seq IN (SELECT out_seq FROM erp_order_out WHERE send_status = \'READY\' ORDER BY out_seq FETCH FIRST :limit ROWS ONLY)'},
      {stage: 'QUERY', sql: 'SELECT out_seq, order_no, payload FROM erp_order_out WHERE owner_run = :runId AND owner_fence = :fenceToken ORDER BY out_seq'},
      {stage: 'POST_OK', sql: 'UPDATE erp_order_out SET send_status = \'SENT\', tx_id = :txId, result_code = :resultCode WHERE out_seq = :out_seq AND owner_run = :runId AND owner_fence = :fenceToken'},
      {stage: 'POST_FAIL', sql: 'UPDATE erp_order_out SET send_status = \'ERROR\', tx_id = :txId, result_code = :resultCode WHERE out_seq = :out_seq AND owner_run = :runId AND owner_fence = :fenceToken'},
      {stage: 'UNKNOWN', sql: 'UPDATE erp_order_out SET send_status = \'UNKNOWN\', tx_id = :txId WHERE out_seq = :out_seq AND owner_run = :runId AND owner_fence = :fenceToken'}
    ],
    claim: '조건부 UPDATE',
    overlap: '건너뜀',
    chunk: 50,
    maxRecords: 5000,
    writeBack: true,
    recordKey: 'out_seq',
    params: [['limit', '숫자 · 이번 실행 최대 건수(1~5,000)']]
  },
  {
    id: 'TRX-FIN-0101',
    name: '정산 파일 송신',
    type: 'DB → 파일',
    src: 'ADJ-0001 · ERP 주문 조회',
    tgt: 'ADS-0003 · 정산 파일 전송',
    trigger: '스케줄',
    enabled: true,
    stages: [{stage: 'QUERY', sql: 'SELECT settle_no, merchant_id, amount, fee FROM settle WHERE settle_dt = :bizDate ORDER BY settle_no'}],
    claim: '업무 키 중복 방지',
    overlap: '대기 1건',
    chunk: 1000,
    maxRecords: 500000,
    writeBack: false,
    format: '고정길이 200 byte · EUC-KR',
    fileOptions: [['파일 이름', 'SETTLE_{bizDate}.dat'], ['완료 표시 파일', 'SETTLE_{bizDate}.chk (건수·크기·SHA-256)'], ['전송 방식', '임시 이름(.part) 전송 → 크기·Checksum 확인 → 최종 이름 전환'], ['같은 파일 재전송', '같은 업무일자 파일은 처리 원장으로 막음']],
    params: [['bizDate', '날짜 · 정산 일자(기본: 직전 영업일)']]
  },
  {
    id: 'TRX-ERP-0101',
    name: '은행 입금 파일 수집',
    type: '파일 → DB',
    src: 'ADS-0001 · 입금 파일 수집',
    tgt: 'ADJ-0001 · ERP 입금 반영',
    trigger: '스케줄',
    enabled: true,
    stages: [
      {stage: 'APPLY', sql: 'INSERT INTO erp_deposit (bank_tx_no, account_no, amount, deposit_at, src_file, run_id) VALUES (:bank_tx_no, :account_no, :amount, :deposit_at, :fileName, :runId) ON CONFLICT (bank_tx_no) DO NOTHING'},
      {stage: 'END', sql: 'INSERT INTO erp_deposit_batch (file_name, records, run_id, done_at) VALUES (:fileName, :records, :runId, :now)'}
    ],
    claim: '업무 키 중복 방지',
    overlap: '건너뜀',
    chunk: 500,
    maxRecords: 200000,
    writeBack: false,
    format: '구분자(|) · UTF-8 · 머리행 1줄',
    fileOptions: [['수집 대상', '/outbound/deposit/DEP_*.txt'], ['수집 완료 확인', 'CHK 파일(DEP_*.chk) · 건수·크기 대조'], ['원본 처리', '처리 확정 후 /outbound/deposit/done 으로 이동(확정 전 삭제 금지)'], ['같은 파일 재처리', '이름·크기·SHA-256 처리 원장으로 막음']]
  },
  {
    id: 'TRX-EDI-0101',
    name: 'EDI 발주서 수신',
    type: '파일 → 파일',
    src: 'ADS-0002 · EDI 수신함 수집',
    tgt: 'ADL-0001 · 보관 쓰기',
    trigger: 'On-Demand',
    enabled: true,
    stages: [],
    claim: '업무 키 중복 방지',
    overlap: '대기 1건',
    chunk: 1,
    maxRecords: 100,
    writeBack: false,
    format: 'EDI · EDIFACT ORDERS D.96A (구조 검증만, 번역 없음)',
    fileOptions: [['수집 대상', '/edi/out/ORDERS_*.edi'], ['수집 완료 확인', '크기 안정(30초 동안 변화 없음)'], ['EDI 검증', 'UNB·UNH·UNT·UNZ 봉투와 세그먼트 수 대조'], ['원본 처리', '유지(거래처가 정리)']],
    onDemandClients: ['CLI-PTN-001']
  },
  {
    id: 'TRX-COR-0101',
    name: '계정계 잔액 Polling',
    type: 'TCP Polling',
    src: 'ADT-0001 · 계정계 전문 송신',
    tgt: 'ADJ-0002 · DW 적재',
    trigger: 'Polling',
    enabled: true,
    stages: [{stage: 'APPLY', sql: 'INSERT INTO dw_core_balance (account_no, balance, polled_at, tx_id) VALUES (:account_no, :balance, :now, :txId)'}],
    claim: '선점 없음(단일 실행)',
    overlap: '건너뜀',
    chunk: 1,
    maxRecords: 1,
    writeBack: false,
    format: '고정길이 전문 0201 · EUC-KR',
    fileOptions: [['Polling 요청 전문', '전문 코드 0201 · 고정 본문 + 허용 변수 :bizDate'], ['연결 상태 확인과 구분', 'Health는 Heartbeat 전문만 사용(업무 전문 미사용)']]
  }
];
export const jobOf = (id: string) => jobSamples.find(j => j.id === id);

/* ── 실행 건 ───────────────────────────────────────────────────────── */

export interface RunRecord {
  readonly key: string;
  readonly state: string;
  readonly tgt: string;
  readonly src: string;
  readonly tx: string;
  readonly detail: string;
}
export interface RunSample {
  readonly id: string;
  readonly job: string;
  readonly trigger: string;
  readonly bizDate: string;
  readonly start: string;
  readonly duration: string;
  readonly total: number;
  readonly failed: number;
  readonly unknown: number;
  readonly state: string;
  readonly node: string;
  readonly tx: string;
  readonly actor: string;
  readonly version: string;
  readonly params: string;
  /** 실행 소유권 세대 번호(fencing token). 생성 1, 장애 인계마다 +1(04 U74). */
  readonly fence: number;
  /** 마지막 Heartbeat(실행 중일 때만). */
  readonly heartbeat?: string;
  /** 이미 실행 중이라 막혔을 때 막은 실행 ID(상태 '건너뜀'). */
  readonly blockedBy?: string;
  /** 실행 소유권 사건(job_run_event): 시각·사건·인스턴스·세대·내용. */
  readonly events?: readonly (readonly [string, string, string, string, string])[];
  readonly origin?: string;
  readonly steps: readonly {readonly label: string; readonly state: string; readonly caption?: string}[];
  readonly records?: readonly RunRecord[];
  readonly files?: readonly (readonly string[])[];
  readonly cause?: readonly (readonly [string, string])[];
  readonly retry?: readonly string[];
}
/** 15분 간격 회차(SCH-ORD-0001)의 정상 실행 표본. 반복 스케줄은 회차마다 실행 건 하나가 생긴다. */
const ordTick = (id: string, bizDate: string, start: string, node: string, total: number, tx: string, duration: string): RunSample => ({
  id, job: 'TRX-ORD-0101', trigger: '스케줄', bizDate, start, duration, total, failed: 0, unknown: 0, state: '성공', node,
  tx, actor: `SCHEDULER · SCH-ORD-0001 (회차 ${start.slice(0, 16)})`, version: 'v25', params: 'limit=5000', fence: 1,
  events: [[start, '생성', node, '1', `스케줄 회차 SCH-ORD-0001 ${start.slice(11, 16)} 확보 · 슬롯 1`]],
  steps: [{label: '실행 소유권', state: '성공', caption: `${node} · 세대 1`}, {label: '작업 선점', state: '성공', caption: `${total}건 · 조건부 UPDATE`}, {label: 'SRC 조회', state: '성공', caption: `${total}건`}, {label: 'TGT 송신', state: '성공', caption: `성공 ${total}`}, {label: 'SRC 결과 갱신', state: '성공', caption: `${total}건`}, {label: '실행 종료', state: '성공'}]
});
export const runSamples: readonly RunSample[] = [
  ordTick('RUN-20261212-JAG-01-0031', '2026-12-12', '2026-12-12 23:45:00', 'JAG-01', 212, '20261212234500006-JAG-01-00088', '00:00:11'),
  ordTick('RUN-20261213-JAG-03-0000', '2026-12-13', '2026-12-13 00:00:00', 'JAG-03', 187, '20261213000000004-JAG-03-00001', '00:00:09'),
  ordTick('RUN-20261213-JAG-01-0006', '2026-12-13', '2026-12-13 00:30:00', 'JAG-01', 96, '20261213003000002-JAG-01-00013', '00:00:05'),
  {
    id: 'RUN-20261213-JAG-01-0004', job: 'TRX-EDI-0101', trigger: 'On-Demand', bizDate: '2026-12-13', start: '2026-12-13 00:05:02', duration: '00:00:02', total: 4, failed: 0, unknown: 0, state: '성공', node: 'JAG-01',
    tx: '20261213000502114-JAG-01-00007', actor: 'CLI-PTN-001 (On-Demand · 멱등 키 ptn-20261213-01)', version: 'v25', params: '없음', fence: 1,
    steps: [{label: '파일 확인', state: '성공', caption: '4개 · 크기 안정'}, {label: 'EDI 검증', state: '성공', caption: '봉투·세그먼트 수 일치'}, {label: '파일 전송', state: '성공', caption: '.part → 최종 이름'}, {label: '실행 종료', state: '성공'}],
    files: [['ORDERS_1201.edi', '18.2 KB', '완료 확인', '처리 완료', 'SHA256 9c1f…a02e'], ['ORDERS_1202.edi', '17.9 KB', '완료 확인', '처리 완료', 'SHA256 41de…77b0'], ['ORDERS_1203.edi', '21.4 KB', '완료 확인', '처리 완료', 'SHA256 0b8a…c3f1'], ['ORDERS_1204.edi', '16.0 KB', '완료 확인', '처리 완료', 'SHA256 e2a7…19dd']]
  },
  {
    id: 'RUN-20261213-JAG-01-0001', job: 'TRX-DW-0101', trigger: '스케줄', bizDate: '2026-12-12', start: '2026-12-13 00:10:00', duration: '00:00:43', total: 1200, failed: 0, unknown: 0, state: '성공', node: 'JAG-01',
    tx: '20261213001000003-JAG-01-00001', actor: 'SCHEDULER · SCH-DW-0001 (회차 2026-12-13 00:10)', version: 'v25', params: 'bizDate=2026-12-12', fence: 1,
    steps: [{label: '캘린더 확인', state: '성공', caption: '휴일 관계없이'}, {label: '실행 소유권', state: '성공', caption: 'JAG-01 · 세대 1'}, {label: 'SRC 조회', state: '성공', caption: '1,200건 · Row Lock'}, {label: 'TGT 반영', state: '성공', caption: '청크 500 × 3 커밋'}, {label: 'SRC 결과 갱신', state: '성공', caption: '1,200건'}, {label: '후행 거래', state: '성공', caption: 'TRX-DW-0102 시작'}, {label: '실행 종료', state: '성공'}],
    records: [['100231', '처리 완료', 'TGT 반영 성공', 'SRC 결과 갱신 성공', '20261213001000003-JAG-01-00001', '—'], ['100232', '처리 완료', 'TGT 반영 성공', 'SRC 결과 갱신 성공', '20261213001000003-JAG-01-00001', '—']].map(r => ({key: r[0], state: r[1], tgt: r[2], src: r[3], tx: r[4], detail: r[5]}))
  },
  {
    id: 'RUN-20261213-JAG-02-0001', job: 'TRX-ORD-0101', trigger: '스케줄', bizDate: '2026-12-13', start: '2026-12-13 00:15:00', duration: '00:00:18', total: 350, failed: 3, unknown: 0, state: '부분 성공', node: 'JAG-02',
    tx: '20261213001500008-JAG-02-00002', actor: 'SCHEDULER · SCH-ORD-0001 (회차 2026-12-13 00:15)', version: 'v25', params: 'limit=5000', fence: 1,
    steps: [{label: '실행 소유권', state: '성공', caption: 'JAG-02 · 세대 1'}, {label: '작업 선점', state: '성공', caption: '350건 · 조건부 UPDATE'}, {label: 'SRC 조회', state: '성공', caption: '350건'}, {label: 'TGT 송신', state: '부분 성공', caption: '성공 348 · 실패 2'}, {label: 'SRC 결과 갱신', state: '부분 성공', caption: '갱신 실패 1 → 재시도 대기'}, {label: '실행 종료', state: '부분 성공'}],
    records: [
      {key: '88012', state: '처리 완료', tgt: 'TGT 반영 성공 · 200', src: 'SRC 결과 갱신 성공', tx: '20261213001500412-JAG-02-00031', detail: '—'},
      {key: '88013', state: '후행 처리 재시도 대기', tgt: 'TGT 반영 성공 · 200', src: 'SRC 결과 갱신 실패', tx: '20261213001500571-JAG-02-00032', detail: 'SRC DB 잠금 대기 초과(ORA-00054) · TGT는 이미 성공 — SRC 갱신만 다시 실행'},
      {key: '88044', state: 'TGT 반영 실패', tgt: 'TGT 반영 실패 · 422', src: 'SRC 결과 갱신 성공', tx: '20261213001501020-JAG-02-00063', detail: '주문 시스템 검증 오류 ORD-4221(상품 코드 없음) · 실패 후행 SQL로 ERROR 기록'},
      {key: '88051', state: 'TGT 반영 실패', tgt: 'TGT 반영 실패 · 503', src: 'SRC 결과 갱신 성공', tx: '20261213001501188-JAG-02-00070', detail: '대상 시스템 점검 응답 · 재처리 가능'}
    ],
    cause: [['판정', 'TGT 성공 348건 중 1건은 SRC 결과 갱신이 실패해 "후행 처리 재시도 대기"입니다. TGT를 다시 보내지 않습니다.'], ['조치', '① [재처리] → 범위 "SRC 갱신만(후행 SQL만 재실행)"으로 88013만 갱신 → ② TGT 실패 2건은 원인 확인 뒤 범위 "실패 레코드"로 재처리'], ['확인 위치', '거래 로그 조회(거래 ID로) · SRC Adapter ADJ-0001 상세의 DB 연결 상태']],
    retry: ['RUN-20261213-JAG-02-0002 · SRC 갱신만 · 성공 1건']
  },
  {
    id: 'RUN-20261213-JAG-01-0002', job: 'TRX-FIN-0101', trigger: '스케줄', bizDate: '2026-12-12', start: '2026-12-13 00:20:00', duration: '00:00:06', total: 1, failed: 0, unknown: 0, state: '재처리 대기', node: 'JAG-01',
    tx: '20261213002000001-JAG-01-00003', actor: 'SCHEDULER · SCH-FIN-0001 (회차 2026-12-13 00:20)', version: 'v25', params: 'bizDate=2026-12-12', fence: 1,
    steps: [{label: '캘린더 확인', state: '성공', caption: '휴일 관계없이 · 업무일자 = 전일'}, {label: 'SRC 조회', state: '성공', caption: '18,204건'}, {label: '파일 생성', state: '성공', caption: 'SETTLE_20261212.dat 3.6 MB'}, {label: '파일 전송', state: '성공', caption: '.part → 최종 이름 · Checksum 일치'}, {label: 'CHK 생성', state: '실패', caption: '원격 디렉터리 쓰기 권한 거부'}, {label: '실행 종료', state: '재처리 대기'}],
    files: [['SETTLE_20261212.dat', '3.6 MB', '완료 확인', '데이터 전송 완료·CHK 미생성', 'SHA256 7d0e…b913']],
    cause: [['판정', '데이터 파일은 최종 이름으로 전송·검증되었고 완료 표시 파일(CHK)만 만들지 못했습니다. 상대 기관은 CHK가 없으면 파일을 처리하지 않습니다.'], ['조치', '① 기관에 /inbound/settle 쓰기 권한 확인 요청 → ② [재처리] 범위 "CHK만 재생성"(데이터 파일은 다시 보내지 않음)'], ['확인 위치', 'TGT Adapter ADS-0003 상세의 파일 연결 · 파일 로그 FILE_FINALIZE·CHK_CREATE 단계']]
  },
  {
    id: 'RUN-20261213-JAG-03-0001', job: 'TRX-ERP-0101', trigger: '스케줄', bizDate: '2026-12-13', start: '2026-12-13 00:25:00', duration: '—', total: 2, failed: 0, unknown: 0, state: '실행 중', node: 'JAG-03',
    tx: '20261213002500006-JAG-03-00001', actor: 'SCHEDULER · SCH-ERP-0001 (회차 2026-12-13 00:25)', version: 'v24', params: '없음', fence: 1, heartbeat: '2026-12-13 00:27:50',
    events: [['2026-12-13 00:25:00', '생성', 'JAG-03', '1', '스케줄 회차 SCH-ERP-0001 00:25 확보 · JAG-01·JAG-02는 같은 회차 생성 시도에서 짐(정상 경쟁)'], ['2026-12-13 00:27:50', 'Heartbeat', 'JAG-03', '1', '임대 만료 2026-12-13 00:28:20 · 10초마다 갱신']],
    steps: [{label: '실행 소유권', state: '성공', caption: 'JAG-03 · 세대 1 · 갱신 10초 전'}, {label: '파일 확인', state: '성공', caption: '2개 · CHK 대조 일치'}, {label: 'TGT 반영', state: '실행 중', caption: '파일 1/2 · 12,000/20,480건'}, {label: '원본 처리', state: '대기'}, {label: '실행 종료', state: '대기'}],
    files: [['DEP_20261213_01.txt', '1.9 MB', '완료 확인', '처리 완료', 'SHA256 55ab…0e21'], ['DEP_20261213_02.txt', '2.2 MB', '완료 확인', '전송 중', 'SHA256 c9d2…3a7f']]
  },
  {
    id: 'RUN-20261213-JAG-01-0003', job: 'TRX-COR-0101', trigger: 'Polling', bizDate: '2026-12-13', start: '2026-12-13 00:28:00', duration: '00:00:30', total: 1, failed: 1, unknown: 0, state: '실패', node: 'JAG-01',
    tx: '20261213002800002-JAG-01-00004', actor: 'SCHEDULER · SCH-COR-0001 (회차 2026-12-13 00:28)', version: 'v25', params: '없음', fence: 1,
    steps: [{label: 'Polling 요청', state: '성공', caption: '전문 0201 송신(쓰기 완료)'}, {label: '응답 수신', state: '실패', caption: '30초 응답 없음'}, {label: '실행 종료', state: '실패'}],
    records: [{key: '전문 0201', state: 'TGT 반영 실패', tgt: '—', src: '—', tx: '20261213002800002-JAG-01-00004', detail: '응답 전문 없음(30초) · Polling 요청은 조회 전문이라 다음 회차에 다시 보냄'}],
    cause: [['판정', '요청 전문은 계정계로 송신되었지만 응답이 없습니다. 조회 전문이라 결과 불명이 아닌 실패로 기록하고 다음 회차에 새로 요청합니다.'], ['조치', '반복되면 [알림 설정 관리]의 "TCP Polling 실패" 알림을 확인하고 대시보드에서 ADT-0001 연결 상태를 봅니다. 스케줄은 일시 중지 상태입니다.'], ['확인 위치', '대시보드(Adapter 서비스 상태) · TGT Adapter ADT-0001 상세']]
  },
  {
    id: 'RUN-20261213-JAG-02-0002', job: 'TRX-ORD-0101', trigger: '재처리', bizDate: '2026-12-13', start: '2026-12-13 00:30:00', duration: '00:00:01', total: 1, failed: 0, unknown: 0, state: '성공', node: 'JAG-02',
    tx: '20261213003000017-JAG-02-00090', actor: 'ops01 · 재처리(SRC 갱신만) · 사유: ORA-00054 해소 확인', version: 'v25', params: 'scope=SRC_UPDATE_ONLY · keys=88013', fence: 1, origin: 'RUN-20261213-JAG-02-0001',
    steps: [{label: '원 실행 확인', state: '성공', caption: 'RUN-20261213-JAG-02-0001'}, {label: 'SRC 결과 갱신', state: '성공', caption: '1건 · TGT 재송신 없음'}, {label: '실행 종료', state: '성공'}],
    records: [{key: '88013', state: '처리 완료', tgt: 'TGT 반영 성공 · 200 (원 실행)', src: 'SRC 결과 갱신 성공', tx: '20261213001500571-JAG-02-00032', detail: '원 거래 ID 유지 · 후행 SQL만 재실행'}]
  },
  {
    id: 'RUN-20261212-JAG-02-0007', job: 'TRX-DW-0101', trigger: '수동', bizDate: '2026-12-11', start: '2026-12-12 23:40:00', duration: '00:02:00', total: 5000, failed: 0, unknown: 500, state: '결과 불명', node: 'JAG-02',
    tx: '20261212234000044-JAG-02-00011', actor: 'ops01 · 수동 실행 · 사유: 12-11 누락분 적재', version: 'v25', params: 'bizDate=2026-12-11', fence: 2,
    events: [
      ['2026-12-12 23:40:00', '생성', 'JAG-01', '1', '수동 실행(ops01) · 슬롯 1 확보'],
      ['2026-12-12 23:41:12', 'Heartbeat 실패', 'JAG-01', '1', '관리 DB 응답 없음 · 청크 9 확정 후'],
      ['2026-12-12 23:41:32', '자기 정지', 'JAG-01', '1', '마지막 갱신 후 20초 · 새 청크를 시작하지 않음(청크 10은 이미 TGT 커밋 요청됨)'],
      ['2026-12-12 23:41:47', '임대 만료', '—', '1', '임대 만료 + 5초 경과'],
      ['2026-12-12 23:41:48', '인계', 'JAG-02', '2', 'JAG-01 → JAG-02 · 체크포인트 청크 9 다음부터 · 청크 1~9는 다시 처리하지 않음'],
      ['2026-12-12 23:42:00', '결과 확인 보류', 'JAG-02', '2', '청크 10은 TGT 커밋 결과 불명 → 자동 재반영 없이 결과 불명으로 둠'],
      ['2026-12-12 23:43:05', '세대 불일치 거절', 'JAG-01', '1', 'JAG-01 복구 후 청크 10 결과 기록 시도 → 세대 1 ≠ 2로 반영 0건 · JAG-01 즉시 정지']
    ],
    steps: [{label: '실행 소유권', state: '성공', caption: 'JAG-02 · 세대 2(JAG-01 임대 만료로 인계)'}, {label: 'SRC 조회', state: '성공', caption: '5,000건'}, {label: 'TGT 반영', state: '결과 불명', caption: '청크 10/10 커밋 응답 전 연결 끊김'}, {label: 'SRC 결과 갱신', state: '대기', caption: '결과 확인 전 갱신하지 않음'}, {label: '실행 종료', state: '결과 불명'}],
    records: [{key: '청크 10 (104501~105000)', state: 'TGT 커밋 결과 불명', tgt: '커밋 응답 없음', src: '갱신 보류', tx: '20261212234000044-JAG-02-00011', detail: 'DW DB 연결 단절(커밋 요청 후) · 재실행 금지, 대사로 확인'}],
    cause: [['판정', '마지막 청크 500건의 TGT 커밋 성공 여부를 알 수 없습니다. 같은 데이터를 다시 넣으면 중복될 수 있어 자동 재시도하지 않았습니다.'], ['조치', '① [재처리] 범위 "결과 불명 확인(대사)": DW에서 run_id·order_no로 존재 여부만 조회 → ② 있는 건은 성공, 없는 건만 다시 반영 → 또는 담당자 확인 뒤 [결과 불명 확인]으로 기록'], ['확인 위치', 'TGT Adapter ADJ-0002 상세의 DB 연결 · 파일 로그 TGT_COMMIT 단계']]
  },
  {
    id: 'RUN-20261213-JAG-01-0005', job: 'TRX-ERP-0101', trigger: '수동', bizDate: '2026-12-13', start: '2026-12-13 00:26:40', duration: '—', total: 0, failed: 0, unknown: 0, state: '건너뜀', node: 'JAG-01',
    tx: '20261213002640210-JAG-01-00012', actor: 'ops02 · 수동 실행 · 사유: 입금 파일 재수신 확인', version: 'v24', params: '없음', fence: 0, blockedBy: 'RUN-20261213-JAG-03-0001',
    events: [['2026-12-13 00:26:40', '건너뜀', 'JAG-01', '—', '같은 거래 RUN-20261213-JAG-03-0001(JAG-03)이 실행 중 · 이전 실행 미완료 시 = 건너뜀 · 409 JOB_ALREADY_RUNNING']],
    steps: [{label: '실행 소유권', state: '건너뜀', caption: '이미 실행 중 · RUN-20261213-JAG-03-0001 (JAG-03)'}],
    cause: [['판정', '같은 거래가 다른 인스턴스(JAG-03)에서 실행 중이라 새 실행을 만들지 않았습니다. 수동 실행도 동시 실행 금지 규칙을 건너뛸 수 없습니다.'], ['조치', '실행 중인 건이 끝난 뒤 다시 실행하거나, 실행 중인 건의 진행을 [실행 현황 조회]에서 확인합니다.'], ['확인 위치', '막은 실행 RUN-20261213-JAG-03-0001 상세의 실행 소유권·인계 이력']]
  },
  {
    id: 'RUN-20261213-JAG-02-0003', job: 'TRX-ERP-0101', trigger: '스케줄', bizDate: '2026-12-13', start: '2026-12-13 00:27:00', duration: '—', total: 0, failed: 0, unknown: 0, state: '건너뜀', node: 'JAG-02',
    tx: '20261213002700004-JAG-02-00095', actor: 'SCHEDULER · SCH-ERP-0001 (회차 2026-12-13 00:27)', version: 'v24', params: '없음', fence: 0, blockedBy: 'RUN-20261213-JAG-03-0001',
    events: [['2026-12-13 00:27:00', '건너뜀', 'JAG-02', '—', '다음 회차 도래 시 이전 회차 RUN-20261213-JAG-03-0001이 실행 중 · 이전 실행 미완료 시 = 건너뜀']],
    steps: [{label: '실행 소유권', state: '건너뜀', caption: '이전 회차 실행 중 · RUN-20261213-JAG-03-0001 (JAG-03)'}]
  }
];
export const runOf = (id: string) => runSamples.find(r => r.id === id);
const comma = (n: number) => n.toLocaleString('en-US');

/* ── 목록 행(서버 목록 거래 대역) ───────────────────────────────────── */

const scheduleCalendar = (s: ScheduleSample) => (s.calendarId ? `${s.calendarId} · ${s.policyName}` : '사용 안 함');
export const executionFixtures: Readonly<Record<string, string[][]>> = {
  /** 설치 시 허용된 JDBC Driver(브라우저 업로드 없음): ID·이름·DB 종류·SHA-256·상태. */
  'jdbc-drivers': [
    ['DRV-PGSQL', 'PostgreSQL JDBC 42.7 (WAR 포함)', 'PostgreSQL', 'SHA256 4b9e…c1d0', '허용'],
    ['DRV-ORACLE', 'Oracle JDBC ojdbc11 23.x', 'Oracle', 'SHA256 a07c…5e92', '허용'],
    ['DRV-MSSQL', 'Microsoft JDBC 12.x', 'SQL Server', 'SHA256 13fd…88a4', '허용'],
    ['DRV-MARIADB', 'MariaDB Connector/J 3.x', 'MariaDB', 'SHA256 6e21…07bb', '허용']
  ],
  jobs: jobSamples.map(j => [j.id, j.name, j.type, j.src, j.tgt, j.trigger, j.enabled ? '사용' : '미사용', '적용 완료']),
  schedules: scheduleSamples.map(s => [
    s.id,
    s.name,
    s.target,
    s.condition,
    scheduleCalendar(s),
    s.paused ? '일시 중지' : upcoming(s, 1)[0] || '—',
    s.enabled ? '사용' : '미사용',
    '적용 완료'
  ]),
  calendars: [
    ['CAL-COM-0001', '회사 공통 영업일', '회사', '2026', '2027 초안', '1', '사용', '적용 완료'],
    ['CAL-FIN-0001', '금융기관 영업일', '금융기관', '2026 · 2027', '2028 미생성', '4', '사용', '적용 완료']
  ],
  // 최신 시작일시가 먼저(15분 반복처럼 회차가 많은 업무도 최근 실행이 첫 페이지에 보인다).
  executions: [...runSamples].sort((a, b) => b.start.localeCompare(a.start)).map(r => {
    const j = jobOf(r.job);
    return [r.id, r.job, j?.name || r.job, r.trigger, r.bizDate, r.start, r.duration, comma(r.total), comma(r.failed + r.unknown), r.state, r.node];
  })
};

/* ── 처리 단계 거래의 거래 로그(04 U76) ─────────────────────────────────────
 * 모든 거래 실행은 거래 로그에 남는다. 스케줄·수동·On-Demand·Polling·재처리로 실행된 처리 단계 거래도 실행 건마다 거래 ID 하나로
 * [거래 로그 조회]에 요청·메시지 거래와 같은 열로 보인다(응답 코드 자리는 —, 상태는 실행 결과). 건너뜀은 실행하지 않았으므로 남기지 않는다.
 */
const hms = (s: string) => s.split(':').reduce((t, v) => t * 60 + Number(v), 0);
const clock = (sec: number) => [Math.floor(sec / 3600) % 24, Math.floor(sec / 60) % 60, sec % 60].map(v => String(v).padStart(2, '0')).join(':');
const tradeStatus = (state: string) =>
  state === '성공' || state === '처리 완료' ? '정상' : state === '실행 중' || state === '대기' ? '처리 중' : /불명/.test(state) ? '결과 불명' : state;
const batchRuns = runSamples.filter(r => r.state !== '건너뜀' && !!r.tx);
/** 거래 ID로 처리 단계 거래 실행 건과 그 거래 설정을 찾는다(거래 로그 상세 → 실행 건 연결, 04 U76). */
export const batchRunOfTx = (tx: string) => {
  const run = batchRuns.find(r => r.tx === tx);
  return run ? {run, job: jobSamples.find(j => j.id === run.job)} : undefined;
};
/** 거래 로그 행 [거래 ID, 거래 코드, 거래일자, 요청시간, 응답시간, 소요시간, 최종 코드 / 상태]. */
export const batchTransactionLog: readonly string[][] = batchRuns.map(r => {
  const [date, time] = r.start.split(' ');
  const sec = hms(r.duration || '00:00:00');
  return [r.tx, r.job, date, time + '.000', r.state === '실행 중' ? '—' : clock(hms(time) + sec) + '.000', r.state === '실행 중' ? '—' : sec + '초', '— / ' + tradeStatus(r.state)];
});
/** 처리 단계 거래의 기록 프로토콜 = 시작 쪽(SRC) 통신 설정의 Adapter 프로토콜(공통 코드 PROTOCOL 표시 이름). Adapter ID 약자로 계열을 안다. */
const startProtocol = (src: string) => {
  const f = familyOfAdapterId(parseChannelRef(src).adapter);
  return f === 'JDBC' ? 'JDBC' : f === 'SFTP' ? 'SFTP' : f === 'LOCAL_FILE' ? '로컬 디렉터리' : f === 'TCP' ? 'TCP' : f === 'HTTP' ? 'HTTP' : '미확인';
};
/** 거래 로그 메타 [거래 ID, 인스턴스, 거래 이름, SRC, TGT, 프로토콜]. SRC Endpoint 칸은 거래 등록 관리 목록과 같은 값(수집 대상·조회 테이블)이다. */
export const batchTransactionMeta: readonly (readonly [string, string, string, string, string, string])[] = batchRuns.map(r => {
  const j = jobSamples.find(x => x.id === r.job);
  return [r.tx, r.node, j?.name || r.job, j?.src || '—', j?.tgt || '—', startProtocol(j?.src || '')];
});

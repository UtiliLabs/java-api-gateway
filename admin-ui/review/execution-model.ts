import {cronField, cronProblem} from '../src/shared/config/schedule-cron';
import {sqlIssue as sharedSqlIssue, sqlStageLabel, type SqlStageCode} from '../src/shared/config/job-sql';
/**
 * 처리 단계 거래 실행 참조 모델(04 U69·U70, 핵심 엔진 §8). 화면 검증과 설계 검수가 같은 규칙을 쓰도록 순수 함수로 둔다.
 * 실제 DB·파일·스케줄 실행이 아니다. 서버(A14 asyncjob·A05 adapter·A16 logconfig)는 같은 상태 전이와 판정 규칙을 구현한다.
 * 이 파일은 운영 번들에 들어가지 않는다(검토 전용 `review/`).
 */

/* ── 1. 거래 ID 생성기 (§8.3.1, U70) ─────────────────────────────────────── */

/** 인스턴스 ID: 영문·숫자·`_`·`-`, 1~32자, 첫 글자 영문·숫자, `-` 연속·끝 `-` 금지. */
export const instanceIdPattern = /^[A-Za-z0-9](?:[A-Za-z0-9_]|-(?![-]|$)){0,31}$/;
/**
 * 기동 시 인스턴스 ID 판정. 다른 활성 인스턴스(하트비트 중)의 ID 목록을 받아 중복·미설정을 거절한다.
 * @returns 기동에 쓸 ID 또는 거절 사유
 */
export function resolveInstanceId(configured: string | undefined, activeOthers: readonly string[]): {id?: string; error?: string} {
  const others = activeOthers.map(x => x.toUpperCase());
  if (!configured) {
    if (others.length) return {error: '다중 인스턴스에서는 jag.instance.id를 설정해야 합니다(DEFAULT 사용 불가).'};
    return {id: 'DEFAULT'};
  }
  if (!instanceIdPattern.test(configured)) return {error: '인스턴스 ID 형식 오류: 영문·숫자·_·- 1~32자, 첫 글자 영문·숫자, - 연속·끝 - 금지.'};
  if (configured.toUpperCase() === 'DEFAULT' && others.length) return {error: 'DEFAULT는 단독 실행에서만 쓸 수 있습니다.'};
  if (others.includes(configured.toUpperCase())) return {error: `인스턴스 ID ${configured}가 이미 다른 활성 인스턴스에서 쓰이고 있습니다.`};
  return {id: configured};
}
const pad = (n: number, w: number) => String(n).padStart(w, '0');
/** 고정 오프셋 시각 문자열 `YYYYMMDDHH24MISSsss`. 서머타임 없는 고정 오프셋이라 같은 문자열이 두 번 생기지 않는다. */
export function stamp(millis: number, offsetMinutes = 540): string {
  const d = new Date(millis + offsetMinutes * 60000);
  return (
    pad(d.getUTCFullYear(), 4) + pad(d.getUTCMonth() + 1, 2) + pad(d.getUTCDate(), 2) +
    pad(d.getUTCHours(), 2) + pad(d.getUTCMinutes(), 2) + pad(d.getUTCSeconds(), 2) + pad(d.getUTCMilliseconds(), 3)
  );
}
export const txIdPattern = /^(\d{17})-([A-Za-z0-9](?:[A-Za-z0-9_-]{0,30}[A-Za-z0-9_])?)-(\d{5})$/;
/**
 * 노드 메모리 채번기. 서버는 `AtomicLong` 하나(상위 = 밀리초, 하위 17비트 = 순번)를 CAS로 올린다.
 * - 순번 99,999 초과 → 시계가 다음 밀리초로 갈 때까지 기다림(`now()`를 다시 읽음)
 * - 시계 역행 → 마지막 사용 밀리초를 유지(논리 시계), 1초 넘게 역행하면 WARN 이벤트
 * - 재기동 → `max(현재, 기록된 마지막 밀리초 + 하트비트 간격)`부터
 */
export function createTxIdGenerator(o: {instanceId: string; now: () => number; offsetMinutes?: number; persistedLastMillis?: number; heartbeatMs?: number}) {
  const hb = o.heartbeatMs ?? 10000;
  let last = Math.max(o.now(), (o.persistedLastMillis ?? 0) + hb) - 1;
  // 시작 밀리초(last)는 이전 부팅의 마지막 채번보다 뒤다. 시계가 그보다 늦어도 이 논리 시각에서 순번 0부터 낸다.
  let seq = -1;
  const events: string[] = [];
  let waits = 0;
  return {
    next(): string {
      let t = o.now();
      if (t < last) {
        if (last - t > 1000) events.push(`CLOCK_BACK ${last - t}ms`);
        t = last;
      }
      if (t === last) {
        seq++;
        if (seq > 99999) {
          // 순번 초과: 시계가 다음 밀리초로 갈 때까지 기다린다(모델은 now()를 다시 읽는다).
          let guard = 0;
          while ((t = o.now()) <= last) {
            waits++;
            if (++guard > 1e6) throw Error('시계가 진행하지 않습니다.');
          }
          seq = 0;
        }
      } else seq = 0;
      last = t;
      return `${stamp(t, o.offsetMinutes)}-${o.instanceId}-${pad(seq, 5)}`;
    },
    lastMillis: () => last,
    events,
    waits: () => waits
  };
}

/* ── 2. 실행 건 소유권·임대·fence (§8.2·§8.6) ────────────────────────────── */

export interface Lease {
  runId: string;
  node: string;
  epoch: number;
  expiresAt: number;
}
/** 실행 건 임대표. 같은 실행 키는 한 번만 만들어지고, 만료 후 인계 시 epoch가 오른다. */
export class LeaseTable {
  private runs = new Map<string, Lease>();
  constructor(private ttlMs = 30000) {}
  /** 실행 키(거래 코드 + 슬롯)로 실행 건을 만든다. 이미 있으면 null(중복 실행 금지). */
  create(runKey: string, runId: string, node: string, now: number): Lease | null {
    if (this.runs.has(runKey)) return null;
    const l = {runId, node, epoch: 1, expiresAt: now + this.ttlMs};
    this.runs.set(runKey, l);
    return {...l};
  }
  renew(runKey: string, node: string, epoch: number, now: number): boolean {
    const l = this.runs.get(runKey);
    if (!l || l.node !== node || l.epoch !== epoch || l.expiresAt < now) return false;
    l.expiresAt = now + this.ttlMs;
    return true;
  }
  /** 임대가 만료된 실행 건을 다른 노드가 넘겨받는다. epoch를 올려 이전 실행자의 늦은 결과를 막는다. */
  takeover(runKey: string, node: string, now: number): Lease | null {
    const l = this.runs.get(runKey);
    if (!l || l.expiresAt >= now) return null;
    l.node = node;
    l.epoch++;
    l.expiresAt = now + this.ttlMs;
    return {...l};
  }
  valid(runKey: string, node: string, epoch: number, now: number): boolean {
    const l = this.runs.get(runKey);
    return !!l && l.node === node && l.epoch === epoch && l.expiresAt >= now;
  }
}

/* ── 3. 원자적 작업 선점 (§8.6) ─────────────────────────────────────────── */

export type ClaimMode = 'ROW_LOCK' | 'CONDITIONAL_UPDATE' | 'STATUS' | 'BUSINESS_KEY' | 'NONE';
export interface SrcRow {
  key: string;
  status: 'READY' | 'CLAIMED' | 'DONE' | 'FAILED' | 'UNKNOWN';
  owner?: string;
  epoch?: number;
  result?: string;
  resultCode?: string;
  txId?: string;
  retries?: number;
}
/**
 * 한 번의 짧은 트랜잭션으로 대기 행을 확보하고 상태·소유자·epoch를 함께 바꾼다(보호 없는 SELECT 후 UPDATE 금지).
 * JS 모델은 단일 스레드라 이 함수 한 번이 원자 단위다. `BUSINESS_KEY`는 SRC를 바꾸지 않고 처리 키 장부로 거른다.
 */
export function claim(rows: SrcRow[], runId: string, epoch: number, limit: number, mode: ClaimMode, ledger?: Set<string>): string[] {
  const got: string[] = [];
  for (const r of rows) {
    if (got.length >= limit) break;
    if (mode === 'BUSINESS_KEY') {
      if (r.status === 'READY' && !ledger?.has(r.key)) {
        ledger?.add(r.key);
        got.push(r.key);
      }
      continue;
    }
    if (r.status !== 'READY') continue;
    if (mode !== 'NONE') {
      r.status = 'CLAIMED';
      r.owner = runId;
      r.epoch = epoch;
    }
    got.push(r.key);
  }
  return got;
}
/** SRC 결과 갱신(소유자·epoch 조건 포함). 반영 0건이면 '소유권 상실'이고 성공이 아니다. */
export function writeBack(rows: SrcRow[], key: string, runId: string, epoch: number, status: SrcRow['status'], code: string, txId: string): 'APPLIED' | 'FENCED' | 'MISSING' {
  const r = rows.find(x => x.key === key);
  if (!r) return 'MISSING';
  if (r.owner !== undefined && (r.owner !== runId || r.epoch !== epoch)) return 'FENCED';
  r.status = status;
  r.resultCode = code;
  r.txId = txId;
  return 'APPLIED';
}

/* ── 4. 레코드별 결과 확정과 SRC 반영 (§8.7, 최우선) ─────────────────────── */

export type RecordState = 'READ' | 'CLAIMED' | 'INVALID' | 'TGT_OK' | 'TGT_FAIL' | 'TGT_UNKNOWN' | 'SRC_OK' | 'SRC_FAIL' | 'POST_RETRY_WAIT' | 'DONE';
/** 레코드 상태 전이표. 서버도 같은 표를 쓴다. 표에 없는 전이는 오류다. */
export const recordTransitions: Readonly<Record<RecordState, readonly RecordState[]>> = {
  READ: ['CLAIMED', 'INVALID'],
  CLAIMED: ['INVALID', 'TGT_OK', 'TGT_FAIL', 'TGT_UNKNOWN'],
  INVALID: ['SRC_OK', 'SRC_FAIL', 'DONE'],
  TGT_OK: ['SRC_OK', 'SRC_FAIL', 'DONE'],
  TGT_FAIL: ['SRC_OK', 'SRC_FAIL', 'DONE', 'CLAIMED'],
  TGT_UNKNOWN: ['TGT_OK', 'TGT_FAIL'],
  SRC_OK: ['DONE'],
  SRC_FAIL: ['POST_RETRY_WAIT'],
  POST_RETRY_WAIT: ['SRC_OK', 'SRC_FAIL'],
  DONE: []
};
export const canTransition = (from: RecordState, to: RecordState) => recordTransitions[from].includes(to);
export interface RecordResult {
  key: string;
  tgt: 'OK' | 'FAIL' | 'UNKNOWN' | 'INVALID';
  src: 'OK' | 'FAIL' | 'SKIPPED' | 'PENDING';
  state: RecordState;
  history: RecordState[];
  tgtCalls: number;
  srcCalls: number;
  code: string;
}
export interface ChunkPlan {
  /** 레코드별 TGT SQL 결과(데이터 오류 등). */
  tgt: (key: string) => 'OK' | 'FAIL';
  /** 청크 커밋 결과. */
  commit: 'OK' | 'ROLLBACK' | 'UNKNOWN';
  /** JDBC 배치가 레코드별 결과를 주는가(`SUCCESS_NO_INFO`면 false). */
  perRecordInfo: boolean;
  /** 레코드 식별자로 TGT를 조회하는 대사(없으면 undefined = 확정 불가). */
  verify?: (key: string) => 'APPLIED' | 'ABSENT';
  /** SRC 결과 갱신 결과. */
  srcUpdate: (key: string) => 'OK' | 'FAIL';
  /** 업무에서 결과 반영을 쓰는가(선택). */
  writeBack: boolean;
  /** 검증 실패 레코드. */
  invalid?: (key: string) => boolean;
}
function move(r: RecordResult, to: RecordState) {
  if (!canTransition(r.state, to)) throw Error(`허용되지 않은 전이 ${r.state} → ${to} (${r.key})`);
  r.state = to;
  r.history.push(to);
}
/**
 * 청크 하나 처리: 검증 → TGT 반영 → 커밋 확인 → (배치 결과 불충분 시 레코드 단위 분리 재실행) → (커밋 불명 시 대사) → SRC 반영.
 * SRC와 TGT 결과는 레코드 식별자로만 잇는다.
 */
export function processChunk(keys: readonly string[], plan: ChunkPlan): RecordResult[] {
  const rs: RecordResult[] = keys.map(key => ({key, tgt: 'UNKNOWN', src: 'PENDING', state: 'CLAIMED', history: ['CLAIMED'], tgtCalls: 0, srcCalls: 0, code: ''}));
  const live = rs.filter(r => {
    if (plan.invalid?.(r.key)) {
      r.tgt = 'INVALID';
      r.code = 'E-VAL';
      move(r, 'INVALID');
      return false;
    }
    return true;
  });
  const sqlOk = new Map(live.map(r => (r.tgtCalls++, [r.key, plan.tgt(r.key)] as const)));
  if (plan.commit === 'ROLLBACK') {
    // 청크가 롤백되면 SQL 결과와 관계없이 모두 실패다.
    live.forEach(r => ((r.tgt = 'FAIL'), (r.code = 'E-ROLLBACK'), move(r, 'TGT_FAIL')));
  } else if (plan.commit === 'UNKNOWN') {
    live.forEach(r => {
      move(r, 'TGT_UNKNOWN');
      const v = plan.verify?.(r.key);
      if (v === 'APPLIED') ((r.tgt = 'OK'), move(r, 'TGT_OK'));
      else if (v === 'ABSENT') ((r.tgt = 'FAIL'), (r.code = 'E-NOT-APPLIED'), move(r, 'TGT_FAIL'));
      else r.code = 'E-COMMIT-UNKNOWN';
    });
  } else if (!plan.perRecordInfo && [...sqlOk.values()].some(v => v === 'FAIL')) {
    // 배치가 어느 레코드가 실패했는지 알려 주지 않으면: 롤백 후 레코드 단위로 다시 실행(청크당 1회).
    live.forEach(r => {
      r.tgtCalls++;
      const v = plan.tgt(r.key);
      r.tgt = v;
      if (v === 'FAIL') r.code = 'E-TGT-DATA';
      move(r, v === 'OK' ? 'TGT_OK' : 'TGT_FAIL');
    });
  } else {
    live.forEach(r => {
      const v = sqlOk.get(r.key)!;
      r.tgt = v;
      if (v === 'FAIL') r.code = 'E-TGT-DATA';
      move(r, v === 'OK' ? 'TGT_OK' : 'TGT_FAIL');
    });
  }
  for (const r of rs) {
    if (r.state === 'TGT_UNKNOWN') continue; // 확정 전에는 SRC에 성공·실패를 쓰지 않는다
    if (!plan.writeBack) {
      r.src = 'SKIPPED';
      if (r.state === 'TGT_OK') move(r, 'DONE');
      continue;
    }
    r.srcCalls++;
    if (plan.srcUpdate(r.key) === 'OK') {
      r.src = 'OK';
      move(r, 'SRC_OK');
      if (r.tgt === 'OK') move(r, 'DONE');
    } else {
      r.src = 'FAIL';
      if (r.tgt === 'OK') r.code = 'E-SRC-UPDATE';
      move(r, 'SRC_FAIL');
      move(r, 'POST_RETRY_WAIT');
    }
  }
  return rs;
}
/** 후행 처리만 재실행: SRC 갱신 실패 레코드만 SRC를 다시 갱신한다. TGT는 다시 호출하지 않는다. */
export function retrySrcUpdateOnly(rs: RecordResult[], srcUpdate: (key: string) => 'OK' | 'FAIL'): RecordResult[] {
  for (const r of rs.filter(x => x.state === 'POST_RETRY_WAIT')) {
    r.srcCalls++;
    if (srcUpdate(r.key) === 'OK') {
      r.src = 'OK';
      move(r, 'SRC_OK');
      if (r.tgt === 'OK') move(r, 'DONE');
    } else {
      move(r, 'SRC_FAIL');
      move(r, 'POST_RETRY_WAIT');
    }
  }
  return rs;
}
export function summarize(rs: readonly RecordResult[]) {
  return {
    total: rs.length,
    success: rs.filter(r => r.tgt === 'OK' && r.src !== 'FAIL' && r.state !== 'POST_RETRY_WAIT').length,
    failed: rs.filter(r => r.tgt === 'FAIL' || r.tgt === 'INVALID').length,
    unknown: rs.filter(r => r.state === 'TGT_UNKNOWN').length,
    srcPending: rs.filter(r => r.state === 'POST_RETRY_WAIT').length
  };
}
/** 증분 기준값(저수위): 앞에서부터 '기록이 확정된' 레코드까지만 기준을 옮긴다. 진행 중 레코드가 있으면 그 앞에서 멈춘다. */
export function advanceWatermark(current: string, ordered: readonly {key: string; state: RecordState | 'IN_FLIGHT'}[]): string {
  let w = current;
  for (const r of ordered) {
    if (r.state === 'IN_FLIGHT' || r.state === 'CLAIMED' || r.state === 'READ') break;
    w = r.key;
  }
  return w;
}

/* ── 5. 파일 전송·CHK (§8.8) ─────────────────────────────────────────────── */

export type FileState = 'WAITING' | 'READY' | 'INVALID' | 'SENDING' | 'SENT_NO_CHK' | 'UNKNOWN' | 'DONE' | 'FAILED';
export interface FilePlan {
  ready: boolean;
  valid: boolean;
  transfer: 'OK' | 'FAIL' | 'CUT';
  finalize: 'OK' | 'UNKNOWN';
  stat?: 'PRESENT' | 'ABSENT';
  chkEnabled: boolean;
  chk: 'OK' | 'FAIL';
  sourceAction: 'KEEP' | 'MOVE' | 'DELETE';
}
export interface FileResult {
  id: string;
  state: FileState;
  sends: number;
  chkWrites: number;
  sourceDeleted: boolean;
  tempLeft: boolean;
  log: string[];
}
/** 파일 1건 처리. 수집 완료 확인은 항상 적용하고, 전송 완료 확인 전에는 원본을 지우지 않는다. */
export function processFile(id: string, p: FilePlan, done: Set<string>): FileResult {
  const r: FileResult = {id, state: 'WAITING', sends: 0, chkWrites: 0, sourceDeleted: false, tempLeft: false, log: []};
  if (done.has(id)) return {...r, state: 'DONE', log: ['이미 처리한 파일 · 건너뜀']};
  if (!p.ready) return {...r, log: ['수집 완료 확인 전 · 대기']};
  r.state = 'READY';
  if (!p.valid) return {...r, state: 'INVALID', log: ['파일 검증 실패']};
  r.state = 'SENDING';
  r.sends++;
  if (p.transfer !== 'OK') {
    r.tempLeft = false; // 부분 전송: 임시 파일 삭제 후 다음 시도는 처음부터
    return {...r, state: 'FAILED', log: ['전송 실패 · 임시 파일 삭제']};
  }
  if (p.finalize === 'UNKNOWN') {
    if (p.stat === 'PRESENT') r.log.push('최종 이름 전환 결과 불명 → 대상 확인(stat)으로 확정');
    else if (p.stat === 'ABSENT') return {...r, state: 'FAILED', log: ['최종 이름 전환 안 됨 · 재전송 대상']};
    else return {...r, state: 'UNKNOWN', log: ['최종 이름 전환 결과 불명 · 확인 필요']};
  }
  if (p.chkEnabled) {
    r.chkWrites++;
    if (p.chk === 'FAIL') return {...r, state: 'SENT_NO_CHK', log: [...r.log, '데이터 전송 완료 · CHK 생성 실패']};
  }
  return finish(r, p, done);
}
function finish(r: FileResult, p: FilePlan, done: Set<string>): FileResult {
  r.state = 'DONE';
  r.sourceDeleted = p.sourceAction === 'DELETE';
  done.add(r.id);
  r.log.push('처리 완료' + (p.sourceAction === 'KEEP' ? '' : p.sourceAction === 'MOVE' ? ' · 원본 이동' : ' · 원본 삭제'));
  return r;
}
/** CHK만 재생성: 데이터는 다시 보내지 않는다. */
export function retryChkOnly(r: FileResult, p: FilePlan, done: Set<string>, chk: 'OK' | 'FAIL'): FileResult {
  if (r.state !== 'SENT_NO_CHK') return r;
  r.chkWrites++;
  if (chk === 'FAIL') return r;
  return finish(r, p, done);
}

/* ── 6. 캘린더 (§8.12) ───────────────────────────────────────────── */

export interface CalendarDay {
  date: string;
  kind: 'BIZ' | 'HOLIDAY' | 'WEEKEND';
  reason: string;
  source: 'AUTO' | 'MANUAL';
}
export interface BusinessCalendar {
  id: string;
  year: number;
  days: Map<string, CalendarDay>;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dayOf = (s: string) => new Date(s + 'T00:00:00Z');
const addDays = (s: string, n: number) => iso(new Date(dayOf(s).getTime() + n * 86400000));
/**
 * 음력 공휴일의 양력 날짜 표 [설날, 부처님오신날, 추석]. **한국 표준시 자정 기준**이다.
 * 중국 음력(ICU4J 등)은 해에 따라 하루 다르므로 쓰지 않는다(예: 2028년 설날은 한국 1월 27일, 중국 1월 26일).
 * 제품에 들어 있는 값이라 외부 접속이 필요 없다. 범위 밖의 해는 비워 두고 관리자에게 보완을 안내한다.
 */
const lunar: Readonly<Record<number, readonly [string, string, string]>> = {
  2026: ['02-17', '05-24', '09-25'],
  2027: ['02-07', '05-13', '09-15'],
  2028: ['01-27', '05-02', '10-03'],
  2029: ['02-13', '05-20', '09-22'],
  2030: ['02-03', '05-09', '09-12'],
  2031: ['01-23', '05-28', '10-01'],
  2032: ['02-11', '05-16', '09-19'],
  2033: ['01-31', '05-06', '09-08'],
  2034: ['02-19', '05-25', '09-27'],
  2035: ['02-08', '05-15', '09-16'],
  2036: ['01-28', '05-03', '10-04'],
  2037: ['02-15', '05-22', '09-24'],
  2038: ['02-04', '05-11', '09-13'],
  2039: ['01-24', '04-30', '10-02'],
  2040: ['02-12', '05-18', '09-21'],
  2041: ['02-01', '05-07', '09-10'],
  2042: ['01-22', '05-26', '09-28'],
  2043: ['02-10', '05-16', '09-17'],
  2044: ['01-30', '05-05', '10-05'],
  2045: ['02-17', '05-24', '09-25'],
  2046: ['02-06', '05-13', '09-15'],
  2047: ['01-26', '05-02', '10-04'],
  2048: ['02-14', '05-20', '09-22'],
  2049: ['02-02', '05-09', '09-11'],
  2050: ['01-23', '05-28', '09-30']
};
/** 배포 시점에 날짜가 정해진 선거일. 그 뒤 정해지는 선거일·임시공휴일은 관리자가 달력에서 더한다. */
const electionDays: Readonly<Record<number, readonly (readonly [string, string])[]>> = {2026: [['06-03', '전국동시지방선거']]};
/** 음력 공휴일 표에 그 해가 있는가(없으면 생성 결과에 보완 안내). */
export const hasHolidayData = (year: number) => !!lunar[year];
/**
 * 그 해 법정 공휴일: 양력 고정 공휴일 + 음력 공휴일(표) + 대체공휴일.
 * 노동절·제헌절은 2026년부터 공휴일이고 대체공휴일도 적용한다.
 */
export function holidaysFor(year: number): readonly (readonly [string, string])[] {
  const out = new Map<string, string>();
  // 같은 날 공휴일이 겹치면 이름을 잇는다(예: 추석·개천절) — 겹친 날은 아래에서 대체공휴일을 하나 준다.
  const set = (d: string, name: string) => out.set(d, out.has(d) ? `${out.get(d)}·${name}` : name);
  const put = (md: string, name: string) => set(`${year}-${md}`, name);
  const around = (md: string) => [-1, 0, 1].map(n => addDays(`${year}-${md}`, n));
  const [seol, buddha, chuseok] = lunar[year] ?? [];
  put('01-01', '신정');
  if (seol) around(seol).forEach((d, i) => set(d, i === 1 ? '설날' : '설날 연휴'));
  put('03-01', '삼일절');
  if (year >= 2026) put('05-01', '노동절');
  put('05-05', '어린이날');
  if (buddha) put(buddha, '부처님오신날');
  put('06-06', '현충일');
  if (year >= 2026) put('07-17', '제헌절');
  put('08-15', '광복절');
  if (chuseok) around(chuseok).forEach((d, i) => set(d, i === 1 ? '추석' : '추석 연휴'));
  put('10-03', '개천절');
  put('10-09', '한글날');
  put('12-25', '성탄절');
  electionDays[year]?.forEach(([d, n]) => put(d, n));
  // 대체공휴일: 설·추석 연휴는 일요일과 겹칠 때, 신정·현충일·선거일을 뺀 나머지는 토·일이거나 다른 공휴일과 겹칠 때 다음 평일.
  const base = [...out.entries()];
  const taken = (d: string) => out.has(d) || [0, 6].includes(dayOf(d).getUTCDay());
  const next = (d: string) => {
    let x = addDays(d, 1);
    while (taken(x)) x = addDays(x, 1);
    return x;
  };
  for (const [d, n] of base) {
    const w = dayOf(d).getUTCDay();
    const clash = n.includes('·');
    const first = n.split('·').pop()!.replace(' 연휴', '');
    const lunarDay = /^(설날|추석)/.test(n) && !clash;
    if (lunarDay ? w === 0 : clash || (!/^(신정|현충일|.*선거)$/.test(n) && (w === 0 || w === 6))) {
      const name = `대체공휴일(${first})`;
      if (![...out.values()].includes(name)) out.set(next(d), name);
    }
  }
  return [...out.entries()].sort(([a], [b]) => a.localeCompare(b));
}
/** 연도 기본 캘린더 생성: 주말 + 법정 공휴일(계산) + 용도별 추가 휴무(금융기관 12-31 등). 만들면 바로 쓰인다(04 U102). */
export function generateCalendar(id: string, year: number, extra: readonly (readonly [string, string])[] = []): BusinessCalendar {
  const hol = new Map([...holidaysFor(year), ...extra].map(([d, n]) => [d, n] as const));
  const days = new Map<string, CalendarDay>();
  for (let d = `${year}-01-01`; d.startsWith(String(year)); d = addDays(d, 1)) {
    const w = dayOf(d).getUTCDay();
    const h = hol.get(d);
    days.set(d, {date: d, kind: h ? 'HOLIDAY' : w === 0 || w === 6 ? 'WEEKEND' : 'BIZ', reason: h || (w === 0 || w === 6 ? '주말' : ''), source: 'AUTO'});
  }
  return {id, year, days};
}
export const isBiz = (cal: BusinessCalendar, d: string) => cal.days.get(d)?.kind === 'BIZ';
export function shiftBiz(cal: BusinessCalendar, d: string, dir: 1 | -1): string | null {
  for (let i = 0, x = d; i < 15; i++, x = addDays(x, dir)) if (isBiz(cal, x)) return x;
  return null;
}
/** 월의 N번째 근무일(n=1 첫, n=-1 마지막). */
export function nthBizDay(cal: BusinessCalendar, y: number, m: number, n: number): string | null {
  const first = `${y}-${pad(m, 2)}-01`;
  const days: string[] = [];
  for (let d = first; d.slice(5, 7) === pad(m, 2); d = addDays(d, 1)) if (isBiz(cal, d)) days.push(d);
  return n > 0 ? days[n - 1] ?? null : days[days.length + n] ?? null;
}

/* ── 7. 스케줄 (§8.11) ─────────────────────────────────────────────────── */

export type CalendarPolicy = 'BIZ_ONLY' | 'HOLIDAY_ONLY' | 'PREV_BIZ' | 'NEXT_BIZ' | 'ANY' | 'SKIP';
export interface ScheduleSpec {
  kind: 'ONCE' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'INTERVAL' | 'CRON' | 'MONTH_END' | 'FIRST_BIZ' | 'LAST_BIZ' | 'NTH_BIZ';
  times?: readonly string[];
  at?: string;
  weekdays?: readonly number[];
  dayOfMonth?: number;
  /** 일정 간격(초). 최소 10초(엔진 계약 core-engine §8.11). */
  intervalSec?: number;
  minute?: number;
  nth?: number;
  cron?: string;
  start?: string;
  end?: string;
  window?: readonly [string, string];
  exclude?: readonly string[];
  calendar?: BusinessCalendar;
  policy?: CalendarPolicy;
}
/** 입력 폼과 미리보기가 같은 주기·간격 검사를 사용한다. */
export function validCron(c: string): boolean {
  return !cronProblem(c);
}
function candidateDay(s: ScheduleSpec, d: string): boolean {
  const date = dayOf(d), dow = date.getUTCDay(), dom = date.getUTCDate();
  const [y, m] = [date.getUTCFullYear(), date.getUTCMonth() + 1];
  switch (s.kind) {
    case 'WEEKLY':
      return (s.weekdays || []).includes(dow);
    case 'MONTHLY':
      // 해당 월에 지정일이 없으면 마지막 날에 한 번 실행한다.
      return dom === s.dayOfMonth || (dom < (s.dayOfMonth ?? 0) && addDays(d, 1).endsWith('-01'));
    case 'MONTH_END':
      return addDays(d, 1).slice(8) === '01';
    case 'FIRST_BIZ':
    case 'LAST_BIZ':
    case 'NTH_BIZ':
      return !!s.calendar && nthBizDay(s.calendar, y, m, s.kind === 'FIRST_BIZ' ? 1 : s.kind === 'LAST_BIZ' ? -1 : s.nth || 1) === d;
    case 'CRON': {
      const [, , , cd, cm, cw] = (s.cron || '').trim().split(/\s+/);
      return cronField(cd, dom, false, 1) && cronField(cm, m, false, 1) && cronField(cw, dow, true);
    }
    default:
      return true;
  }
}
/** 하루 전체의 앞부분을 고정 개수로 자르면 짧은 간격의 오후 회차가 사라진다. 조회 시각·허용 시간대 안에서만 n건을 모은다. */
function timesOf(s: ScheduleSpec, after: string, n: number): string[] {
  const begin = s.window && s.window[0] > after ? s.window[0] : after;
  const end = s.window ? s.window[1] : '23:59:59';
  const allowed = (t: string) => t >= begin && t <= end;
  const clock = (t: number) => `${pad(Math.floor(t / 3600), 2)}:${pad(Math.floor(t / 60) % 60, 2)}${t % 60 ? ':' + pad(t % 60, 2) : ''}`;
  const out: string[] = [];
  if (s.kind === 'INTERVAL') {
    const [hh, mm, ss = 0] = begin.split(':').map(Number);
    const step = Math.max(10, s.intervalSec || 3600);
    for (let t = Math.ceil((hh * 3600 + mm * 60 + ss) / step) * step; t < 86400 && out.length < n; t += step) {
      const time = clock(t);
      if (time > end) break;
      out.push(time);
    }
    return out;
  }
  if (s.kind === 'CRON') {
    const [sec, mi, h] = (s.cron || '').trim().split(/\s+/);
    const seconds = Array.from({length: 60}, (_, i) => i).filter(i => cronField(sec, i));
    for (let hh = 0; hh < 24 && out.length < n; hh++) {
      if (!cronField(h, hh)) continue;
      for (let mm = 0; mm < 60 && out.length < n; mm++) {
        if (!cronField(mi, mm)) continue;
        for (const ss of seconds) {
          const t = clock(hh * 3600 + mm * 60 + ss);
          if (t > end || out.length >= n) return out;
          if (allowed(t)) out.push(t);
        }
      }
    }
    return out;
  }
  const times = s.kind === 'HOURLY' ? Array.from({length: 24}, (_, h) => `${pad(h, 2)}:${pad(s.minute || 0, 2)}`) : s.times || ['00:00'];
  return [...new Set(times)].sort().filter(allowed).slice(0, n);
}

/** 등록된 연도 범위에서 회차를 보정하고 겹치는 예정 시각은 한 번만 표시한다(캘린더에 없는 연도의 회차는 실행하지 않는다). */
export function nextRuns(s: ScheduleSpec, from: string, n: number): string[] {
  const out: string[] = [];
  if (n <= 0 || (s.kind === 'CRON' && !validCron(s.cron || ''))) return out;
  const confirmed = (date: string) => !s.calendar || s.calendar.days.has(date);
  if (s.kind === 'ONCE') {
    const date = s.at?.slice(0, 10);
    return s.at && date && s.at >= from && confirmed(date) && !s.exclude?.includes(date) ? [s.at] : [];
  }
  const policy = s.calendar ? s.policy || 'ANY' : 'ANY';
  const today = from.slice(0, 10);
  // 날짜 보정과 무관한 시각 계산은 첫날·나머지 날 각 한 번으로 제한한다.
  const first = timesOf(s, from.slice(11), n);
  const later = timesOf(s, '00:00', n);
  if (!first.length && !later.length) return out;
  for (let d = today, i = 0; out.length < n && i < 800; d = addDays(d, 1), i++) {
    if (s.end && d > s.end) break;
    if ((s.start && d < s.start) || !confirmed(d) || !candidateDay(s, d)) continue;
    let run: string | null = d;
    if (s.calendar && !['FIRST_BIZ', 'LAST_BIZ', 'NTH_BIZ'].includes(s.kind)) {
      const biz = isBiz(s.calendar, d);
      if (policy === 'BIZ_ONLY' || policy === 'SKIP') run = biz ? d : null;
      else if (policy === 'HOLIDAY_ONLY') run = biz ? null : d;
      else if (policy === 'PREV_BIZ') run = biz ? d : shiftBiz(s.calendar, d, -1);
      else if (policy === 'NEXT_BIZ') run = biz ? d : shiftBiz(s.calendar, d, 1);
    }
    if (!run || run < today || (s.start && run < s.start) || (s.end && run > s.end) || !confirmed(run) || s.exclude?.includes(run)) continue;
    for (const t of run === today ? first : later) {
      const slot = `${run} ${t}`;
      if (out.includes(slot)) continue;
      out.push(slot);
      if (out.length >= n) break;
    }
  }
  return out.sort().slice(0, n);
}
/** 회차 확보(`schedule_fire` INSERT … ON CONFLICT DO NOTHING). 먼저 넣은 노드 하나만 true. */
export function claimSlot(fires: Map<string, string>, scheduleId: string, slot: string, node: string): boolean {
  const k = scheduleId + '|' + slot;
  if (fires.has(k)) return false;
  fires.set(k, node);
  return true;
}

/* ── 8. 실행 요청 통합 판정(스케줄·수동·On-Demand·선행 거래) ───────────── */

export type Overlap = 'SKIP' | 'QUEUE' | 'PARALLEL';
export interface RunBook {
  running: Map<string, string[]>;
  queued: Map<string, string>;
  keys: Set<string>;
}
export const newRunBook = (): RunBook => ({running: new Map(), queued: new Map(), keys: new Set()});
/** 같은 실행 키는 한 번만, 실행 중이면 겹침 정책을 적용한다. 모든 실행 방식이 이 함수 하나를 쓴다. */
export function requestRun(b: RunBook, jobId: string, runKey: string, runId: string, overlap: Overlap, maxParallel = 1): 'STARTED' | 'DUPLICATE' | 'SKIPPED' | 'QUEUED' {
  if (b.keys.has(runKey)) return 'DUPLICATE';
  const cur = b.running.get(jobId) || [];
  if (cur.length) {
    if (overlap === 'SKIP') return 'SKIPPED';
    if (overlap === 'QUEUE') {
      if (b.queued.has(jobId)) return 'SKIPPED';
      b.queued.set(jobId, runId);
      b.keys.add(runKey);
      return 'QUEUED';
    }
    if (cur.length >= maxParallel) return 'SKIPPED';
  }
  b.keys.add(runKey);
  b.running.set(jobId, [...cur, runId]);
  return 'STARTED';
}

/**
 * 외부 On-Demand 멱등 접수. 실행 키 `OND:{Client ID}:{멱등 키}`의 `UQ(job_id, run_key)`와 `request_digest`를 본뜬다(04 U74·U75):
 * 같은 Client·키 → 첫 실행 건, 본문 digest가 다르면 409. 별도 멱등 표는 없다.
 */
export function onDemand(store: Map<string, {hash: string; runId: string}>, clientId: string, key: string, bodyHash: string, newRunId: () => string): {status: 202 | 409; runId?: string} {
  if (!key) return {status: 409};
  const k = clientId + '|' + key;
  const prev = store.get(k);
  if (prev) return prev.hash === bodyHash ? {status: 202, runId: prev.runId} : {status: 409};
  const runId = newRunId();
  store.set(k, {hash: bodyHash, runId});
  return {status: 202, runId};
}

/* ── 9. 선행·후행 거래 (§8.13) ───────────────────────────────────────── */

/** 업무 사이 관계의 순환 참조. 있으면 순환 경로, 없으면 null. */
export function findCycle(edges: Readonly<Record<string, readonly string[]>>): string[] | null {
  const seen = new Set<string>(), stack: string[] = [];
  const visit = (n: string): string[] | null => {
    const at = stack.indexOf(n);
    if (at >= 0) return [...stack.slice(at), n];
    if (seen.has(n)) return null;
    seen.add(n);
    stack.push(n);
    for (const m of edges[n] || []) {
      const c = visit(m);
      if (c) return c;
    }
    stack.pop();
    return null;
  };
  for (const n of Object.keys(edges)) {
    const c = visit(n);
    if (c) return c;
  }
  return null;
}
export function chainDepth(edges: Readonly<Record<string, readonly string[]>>, root: string): number {
  const succ = edges[root] || [];
  return succ.length ? 1 + Math.max(...succ.map(s => chainDepth(edges, s))) : 0;
}
/** 후행 실행 키: (후행 거래, 업무일자, 선행 실행 ID). 같은 선행 결과로 후행이 두 번 돌지 않는다. */
export const successorKey = (job: string, bizDate: string, predecessorRun: string) => `${job}|${bizDate}|${predecessorRun}`;
/** 선행 조건: 같은 업무일자의 결과만 인정한다. */
export function predecessorsMet(results: readonly {job: string; bizDate: string; state: string}[], need: readonly string[], bizDate: string): boolean {
  return need.every(j => results.some(r => r.job === j && r.bizDate === bizDate && r.state === 'SUCCESS'));
}

/* ── 10. 처리 단계 거래 정의 검증(선택적 구성·조건부 필수, §8.0·§8.5) ──────────── */

export interface SqlStage {
  stage: SqlStageCode;
  sql: string;
}
export interface JobDraft {
  type: 'DB_TO_DB' | 'DB_TO_SEND' | 'DB_TO_FILE' | 'FILE_TO_DB' | 'FILE_TO_FILE' | 'TCP_POLLING';
  claimMode: ClaimMode;
  overlap: Overlap;
  maxParallel?: number;
  partitionKey?: string;
  writeBack: boolean;
  recordKey?: string;
  stages: readonly SqlStage[];
  chunk: number;
  maxRecords: number;
}
/** SQL 안전 검사는 제품 공통 규칙(src/shared/config/job-sql.ts)을 그대로 쓴다(검토 모델이 규칙을 복제하지 않는다). */
export const sqlIssue = sharedSqlIssue;
/** 저장 전 정의 검증. 쓰지 않는 단계·옵션은 요구하지 않는다. */
export function validateJob(d: JobDraft): string[] {
  const e: string[] = [];
  const has = (s: SqlStage['stage']) => d.stages.some(x => x.stage === s);
  const dbSrc = d.type.startsWith('DB_');
  const dbTgt = d.type === 'DB_TO_DB' || d.type === 'FILE_TO_DB';
  if (dbSrc && !has('QUERY')) e.push('DB 조회 거래는 SRC 조회 SQL이 필요합니다.');
  if (dbTgt && !has('APPLY')) e.push('DB 반영 거래는 TGT 반영 SQL이 필요합니다.');
  if (!dbSrc && (has('QUERY') || has('CLAIM'))) e.push('파일·Polling 원천에는 SRC 조회·선점 SQL을 쓰지 않습니다.');
  if (!dbTgt && has('APPLY')) e.push('DB 반영이 없는 업무에는 TGT 반영 SQL을 쓰지 않습니다.');
  if ((has('POST_OK') || has('POST_FAIL')) && !d.writeBack) e.push('정상·실패 후행 SQL은 결과 반영을 켤 때만 씁니다.');
  if (d.writeBack && !d.recordKey) e.push('결과 반영을 쓰면 레코드 식별 열이 필요합니다(조회 순서로 잇지 않음).');
  if (dbSrc && ['CONDITIONAL_UPDATE', 'STATUS'].includes(d.claimMode) && !has('CLAIM')) e.push('조건부 UPDATE·상태값 선점은 작업 선점 SQL이 필요합니다.');
  if (d.claimMode === 'ROW_LOCK' && has('CLAIM')) e.push('Row Lock은 엔진이 조회에 잠금 절을 붙입니다. 작업 선점 SQL을 끄세요.');
  if (d.overlap === 'PARALLEL') {
    if (!d.maxParallel || d.maxParallel < 2 || d.maxParallel > 8) e.push('병렬 실행은 최대 동시 실행 수 2~8이 필요합니다.');
    if (!d.partitionKey) e.push('병렬 실행은 작업 범위 분리 키가 필요합니다.');
    if (dbSrc && d.claimMode === 'NONE') e.push('병렬 실행에는 작업 선점이 필요합니다.');
  }
  if (!(d.chunk >= 1 && d.chunk <= 5000)) e.push('청크 크기는 1~5,000입니다.');
  if (!(d.maxRecords >= 1 && d.maxRecords <= 1000000)) e.push('실행당 최대 건수는 1~1,000,000입니다.');
  for (const s of d.stages) {
    const issue = sqlIssue(s.stage, s.sql);
    if (issue) e.push(`${stageLabel[s.stage]}: ${issue}`);
  }
  return e;
}
export const stageLabel = sqlStageLabel;

/* ── 11. 파일 로그 수준·줄 형식 (§8.17) ─────────────────────────────────── */

export type Level = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';
const rank: Readonly<Record<Level, number>> = {ERROR: 0, WARN: 1, INFO: 2, DEBUG: 3};
/** 실효 수준: 업무 진단 > Adapter 재정의 > 환경 공통. DEBUG 종료 시각이 지나면 이전 수준으로 돌아간다(노드가 스스로 판정). */
export function effectiveLevel(o: {env: Level; adapter?: {level: Level; until?: number; previous?: Level}; job?: {level: Level; until?: number}}, now: number): {level: Level; source: string} {
  if (o.job && (!o.job.until || o.job.until > now)) return {level: o.job.level, source: '업무 진단'};
  if (o.adapter) {
    if (o.adapter.until && o.adapter.until <= now) return {level: o.adapter.previous || o.env, source: '종료 시각 경과 · 자동 복귀'};
    return {level: o.adapter.level, source: 'Adapter'};
  }
  return {level: o.env, source: '환경 공통'};
}
export const enabled = (want: Level, effective: Level) => rank[want] <= rank[effective];
export interface TxContext {
  tx: string;
  ext?: string;
  exec?: string;
  parent?: string;
  origin?: string;
  adapter?: string;
}
/**
 * 표준 로그 줄. 거래 문맥이 있으면 TX=는 항상 들어간다(수준과 무관). 메시지는 수준이 켜졌을 때만 만든다(지연 생성).
 * 거래가 없는 사건은 `INST=`·`EVT=`만 쓴다(허위 거래 ID 금지).
 */
export function logLine(at: string, level: Level, effective: Level, ctx: TxContext | {inst: string; evt: string}, stage: string, build: () => string): string | null {
  if (!enabled(level, effective)) return null;
  const head =
    'tx' in ctx
      ? [`TX=${ctx.tx}`, ctx.ext && `EXT=${ctx.ext}`, ctx.exec && `EXEC=${ctx.exec}`, ctx.parent && `PARENT=${ctx.parent}`, ctx.origin && `ORIGIN=${ctx.origin}`, ctx.adapter && `ADP=${ctx.adapter}`]
      : [`INST=${ctx.inst}`, `EVT=${ctx.evt}`];
  return [at, level, ...head.filter(Boolean), `STAGE=${stage}`, build()].join(' ');
}
/** 표준 단계 코드(로그 STAGE=). 핵심 엔진 설계 §로그 표준 줄 형식과 같은 목록·순서(거래 단계 → 실행 단계)를 쓴다. */
export const stageCodes = [
  'SRC_RECEIVE', 'ROUTE', 'ADMIT', 'AUTH', 'CONTROL', 'EXTRACT', 'VALIDATE', 'VIRTUAL', 'ASSIGN', 'TARGET', 'INTENT',
  'TGT_SEND', 'TGT_RECEIVE', 'RESPONSE', 'FINAL', 'COMPLETE',
  'RUN_START', 'CALENDAR', 'PREDECESSOR', 'RUN_CLAIM', 'PRE_SQL', 'WORK_CLAIM', 'SRC_QUERY', 'TGT_APPLY', 'TGT_COMMIT',
  'SRC_RESULT_UPDATE', 'POST_SQL', 'FILE_SCAN', 'FILE_CHECK', 'FILE_TRANSFER', 'FILE_FINALIZE', 'CHK_CREATE', 'SOURCE_ARCHIVE',
  'RECOVERY', 'RUN_END'
] as const;

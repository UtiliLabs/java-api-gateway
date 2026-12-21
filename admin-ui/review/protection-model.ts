/** C261: 순수 설계 시뮬레이터. 실제 실행/권위/운영 모듈에 포함하지 않는다. */
export type State = 'NORMAL' | 'WARN' | 'LIMIT' | 'OPEN' | 'RECOVERING';
export const validState = (state: unknown): state is State =>
  ['NORMAL', 'WARN', 'LIMIT', 'OPEN', 'RECOVERING'].includes(state as string);
export type Scope = 'CLIENT' | 'SRC' | 'API' | 'ENDPOINT' | 'TGT' | 'GROUP' | 'CONSUMER' | 'AUX' | 'NODE';
export interface Policy {
  minimum: number;
  ttl: number;
  dwell: number;
  warn: number;
  limit: number;
  open: number;
  recover: number;
  probeLimit: number;
  step: number;
  maximum: number;
}
export interface Status {
  state: State;
  since: number;
  budget: number;
  lastSample: number;
  recoveryEpoch: number;
  rampAt: number;
  stableSince?: number | null;
}
export interface Sample {
  at: number;
  count: number;
  pressure: number;
  critical: boolean;
  owned: boolean;
  probeSuccess: boolean;
  probeCount: number;
  epoch: number;
  source?: 'OBSERVATION' | 'PROBE' | 'HARD_CAP';
}
export function validPolicy(p: Policy) {
  return (
    Object.values(p).every(Number.isSafeInteger) &&
    p.minimum > 0 &&
    p.ttl > 0 &&
    p.dwell > 0 &&
    p.recover >= 0 &&
    p.recover < p.warn &&
    p.warn < p.limit &&
    p.limit < p.open &&
    p.open <= 100 &&
    p.probeLimit > 0 &&
    p.step > 0 &&
    p.maximum >= p.probeLimit
  );
}
export function transition(s: Status, o: Sample, p: Policy, now: number): Status {
  if (
    !validState(s.state) ||
    !validPolicy(p) ||
    typeof o.critical !== 'boolean' ||
    typeof o.owned !== 'boolean' ||
    typeof o.probeSuccess !== 'boolean' ||
    ![now, o.at, o.count, o.pressure, o.probeCount, o.epoch].every(Number.isSafeInteger) ||
    o.at > now ||
    o.at <= s.lastSample ||
    now - o.at > p.ttl ||
    o.count < 0 ||
    o.pressure < 0 ||
    o.pressure > 100 ||
    o.probeCount < 0 ||
    !o.owned
  )
    return s;
  // Legacy callers in the offline model infer a source only from the existing evidence fields.
  // Product authority must identify the actual source and validate scope/boot/epoch before entry.
  const source = o.source ?? (o.probeCount > 0 ? 'PROBE' : o.critical ? 'HARD_CAP' : 'OBSERVATION');
  if (
    !['OBSERVATION', 'PROBE', 'HARD_CAP'].includes(source) ||
    (source === 'PROBE' && (s.state !== 'RECOVERING' || o.epoch !== s.recoveryEpoch))
  )
    return s;
  if (source === 'HARD_CAP' && !o.critical) return s;
  const low = o.count >= p.minimum && o.pressure <= p.recover;
  const stable = low ? (s.stableSince != null && o.at - s.lastSample <= p.ttl ? s.stableSince : o.at) : null;
  const set = (state: State, budget: number, epoch = s.recoveryEpoch): Status => ({
    state,
    since: state === s.state ? s.since : now,
    budget,
    lastSample: o.at,
    recoveryEpoch: epoch,
    rampAt: state === s.state ? s.rampAt : now,
    stableSince: state === s.state ? stable : null
  });
  if (o.critical) return set('OPEN', 0);
  // A current probe failure may stop recovery immediately; old probes are rejected above.
  if (source === 'PROBE' && !o.probeSuccess && o.probeCount > 0) return set('OPEN', 0);
  if (o.count < p.minimum) return s.stableSince == null ? s : {...s, lastSample: o.at, stableSince: null};
  if (o.pressure >= p.open) return set('OPEN', 0);
  // OPEN dwell authorizes bounded probes, not unrestricted business traffic.
  if (s.state === 'OPEN')
    return now - s.since >= p.dwell && low ? set('RECOVERING', p.probeLimit, s.recoveryEpoch + 1) : set('OPEN', 0);
  if (s.state === 'RECOVERING') {
    if (o.pressure >= p.limit) return set('OPEN', 0);
    if (source !== 'PROBE' || !o.probeSuccess || o.probeCount < p.minimum || now - s.rampAt < p.dwell || !low)
      return set('RECOVERING', s.budget);
    const budget = Math.min(p.maximum, s.budget + p.step);
    return {...set(budget === p.maximum ? 'NORMAL' : 'RECOVERING', budget, s.recoveryEpoch + 1), rampAt: now};
  }
  if (o.pressure >= p.limit) return set('LIMIT', Math.max(1, Math.min(s.budget, p.probeLimit)));
  if (o.pressure >= p.warn) return s.state === 'LIMIT' ? set('LIMIT', s.budget) : set('WARN', p.maximum);
  // WARN/LIMIT release requires a continuous low-pressure observation interval, not merely age of state.
  if (
    (s.state === 'WARN' || s.state === 'LIMIT') &&
    stable !== null &&
    o.at - stable >= p.dwell &&
    now - s.since >= p.dwell
  )
    return set('NORMAL', p.maximum);
  return set(s.state, s.budget);
}
export interface Constraint {
  key: string;
  state: State;
  manual: boolean;
  security: boolean;
  fence: boolean;
  known: boolean;
  budget: number;
  used: number;
}
/** 各 scope의 실제 적용 범위는 컴파일된 신뢰된 route 관계만 사용. UNKNOWN 원격 점유는 used에 포함. */
export const validConstraint = (c: Constraint | undefined): c is Constraint =>
  !!c &&
  validState(c.state) &&
  typeof c.known === 'boolean' &&
  typeof c.manual === 'boolean' &&
  typeof c.security === 'boolean' &&
  typeof c.fence === 'boolean' &&
  Number.isSafeInteger(c.budget) &&
  c.budget >= 0 &&
  Number.isSafeInteger(c.used) &&
  c.used >= 0;
export function admit(
  keys: readonly string[],
  constraints: readonly Constraint[]
): {allowed: boolean; blocked: string[]} {
  const blocked: string[] = [];
  if (!keys.length) return {allowed: false, blocked: ['UNRESOLVED_ROUTE']};
  for (const k of new Set(keys)) {
    const matches = constraints.filter(x => x.key === k);
    const c = matches[0];
    if (
      matches.length !== 1 ||
      !validConstraint(c) ||
      !c.known ||
      c.manual ||
      c.security ||
      !c.fence ||
      !['NORMAL', 'WARN', 'LIMIT', 'RECOVERING'].includes(c.state) ||
      !Number.isSafeInteger(c.used) ||
      !Number.isSafeInteger(c.budget) ||
      c.used < 0 ||
      c.budget <= 0 ||
      c.used >= c.budget
    )
      blocked.push(k);
  }
  return {allowed: blocked.length === 0, blocked};
}
export type Resource = 'worker' | 'queue' | 'heap' | 'direct' | 'socket' | 'db' | 'disk' | 'handshake';
export type Vector = Record<Resource, number>;
/** 한 노드에서 자원별 보호 예약을 침범하지 않는 원자적 admission의 산술 모델. 실물 예약/CAS 아님. */
export function fits(
  total: Vector,
  used: Vector,
  request: Vector,
  reserve: Vector,
  businessReserve: Vector,
  priority: 'BUSINESS' | 'AUX' | 'RECOVERY'
): boolean {
  return (['worker', 'queue', 'heap', 'direct', 'socket', 'db', 'disk', 'handshake'] as Resource[]).every(
    k =>
      [total[k], used[k], request[k], reserve[k], businessReserve[k]].every(v => Number.isSafeInteger(v) && v >= 0) &&
      reserve[k] + businessReserve[k] <= total[k] &&
      used[k] <= total[k] &&
      request[k] <=
        total[k] - used[k] - (priority === 'RECOVERY' ? 0 : reserve[k]) - (priority === 'AUX' ? businessReserve[k] : 0)
  );
}
export type Dispatch = 'NOT_SENT' | 'SENT' | 'UNKNOWN' | 'REMOTE_DONE';
export function cleanup(
  dispatch: Dispatch,
  localClosed: boolean,
  evidence: boolean,
  retryAuthorized = false,
  deadlineRemaining = false
) {
  return {
    localReturned: localClosed,
    remoteReturnable: evidence && (dispatch === 'NOT_SENT' || dispatch === 'REMOTE_DONE'),
    autoResend: dispatch === 'NOT_SENT' && evidence && retryAuthorized && deadlineRemaining
  };
}
export type Outcome =
  'BUSINESS_ERROR' | 'TRANSPORT_FAILURE' | 'TIMEOUT' | 'POOL_SATURATION' | 'UNKNOWN' | 'AUTH_DENY' | 'SUCCESS';
export function countsTowardTargetFailure(outcome: Outcome) {
  return outcome === 'TRANSPORT_FAILURE' || outcome === 'TIMEOUT';
}
/** Stale observations cannot relax gates; valid authority and hard limits must still hold. */
export function conservativeBudget(
  s: Status,
  now: number,
  ttl: number,
  approvedHard: number,
  staleCap: number,
  authorityValid: boolean
): number {
  if (
    authorityValid !== true ||
    !validState(s.state) ||
    s.state === 'OPEN' ||
    ![now, ttl, approvedHard, staleCap, s.lastSample, s.budget].every(Number.isSafeInteger) ||
    ttl <= 0 ||
    approvedHard < 0 ||
    staleCap < 0 ||
    s.budget < 0 ||
    s.lastSample < 0 ||
    now < s.lastSample
  )
    return 0;
  return Math.min(s.budget, approvedHard, now - s.lastSample > ttl ? staleCap : approvedHard);
}

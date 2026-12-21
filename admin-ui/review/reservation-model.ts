/** C261 A단계 순차 oracle. 실제 자원 할당/CAS/DB 권위 아님. 제품 번들에 포함 금지. */
import {Constraint, validConstraint} from './protection-model';
export const axes = [
  'worker',
  'queue',
  'heap',
  'direct',
  'socket',
  'stream',
  'handshake',
  'timer',
  'targetPool',
  'db',
  'disk',
  'diskIO',
  'fd'
] as const;
export type Axis = (typeof axes)[number];
export type Budget = Record<Axis, number>;
export type Lane = 'BUSINESS' | 'AUX' | 'RECOVERY';
const lanes: Lane[] = ['BUSINESS', 'AUX', 'RECOVERY'];
export const vector = (n = 0): Budget => Object.fromEntries(axes.map(k => [k, n])) as Budget;
const safe = (n: number) => Number.isSafeInteger(n) && n >= 0;
const valid = (v: Budget) => !!v && axes.every(k => safe(v[k]));
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)); // oracle only, not product hot path
export interface Profile {
  total: Budget;
  reserve: Record<Lane, Budget>;
  maximum: Record<Lane, Budget>;
  queuePerScope: number;
  maxScopes: number;
  maxOwners: number;
  maxKeysPerRoute: number;
  ownerMaximum: Record<Lane, number>;
  scopeMaximum: Record<Lane, number>;
}
export interface Work {
  id: string;
  scope: string;
  lane: Lane;
  keys: readonly string[];
  deadline: number;
  wait: Budget;
  run: Budget;
}
interface Ticket {
  work: Work;
  phase: 'WAIT' | 'RUN';
  held: Budget;
  token: number;
  dispatched: boolean;
}
/** Compile on activation/observation update, not per request. Caller supplies trusted route and current authority. */
export function indexConstraints(rows: readonly Constraint[], max: number): ReadonlyMap<string, Readonly<Constraint>> {
  if (!safe(max) || rows.length > max) throw Error('STATE_LIMIT');
  const m = new Map<string, Readonly<Constraint>>();
  for (const c of rows) {
    if (!c.key || m.has(c.key)) throw Error('AMBIGUOUS_SCOPE');
    m.set(c.key, Object.freeze({...c}));
  }
  return m;
}
export class ReservationModel {
  private readonly profile: Profile;
  private tickets = new Map<string, Ticket>();
  private order: string[] = [];
  private lastScope: string | null = null;
  private sequence = 0;
  private used = vector();
  private byLane = {BUSINESS: vector(), AUX: vector(), RECOVERY: vector()};
  private owners = {BUSINESS: 0, AUX: 0, RECOVERY: 0};
  private scopeCounts = {BUSINESS: 0, AUX: 0, RECOVERY: 0};
  private scopes = new Map<string, number>();
  private running = new Map<string, number>();
  private queued = new Map<string, number>();
  constructor(p: Profile) {
    if (
      !valid(p.total) ||
      !lanes.every(l => valid(p.reserve[l]) && valid(p.maximum[l])) ||
      ![p.queuePerScope, p.maxScopes, p.maxOwners, p.maxKeysPerRoute].every(v => safe(v) && v > 0) ||
      !lanes.every(
        l => safe(p.ownerMaximum[l]) && p.ownerMaximum[l] > 0 && safe(p.scopeMaximum[l]) && p.scopeMaximum[l] > 0
      ) ||
      lanes.reduce((n, l) => n + p.ownerMaximum[l], 0) > p.maxOwners ||
      lanes.reduce((n, l) => n + p.scopeMaximum[l], 0) > p.maxScopes ||
      !axes.every(
        k =>
          lanes.reduce((s, l) => s + p.reserve[l][k], 0) <= p.total[k] &&
          lanes.every(l => p.reserve[l][k] <= p.maximum[l][k] && p.maximum[l][k] <= p.total[k])
      )
    )
      throw Error('INVALID_PROFILE');
    this.profile = copy(p);
  }
  snapshot() {
    return {
      byLane: copy(this.byLane),
      total: copy(this.used),
      owners: this.tickets.size,
      waiting: this.order.length,
      scopeCount: this.scopes.size,
      runningKeys: this.running.size
    };
  }
  private scope(w: Work) {
    return w.lane + '\u0000' + w.scope;
  }
  private change(map: Map<string, number>, key: string, delta: number) {
    const n = (map.get(key) || 0) + delta;
    if (n < 0) throw Error('INVARIANT');
    if (n === 0) map.delete(key);
    else map.set(key, n);
  }
  private account(t: Ticket, sign: number) {
    for (const k of axes) {
      this.used[k] += sign * t.held[k];
      this.byLane[t.work.lane][k] += sign * t.held[k];
    }
    if (t.phase === 'RUN') for (const k of t.work.keys) this.change(this.running, k, sign);
    else this.change(this.queued, this.scope(t.work), sign);
  }
  private can(lane: Lane, request: Budget, remove?: Ticket) {
    if (!valid(request)) return false;
    const p = this.profile;
    return axes.every(k => {
      const credit = remove?.held[k] || 0;
      const own = this.byLane[lane][k] - credit;
      const after = own + request[k];
      const protectedOther = lanes
        .filter(l => l !== lane)
        .reduce((n, l) => n + Math.max(0, p.reserve[l][k] - this.byLane[l][k]), 0);
      return (
        safe(after) && after <= p.maximum[lane][k] && request[k] <= p.total[k] - this.used[k] + credit - protectedOther
      );
    });
  }
  private validWork(w: Work, now: number) {
    return (
      !!w.id &&
      w.id.length <= 256 &&
      !!w.scope &&
      w.scope.length <= 256 &&
      lanes.includes(w.lane) &&
      safe(now) &&
      safe(w.deadline) &&
      now < w.deadline &&
      valid(w.wait) &&
      valid(w.run) &&
      w.keys.length > 0 &&
      w.keys.length <= this.profile.maxKeysPerRoute &&
      new Set(w.keys).size === w.keys.length &&
      w.keys.includes(w.scope) &&
      w.keys.every(k => !!k && k.length <= 256) &&
      axes.every(k => ['queue', 'heap', 'direct', 'disk'].includes(k) || w.wait[k] === 0) &&
      w.run.queue === 0 &&
      axes.some(k => w.run[k] > 0)
    );
  }
  private permitted(w: Work, cs: ReadonlyMap<string, Readonly<Constraint>>, alreadyHeld = false) {
    return w.keys.every(k => {
      const c = cs.get(k);
      if (
        !validConstraint(c) ||
        !c.known ||
        c.manual ||
        c.security ||
        !c.fence ||
        !['NORMAL', 'WARN', 'LIMIT', 'RECOVERING'].includes(c.state) ||
        !safe(c.used) ||
        !safe(c.budget) ||
        c.budget === 0
      )
        return false;
      const used = c.used + (this.running.get(k) || 0);
      return safe(used) && (alreadyHeld ? used <= c.budget : used < c.budget);
    });
  }
  private capacity(w: Work) {
    if (
      this.tickets.has(w.id) ||
      this.tickets.size >= this.profile.maxOwners ||
      this.sequence >= Number.MAX_SAFE_INTEGER ||
      this.owners[w.lane] >= this.profile.ownerMaximum[w.lane]
    )
      return false;
    const k = this.scope(w);
    if (this.scopes.has(k)) return true;
    return this.scopeCounts[w.lane] < this.profile.scopeMaximum[w.lane];
  }
  private insert(w: Work, phase: Ticket['phase'], held: Budget) {
    const t: Ticket = {work: copy(w), phase, held: copy(held), token: ++this.sequence, dispatched: false};
    this.tickets.set(w.id, t);
    this.owners[w.lane]++;
    if (!this.scopes.has(this.scope(w))) this.scopeCounts[w.lane]++;
    this.change(this.scopes, this.scope(w), 1);
    this.account(t, 1);
    return t.token;
  }
  /** No queue on immediately admitted work; route index built outside request path. */
  tryRun(w: Work, now: number, cs: ReadonlyMap<string, Readonly<Constraint>>): number | null {
    if (
      !this.validWork(w, now) ||
      !this.capacity(w) ||
      !this.permitted(w, cs) ||
      !this.can(w.lane, w.run) ||
      (this.queued.get(this.scope(w)) || 0) > 0
    )
      return null;
    return this.insert(w, 'RUN', w.run);
  }
  enqueue(w: Work, now: number, cs: ReadonlyMap<string, Readonly<Constraint>>): number | null {
    if (
      !this.validWork(w, now) ||
      w.wait.queue !== 1 ||
      !this.capacity(w) ||
      w.keys.some(k => {
        const c = cs.get(k);
        return (
          !validConstraint(c) || !c.known || c.manual || c.security || !c.fence || c.state === 'OPEN' || c.budget === 0
        );
      }) ||
      (this.queued.get(this.scope(w)) || 0) >= this.profile.queuePerScope ||
      !this.can(w.lane, w.wait)
    )
      return null;
    const token = this.insert(w, 'WAIT', w.wait);
    this.order.push(w.id);
    return token;
  }
  /** Sequential atomic transition; failure leaves wait ticket and accounting intact. */
  private start(id: string, now: number, cs: ReadonlyMap<string, Readonly<Constraint>>): boolean {
    const t = this.tickets.get(id);
    if (
      !t ||
      t.phase !== 'WAIT' ||
      !safe(now) ||
      now >= t.work.deadline ||
      !this.permitted(t.work, cs) ||
      !this.can(t.work.lane, t.work.run, t)
    )
      return false;
    this.account(t, -1);
    t.phase = 'RUN';
    t.held = copy(t.work.run);
    this.account(t, 1);
    this.order = this.order.filter(x => x !== id);
    return true;
  }
  /** Bounded maintenance pass: only the current WAIT owner with local-close proof releases resources. */
  expire(now: number, closed: readonly {id: string; token: number; localClosed: boolean}[]): number {
    if (!safe(now) || !Array.isArray(closed) || closed.length > this.profile.maxOwners) return 0;
    let count = 0;
    for (const e of closed) {
      if (!e || e.localClosed !== true) continue;
      const t = this.tickets.get(e.id);
      if (t && t.phase === 'WAIT' && t.work.deadline <= now && this.cancel(e.id, e.token, true)) count++;
    }
    return count;
  }
  /** Oracle scheduler only: bounded queue scan, FIFO per lane/scope, rotate eligible heads. Never in normal fast path. */
  next(now: number, cs: ReadonlyMap<string, Readonly<Constraint>>): {id: string; token: number} | null {
    if (!safe(now)) return null;
    const heads = new Map<string, string>();
    for (const id of this.order) {
      const t = this.tickets.get(id)!;
      const scope = this.scope(t.work);
      if (!heads.has(scope)) heads.set(scope, id);
    }
    const choices = Array.from(heads.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    if (!choices.length) return null;
    const n = choices.length;
    const after = this.lastScope === null ? 0 : choices.findIndex(([scope]) => scope > this.lastScope!);
    const start = after < 0 ? 0 : after;
    for (let i = 0; i < n; i++) {
      const [scope, id] = choices[(start + i) % n];
      if (this.start(id, now, cs)) {
        this.lastScope = scope;
        return {id, token: this.tickets.get(id)!.token};
      }
    }
    return null;
  }
  /** Last local gate before dispatch; remote lease/strict global authority are separate mandatory gates. */
  dispatch(id: string, token: number, now: number, cs: ReadonlyMap<string, Readonly<Constraint>>): boolean {
    const t = this.tickets.get(id);
    if (
      !t ||
      t.token !== token ||
      t.phase !== 'RUN' ||
      t.dispatched ||
      !safe(now) ||
      now >= t.work.deadline ||
      !this.permitted(t.work, cs, true)
    )
      return false;
    t.dispatched = true;
    return true;
  }
  private remove(t: Ticket) {
    this.account(t, -1);
    this.owners[t.work.lane]--;
    this.change(this.scopes, this.scope(t.work), -1);
    if (!this.scopes.has(this.scope(t.work))) this.scopeCounts[t.work.lane]--;
    this.tickets.delete(t.work.id);
  }
  cancel(id: string, token: number, localClosed: boolean): boolean {
    const t = this.tickets.get(id);
    if (!t || t.token !== token || t.phase !== 'WAIT' || localClosed !== true) return false;
    this.remove(t);
    this.order = this.order.filter(x => x !== id);
    return true;
  }
  release(id: string, token: number, localClosed: boolean): boolean {
    const t = this.tickets.get(id);
    if (!t || t.token !== token || t.phase !== 'RUN' || localClosed !== true) return false;
    this.remove(t);
    return true;
  }
}

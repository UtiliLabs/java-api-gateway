import {TlsPolicy, validateTls, validateApiSecurity} from './tls-policy';
import {adapterSystem} from '../src/shared/config/id-standards';
import {RuntimeMode, VirtualAuthority, validateVirtual} from './virtual-response-model';
import {apiReferenceTables} from './api-references';
import {policySeed} from './detail-store';
/** 단계 A UI 설계 대역. 실제 DTO/권위/성능 구현이 아니다. */
import {
  Protocol,
  isProtocol,
  MessagingFields,
  ApiRouteDraft,
  validateRoute,
  routeConflict,
  topicNames,
  validateMessaging, apiSourceIds, defaultMessaging} from './messaging-model';
import {fixtures} from './fixtures';
import {PolicyDraft, isPolicy, validatePolicy} from './policy-review-model';
export const releaseRoutes = [
  'adapters',
  'adapters-tgt',
  'apis',
  'auth-policies',
  'scopes',
  'clients',
  'notifications',
  'notification-recipients',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'response-mapping',
  'traffic-control',
  'communication-policies',
  'common-codes',
  'common-messages',
  'log-settings',
  'log-settings-file'
] as const;
export type Mode = '상속' | '승인 필수' | '승인 생략';
export type Env = '개발' | '검증' | '운영';
export type NodeState = '정상' | '장애' | '동기화 대기' | '점검';
export interface NodeSample {
  registeredMode?: RuntimeMode;
  runtimeMode?: RuntimeMode;
  modeTrusted?: boolean;
  id: string;
  boot: number;
  state: NodeState;
  capacity: number;
}
export interface Candidate {
  target: boolean;
  stage: '저장' | '승인 대기' | '승인 완료' | '시스템 승인' | '폐기 승인 완료' | '폐기 시스템 승인';
  retire?: boolean;
  name?: string;
  changeReason?: string;
  /** 공통 정책 변경으로 함께 재승인되는 API 후보이면 원인 설정 ID(operational-ui-contract AP: 영향 API 일괄 재승인). */
  reapprovalOf?: string;
  /** 승인 신청한 로그인 ID(본인 승인 금지 판정, 04 U52). */
  requestedBy?: string;
  /** 결정한 로그인 ID. */
  approvedBy?: string;
  /** 시스템 관리자가 저장과 함께 바로 승인한 건(이력 '즉시 승인', 04 U54). */
  instant?: boolean;
  policy?: PolicyDraft;
  adapter?: AdapterConfig;
  api?: ApiRouteDraft;
}
export interface AdapterConfig {
  autoProtection?: 'INHERIT' | 'MONITOR' | 'AUTO';
  tls?: TlsPolicy;
  protocol?: Protocol;
  messaging?: MessagingFields;
  id: string;
  name: string;
  endpoint: string;
  inherit: boolean;
  limit: string;
  policy: string;
  level: string;
  mode: '등록' | '수정' | '복사등록';
}
export interface Item {
  displaySource?: readonly string[];
  route: string;
  id: string;
  name: string;
  enabled: boolean;
  rev: number;
  refs: number;
  hold: number;
  protected: boolean;
  retired: boolean;
  policy?: PolicyDraft;
  adapter?: AdapterConfig;
  api?: ApiRouteDraft;
  candidate?: Candidate;
  acks: Record<string, string>;
}
/** Only typed adapters or exact, read-only original HTTP display samples have a known family. */
export function adapterFamily(i: Item | undefined): Protocol | undefined {
  if (!i || !['adapters', 'adapters-tgt'].includes(i.route)) return undefined;
  if (i.adapter) return isProtocol(i.adapter.protocol) ? i.adapter.protocol : undefined;
  const r = fixtures[i.route]?.find(r => r[0] === i.id);
  return r && i.displaySource && r.length === i.displaySource.length && r.every((v, j) => v === i.displaySource![j])
    ? 'HTTP'
    : undefined;
}
export const key = (route: string, id: string) => route + '|' + id;
export const ack = (n: NodeSample, rev: number) => `${n.boot}:${rev}`;
export const normalNodes = (): NodeSample[] => [
  {id: 'JAG-01', boot: 1, state: '정상', capacity: 60},
  {id: 'JAG-02', boot: 1, state: '정상', capacity: 60},
  {id: 'JAG-03', boot: 1, state: '정상', capacity: 40}
];
export const policyKey = (route: string) =>
  route === 'adapters-tgt' ? 'adapters' : route === 'log-settings-file' ? 'log-settings' : route;
export const effectiveMode = (env: Env, modes: Record<string, Mode>, route: string): Mode => {
  if (!['개발', '검증', '운영'].includes(env)) throw Error('승인 대상 환경 확인 필요');
  const k = env + '|' + policyKey(route),
    m = modes[k];
  if (Object.prototype.hasOwnProperty.call(modes, k) && !['상속', '승인 필수', '승인 생략'].includes(m))
    throw Error('승인 정책 확인 필요');
  return m && m !== '상속' ? m : env === '운영' ? '승인 필수' : '승인 생략';
};
export const candidatesReady = (c?: Candidate) =>
  !!c &&
  typeof c.target === 'boolean' &&
  (c.retire === undefined || typeof c.retire === 'boolean') &&
  (c.retire === true
    ? c.target === false && ['폐기 승인 완료', '폐기 시스템 승인'].includes(c.stage)
    : ['승인 완료', '시스템 승인'].includes(c.stage));
/** 원문 01 §3.2 / 02 공통 동기화: 명시 선택은 전건 검증, 메뉴/전체는 승인 완료 후보만. */
export const syncScope = (
  items: Record<string, Item>,
  scope: 'OBJECT' | 'DOMAIN' | 'ALL',
  route: string,
  selected: string[]
) => {
  if (
    !['OBJECT', 'DOMAIN', 'ALL'].includes(scope) ||
    !Array.isArray(selected) ||
    selected.some(k => typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(items, k)) ||
    new Set(selected).size !== selected.length
  )
    throw Error('동기화 범위 또는 선택 대상 확인 실패');
  if (scope === 'OBJECT') return {ids: withBundle(items, [...selected]), excluded: [] as string[]};
  if (scope === 'DOMAIN' && !releaseRoutes.includes(route as (typeof releaseRoutes)[number]))
    throw Error('동기화 메뉴 확인 실패');
  const candidates = Object.keys(items).filter(
    k => !!items[k].candidate && (scope === 'ALL' || items[k].route === route)
  );
  return {
    ids: withBundle(items, candidates.filter(k => candidatesReady(items[k].candidate))),
    excluded: candidates.filter(k => !candidatesReady(items[k].candidate))
  };
};
/**
 * 영향 API 재승인 묶음을 같은 적용 단위로 합친다. 원인 설정을 고르면 함께 재승인된 API가,
 * 재승인 API를 고르면 원인 설정이 따라온다. 한쪽만 적용되어 API와 정책 revision이 어긋나는 것을 막는다.
 */
export const withBundle = (items: Record<string, Item>, ids: string[]) => {
  const out = [...ids];
  for (let n = 0; n < out.length; n++) {
    const i = items[out[n]];
    if (!i?.candidate) continue;
    for (const [k, x] of Object.entries(items)) {
      const related =
        (x.candidate?.reapprovalOf === i.id && x.route === 'apis') ||
        (!!i.candidate.reapprovalOf && x.id === i.candidate.reapprovalOf && x.route !== 'apis' && !!x.candidate);
      if (related && !out.includes(k) && candidatesReady(x.candidate)) out.push(k);
    }
  }
  return out;
};
export function validNodes(nodes: NodeSample[]): boolean {
  return (
    Array.isArray(nodes) &&
    nodes.every(
      n =>
        n &&
        typeof n.id === 'string' &&
        n.id.trim() === n.id &&
        n.id.length > 0 &&
        Number.isSafeInteger(n.boot) &&
        n.boot > 0 &&
        ['정상', '장애', '동기화 대기', '점검'].includes(n.state) &&
        Number.isSafeInteger(n.capacity) &&
        n.capacity >= 0
    ) &&
    new Set(nodes.map(n => n.id)).size === nodes.length
  );
}
export const syncState = (i: Item, nodes: NodeSample[]) =>
  !i.rev
    ? '미적용'
    : !nodes.length
      ? '대상 서버 없음'
      : !validNodes(nodes)
        ? '미확인'
        : nodes.every(n => (n.state === '정상' || n.state === '점검') && i.acks[n.id] === ack(n, i.rev))
          ? '적용 완료'
          : nodes.some(n => (n.state === '정상' || n.state === '점검') && i.acks[n.id] === ack(n, i.rev))
            ? '부분 적용'
            : '미확인';
/** 정상 최신 노드는 재적재 대상이 아니다. 장애는 복구 후에만 가능. */
export const canResync = (n: NodeSample | undefined, items: Record<string, Item>) =>
  !!n &&
  validNodes([n]) &&
  n.state !== '장애' &&
  (n.state === '동기화 대기' || Object.values(items).some(i => i.rev > 0 && i.acks[n.id] !== ack(n, i.rev)));
/**
 * 인스턴스가 현재 운영 설정(활성 revision)을 모두 메모리에 적재했는지 계산한다.
 * 운영 설정의 권위는 DB 활성본이고 인스턴스 메모리는 사본이므로, 사본이 권위와 같은지(ACK 일치)를 항목 단위로 센다.
 * 0건이면 '최신', 그 외는 뒤처진 설정 수를 보여 주고 [재적재]로 다시 맞춘다(재시작 불필요).
 */
export const nodeLag = (n: NodeSample, items: Record<string, Item>) =>
  Object.values(items).filter(i => !i.retired && i.rev > 0 && i.acks[n.id] !== ack(n, i.rev)).length;
/** 시안 입력으로 만든 현재/후보 관계는 실제 입력과 연결하고 기존 표본의 가정 관계와 구분한다. */
export const referrers = (items: Record<string, Item>, target: Item) =>
  Object.values(items).filter(
    i =>
      !i.retired &&
      key(i.route, i.id) !== key(target.route, target.id) &&
      [i, i.candidate].some(
        v =>
          v &&
          ((target.route === 'adapters' && !!v.api && apiSourceIds(v.api).includes(target.id)) ||
            (target.route === 'adapters-tgt' && v.api?.targetId === target.id) ||
            (target.route === 'traffic-control' && v.adapter?.policy === target.id) ||
            (target.route === 'communication-policies' &&
              v.api?.processingMode === 'ASYNC' &&
              v.api.asyncPolicyRef === target.id) ||
            (target.route === 'value-extraction' &&
              v.policy &&
              v.policy.rules.some(
                r =>
                  r.item === target.id &&
                  (i.route === 'value-validation' || (i.route === 'value-assignment' && r.source === '등록 항목'))
              )))
      )
  );
/** API-007: 알려진 활성/최종 참조 그래프의 영향 API를 역방향 탐색한다.
 * 기존 표본의 미제공 상세와 실제 승인 digest/권한은 이 시안의 검증 범위가 아니다. */
/**
 * 표본 API(표시 행만 있는 기존 API)의 참조 정책 목록. 정본 02 B 원천표 420의 읽기 전용 표본에서 만든다.
 * 이 표가 있는 API는 SRC·TGT·참조 정책 간선을 확정할 수 있으므로 영향 범위 계산에 포함한다.
 */
const legacyPolicyRefs = new Map(
  apiReferenceTables[1]
    .slice(1)
    .map(r => [r[0], r[1].replace(/\(.*?\)/g, '').split(',').map(x => x.trim()).filter(Boolean)] as const)
);
/** 표시 행 API가 참조 원천표로 영향 간선을 확정할 수 있는지 여부. 없으면 영향 계산이 불완전하므로 적용을 막는다. */
const legacyResolvable = (i: Item) => !!i.displaySource && legacyPolicyRefs.has(i.id);
export function affectedApis(before: Record<string, Item>, after: Record<string, Item>, ids: string[]): string[] {
  const reverse = new Map<string, Set<string>>();
  const edge = (owner: Item, route: string, ref?: string) => {
    if (!ref) return;
    const target = key(route, ref),
      owners = reverse.get(target) || new Set<string>();
    owners.add(key(owner.route, owner.id));
    reverse.set(target, owners);
  };
  for (const graph of [before, after])
    for (const i of Object.values(graph)) {
      if (!i.enabled || i.retired || !i.rev) continue;
      if (i.adapter) edge(i, 'traffic-control', i.adapter.policy);
      if (i.api) {
        for (const id of apiSourceIds(i.api)) edge(i, 'adapters', id);
        edge(i, 'adapters-tgt', i.api.targetId);
        if (i.api.processingMode === 'ASYNC') edge(i, 'communication-policies', i.api.asyncPolicyRef);
      }
      if (i.policy && (i.route === 'value-validation' || i.route === 'value-assignment'))
        for (const r of i.policy.rules)
          if (i.route === 'value-validation' || r.source === '등록 항목') edge(i, 'value-extraction', r.item);
      // 표시 행만 있는 표본 API: 수신·송신 Adapter와 참조 정책 원천표로 간선을 만든다.
      if (i.route === 'apis' && !i.api && legacyResolvable(i)) {
        const row = i.displaySource!;
        for (const id of row[4].split('/')) edge(i, 'adapters', id.trim());
        edge(i, 'adapters-tgt', row[3].split(' ')[0]);
        for (const ref of legacyPolicyRefs.get(i.id) || []) {
          const target = Object.values(graph).find(x => x.id === ref && x.route !== 'apis');
          if (target) edge(i, target.route, ref);
        }
      }
      // 정책 원본이 없는 표본 검증·설정 정책은 상세 화면과 같은 시드 규칙으로 값 추출 항목 간선을 만든다.
      if (!i.policy && i.displaySource && (i.route === 'value-validation' || i.route === 'value-assignment'))
        for (const r of policySeed(i.route, i.displaySource)?.rules || [])
          if (i.route === 'value-validation' || r.source === '등록 항목') edge(i, 'value-extraction', r.item);
    }
  const seen = new Set<string>(),
    affected = new Set<string>(),
    pending = ids.filter(k => before[k]?.route !== 'apis');
  for (let pos = 0; pos < pending.length; pos++) {
    const k = pending[pos];
    if (seen.has(k)) continue;
    seen.add(k);
    for (const owner of reverse.get(k) || []) {
      if ((before[owner] || after[owner])?.route === 'apis') affected.add(owner);
      if (!seen.has(owner)) pending.push(owner);
    }
  }
  return [...affected].sort();
}
/** Exact read-only legacy routing projection. It is not a complete approval graph. */
export function legacyRouteConflict(items: Record<string, Item>, d: ApiRouteDraft, source: Protocol): boolean {
  if (source !== 'HTTP') return false;
  return Object.values(items).some(i => {
    const row = i.displaySource;
    return (
      i.route === 'apis' &&
      !!row &&
      i.id !== d.id &&
      !i.retired &&
      i.enabled &&
      i.rev > 0 &&
      !i.api &&
      row[4].split(' / ').some(id => apiSourceIds(d).includes(id)) &&
      row[2] === d.method + ' ' + d.sourcePath
    );
  });
}
/** 참조 원천표로도 영향 간선을 확정할 수 없는 표시 행 API가 있으면, 기존 참조 도메인 변경 적용을 fail-closed로 막는다. */
export function requireLegacyClosure(items: Record<string, Item>, ids: string[]): void {
  const incomplete = Object.values(items).filter(
    i => i.route === 'apis' && i.enabled && !i.retired && i.rev > 0 && !i.api && !legacyResolvable(i)
  );
  if (!incomplete.length) return;
  const affectedDomains = new Set([
    'apis',
    'adapters',
    'adapters-tgt',
    'auth-policies',
    'scopes',
    'value-extraction',
    'value-validation',
    'value-assignment',
    'response-mapping',
    'traffic-control',
    'communication-policies',
    'log-settings',
    'log-settings-file'
  ]);
  const changes = ids
    .map(id => items[id])
    .filter(i => i && i.rev > 0 && affectedDomains.has(i.route) && (fixtures[i.route] || []).some(r => r[0] === i.id));
  if (changes.length)
    throw Error(
      '전체 영향 API 경로·정책 참조를 확인할 수 없습니다. 기존 설정 변경 적용을 차단합니다: ' +
        changes.map(i => i.id).join(', ')
    );
}
export const referenceCount = (items: Record<string, Item>, target: Item) =>
  target.refs + referrers(items, target).length;
export const deleteReasons = (i: Item, nodes: NodeSample[], items: Record<string, Item> = {}) =>
  [
    i.enabled ? '현재 사용 중' : null,
    i.candidate ? '미적용 후보 존재' : null,
    syncState(i, nodes) !== '적용 완료' ? '인스턴스 적용 미완료' : null,
    referenceCount(items, i) ? '참조 항목 존재' : null,
    i.hold ? '처리 중 거래 존재' : null,
    i.protected ? '보호 설정' : null,
    i.retired ? '이미 폐기' : null
  ].filter(Boolean) as string[];
export const createItems = (nodes: NodeSample[]) => {
  const out: Record<string, Item> = {};
  for (const route of releaseRoutes) {
    const rows = fixtures[route] || [];
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      const log = route.startsWith('log-settings');
      out[key(route, r[0])] = {
        route,
        id: r[0],
        name: r[1] || r[0],
        displaySource: [...r],
        enabled: !r.includes('미사용'),
        rev: 25,
        refs: j === 0 && !log ? 2 : 0,
        hold: j === 0 && !log ? 1 : 0,
        protected: log || r[0].includes('DEFAULT') || route.startsWith('common-'),
        retired: false,
        acks: Object.fromEntries(nodes.map(n => [n.id, ack(n, 25)]))
      };
    }
  }
  return out;
};
export const applyItems = (
  items: Record<string, Item>,
  ids: string[],
  nodes: NodeSample[],
  virtualContext?: {authority: VirtualAuthority; clients: readonly string[]}
) => {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('적용 대상 누락 또는 중복');
  if (!validNodes(nodes)) throw Error('적용 대상 인스턴스 식별·상태 확인 실패');
  const next = {...items};
  for (const id of ids) {
    const i = items[id];
    if (!i || !candidatesReady(i.candidate)) throw Error('미승인 후보 포함');
    const c = i.candidate!;
    if (
      key(i.route, i.id) !== id ||
      !releaseRoutes.includes(i.route as (typeof releaseRoutes)[number]) ||
      typeof i.enabled !== 'boolean'
    )
      throw Error('적용 객체 식별·유형 오류');
    if (
      (c.api && (i.route !== 'apis' || c.api.id !== i.id)) ||
      (c.adapter && (!['adapters', 'adapters-tgt'].includes(i.route) || c.adapter.id !== i.id)) ||
      (c.policy && (!isPolicy(i.route) || c.policy.id !== i.id))
    )
      throw Error('후보 유형 또는 객체 ID 불일치');
    if (
      c.target &&
      i.rev === 0 &&
      ((i.route === 'apis' && !c.api) ||
        (['adapters', 'adapters-tgt'].includes(i.route) && !c.adapter) ||
        (isPolicy(i.route) && !c.policy))
    )
      throw Error('신규 활성 설정 상세 누락');
    if (c.policy && isPolicy(i.route)) {
      if (typeof c.policy.enabled !== 'boolean' || c.policy.enabled !== c.target) throw Error('정책 사용 여부 불일치');
      const errors = validatePolicy(i.route, {...c.policy, reason: c.changeReason ?? c.policy.reason});
      if (errors.length) throw Error('정책 적용 재검증 실패: ' + errors.join(' / '));
    }
    if (i.retired) throw Error('폐기 완료 객체는 재활성화 또는 재폐기할 수 없습니다.');
    if (c.retire && deleteReasons({...i, candidate: undefined}, nodes, items).length)
      throw Error('폐기 전제 재검증 실패');
    if (i.protected || (!c.target && referenceCount(items, i))) throw Error('보호 설정 또는 참조 확인 필요');
    if (
      c.adapter &&
      (!['adapters', 'adapters-tgt'].includes(i.route) ||
        !isProtocol(c.adapter.protocol) ||
        (i.rev > 0 && adapterFamily(i) !== c.adapter.protocol))
    )
      throw Error('지원하지 않는 업무 프로토콜 또는 기존 유형 변경입니다.');
    if (c.adapter) {
      if (c.adapter.autoProtection !== undefined && !['INHERIT', 'MONITOR', 'AUTO'].includes(c.adapter.autoProtection!))
        throw Error('자동 장애 통제 정책 오류');
      if (c.adapter.autoProtection === 'AUTO') throw Error('승인된 자동 장애 통제 임계·복구 프로파일 미확인');
      if (c.adapter.protocol !== 'HTTP') {
        const me = validateMessaging(
          c.adapter.protocol!,
          i.route === 'adapters',
          c.adapter.endpoint ?? '',
          c.adapter.messaging!
        );
        if (me) throw Error(me);
      }
    }
    if (c.target && c.adapter) {
      const te = validateTls(
        c.adapter.tls,
        i.route === 'adapters',
        c.adapter.protocol ?? 'HTTP',
        c.adapter.endpoint ?? ''
      );
      if (te) throw Error(te);
    }
  }
  for (const id of ids) {
    const i = items[id],
      rev = i.rev + 1;
    next[id] = {
      ...i,
      rev,
      enabled: i.candidate!.target,
      name: i.candidate!.name || i.name,
      retired: !!i.candidate!.retire,
      policy: i.candidate!.policy || i.policy,
      adapter: i.candidate!.adapter || i.adapter,
      api: i.candidate!.api || i.api,
      candidate: undefined,
      acks: Object.fromEntries(nodes.filter(n => n.state === '정상').map(n => [n.id, ack(n, rev)]))
    };
  }
  // 변경 후보를 전부 반영한 projected generation에서도 참조/경로를 확인한다.
  // 기존 표본에 없는 상세 원천을 추정하지 않고 실제 시안 입력으로 연결한 관계만 검증한다.
  const changed = new Set(ids);
  const active = (i?: Item) => !!i && i.enabled && !i.retired && i.rev > 0;
  const affected = (owner: Item, route: string, ref: string) =>
    changed.has(key(owner.route, owner.id)) || changed.has(key(route, ref));
  const requireActive = (route: string, ref: string) => {
    const t = next[key(route, ref)];
    if (!active(t)) throw Error('적용 후 활성 참조 재검증 실패: ' + ref);
    return t;
  };
  const routes = Object.values(next).filter(i => active(i) && i.api);
  for (const i of Object.values(next)) {
    if (!active(i)) continue;
    if (i.adapter?.autoProtection !== undefined && !['INHERIT', 'MONITOR', 'AUTO'].includes(i.adapter.autoProtection))
      throw Error('자동 장애 통제 정책 오류');
    if (i.adapter && !isProtocol(i.adapter.protocol)) throw Error('활성 Adapter 업무 프로토콜 확인 실패: ' + i.id);
    if (i.adapter && affected(i, 'traffic-control', i.adapter.policy))
      requireActive('traffic-control', i.adapter.policy);
    if (i.api) {
      const a = i.api;
      const relevant =
        apiSourceIds(a).some(id => affected(i, 'adapters', id)) ||
        affected(i, 'adapters-tgt', a.targetId) ||
        (a.processingMode === 'ASYNC' && affected(i, 'communication-policies', a.asyncPolicyRef || ''));
      if (relevant) {
        const src = requireActive('adapters', a.sourceId),
          tgt = requireActive('adapters-tgt', a.targetId),
          p = adapterFamily(src),
          q = adapterFamily(tgt);
        if (!isProtocol(p) || !isProtocol(q)) throw Error('API Adapter 업무 프로토콜 확인 실패');
        const error = validateRoute(a, p, q) || validateApiSecurity(a.security, src.adapter?.tls, p);
        if (error) throw Error('적용 후 API 경로 재검증 실패: ' + error);
        if (a.virtualResponse !== undefined) {
          if (a.virtualResponse?.enabled && !virtualContext) throw Error('가상 응답 권위 미확인');
          const ve = validateVirtual(
            a.virtualResponse,
            virtualContext?.authority || {
              trusted: false,
              groupAllowed: false,
              allNodesMatch: false,
              generationValid: false
            },
            p,
            a.transferType || 'GENERAL',
            a.processingMode || 'SYNC',
            a.method,
            virtualContext?.clients || []
          );
          if (ve) throw Error(ve);
        }
        if (a.processingMode === 'ASYNC') {
          const pol = requireActive('communication-policies', a.asyncPolicyRef || '');
          if (!fixtures['communication-policies']?.some(r => r[0] === pol.id && r[2] === '비동기'))
            throw Error('적용 후 비동기 정책 유형 재검증 실패');
        }
        if (
          p !== 'HTTP' &&
          !(
            p === 'KAFKA'
              ? topicNames(src.adapter?.messaging?.destination || '')
              : [src.adapter?.messaging?.destination]
          ).includes(a.sourcePath)
        )
          throw Error('적용 후 원천 Topic/Queue 참조 재검증 실패: ' + a.sourcePath);
        if (routes.some(other => other !== i && other.api && routeConflict(a, other.api, p)))
          throw Error('적용 후 원천 경로 충돌: ' + i.id);
      }
    }
    if (i.policy && (i.route === 'value-validation' || i.route === 'value-assignment'))
      for (const r of i.policy.rules) {
        if (i.route === 'value-assignment' && r.source !== '등록 항목') continue;
        if (affected(i, 'value-extraction', r.item)) {
          const t = requireActive('value-extraction', r.item);
          const direction = t.policy?.direction || fixtures['value-extraction']?.find(x => x[0] === r.item)?.[2];
          if (direction !== i.policy.direction) throw Error('적용 후 값 추출 방향 재검증 실패: ' + r.item);
        }
      }
  }
  const missing = affectedApis(items, next, ids).filter(k => !changed.has(k));
  if (missing.length)
    throw Error(
      '영향 API 재승인 및 동일 동기화 필요: ' + missing.map(k => items[k]?.id || next[k]?.id || k).join(', ')
    );
  return next;
};
export const capacity = (nodes: NodeSample[], local: number, global: number) => {
  const limits = nodes.map(n => Math.min(n.capacity, local)),
    ready = nodes.filter(n => n.state === '정상').map(n => Math.min(n.capacity, local)),
    sum = (a: number[]) => a.reduce((x, y) => x + y, 0),
    cap = (n: number) => Math.min(n, global);
  return {
    normal: cap(sum(limits)),
    current: cap(sum(ready)),
    worst: cap(sum(limits) - Math.max(0, ...limits)),
    additional: cap(sum(ready) - Math.max(0, ...ready))
  };
};

/**
 * 기존 표본 Adapter(정본 02 목록 원천, HTTP 계열)의 편집 모델. 저장된 상세 모델이 없을 때 목록 원천 값으로
 * 수정·복사등록 초안을 만든다(업무 흐름 차단 방지). 원천과 다른 표본(프로토콜 불명)은 만들지 않는다.
 */
export function adapterSeed(i: Item | undefined): AdapterConfig | undefined {
  if (!i || i.adapter) return i?.adapter;
  if (adapterFamily(i) !== 'HTTP' || !i.displaySource) return undefined;
  const r = i.displaySource,
    src = i.route === 'adapters';
  // 송신 Adapter의 시스템 코드로 호출량·부하 관리 정책을 찾는다(TAH-ORD-001 → TRF-ORD-001).
  const tgtPolicy = 'TRF-' + adapterSystem(i.id) + '-001';
  return {
    protocol: 'HTTP',
    messaging: defaultMessaging(),
    autoProtection: 'INHERIT',
    id: i.id,
    name: i.name,
    endpoint: src ? String(r[2] || '').split(' / ')[0] : 'https://' + r[2],
    inherit: true,
    limit: '80',
    policy: !src && fixtures['traffic-control']?.some(x => x[0] === tgtPolicy) ? tgtPolicy : 'TRF-COM-001',
    level: '상속',
    mode: '수정'
  };
}
/** 기존 표본 API(목록 원천: Method 경로 · TGT 경로 · SRC 목록)의 편집 모델. */
export function apiSeed(i: Item | undefined): ApiRouteDraft | undefined {
  if (!i || i.api) return i?.api;
  if (i.route !== 'apis' || !i.displaySource) return undefined;
  const r = i.displaySource;
  const [method, ...path] = String(r[2] || '').split(' ');
  const [targetId, ...targetPath] = String(r[3] || '').split(' ');
  const sources = String(r[4] || '').split(' / ').filter(Boolean);
  if (!method || !path.length || !targetId || !sources.length) return undefined;
  return {
    id: i.id,
    name: i.name,
    transferType: 'GENERAL',
    processingMode: 'SYNC',
    asyncPolicyRef: '',
    sourceId: sources[0],
    extraSources: sources.slice(1).map(id => ({id, allow: ''})),
    targetId,
    method,
    sourcePath: path.join(' '),
    targetPath: targetPath.join(' '),
    principalRef: '',
    description: '',
    mode: '수정'
  };
}

/** 이력·승인 표에 보일 결정 문구(04 U54: 즉시 승인·본인 승인·시스템 승인 구분). */
export function decisionText(c: Candidate): string {
  if (c.stage.includes('시스템')) return '시스템 승인(승인 생략 메뉴)';
  if (c.instant) return `즉시 승인 · ${c.approvedBy || '시스템 관리자'}`;
  if (c.stage.includes('완료')) return `승인 · ${c.approvedBy || '승인 권한자'}${c.approvedBy && c.approvedBy === c.requestedBy ? '(본인 신청)' : ''}`;
  return c.stage;
}

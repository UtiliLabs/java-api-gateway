import type {Row} from '../../../shared/api/ui-port';
export type DeploymentState = 'APPLIED' | 'FAILED' | 'PENDING' | 'UNKNOWN';
export interface NodeDeployment {
  id: string;
  boot: string;
  targetVersion: string;
  actualVersion?: string;
  appliedAt?: string;
  state: DeploymentState;
  verified: boolean;
  reason?: string;
}
export interface DeploymentEvidence {
  id: string;
  environment: string;
  version: string;
  changes: string;
  requestedAt: string;
  requestedBy: string;
  targets: readonly {id: string; boot: string}[];
  results: readonly NodeDeployment[];
  sample: boolean;
}
export const deploymentColumns = [
  '적용 ID',
  '변경 대상 및 주요 내용',
  '설정 버전',
  '적용 요청자',
  '요청일시',
  '적용 결과',
  '전체 대상',
  '적용 완료',
  '실패',
  '대기',
  '미확인',
  '현재 적용 상태'
];
const validTime = (v?: string) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) &&
  Number.isFinite(Date.parse(v));
const validId = (v: unknown) => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 128;
export function deploymentNodes(
  r: Row,
  e?: DeploymentEvidence,
  environment?: string
): readonly NodeDeployment[] | null {
  if (
    !e ||
    e.id !== r[0] ||
    e.version !== r[1] ||
    e.environment !== environment ||
    e.requestedBy !== r[2] ||
    !validTime(e.requestedAt) ||
    typeof e.changes !== 'string' ||
    !e.changes.trim() ||
    typeof e.sample !== 'boolean' ||
    !Array.isArray(e.targets) ||
    !Array.isArray(e.results) ||
    !e.targets.length ||
    e.targets.length > 1000 ||
    e.results.length > e.targets.length
  )
    return null;
  if (
    e.targets.some(n => !n || !validId(n.id) || !validId(n.boot)) ||
    new Set(e.targets.map(n => n.id)).size !== e.targets.length ||
    e.results.some(n => !n || !validId(n.id) || !validId(n.boot) || !e.targets.some(t => t.id === n.id)) ||
    new Set(e.results.map(n => n.id)).size !== e.results.length
  )
    return null;
  return e.targets.map(t => {
    const n = e.results.find(n => n.id === t.id);
    const unknown: NodeDeployment = {
      id: t.id,
      boot: t.boot,
      targetVersion: e.version,
      state: 'UNKNOWN',
      verified: false,
      reason: '현재 대상·설정 버전의 적용 증거 없음'
    };
    if (
      !n ||
      n.boot !== t.boot ||
      n.targetVersion !== e.version ||
      n.verified !== true ||
      !['APPLIED', 'FAILED', 'PENDING', 'UNKNOWN'].includes(n.state)
    )
      return unknown;
    if (n.state === 'APPLIED' && (n.actualVersion !== e.version || !validTime(n.appliedAt))) return unknown;
    return {...n};
  });
}
export const nodeStateLabel: Record<DeploymentState, string> = {
  APPLIED: '적용 완료',
  FAILED: '적용 실패',
  PENDING: '적용 대기',
  UNKNOWN: '상태 미확인'
};
/** 목록용 적용 결과 요약(예: 완료 1/2 · 실패 1). 대상별 상세 수치는 상세 화면에서 확인한다. */
export function resultSummary(total: number, applied: number, failed: number, pending: number, unknown: number) {
  return [
    `완료 ${applied}/${total}`,
    failed ? `실패 ${failed}` : '',
    pending ? `대기 ${pending}` : '',
    unknown ? `미확인 ${unknown}` : ''
  ]
    .filter(Boolean)
    .join(' · ');
}
/** 목록 기본 숨김 열: 대상 수 세부값은 요약(적용 결과)과 상세에서 확인한다. */
export const deploymentListHidden = ['전체 대상', '적용 완료', '실패', '대기', '미확인'];
export function deploymentDisplay(r: Row, e?: DeploymentEvidence, environment?: string): Row {
  const nodes = deploymentNodes(r, e, environment);
  if (!nodes || !e) {
    const m = /^(\d+)\/(\d+)$/.exec(r[4] || '');
    const total = m ? m[2] : '미확인';
    return [r[0], '미확인', r[1], r[2], r[3], `미확인 ${total}`, total, '미확인', '미확인', '미확인', total, '상태 미확인'];
  }
  const count = (s: DeploymentState) => nodes.filter(n => n.state === s).length;
  const status = count('FAILED')
    ? '일부 적용 실패'
    : count('UNKNOWN')
      ? '상태 미확인'
      : count('PENDING')
        ? '적용 진행 중'
        : '전체 적용 완료';
  return [
    r[0],
    e.changes,
    e.version,
    e.requestedBy,
    e.requestedAt,
    resultSummary(nodes.length, count('APPLIED'), count('FAILED'), count('PENDING'), count('UNKNOWN')),
    String(nodes.length),
    String(count('APPLIED')),
    String(count('FAILED')),
    String(count('PENDING')),
    String(count('UNKNOWN')),
    status
  ];
}

import type {Row} from '../../../shared/api/ui-port';
import {type DeploymentState, type NodeDeployment, type DeploymentEvidence} from '../../../shared/api/contracts/deployment-display';
export {type DeploymentState, type NodeDeployment, type DeploymentKind, type DeploymentEvidence} from '../../../shared/api/contracts/deployment-display';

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
  const ids = new Set(e.targets.map(t => t?.id));
  if (
    e.targets.some(n => !n || !validId(n.id) || !validId(n.boot)) ||
    ids.size !== e.targets.length ||
    e.results.some(n => !n || !validId(n.id) || !validId(n.boot) || !ids.has(n.id)) ||
    new Set(e.results.map(n => n.id)).size !== e.results.length
  )
    return null;
  const byId = new Map(e.results.map(n => [n.id,n]));
  return e.targets.map(t => {
    const n = byId.get(t.id);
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
      (n.verified !== true && n.state !== 'UNKNOWN') ||
      !['APPLIED', 'FAILED', 'PENDING', 'UNKNOWN'].includes(n.state)
    )
      return unknown;
    // 미확인은 배정 순서와 사유만 유지하고 실제 버전과 완료 시각을 추정하지 않는다.
    if (n.state === 'UNKNOWN') return {...unknown,order:n.order,reason:n.reason || unknown.reason};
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
  const status = deploymentStatus(e, count);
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

/**
 * 적용 1건의 현재 상태(DEPLOY_STATE 표시 이름, 04 U85). 인스턴스별 실제 적용 결과로만 판정한다.
 * 실패가 있으면 다른 인스턴스 적용 여부로 부분 적용/적용 실패를 나누고, 실패가 없을 때 미확인 → 진행 중 → 완료 순으로 본다.
 */
export function deploymentStatus(e: DeploymentEvidence, count: (s: DeploymentState) => number): string {
  if (e.cancelled) return '예약 취소';
  if (e.scheduledAt && count('APPLIED') === 0 && count('FAILED') === 0) return '예약';
  if (count('FAILED')) return count('APPLIED') ? '부분 적용' : '적용 실패';
  if (count('UNKNOWN')) return '상태 미확인';
  if (count('PENDING')) return '적용 진행 중';
  return e.kind === 'ROLLBACK' ? '롤백 완료' : '전체 적용 완료';
}

/* ── 재적용·롤백 가능 여부(목록 행 기준). 상세 버튼과 '조치 가능 여부' 안내가 같은 판정을 쓴다. ── */
const notApplied = new Set(['예약', '예약 취소']);
/** 실제로 적용된(예약·취소 제외) 가장 높은 설정 버전. 행: [적용 ID, 설정 버전, 요청자, 일시, 적용 현황, 상태]. */
export const latestAppliedVersion = (rows: readonly Row[]) =>
  Math.max(0, ...rows.filter(r => !notApplied.has(r[5])).map(r => Number(r[1]) || 0));
/**
 * [실패 인스턴스만 재적용] 차단 사유(빈 문자열이면 가능).
 * 현재 운영 버전의 미확인 대상만 허용한다. 지난 버전을 다시 적용하면 그 뒤의 변경을 덮어쓰기 때문이다.
 */
export function retryBlocked(r: Row, rows: readonly Row[]): string {
  if (r[5] === '적용 진행 중') return '적용이 진행 중입니다. 끝난 뒤 실패한 인스턴스가 있으면 재적용할 수 있습니다.';
  if (!['부분 적용', '적용 실패', '상태 미확인'].includes(r[5])) return '실패하거나 결과를 모르는 인스턴스가 없습니다.';
  const latest = latestAppliedVersion(rows);
  if (Number(r[1]) < latest)
    return `더 새 설정 버전 ${latest}이 이미 적용되어 있습니다. 이 버전을 다시 적용하면 최신 변경을 덮어쓰므로, 실패한 인스턴스는 [인스턴스 관리]에서 최신 버전을 [재적재]하세요.`;
  // 같은 세대의 일부 대상만 재시도한 경우 나머지는 원래 이력에서 선택한다.
  return '';
}
/** [이 버전으로 롤백] 차단 사유: 정상 완료된 지난 버전으로만 되돌린다(현재 운영 버전 자신은 되돌릴 대상이 아니다). */
export function rollbackBlocked(r: Row, rows: readonly Row[]): string {
  if (!['전체 적용 완료', '롤백 완료'].includes(r[5])) return '모든 인스턴스에 정상 적용된 버전으로만 되돌릴 수 있습니다.';
  const latest = latestAppliedVersion(rows);
  if (!latest || !Number.isSafeInteger(Number(r[1])) || Number(r[1]) < 1) return '운영 버전과 복원 대상을 확인할 수 없습니다. 이력을 다시 조회하세요.';
  if (Number(r[1]) >= latest) return `현재 운영 중인 버전(${r[1]})입니다. 되돌릴 이전 버전의 적용 이력을 선택하세요.`;
  return '';
}

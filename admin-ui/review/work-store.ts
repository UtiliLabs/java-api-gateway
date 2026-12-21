import type {DeploymentEvidence} from '../src/features/deployment-history/model/deployment-display';
import type {WorkInbox, WorkItem, WorkPort} from '../src/shared/api/work-port';

/**
 * 검토(Mock) 전용 처리할 일 계산기(04 U61). 실제 서버의 권위 계산이 아니며, 같은 규칙을 메모리 행에 적용해
 * 역할별로 종 배지·목록이 어떻게 달라지는지 확인하게 한다.
 * - 승인 대기: `api-requests:approve` 보유 + 승인 대기 + 본인 신청 제외(시스템 관리자 자격은 포함).
 * - 반려됨: 본인이 신청한 반려 건.
 * - 적용 확인: 설정 동기화 권한(`*:sync`) 보유 + 일부 인스턴스 실패·결과 미확인 회차.
 */
type Rows = () => Record<string, string[][]>;
const LIMIT = 20;

export function createWorkStore(
  rows: Rows,
  user: () => string,
  has: (key: string) => boolean,
  canSync: () => boolean,
  selfApproval: () => boolean,
  deployments: () => readonly DeploymentEvidence[]
): WorkPort {
  return {
    async list(): Promise<WorkInbox> {
      const me = user();
      if (!me) throw new Error('세션이 종료되었습니다.');
      const data = rows();
      // 신청 행의 신청자는 표시 이름이다. 계정 행(로그인 ID, 이름)으로 본인 여부를 판단한다.
      const idOf = (name: string) => (data['admin-accounts'] || []).find(a => a[1] === name)?.[0] || '';
      const requests = data['approvals'] || [];
      // 표시 시각은 'MM-DD HH:mm'으로 맞춘다(행 값이 'YYYY-MM-DD HH:mm:ss' 또는 'MM-DD HH:mm' 어느 쪽이어도).
      const short = (at: string) => {
        const m = /(\d{2}-\d{2}) (\d{2}:\d{2})/.exec(at);
        return m ? `${m[1]} ${m[2]}` : at;
      };
      const approve: WorkItem[] = has('api-requests:approve')
        ? requests
            .filter(r => r[8] === '승인 대기' && (idOf(r[6]) !== me || selfApproval()))
            .map(r => ({
              id: 'approve:' + r[0],
              kind: 'approve',
              title: `${r[2]} · ${r[5]} 신청`,
              detail: `${r[6]} · ${r[0]} · ${r[1]}`,
              at: short(r[7]),
              screen: 'approvals',
              recordId: r[0]
            }))
        : [];
      const rejected: WorkItem[] = requests
        .filter(r => r[8] === '반려' && idOf(r[6]) === me)
        .map(r => ({
          id: 'rejected:' + r[0],
          kind: 'rejected',
          title: `${r[2]} · ${r[5]} 신청이 반려됨`,
          detail: `${r[0]} · ${r[1]}`,
          at: short(r[7]),
          screen: 'api-requests',
          recordId: r[0]
        }));
      const apply: WorkItem[] = canSync()
        ? deployments().flatMap(d => {
            const bad = d.results.filter(n => n.state === 'FAILED' || n.state === 'UNKNOWN');
            if (!bad.length) return [];
            const failed = bad.some(n => n.state === 'FAILED');
            return [
              {
                id: 'apply:' + d.id,
                kind: 'apply' as const,
                title: `설정 버전 ${d.version} ${failed ? '일부 인스턴스 적용 실패' : '적용 결과 미확인'}`,
                detail: `${d.id} · ${bad.map(n => n.id).join(', ')} · ${bad[0].reason || '재확인 필요'}`,
                at: d.requestedAt.slice(5, 16).replace('T', ' '),
                screen: 'deployment-history',
                recordId: d.id
              }
            ];
          })
        : [];
      const items = [...approve.slice(0, LIMIT), ...rejected.slice(0, LIMIT), ...apply.slice(0, LIMIT)];
      return {
        items,
        total: approve.length + rejected.length + apply.length,
        counts: {approve: approve.length, rejected: rejected.length, apply: apply.length},
        checkedAt: new Date(Date.now() + 9 * 3600_000).toISOString().slice(11, 19)
      };
    }
  };
}

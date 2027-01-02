import {latestAppliedVersion, retryBlocked, rollbackBlocked} from '../../../../features/deployment-history/model/deployment-display';
import {Lists, ScreenSpec} from '../../../../shared/ui/forms/record-spec';

/* ── 설정 적용 이력(A.30 DEP-05~07, 04 U85): 이력은 바꾸지 않고 새 적용 세대로만 다시 적용하거나 되돌린다 ── */
const deploymentRows = (lists: Lists) => lists['deployment-history'] || [];
/** 설정 적용 이력의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const deployments: ScreenSpec = {
  actions: [
    {
      id: 'retry-failed',
      label: '실패 인스턴스만 재적용',
      group: '다시 적용',
      help: '이 적용에서 실패했거나 결과를 모르는 인스턴스에만 같은 설정 버전을 다시 적용합니다. 이미 적용된 인스턴스는 건드리지 않고, 새 적용 ID로 결과를 남깁니다.',
      effect: '새 적용 ID를 만들고 대상 인스턴스에 재시작 없이 다시 적용합니다. 같은 버전 적용은 여러 번 해도 결과가 같습니다.',
      // 현재 운영 버전의 가장 최근 적용만 허용한다(지난 버전 재적용은 최신 변경을 덮어쓴다).
      blockedBy: (r, l) => retryBlocked(r, deploymentRows(l))
    },
    {
      id: 'rollback',
      label: '이 버전으로 롤백',
      group: '되돌리기',
      danger: true,
      reauth: true,
      help: '이 버전의 설정으로 되돌립니다. 기존 이력을 덮어쓰지 않고, 같은 내용의 새 설정 버전을 만들어 현재 대상 업무 서버에 재시작 없이 적용합니다.',
      effect: '확인하면 바로 현재 대상 업무 서버에 반영합니다. 이후 버전에서 바뀐 설정도 함께 되돌아갑니다. 계정·권한·차단·키 폐기는 되돌리지 않습니다.',
      blockedBy: (r, l) => rollbackBlocked(r, deploymentRows(l)),
      confirmation: (row, lists) => {
        const current = latestAppliedVersion(deploymentRows(lists));
        const targets=lists['deployment-targets']??[];
        const summary=targets.map(([name,boot])=>name+' (기동 ID '+boot+')').join(' · ');
        return {
          impact: `현재 설정 버전 ${current} → 버전 ${row[1]}(${row[0]})의 설정으로 복원합니다. 버전 ${Number(row[1]) + 1}~${current} 사이의 변경이 대상입니다. 현재 대상 업무 서버 ${targets.length}대 · ${summary}`,
          expected: {expectedVersion: String(current), targetVersion: row[1], expectedTargets:JSON.stringify(targets)}
        };
      },
      fields: [{key: 'checked', label: '이후 버전에서 바뀐 설정이 함께 되돌아가는 영향 범위를 확인했습니다', kind: 'check', required: true}]
    },
    {
      id: 'cancel',
      label: '예약 취소',
      group: '되돌리기',
      help: '아직 실행되지 않은 예약 적용을 취소합니다. 실행이 시작된 적용은 취소할 수 없고, 예약보다 새 적용이 먼저 실행되면 예약은 자동 취소됩니다(지난 내용으로 덮어쓰지 않도록).',
      effect: '예약을 취소하고 이력에 남깁니다.',
      blockedBy: r => (r[5] !== '예약' ? `실행 전 예약 상태인 적용만 취소할 수 있습니다(현재 ${r[5]}).` : '')
    }
  ]
};

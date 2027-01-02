import type {Row} from '../../../shared/api/ui-port';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {Section} from '../../../shared/ui/pages/Section';
import {DeploymentEvidence, deploymentColumns, deploymentDisplay, deploymentNodes, nodeStateLabel} from '../model/deployment-display';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
/**
 * 설정 적용 이력 상세(04 U85): 기본 정보(요청 요약·적용 방식·버전 변화) → 인스턴스별 실제 적용 결과와 실패 원인.
 * 실패 인스턴스만 재적용·롤백은 아래 '업무 조치'가 같은 판정 함수로 가능 여부와 이유를 보인다(여기서 따로 표로 되풀이하지 않는다).
 */
export function DeploymentDetail({row, evidence, environment, serverView, retryable}: {retryable?:boolean; row: Row; serverView?: Row; evidence?: DeploymentEvidence; environment?: string}) {
  const view = serverView ?? deploymentDisplay(row, evidence, environment),
    nodes = deploymentNodes(row, evidence, environment);
  const rolling = evidence?.mode === 'ROLLING';
  const ordered = nodes && rolling ? [...nodes].sort((a, b) => (a.order || 0) - (b.order || 0)) : nodes;
  const stoppedAt = ordered?.find(n => n.state === 'FAILED' && n.order);
  const heads = [...(rolling ? ['순서'] : []), '인스턴스 ID', '대상 설정 버전', '실제 적용 버전', '적용일시', '처리시간', '실제 적용 상태', '실패 원인'];
  const kind =
    evidence?.kind === 'NODE_RESYNC' ? '현재 운영 설정 재적재' : evidence?.kind === 'RETRY'
      ? `재적용 (${evidence.retryOf}의 실패·미확인 인스턴스만)`
      : evidence?.kind === 'ROLLBACK'
        ? `롤백 (설정 버전 ${evidence.rollbackTo}의 내용으로 되돌림)`
        : '적용';
  return (
    <>
      {rolling && stoppedAt && (
        <Section title="원인 분석과 조치" alert>
          <DetailFields
            fields={[
              ['현상', `순차 적용이 ${stoppedAt.order}번째 인스턴스 ${stoppedAt.id}에서 실패해 멈췄습니다.`],
              ['영향', '이 작업에서 전환을 보류한 인스턴스는 이전 버전을 유지했습니다.'],
              ['조치', retryable ? '원인을 해결한 뒤 [실패 인스턴스만 재적용]에서 복구할 서버를 선택하세요.' : '최근 적용 이력에서 해당 인스턴스의 복구 결과를 확인하세요.']
            ]}
          />
        </Section>
      )}
      <Section title="기본 정보">
        <DetailFields
          fields={[
            ...deploymentColumns
              .map((c, i) => [c, i === 4 && nodes && !serverView ? formatTimestamp(view[i]) : view[i]] as const)
              .filter(([c]) => c !== '적용 결과'),
            ['적용 구분', kind],
            ...(evidence?.minimum ? [['요청 최소 정상 노드 수', evidence.minimum+'대'] as const] : []),
            ...(evidence?.scheduledAt ? [['예약 시각', formatTimestamp(evidence.scheduledAt)] as const] : []),
            ['적용 방식', evidence?.kind==='NODE_RESYNC'?'선택 인스턴스 재적재':rolling ? '순차 적용 (한 대씩 확인 후 다음)' : '전체 동시 적용'],
            ...(evidence?.fromVersion ? [['운영 설정 버전', `${evidence.fromVersion} → ${row[1]}`] as const] : [])
          ]}
        />
      </Section>
      <Section title="인스턴스별 적용 현황" caption="인스턴스가 보고한 실제 적용 버전으로 판정합니다.">
        <DetailTable
          label="인스턴스별 적용 현황"
          columns={heads}
          empty={evidence?.cancelled?'실행 전에 취소한 예약입니다.':evidence?.scheduledAt?'예약 시각에 대상 인스턴스를 다시 확인합니다.':'인스턴스별 적용 결과를 확인할 수 없습니다.'}
          rows={(ordered || []).map(n => [
            ...(rolling ? [n.order !== undefined ? String(n.order) : '—'] : []),
            n.id,
            n.targetVersion,
            n.actualVersion || '미확인',
            n.appliedAt ? formatTimestamp(n.appliedAt) : '미확인',
            n.durationMs != null ? `${(n.durationMs / 1000).toFixed(1)}초` : '—',
            nodeStateLabel[n.state],
            n.reason || (n.state === 'APPLIED' ? '정상 적용' : '사유 미수신')
          ])}
        />
      </Section>
    </>
  );
}

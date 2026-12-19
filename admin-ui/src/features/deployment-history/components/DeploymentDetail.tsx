import * as React from 'react';
import type {Row} from '../../../shared/api/ui-port';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {
  DeploymentEvidence,
  deploymentColumns,
  deploymentDisplay,
  deploymentNodes,
  nodeStateLabel
} from '../model/deployment-display';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
export function DeploymentDetail({
  row,
  evidence,
  environment
}: {
  row: Row;
  evidence?: DeploymentEvidence;
  environment?: string;
}) {
  const view = deploymentDisplay(row, evidence, environment),
    nodes = deploymentNodes(row, evidence, environment);
  return (
    <div className="deployment-detail">
      <h3>설정 변경 및 적용 요청</h3>
      <DetailFields
        fields={deploymentColumns
          .map((c, i) => [c, i === 4 && nodes ? formatTimestamp(view[i]) : view[i]] as const)
          .filter(([c]) => c !== '적용 결과')}
      />
      <h3>인스턴스별 적용 현황</h3>
      <p className="muted">
        적용 확인 {row[4] || '미확인'} · 인스턴스별 실제 적용 버전으로 판정
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {['인스턴스 ID', '대상 설정 버전', '실제 적용 버전', '적용일시', '실제 적용 상태', '실패 원인'].map(c => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {nodes ? (
              nodes.map(n => (
                <tr key={n.id}>
                  <td>{n.id}</td>
                  <td>{n.targetVersion}</td>
                  <td>{n.actualVersion || '미확인'}</td>
                  <td>{n.appliedAt ? formatTimestamp(n.appliedAt) : '미확인'}</td>
                  <td>
                    <span
                      className={
                        'status ' + (n.state === 'APPLIED' ? 'good' : n.state === 'FAILED' ? 'bad' : 'pending')
                      }
                    >
                      {nodeStateLabel[n.state]}
                    </span>
                  </td>
                  <td>{n.reason || (n.state === 'APPLIED' ? '정상 적용' : '사유 미수신')}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6}>인스턴스별 적용 결과를 확인할 수 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="rv-caption">
        반영 안 된 인스턴스는 [인스턴스 관리]에서 [재적재], 되돌리려면 [롤백 요청].
      </p>
    </div>
  );
}

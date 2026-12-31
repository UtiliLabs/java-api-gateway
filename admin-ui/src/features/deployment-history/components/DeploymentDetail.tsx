import * as React from 'react';
import type {Row} from '../../../shared/api/ui-port';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {
  DeploymentEvidence,
  deploymentColumns,
  deploymentDisplay,
  deploymentNodes,
  nodeStateLabel,
  retryBlocked,
  rollbackBlocked
} from '../model/deployment-display';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {stateTone} from '../../../shared/ui/display-labels';
/**
 * 설정 적용 이력 상세: 요청 요약, 인스턴스별 실제 적용 결과와 실패 원인, 재적용·롤백 가능 여부(04 U85).
 * 조치 버튼은 상세 하단 공통 조치 영역에 있고, 여기서는 같은 판정 함수로 가능 여부와 이유만 미리 보여 준다.
 */
export function DeploymentDetail({
  row,
  evidence,
  environment,
  rows
}: {
  row: Row;
  evidence?: DeploymentEvidence;
  environment?: string;
  /** 같은 화면의 적용 이력 행(최신 버전 판정용). 없으면 가능 여부 안내를 생략한다. */
  rows?: readonly Row[];
}) {
  const view = deploymentDisplay(row, evidence, environment),
    nodes = deploymentNodes(row, evidence, environment);
  const rolling = evidence?.mode === 'ROLLING';
  const ordered = nodes && rolling ? [...nodes].sort((a, b) => (a.order || 0) - (b.order || 0)) : nodes;
  const stoppedAt = ordered?.find(n => n.state === 'FAILED' && n.order);
  const heads = [...(rolling ? ['순서'] : []), '인스턴스 ID', '대상 설정 버전', '실제 적용 버전', '적용일시', '소요시간', '실제 적용 상태', '실패 원인'];
  return (
    <div className="deployment-detail">
      <h3>설정 변경 및 적용 요청</h3>
      <DetailFields
        fields={deploymentColumns
          .map((c, i) => [c, i === 4 && nodes ? formatTimestamp(view[i]) : view[i]] as const)
          .filter(([c]) => c !== '적용 결과')}
      />
      <h3>인스턴스별 적용 현황</h3>
      {/* 04 U86: 적용 방식과 버전 변화를 먼저 보인다. 순차 적용은 순서·소요시간과 중단 지점을 함께 보인다. */}
      <p className="muted">
        적용 방식 {evidence?.mode === 'ROLLING' ? '순차 적용(한 대씩 확인 후 다음)' : '전체 동시 적용'}
        {evidence?.fromVersion && ` · 운영 설정 버전 ${evidence.fromVersion} → ${row[1]}`} · 적용 확인 {row[4] || '미확인'} · 인스턴스별 실제 적용 버전으로 판정
      </p>
      {rolling && stoppedAt && (
        <p className="rv-alert warning" role="status">
          순차 적용이 {stoppedAt.order}번째 인스턴스 {stoppedAt.id}에서 실패해 멈췄습니다. 그 뒤 인스턴스는 적용하지 않았고 이전 버전으로 계속 처리합니다. [실패 인스턴스만 재적용] 또는 [롤백 요청]으로 정리하세요.
        </p>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {heads.map(c => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered ? (
              ordered.map(n => (
                <tr key={n.id}>
                  {rolling && <td>{n.order ?? '—'}</td>}
                  <td>{n.id}</td>
                  <td>{n.targetVersion}</td>
                  <td>{n.actualVersion || '미확인'}</td>
                  <td>{n.appliedAt ? formatTimestamp(n.appliedAt) : '미확인'}</td>
                  <td>{n.durationMs !== undefined ? `${(n.durationMs / 1000).toFixed(1)}초` : '—'}</td>
                  <td>
                    <span className={'status ' + stateTone(nodeStateLabel[n.state])}>
                      {nodeStateLabel[n.state]}
                    </span>
                  </td>
                  <td>{n.reason || (n.state === 'APPLIED' ? '정상 적용' : '사유 미수신')}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={heads.length}>인스턴스별 적용 결과를 확인할 수 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {evidence?.kind && evidence.kind !== 'APPLY' && (
        <p className="muted">
          {evidence.kind === 'RETRY' ? `${evidence.retryOf}의 실패·미확인 인스턴스에만 같은 설정 버전을 다시 적용한 기록입니다.` : `설정 버전 ${evidence.rollbackTo}의 내용으로 되돌린 새 적용입니다. 기존 이력은 바뀌지 않습니다.`}
        </p>
      )}
      {rows && (
        <>
          <h3>조치 가능 여부</h3>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>조치</th>
                  <th>가능 여부</th>
                  <th>이유 · 하는 일</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['실패 인스턴스만 재적용', retryBlocked(row, rows), '실패·미확인 인스턴스에만 같은 설정 버전을 다시 적용합니다. 이미 적용된 인스턴스는 건드리지 않습니다.'],
                  ['롤백 요청', rollbackBlocked(row, rows), '이 버전의 내용으로 되돌리는 새 적용을 신청합니다. 승인 후 재시작 없이 적용됩니다.']
                ].map(([name, blocked, does]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>
                      <span className={'status ' + (blocked ? 'neutral' : 'good')}>{blocked ? '불가' : '가능'}</span>
                    </td>
                    <td>{blocked || does}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="rv-caption">
        최신 버전이 반영되지 않은 인스턴스는 [인스턴스 관리]에서 [재적재]로도 맞출 수 있습니다. 재기동한 인스턴스는 승인만 된 변경이 아니라 현재 운영 버전을 적재합니다(재기동은 적용이 아님).
      </p>
    </div>
  );
}

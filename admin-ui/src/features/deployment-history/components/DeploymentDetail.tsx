import * as React from 'react';
import type {Row} from '../../../shared/api/ui-port';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DeploymentEvidence,NodeDeployment,deploymentColumns,deploymentDisplay,deploymentNodes,nodeStateLabel} from '../model/deployment-display';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
export function DeploymentDetail({row,evidence,environment}:{row:Row;evidence?:DeploymentEvidence;environment?:string}){
 const view=deploymentDisplay(row,evidence,environment),nodes=deploymentNodes(row,evidence,environment);
 /** 적용 상태는 공통 상태 색(good/danger/warning/neutral)으로만 표현한다. */
 const tone=(s:NodeDeployment['state'])=>s==='APPLIED'?'good':s==='FAILED'?'danger':s==='PENDING'?'warning':'neutral';
 return <div className="deployment-detail"><h3>설정 변경 및 적용 요청</h3><DetailFields fields={deploymentColumns.map((c,i)=>[c,i===4&&nodes?formatTimestamp(view[i]):view[i]] as const)}/><h3>인스턴스별 적용 현황</h3><p className="muted">기록된 수신 확인 건수: {row[4]||'미확인'}. 수신 확인만으로 설정 반영을 확정하지 않습니다.</p><div className="table-scroll"><table><thead><tr>{['인스턴스 ID','대상 설정 버전','실제 적용 버전','적용일시','실제 적용 상태','실패 원인'].map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{nodes?nodes.map(n=><tr key={n.id}><td>{n.id}</td><td>{n.targetVersion}</td><td>{n.actualVersion||'미확인'}</td><td>{n.appliedAt?formatTimestamp(n.appliedAt):'미확인'}</td><td><span className={'status '+tone(n.state)}>{nodeStateLabel[n.state]}</span></td><td>{n.reason||'—'}</td></tr>):<tr><td colSpan={6}>인스턴스별 적용 결과를 확인할 수 없습니다.</td></tr>}</tbody></table></div><p>재적용·복구는 현재 적용 대상과 실제 설정 버전, 실행 상태 및 권한 확인 후에만 가능합니다.</p><button disabled title="대상별 적용 결과와 권한 확인 필요">재적용</button> <button disabled title="복구 대상과 안전 조건 확인 필요">복구</button></div>
}

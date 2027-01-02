import type {LogDecision} from '../../../shared/api/contracts/db-policy';

/** 저장 전에 서버가 판정한 결재 조건만 보이고 사유는 해당 작업에만 사용한다. */
export function LogDecisionFields({value,change}:{value:LogDecision;change:(next:LogDecision)=>void}) {
  const rule=value.evidence.checks[0];
  return <>
    <div className="form-grid">
    <label className="wide">변경 사유
      <input aria-required="true" maxLength={500} value={value.reason}
        onChange={event=>change({...value,reason:event.target.value})}/>
    </label></div>
    {rule.decisionRequired && rule.instantAllowed && <div className="wide"><label className="inline-check">
      <input type="checkbox" checked={value.immediate}
        onChange={event=>change({...value,immediate:event.target.checked})}/>저장 후 즉시 승인
    </label></div>}
  </>;
}

/** 버튼 이름과 실제 승인 경로가 서로 다른 안내를 하지 않도록 한다. */
export function decisionLabel(decision?:LogDecision) {
  if (!decision?.evidence.checks[0].decisionRequired) return '저장';
  return decision.immediate?'저장 후 즉시 승인':'저장 후 승인 신청';
}

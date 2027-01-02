import type {DeploymentSchedule} from '../../../shared/api/contracts/pending-deployment';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import type {ApplyMode} from '../model/apply-plan';
import {DateField} from '../../../shared/ui/forms/DateField';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {useContext,useState} from 'react';
import type {DeploymentPreview,PendingGroup} from '../../../shared/api/contracts/pending-deployment';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

interface Props {
  rows:readonly PendingGroup[];
  title:(menu:string)=>string;
  plan?:DeploymentPreview;
  busy:boolean;
  close:()=>void;
  execute:(reason:string,mode:ApplyMode,schedule?:DeploymentSchedule,minimum?:number)=>void;
}

/** 계획에 포함되는 실제 설정과 기동을 확인한 뒤에만 사유가 있는 요청을 보낸다. */
export function PendingPlanDialog({rows,plan,busy,title,close,execute}:Props) {
  const [mode,setMode]=useState<ApplyMode>('ALL');
  const [reason,setReason]=useState('');
  const [reserve,setReserve]=useState(false);
  const [local,setLocal]=useState('');
  const zones=useContext(CodeBookContext).TIME_ZONE;
  const [chosen,setZone]=useState('');
  const zone=chosen || zones?.[0]?.code || '';
  const [requested,setRequested]=useState<string>();
  const availability=plan?.availability;
  const minimum=availability ? Number(requested??availability.minimum) : undefined;
  const unavailable=availability && (minimum===undefined || !Number.isInteger(minimum)
    || minimum<availability.minimum || minimum>availability.ready);
  const evidence=plan?.evidence;
  const cancel=evidence?.cancel;
  const renewal=evidence?.renewal;
  const blocked=evidence && !cancel && !evidence.targets.length;
  const confirm=cancel?'적용 대기 취소':renewal ? renewal.canApprove?'승인 갱신 후 적용':'다시 승인 신청':reserve?'예약 적용':'적용';
  const settings=rows.flatMap(group=>group.entries);
  return <ConfirmDialog title={plan?confirm:'적용 대기 상세'}
    message={rows.length+'개 묶음 · 설정 '+settings.length+'건'+(plan?'을 함께 처리합니다.':'')}
    details={<>
      {evidence && plan && (cancel
        ? <Feedback kind="warning">승인 이력과 운영 설정은 유지합니다. 선택한 변경은 적용 대기에서 제외합니다.</Feedback>
        : <>
          <p>운영 {evidence.generation}세대 → 목표 {evidence.generation+1}세대 · 영향 거래 {plan.affected}건</p>
          <label>적용 방식 <select value={mode} disabled={busy} onChange={e=>setMode(e.target.value as ApplyMode)}>
            <CodeOptions group="APPLY_MODE" disabled={plan.rollingBlockers.length?['ROLLING']:undefined}/>
          </select></label>
          {availability && <>
            <p>업무 서버 {availability.total}대 중 정상 {availability.ready}대 · 승인 최소 {availability.minimum}대</p>
            <label>최소 정상 노드 수 <input type="number" aria-required="true" disabled={busy}
              value={requested??availability.minimum} min={availability.minimum} max={availability.ready}
              onChange={e=>setRequested(e.target.value)}/></label>
            {unavailable && <Feedback kind="warning">{availability.ready<availability.minimum
              ?'정상 서버가 부족합니다. 인스턴스 관리에서 서버 상태를 확인하세요.'
              :'승인 최소 수 이상, 정상 업무 서버 수 이하의 정수를 입력하세요.'}</Feedback>}
          </>}
          {!renewal && <div className="form-grid">
            <label className="wide"><input type="checkbox" disabled={busy} checked={reserve}
              onChange={e=>setReserve(e.target.checked)}/> 예약 적용</label>
            {reserve && <>
              <label>실행 일시<DateField label="실행 일시" kind="datetime" seconds required disabled={busy}
                value={local} onChange={setLocal}/></label>
              <label>시간대<select aria-required="true" disabled={busy} value={zone} onChange={e=>setZone(e.target.value)}>
                <CodeOptions group="TIME_ZONE"/>
              </select></label>
              <p className="wide">선택한 시간대를 기준으로 실행합니다. 운영 버전·승인·권한·대상 기동이 달라지면 예약을 취소합니다.</p>
            </>}
          </div>}
          <p>대상 {evidence.targets.length}대 · {evidence.targets.map(t=>t.name).join(mode==='ROLLING'?' → ':', ')}</p>
          <p>{mode==='ROLLING'?'한 대씩 전환 후 정상 상태를 확인합니다. 실패하면 다음 서버는 이전 설정을 유지합니다.':
            '모든 대상이 준비된 뒤 전환합니다. 한 대라도 준비에 실패하면 현재 설정을 유지합니다.'}</p>
          {!!plan.rollingBlockers.length && <Feedback kind="warning">순차 적용 불가 · {plan.rollingBlockers.join(' / ')}</Feedback>}
          {blocked && <Feedback kind="warning">연결된 대상이 없습니다. 인스턴스 상태를 확인하세요.</Feedback>}
          {renewal && <Feedback kind="warning">
            {renewal.policyChanged?'결재 조건 변경 · 재신청 필요':renewal.canApprove?'참조 변경 · 재승인 후 적용':'참조 변경 · 재신청 필요'}
            <ul>{renewal.changes.map((r,i)=><li key={i}>{r.code} · {r.before??'없음'} → {r.after??'없음'}</li>)}</ul>
          </Feedback>}
        </>)}
      <ul>{settings.map(e=><li key={e.object}>{title(e.menu)} · {e.code} · {e.name} · 현재 {e.live??'미적용'} → {e.version?e.revision:'삭제'}</li>)}</ul>
      {plan && <div className="form-grid"><label className="wide">사유
        <input aria-required="true" maxLength={500} disabled={busy} value={reason} onChange={e=>setReason(e.target.value)}/>
      </label></div>}
    </>}
    confirmLabel={plan?confirm:'확인'} busy={busy} confirmDisabled={!!plan && (!reason.trim() || blocked || unavailable || (reserve && (!local || !zones?.some(z=>z.code===zone))))}
    onCancel={close} onConfirm={()=>plan?execute(reason.trim(),mode,reserve?{local,zone}:undefined,minimum):close()}/>;
}

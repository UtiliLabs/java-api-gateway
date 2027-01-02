import {useEffect,useState} from 'react';
import type {DeploymentHistoryPort,RollbackImpact,RetryPreview} from '../../../shared/api/contracts/deployment-history';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {DeploymentDetail} from './DeploymentDetail';
import {deploymentRow} from '../api/deployment-history-api';

/** 적용 이력의 과거 기동과 현재 작업 대상을 구별하고 긴 목록은 필요할 때만 펼친다. */
function RecoveryTargets({targets}:{targets:RetryPreview['targets']}) {
  return <details>
    <summary>현재 대상 업무 서버 {targets.length}대 · 기동 ID 확인</summary>
    {targets.map(t=><p key={t.name}>{t.name} · {t.boot}</p>)}
  </details>;
}

interface Props {
  port:DeploymentHistoryPort;
  id:string;
  canSync:boolean;
  instances?:(name:string)=>void;
  close:(notice?:string)=>void;
}

/** 현재 운영 세대와 선택한 성공 작업을 서버에서 다시 확인한다. 결과 불명 상태에서는 자동 재실행하지 않는다. */
export function DeploymentHistoryPage({port,id,canSync,close,instances}:Props) {
  const [detail,setDetail]=useState<Awaited<ReturnType<DeploymentHistoryPort['read']>>>();
  const [impact,setImpact]=useState<RollbackImpact>();
  const [chosen,choose]=useState<readonly string[]>([]);
  const [retry,setRetry]=useState<RetryPreview>();
  const [withdrawing,withdraw]=useState(false);
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const [error,setError]=useState('');
  const [reason,setReason]=useState('');
  const [checked,setChecked]=useState(false);
  const [password,setPassword]=useState('');
  const [unknown,setUnknown]=useState('');
  const [denied,setDenied]=useState(false);
  const failure=(e:unknown)=>{
    if (e instanceof ApiFailure && [401,403].includes(e.status)) {setDetail(undefined);setDenied(true);}
    setError(e instanceof ApiFailure?e.summary:'처리 결과를 확인할 수 없습니다. 이력을 다시 조회하세요.');
  };
  useEffect(()=>{
    let live=true;
    setDetail(undefined); setError('');
    void port.read(id).then(result=>{if (live) setDetail(result);},e=>{if (live) failure(e);});
    return ()=>{live=false;};
  },[port,id,reload]);

  const cancel=()=>{withdraw(false);setPassword('');setReason('');setChecked(false);setImpact(undefined);setRetry(undefined);};
  const inspect=async(reapply=false)=>{
    setBusy(true);setError('');
    try {if (reapply) {
      const available=await port.retryTargets(id);
      choose(available.targets.map(t=>t.name));
      setRetry(available);
    } else setImpact(await port.impact(id));}
    catch(e) {failure(e);}
    finally {setBusy(false);}
  };
  const selected=retry?.targets.filter(t=>chosen.includes(t.name))??[];
  const ready=!!((retry ? selected.length : (checked && password)) && reason.trim() && !busy && canSync && !unknown);
  const restore=async()=>{
    if ((!impact && !retry) || !ready) return;
    const key=crypto.randomUUID();
    setBusy(true);setPassword('');
    try {
      const job=retry ? await port.retry(id,{...retry,targets:selected},reason.trim(),key) :
        await port.restore(impact!,reason.trim(),password,key);
      close((retry?'재적용':'롤백')+'을 요청했습니다. 적용 ID '+job+'의 인스턴스별 결과를 확인하세요.');
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) setUnknown(key);
      failure(e);
    } finally {cancel();setBusy(false);}
  };
  const cancelSchedule=async()=>{
    if (busy || !reason.trim() || !canSync || unknown || !detail?.withdrawAllowed || detail.record.state!=='SCHEDULED') return;
    const key=crypto.randomUUID();
    setBusy(true);
    try {
      await port.cancel(id,reason.trim(),key);
      close('예약을 취소했습니다. 승인본은 적용 대기에 남습니다.');
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) setUnknown(key);
      failure(e);
    } finally {cancel();setBusy(false);}
  };
  const result=async()=>{
    setBusy(true);
    try {
      if (await port.result(unknown)) close('작업 요청이 처리되었습니다. 새 적용 이력을 확인하세요.');
      else setError('요청 결과가 아직 확인되지 않습니다. 잠시 후 결과를 다시 조회하세요.');
    } catch(e) {failure(e);}
    finally {setBusy(false);}
  };
  const r=detail?.record;
  const accessible=detail?.evidence.targets.filter(n=>n.canViewInstance===true)??[];
  const resync=detail?.evidence.kind==='NODE_RESYNC';
  const blocked= !r || !['APPLIED','ROLLED_BACK'].includes(r.state)?'전체 적용을 확인한 이력만 선택하세요.':
    !r.version || r.version>=detail!.current?'현재 운영 버전보다 앞선 버전만 복구할 수 있습니다.':
    !detail?.restorable?'이 버전의 전체 서버 적용이 확인되지 않았습니다.':'';
  const retryBlock=detail?.retryable?'':r?.state==='FAILED'?'준비에 실패했습니다. 적용 대기에서 다시 적용하세요.':
    '현재 운영 버전의 최신 실패·미확인 인스턴스만 재적용할 수 있습니다.';
  return <RecordFrame label="설정 적용 이력" title={'설정 적용 이력 · '+id} recordId={id}
    actions={<>
      <button disabled={busy} onClick={()=>close()}>목록으로</button>
      {!denied && <button disabled={busy} onClick={()=>setReload(v=>v+1)}>새로고침</button>}
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {!detail && !error && <p>인스턴스별 적용 결과를 조회하고 있습니다.</p>}
    {detail && r && <>
      <DeploymentDetail retryable={canSync && detail.retryable} row={[id,String(r.version ?? '—'),r.owner]} serverView={deploymentRow(r)}
        evidence={detail.evidence} environment={detail.evidence.environment}/>
      {r.reason && <Feedback kind="warning">작업 사유 코드 · {r.reason}</Feedback>}
      {instances && accessible.length>0 && <Section title="인스턴스 관리">
        {accessible.map(n=><button key={n.id} onClick={()=>instances(n.id)}>{n.id} · 현재 상태 보기</button>)}
      </Section>}
      {canSync && !resync && r.state!=='CANCELLED' && (r.state!=='SCHEDULED'||detail.withdrawAllowed||unknown) && <Section title="업무 조치">
        {unknown ? <button disabled={busy} onClick={()=>void result()}>작업 요청 결과 조회</button> :
          r.state==='SCHEDULED'?<button disabled={busy} onClick={()=>withdraw(true)}>예약 취소</button>:
          <>{detail.retryAllowed && <button disabled={busy || !!retryBlock} title={retryBlock || undefined} onClick={()=>void inspect(true)}>실패 인스턴스만 재적용</button>}
          <button disabled={busy || !!blocked} title={blocked || undefined} onClick={()=>void inspect()}>이 버전으로 롤백</button></>}
      </Section>}
    </>}
    {withdrawing && canSync && detail?.withdrawAllowed && <ConfirmDialog title="예약 취소" busy={busy} confirmDisabled={!reason.trim()}
      message="실행 전인 예약만 취소합니다. 승인본은 유지됩니다." confirmLabel="예약 취소"
      details={<label>취소 사유 <input aria-required="true" disabled={busy} maxLength={500} value={reason}
        onChange={e=>setReason(e.target.value)}/></label>} onCancel={cancel} onConfirm={()=>void cancelSchedule()}/>}
    {retry && canSync && <ConfirmDialog title="실패 인스턴스만 재적용" busy={busy} confirmDisabled={!ready}
      confirmLabel="재적용" onCancel={cancel} onConfirm={()=>void restore()}
      message={`운영 버전 ${retry.generation} · 재적용 대상 ${selected.length}/${retry.targets.length}대 선택`}
      details={<>
        {retry.targets.length>0 && <div className="action-buttons" role="group" aria-label="재적용 대상">
          {retry.targets.map(t=><label key={t.name} className="inline-check">
            <input type="checkbox" disabled={busy} checked={chosen.includes(t.name)} onChange={e=>choose(e.target.checked?
              [...chosen,t.name]:chosen.filter(name=>name!==t.name))}/>{t.name}
          </label>)}
        </div>}
        {!!retry.offline.length && <Feedback kind="warning">연결 복구 후 재적용 · {retry.offline.join(', ')}</Feedback>}
        {selected.length>0 && <RecoveryTargets targets={selected}/>}
        {selected.length>0 && <div className="form-grid"><label className="wide">사유<input aria-required="true" value={reason}
          disabled={busy} maxLength={500} onChange={e=>setReason(e.target.value)}/></label></div>}
      </>}/>}
    {impact && canSync && <ConfirmDialog title="설정 롤백 확인" busy={busy} confirmDisabled={!ready}
      confirmLabel="롤백 실행" onCancel={cancel} onConfirm={()=>void restore()}
      message={`현재 운영 버전 ${impact.current}에서 버전 ${impact.target}의 내용으로 새 버전을 만듭니다. 모든 대상에 동시 적용하며 계정·권한·차단·키 폐기는 유지합니다.`}
      details={<>
        <p>변경 대상 {impact.changes.length+impact.hidden}건 · 영향 거래 {impact.affectedTrades}건</p>
        <RecoveryTargets targets={impact.targets}/>
        <details><summary>복구 범위 보기</summary>
          {impact.changes.map(c=><p key={c.menu+'/'+c.code}>{c.code} · {c.removed?'운영 구성에서 제외':'이전 내용 복원'}</p>)}
          {impact.hidden>0 && <p>조회 권한이 없는 설정 {impact.hidden}건 포함</p>}
        </details>
        <div className="form-grid">
          <label className="wide">사유<input aria-required="true" value={reason} disabled={busy} maxLength={500} onChange={e=>setReason(e.target.value)}/></label>
          <label className="wide">현재 비밀번호<input aria-required="true" type="password" autoComplete="current-password" disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/></label>
        </div>
        <label className="inline-check"><input type="checkbox" disabled={busy} checked={checked} onChange={e=>setChecked(e.target.checked)}/> 이후 변경도 함께 되돌아가는 범위를 확인했습니다.</label>
      </>}/>}
  </RecordFrame>;
}

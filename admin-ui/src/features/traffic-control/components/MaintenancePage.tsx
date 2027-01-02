import {useEffect,useState} from 'react';
import type {MaintenancePort,MaintenanceDetails,MaintenanceImpact} from '../../../shared/api/contracts/maintenance';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {codeOf} from '../../../shared/codes/built-in-codes';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {MaintenanceSummary} from './MaintenanceSummary';
import {MaintenanceForm} from './MaintenanceForm';

interface Props {row:readonly string[];port:MaintenancePort;guard:(dirty:boolean,saving:boolean)=>void;leave:(run:()=>void)=>void;close:(message?:string)=>void}
type Action='예약 확정'|'예약 취소'|'편집 자료 삭제';

/** 편집 자료는 영향 확인 후에만 예약한다. 저장과 예약의 결과를 구별하고 불명확한 요청을 자동 반복하지 않는다. */
export function MaintenancePage({row,port,close,guard,leave}:Props) {
  const [editing,edit]=useState(false);
  const [id,target,type,start,end,state]=row;
  const draft=codeOf('CONTROL_STATE',state)==='DRAFT';
  const [detail,setDetail]=useState<MaintenanceDetails>();
  const [impact,setImpact]=useState<MaintenanceImpact>();
  const [action,ask]=useState<Action>();
  const [reason,explain]=useState('');
  const [password,authenticate]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  useEffect(()=>{
    let active=true;
    port.read(id,draft).then(data=>{if(active)setDetail(data);},
      e=>{if(active)fail(e instanceof ApiFailure?e.summary:'목록에서 최신 상태를 확인하세요.');});
    return ()=>{active=false;};
  },[port,id,draft]);

  const dismiss=()=>{ask(undefined);authenticate('');explain('');setImpact(undefined);};
  const inspect=async()=>{
    if (!detail?.version || busy) return;
    setBusy(true);fail('');
    try { setImpact(await port.inspect(id,detail.version));ask('예약 확정'); }
    catch(e) { fail(e instanceof ApiFailure?e.summary:'영향 범위를 확인하지 못했습니다.'); }
    finally { setBusy(false); }
  };
  const submit=async()=>{
    if (!detail || busy || !action) return;
    setBusy(true);fail('');dismiss();
    try {
      if (action==='예약 확정' && impact && detail.version) {
        const group=await port.schedule(id,detail.version,impact.validationId,password);
        close('점검을 예약했습니다. 통제 ID '+group);
      } else if (action==='편집 자료 삭제' && detail.deletable && detail.version) {
        await port.remove(id,detail.version,reason.trim());close('편집 자료를 삭제했습니다.');
      } else if (action==='예약 취소' && detail.cancellable) {
        await port.cancel(id,detail.revision,reason.trim(),password);close('예약을 취소했습니다.');
      }
    } catch(e) {
      if (e instanceof ApiFailure && e.status>0 && e.status<500) fail(e.summary);
      else { setDetail(undefined);fail('처리 결과를 확인할 수 없습니다. 목록에서 상태를 다시 확인하세요.'); }
    } finally { setBusy(false); }
  };
  const response=detail?.response;
  const schedule=action==='예약 확정';
  const removing=action==='편집 자료 삭제';
  if (editing && detail?.previous) return <MaintenanceForm port={port} guard={guard} leave={leave}
    previous={{id,revision:detail.revision}} initial={detail.previous} target={target}
    close={message=>{if(message) close(message);else edit(false);}}/>;
  return <RecordFrame title={type+' · '+id} label="점검 상세" recordId={id} actions={<>
    <button disabled={busy} onClick={()=>close()}>목록으로</button>
    {detail?.deletable && <button disabled={busy} onClick={()=>ask('편집 자료 삭제')}>편집 자료 삭제</button>}
    {detail?.previous && <button disabled={busy} onClick={()=>edit(true)}>예약 변경</button>}
    {detail?.cancellable && <button disabled={busy} onClick={()=>ask('예약 취소')}>예약 취소</button>}
    {detail?.version && <button className="primary" disabled={busy} onClick={()=>void inspect()}>영향 확인 후 예약</button>}
  </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    <Section title="통제 정보"><DetailFields fields={[[ '상태',state],['대상',target],['시작일시',start],['종료일시',end],
      ['설정 시간대',detail?.zone],['사유',detail?.reason]]}/></Section>
    {response && <Section title="차단 응답"><DetailFields fields={response.mode==='DEFAULT'
      ? [['응답 방식','기본값 상속']]
      : [['응답 방식','직접 설정'],['HTTP 코드',String(response.status)],['Content-Type',response.contentType],
         ['문자셋',response.charset],['응답 메시지',response.body]]}/></Section>}
    {action && <ConfirmDialog title={action} message={schedule?'아래 범위의 새 요청을 지정한 기간에 제한합니다.':
      removing?'이 편집 자료를 삭제합니다.':'이 예약을 취소합니다.'}
      details={<>
        {impact && <MaintenanceSummary impact={impact}/>}
        <div className="form-grid">
          {!schedule && <label className="wide">사유<input aria-required="true" value={reason} maxLength={500}
            onChange={e=>explain(e.target.value)}/></label>}
          {!removing && <label className="wide">본인 확인 비밀번호<input aria-required="true" type="password"
            autoComplete="current-password" value={password} onChange={e=>authenticate(e.target.value)}/></label>}
        </div>
      </>} confirmLabel={action} confirmDisabled={(!schedule && !reason.trim()) || (!removing && !password)}
      busy={busy} onCancel={dismiss} onConfirm={()=>void submit()}/>}
  </RecordFrame>;
}

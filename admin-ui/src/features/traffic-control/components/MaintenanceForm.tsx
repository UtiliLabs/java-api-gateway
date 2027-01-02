import {useContext,useEffect,useState} from 'react';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import type {ControlChoice,MaintenanceInput,MaintenanceImpact,MaintenancePort,Previous} from '../../../shared/api/contracts/maintenance';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {DateField} from '../../../shared/ui/forms/DateField';
import {ReferencePicker,PICKER_LIMIT} from '../../../shared/ui/forms/ReferencePicker';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {MaintenanceSummary} from './MaintenanceSummary';

interface Props {
  port:MaintenancePort;initial?:MaintenanceInput;previous?:Previous;target?:string;
  guard:(dirty:boolean,saving:boolean)=>void;leave:(run:()=>void)=>void;close:(message?:string)=>void;
}

const keyOf=({code,reference:r}:ControlChoice)=>[code,r.channel,r.endpoint].filter(Boolean).join(' · ');

/** 대상 선택과 실제 실행을 분리한다. 변경은 동일한 예약과 대상만 다시 확인한다. */
export function MaintenanceForm({port,initial,previous,target,guard,leave,close}:Props) {
  const codes=useContext(CodeBookContext);
  const [input,setInput]=useState<MaintenanceInput>(()=>initial??{
    selection:{kind:codes.CONTROL_TARGET?.find(t=>t.code!=='ALL')?.code??'',targets:[]},
    start:'',end:'',zone:codes.TIME_ZONE?.[0]?.code??'',reason:'',response:{mode:'DEFAULT'}
  });
  const [text,search]=useState('');
  const [results,list]=useState<ControlChoice[]>([]);
  const [selected,pick]=useState<ControlChoice[]>([]);
  const [global,allowAll]=useState(false);
  const [more,overflow]=useState(false);
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const [dirty,mark]=useState(false);
  const [blocked,block]=useState(false);
  const [impact,show]=useState<MaintenanceImpact>();
  const [password,authenticate]=useState('');
  const {selection:{kind},response}=input;
  useEffect(()=>{
    if (previous || !kind) return;
    let live=true;
    list([]);overflow(false);
    const timer=setTimeout(()=>{
      port.targets(kind,text,PICKER_LIMIT).then(data=>{
        if (live) {list(data.items);overflow(data.more);allowAll(data.global);fail('');}
      },()=>{if(live){allowAll(false);fail('대상을 조회할 수 없습니다. 권한을 확인하세요.');}});
    },text?250:0);
    return ()=>{live=false;clearTimeout(timer);};
  },[kind,text,port,previous]);
  function change(patch:Partial<MaintenanceInput>) {
    setInput(old=>({...old,...patch}));mark(true);guard(true,false);fail('');
  }
  const dismiss=()=>{show(undefined);authenticate('');};
  const submit=async()=>{
    if (busy || blocked) return;
    if(input.start>=input.end){fail('종료일시는 시작일시보다 늦어야 합니다.');return;}
    wait(true);guard(dirty,true);fail('');
    try {
      if (!impact) {show(await port.preview(input,previous));return;}
      dismiss();
      const group=await port.reserve(input,impact.validationId,password,previous);
      guard(false,false);close('점검을 예약했습니다. 통제 ID '+group);
      return;
    } catch(e) {
      if (impact) guard(dirty,false);
      if (e instanceof ApiFailure && e.status>0 && e.status<500) fail(e.summary);
      else if (impact) {block(true);fail('예약 결과가 불명확합니다. 목록에서 예약 상태를 확인하세요.');}
      else fail('점검 영향 범위를 확인하지 못했습니다. 입력과 연결 상태를 확인하세요.');
    } finally {
      wait(false);
      if (!impact) guard(dirty,false);
    }
  };
  const choices=new Map([...selected,...results].map(t=>[keyOf(t),t]));
  const title=previous?'예약 변경':'점검 등록';
  const missing=!input.start || !input.end || !input.zone || !input.reason.trim() ||
    (kind==='ALL'?!previous && !global:!input.selection.targets.length) ||
    (response.mode==='CUSTOM' && (!response.status || !response.body || !response.contentType || !response.charset));
  return <RecordFrame title={title} label={title} footer={<>
    <button disabled={busy} onClick={()=>leave(()=>{guard(false,false);close();})}>취소</button>
    <div className="grow"/>
    <button className="primary" disabled={busy || blocked || !!missing || (!!previous && !dirty)}
      title={missing?'필수 항목을 입력하세요.':previous && !dirty?'변경한 내용이 없습니다.':undefined}
      onClick={()=>void submit()}>영향 확인 후 예약</button>
  </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    <fieldset disabled={busy || blocked || !!impact}>
      <FormSection title="점검 대상">
        {previous?<label className="wide">대상<input aria-label="대상" value={target} disabled/></label>:<>
          <label className="wide">대상 유형<select aria-required="true" value={kind} onChange={e=>{
            pick([]);list([]);search('');change({selection:{kind:e.target.value,targets:[]}});
          }}><CodeOptions group="CONTROL_TARGET" only={codes.CONTROL_TARGET?.filter(v=>global || v.code!=='ALL').map(v=>v.code)}/></select></label>
          {kind!=='ALL' && <div className="form-field wide" role="group" aria-label="대상">
            <span className="form-name" aria-required="true">대상 · <small>{selected.length}개 선택</small></span>
            <div className="form-control"><ReferencePicker key={kind} label="대상" multiple required
              options={results.map(keyOf)} value={selected.map(keyOf).join(', ')}
              describe={v=>choices.get(v)?.name??''} onSearch={search}
              onChange={v=>{
                const next=v.split(', ').map(k=>choices.get(k)).filter((t):t is ControlChoice=>!!t);
                pick(next);change({selection:{kind,targets:next.map(t=>t.reference)}});
              }}/>
              {more && <small>일부 대상만 표시됩니다. 검색어를 더 입력하세요.</small>}
            </div>
          </div>}
        </>}
      </FormSection>
      <FormSection title="점검 일정">
        <label>시작일시<DateField required label="시작일시" kind="datetime" value={input.start} onChange={start=>change({start})}/></label>
        <label>종료일시<DateField required label="종료일시" kind="datetime" value={input.end} onChange={end=>change({end})}/></label>
        <label>시간대<select aria-required="true" value={input.zone} onChange={e=>change({zone:e.target.value})}>
          <CodeOptions group="TIME_ZONE"/></select></label>
        <label className="wide">사유<textarea aria-required="true" maxLength={500} value={input.reason} onChange={e=>change({reason:e.target.value})}/></label>
      </FormSection>
      <FormSection title="차단 응답">
        <label>응답 방식<select aria-required="true" value={response.mode} onChange={e=>change({response:e.target.value==='DEFAULT'?
          {mode:'DEFAULT'}:{mode:'CUSTOM',charset:codes.CHARSET?.[0]?.code,contentType:codes.CONTENT_TYPE?.[0]?.code}})}>
          <CodeOptions group="CONTROL_RESPONSE"/></select></label>
        {response.mode==='CUSTOM' && <>
          <label>HTTP 코드<input type="number" min={400} max={599} aria-required="true" value={response.status??''}
            onChange={e=>change({response:{...response,status:Number(e.target.value)||undefined}})}/></label>
          <label>Content-Type<select aria-required="true" value={response.contentType}
            onChange={e=>change({response:{...response,contentType:e.target.value}})}><CodeOptions group="CONTENT_TYPE"/></select></label>
          <label>문자셋<select aria-required="true" value={response.charset}
            onChange={e=>change({response:{...response,charset:e.target.value}})}><CodeOptions group="CHARSET"/></select></label>
          <label className="wide">응답 메시지<textarea aria-required="true" value={response.body??''} maxLength={200}
            onChange={e=>change({response:{...response,body:e.target.value}})}/></label>
        </>}
      </FormSection>
    </fieldset>
    {impact && <ConfirmDialog title={title} message="점검 기간과 영향 범위를 확인하세요." details={<>
      <MaintenanceSummary impact={impact}/>
      <div className="form-grid"><label className="wide">본인 확인 비밀번호<input aria-required="true" type="password"
        autoComplete="current-password" value={password} onChange={e=>authenticate(e.target.value)}/></label></div>
    </>} confirmLabel={previous?'예약 변경':'예약 확정'} confirmDisabled={!password} busy={busy}
      onConfirm={()=>void submit()} onCancel={dismiss}/>}
  </RecordFrame>;
}

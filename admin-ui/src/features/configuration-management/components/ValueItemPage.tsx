import {useContext,useEffect,useState} from 'react';
import type {ValueItemPort,ValueDocument,ValueDetail,ValueEvidence} from '../../../shared/api/contracts/value-item';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {useConfigurationChange} from './useConfigurationChange';
import {ValueLocations} from './ValueLocations';

interface Props {
  syncItem?:(code:string,revision:number)=>React.ReactNode;
  port:ValueItemPort;id?:string;close:(message?:string)=>void;
  guard:(dirty:boolean,busy:boolean)=>void;leave:(action:()=>void)=>void;
}

const empty:ValueDocument={name:'',direction:'',valueType:'',enabled:false,secret:false,maxLength:0,purposes:[],
  selectors:[{format:'HEADER',location:'',charset:null,offset:0,length:0}]};

/** 운영본과 신청 중인 변경을 구분한다. 승인 생략·즉시 승인 선택은 검증 응답을 기준으로 한다. */
export function ValueItemPage({port,id,guard,leave,close,syncItem}:Props) {
  const [original,load]=useState<ValueDetail>();
  const [code,identify]=useState(id??'');
  const [doc,set]=useState(empty);
  const [copy,duplicate]=useState(false);
  const [editing,edit]=useState(!id);
  const [immediate,choose]=useState(false);
  const purposes=useContext(CodeBookContext).VALUE_PURPOSE??[];
  const input={code,document:doc,revision:copy?undefined:original?.revision};
  const {busy,error,unknown,result,confirm,ask,reason,explain,failure,changed,check,save}=useConfigurationChange<ValueEvidence>({
    guard,close,editing,clear:()=>{load(undefined);set(empty);edit(false);},
    check:async()=>{
      const evidence=await port.check(input);
      const rule=evidence.checks[0];
      choose(rule.decisionRequired && rule.instantAllowed);
      return evidence;
    },
    save:(evidence,text,key)=>port.save(input,evidence,text,immediate,key),result:key=>port.result(key)
  });
  useEffect(()=>{
    if (!id) return;
    let active=true;
    void port.read(id).then(detail=>{if(active){load(detail);set(detail.document);}},e=>{if(active) failure(e);});
    return ()=>{active=false;};
  },[port,id]);
  const update=(patch:Partial<ValueDocument>)=>{set({...doc,...patch});changed();};
  const disabled=busy || !!unknown;
  const policy=confirm && confirm!=='delete'?confirm.checks[0]:undefined;
  const label=policy?.decisionRequired?(immediate?'저장 후 즉시 승인':'저장 후 신청'):'저장';
  return <RecordFrame label="값 추출 관리" title={'값 추출 관리 · '+(copy?'복사등록':id??'신규 등록')}
    actions={<>{!editing && <button disabled={busy} onClick={()=>leave(()=>close())}>목록으로</button>}
      {!editing && original?.create && <button disabled={disabled} onClick={()=>{
        identify('');duplicate(true);edit(true);update({enabled:false});
      }}>복사등록</button>}
      {!editing && original?.edit && <button className="primary" disabled={disabled} onClick={()=>edit(true)}>수정</button>}</>}
    footer={editing && <>
      <button disabled={disabled} onClick={()=>leave(()=>{
        if (!original) {close();return;}
        set(original.document);identify(original.code);duplicate(false);edit(false);guard(false,false);
      })}>취소</button>
      <button form="value-item-form" type="submit" className="primary" disabled={disabled || !doc.purposes.length}
        title={!doc.purposes.length?'허용 용도를 선택하세요.':undefined}>설정 검증</button>
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 ID {unknown} <button disabled={busy} onClick={()=>void result()}>요청 결과 조회</button></Feedback>}
    {(original || editing) && <form id="value-item-form" onSubmit={e=>{e.preventDefault();void check();}}>
      <Section title="기본 정보" caption={original && !copy?'변경 번호 '+original.revision+' · 운영 '+(original.appliedRevision??'미적용'):undefined}>
        <fieldset className="form-grid" disabled={!editing || disabled}>
          <label>항목 ID<input required aria-required="true" maxLength={64} disabled={!!id && !copy} value={code}
            onChange={e=>{identify(e.target.value);changed();}}/></label>
          <label>항목 이름<input required aria-required="true" value={doc.name} onChange={e=>update({name:e.target.value})}/></label>
          <label>방향<select required aria-required="true" value={doc.direction} onChange={e=>update({direction:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="VALUE_DIRECTION"/></select></label>
          <label>사용 여부<select value={doc.enabled?'Y':'N'} disabled={!!original && !copy && !original.status}
            onChange={e=>update({enabled:e.target.value==='Y'})}><CodeOptions group="USE_YN"/></select></label>
          <label>타입<select required aria-required="true" value={doc.valueType} onChange={e=>update({valueType:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="VALUE_TYPE"/></select></label>
          <label>최대 문자 수<input type="number" min={1} required aria-required="true" value={doc.maxLength||''}
            onChange={e=>update({maxLength:Number(e.target.value)})}/></label>
          <label>민감도<select value={doc.secret?'PROTECTED':'NORMAL'} onChange={e=>update({secret:e.target.value==='PROTECTED'})}>
            <CodeOptions group="VALUE_SENSITIVITY"/></select></label>
          <label>설명<input value={doc.description??''} onChange={e=>update({description:e.target.value})}/></label>
        </fieldset>
      </Section>
      <Section title="허용 용도">
        <div className="action-buttons">{purposes.map(p=><label className="inline-check" key={p.code}>
          <input type="checkbox" disabled={!editing || disabled} checked={doc.purposes.includes(p.code)}
            onChange={e=>update({purposes:e.target.checked?[...doc.purposes,p.code]:doc.purposes.filter(code=>code!==p.code)})}/>{p.name}
        </label>)}</div>
      </Section>
      <ValueLocations rows={doc.selectors} editing={editing} disabled={disabled} change={selectors=>update({selectors})}/>
    </form>}
    {!editing && original && <Section title="변경·적용 처리">
      <DetailFields fields={[[ '영향 거래',(original.impact.trades.join(', ')||'없음')+(original.impact.more?' 외 추가 대상':'') ]]}/>
      {original.sync && syncItem?.(original.code,original.revision)}
    </Section>}
    {policy && <ConfirmDialog title="값 추출 항목 저장" message={code+' · '+doc.name} confirmLabel={label}
      busy={busy} confirmDisabled={!reason.trim()} onCancel={()=>{ask(undefined);explain('');}} onConfirm={()=>void save()}
      details={<>
        {original && !copy && <p>영향 거래 · {original.impact.trades.join(', ')||'없음'}{original.impact.more?' 외 추가 대상':''}</p>}
        {policy.decisionRequired && policy.instantAllowed && <label className="inline-check"><input type="checkbox" checked={immediate} disabled={busy}
          onChange={e=>choose(e.target.checked)}/> 즉시 승인</label>}
        <label>변경 사유<input aria-required="true" maxLength={500} value={reason} disabled={busy} onChange={e=>explain(e.target.value)}/></label>
      </>}/>}
  </RecordFrame>;
}

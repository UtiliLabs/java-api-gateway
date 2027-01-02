import {useEffect,useState} from 'react';
import type {ValueDetail,ValueEvidence} from '../../../shared/api/contracts/value-item';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {ActionRow,ActionTable} from '../../../shared/ui/pages/ActionTable';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {useConfigurationChange} from './useConfigurationChange';

interface Base {name:string;direction?:string;enabled:boolean;description?:string|null}
type Input<D>={code:string;revision?:number;document:D};
type Detail<D>=Omit<ValueDetail,'document'>&{document:D;syncTarget?:{code:string;revision:number}|null};
type Render<D>=(doc:D,update:(patch:Partial<D>)=>void,editing:boolean,disabled:boolean,replace:(next:D)=>void)=>React.ReactNode;
interface Port<D> {
  read:(code:string)=>Promise<Detail<D>>;
  check:(input:Input<D>)=>Promise<ValueEvidence>;
  save:(input:Input<D>,evidence:ValueEvidence,reason:string,immediate:boolean,key:string)=>Promise<{message:string}>;
  result:(key:string)=>Promise<boolean>;
  retire:(item:Detail<D>,reason:string,key:string)=>Promise<{message:string}>;
}
export interface PolicyProps<P> {
  port:P;id?:string;close:(message?:string)=>void;
  syncItem?:(kind:string,code:string,revision:number)=>React.ReactNode;
  guard:(dirty:boolean,busy:boolean)=>void;leave:(action:()=>void)=>void;
}
interface Props<D> extends PolicyProps<Port<D>> {
  initial:D;title:string;subject:string;kind:string|((doc:D)=>string);hideDescription?:boolean;hideName?:boolean;readTrial?:(doc:D)=>boolean;fields:Render<D>;sections:Render<D>;
  invalid?:(doc:D)=>string|undefined;
  fixedStatus?:(doc:D)=>boolean;copyFields?:(doc:D)=>D;restore?:(doc:D)=>D;
  trial?:(input:Input<D>,disabled:boolean,failure:(e:unknown)=>void,editing:boolean,applied:boolean)=>React.ReactNode;
}

/** 정책별 편집 필드와 별개로 상세·권한·변경 검증·신청·동기화·삭제의 흐름을 일치시킨다. */
export function PolicyRecord<D extends Base>({port,id,guard,leave,close,syncItem,initial,title,subject,kind,
  fields,sections,trial,invalid,fixedStatus,hideDescription,hideName,readTrial,copyFields,restore}:Props<D>) {
  const [original,load]=useState<Detail<D>>();
  const [code,identify]=useState(id??'');
  const [doc,set]=useState(initial);
  const [copy,duplicate]=useState(false);
  const [editing,edit]=useState(!id);
  const [immediate,choose]=useState(false);
  const problem=invalid?.(doc);
  const input={code,document:doc,revision:copy?undefined:original?.revision};
  const {busy,error,unknown,result,confirm,ask,reason,explain,failure,changed,check,save}=useConfigurationChange<ValueEvidence>({
    guard,close,editing,clear:()=>{load(undefined);set(initial);edit(false);},
    check:async()=>{
      const evidence=await port.check(input);
      const rule=evidence.checks[0];
      choose(rule.decisionRequired && rule.instantAllowed);
      return evidence;
    },
    remove:original?.delete && !copy?(text,key)=>port.retire(original,text,key):undefined,
    save:(evidence,text,key)=>port.save(input,evidence,text,immediate,key),result:key=>port.result(key)
  });
  useEffect(()=>{
    if (!id) return;
    let active=true;
    void port.read(id).then(detail=>{if(active){load(detail);set(detail.document);}},e=>{if(active) failure(e);});
    return ()=>{active=false;};
  },[port,id]);
  const update=(patch:Partial<Base>|Partial<D>)=>{set({...doc,...patch});changed();};
  const disabled=busy || !!unknown;
  const blocked=original?.referenced?'사용처에서 이 항목의 연결을 먼저 해제하세요.':
    doc.enabled?'사용 중지를 적용한 뒤 삭제할 수 있습니다.':
    original?.syncTarget || original?.revision!==original?.appliedRevision?'진행 중인 변경의 적용 상태를 확인하세요.':'';
  const policy=confirm && confirm!=='delete'?confirm.checks[0]:undefined;
  const label=policy?.decisionRequired?(immediate?'저장 후 즉시 승인':'저장 후 신청'):'저장';
  return <RecordFrame label={title} title={title+' · '+(copy?'복사등록':id??'신규 등록')}
    actions={<>{!editing && <button disabled={busy} onClick={()=>leave(()=>close())}>목록으로</button>}
      {!editing && original?.create && <button disabled={disabled} onClick={()=>{
        identify('');duplicate(true);edit(true);set({...(copyFields?copyFields(doc):doc),enabled:false});changed();
      }}>복사등록</button>}
      {!editing && original?.edit && restore && <button disabled={disabled} onClick={()=>{
        edit(true);set(restore(doc));changed();
      }}>기본 복원</button>}
      {!editing && original?.edit && <button className="primary" disabled={disabled} onClick={()=>edit(true)}>수정</button>}</>}
    footer={editing && <>
      <button disabled={disabled} onClick={()=>leave(()=>{
        if (!original) {close();return;}
        set(original.document);identify(original.code);duplicate(false);edit(false);guard(false,false);
      })}>취소</button>
      <button form="policy-record-form" type="submit" className="primary" disabled={disabled || !!problem}
        title={problem}>설정 검증</button>
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 ID {unknown} <button disabled={busy} onClick={()=>void result()}>요청 결과 조회</button></Feedback>}
    {(original || editing) && <form id="policy-record-form" onSubmit={e=>{e.preventDefault();void check();}}>
      <Section title="기본 정보" caption={original && !copy?'변경 번호 '+original.revision+' · 운영 '+(original.appliedRevision??'미적용')+(original.syncTarget?' · 연결 설정 미적용':''):undefined}>
        <fieldset className="form-grid" disabled={!editing || disabled}>
          <label>{subject} ID<input required aria-required="true" maxLength={64} disabled={!!id && !copy} value={code}
            onChange={e=>{identify(e.target.value);changed();}}/></label>
          {!hideName && <label>{subject} 이름<input required aria-required="true" value={doc.name} onChange={e=>update({name:e.target.value})}/></label>}
          {doc.direction!==undefined && <label>방향<select required aria-required="true" value={doc.direction} onChange={e=>update({direction:e.target.value})}>
            <option value="">선택하세요</option><CodeOptions group="VALUE_DIRECTION"/></select></label>}
          <label>사용 여부<select value={doc.enabled?'Y':'N'} disabled={!!original && !copy && (!original.status || fixedStatus?.(doc))}
            onChange={e=>update({enabled:e.target.value==='Y'})}><CodeOptions group="USE_YN"/></select></label>
          {fields(doc,update,editing,disabled,next=>{set(next);changed();})}
          {!hideDescription && <label>설명<input value={doc.description??''} onChange={e=>update({description:e.target.value})}/></label>}
        </fieldset>
      </Section>
      {sections(doc,update,editing,disabled,next=>{set(next);changed();})}
    </form>}
    {(editing || original?.edit || original && readTrial?.(doc)) && trial?.(input,disabled,failure,editing,!!original && original.revision===original.appliedRevision)}
    {!editing && original && <Section title="변경·적용 처리">
      <DetailFields fields={[[ '영향 거래',(original.impact.trades.join(', ')||'없음')+(original.impact.more?' 외 추가 대상':'') ]]}/>
      {original.sync && syncItem?.(typeof kind==='string'?kind:kind(doc),original.syncTarget?.code??original.code,original.syncTarget?.revision??original.revision)}
    </Section>}
    {!editing && original?.delete && <Section title="업무 조치">
      <ActionTable><ActionRow name="삭제" blocked={[['삭제',blocked]]}>
        <button className="danger" disabled={disabled || !!blocked} title={blocked || undefined}
          onClick={()=>{explain('');ask('delete');}}>삭제</button>
      </ActionRow></ActionTable>
    </Section>}
    {(policy || confirm==='delete') && <ConfirmDialog title={title+' · '+(policy?'저장':'삭제')}
      message={code+' · '+doc.name} confirmLabel={policy?label:'삭제'}
      busy={busy} confirmDisabled={!reason.trim()} onCancel={()=>{ask(undefined);explain('');}} onConfirm={()=>void save()}
      details={<>
        {original && !copy && <p>영향 거래 · {original.impact.trades.join(', ')||'없음'}{original.impact.more?' 외 추가 대상':''}</p>}
        {policy?.decisionRequired && policy.instantAllowed && <label className="inline-check"><input type="checkbox" checked={immediate} disabled={busy}
          onChange={e=>choose(e.target.checked)}/> 즉시 승인</label>}
        <label>{policy?'변경 사유':'삭제 사유'}<input aria-required="true" maxLength={500} value={reason} disabled={busy} onChange={e=>explain(e.target.value)}/></label>
      </>}/>}
  </RecordFrame>;
}

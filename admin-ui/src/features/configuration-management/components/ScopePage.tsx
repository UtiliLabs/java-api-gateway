import {useEffect,useState} from 'react';
import type {ScopeDetail,ScopeDocument,ScopeOptions,ScopePort} from '../../../shared/api/contracts/scope';
import {useConfigurationChange} from './useConfigurationChange';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {ReferencePicker} from '../../../shared/ui/forms/ReferencePicker';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';

interface Props {
  port:ScopePort;id?:string;close:(message?:string)=>void;
  guard:(dirty:boolean,busy:boolean)=>void;leave:(action:()=>void)=>void;
}

const empty:ScopeDocument={server:'',scope:'',name:'',enabled:false,trades:[]};

/** 신규·복사등록에서는 발급 서버와 Scope ID를 직접 고른다. 기존 권한이나 거래 연결을 복제하지 않는다. */
export function ScopePage({port,id,close,guard,leave}:Props) {
  const [original,load]=useState<ScopeDetail>();
  const [options,select]=useState<ScopeOptions>();
  const [doc,set]=useState(empty);
  const [editing,edit]=useState(!id);
  const [copy,duplicate]=useState(false);
  const revision=copy?undefined:original?.revision;
  const input={objectId:copy?undefined:id,revision,document:doc};
  const available=copy?[]:original?.available??[];
  const {error,fail,busy,unknown,confirm,ask,reason,explain,failure,check,save,result,changed}=useConfigurationChange({
    guard,close,editing,clear:()=>{load(undefined);select(undefined);set(empty);},
    check:()=>port.check(input),save:(validation,text,key)=>port.save(input,validation,text,key),
    remove:id && original?.remove?(text,key)=>port.remove(id,original.revision,original.impact.generation,text,key):undefined,
    result:key=>port.result(key)
  });
  useEffect(()=>{
    let alive=true;
    void Promise.all([port.options(),id?port.read(id):undefined]).then(([choices,detail])=>{
      if (!alive) return;
      if (!detail && !choices.create) {fail('신규 등록 권한이 없습니다.');return;}
      if (detail) {load(detail);set(detail.document);}
      select(choices);
    },e=>{if (alive) failure(e);});
    return ()=>{alive=false;};
  },[port,id]);

  const change=(patch:Partial<ScopeDocument>)=>{
    set({...doc,...patch});changed();
  };
  return <RecordFrame label="Scope 관리" title={'Scope 관리 · '+(copy?'복사등록':id?doc.server+' / '+doc.scope:'신규 등록')}
      actions={<button disabled={busy} onClick={()=>leave(()=>close())}>목록으로</button>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 ID {unknown} · 처리 결과 확인 전 다시 저장하지 마세요.
      <button disabled={busy} onClick={()=>void result()}>요청 결과 조회</button></Feedback>}
    {!options && !error && <p>Scope와 참조 권한을 확인하고 있습니다.</p>}
    {options && <Section title="기본 정보">
      {editing && !options.servers.length && <Feedback kind="warning">선택 가능한 활성 인증 서버가 없습니다. 인증 서버의 적용 상태와 조회 권한을 확인하세요.</Feedback>}
      <form onSubmit={e=>{e.preventDefault();void check();}}>
        <fieldset disabled={!editing || busy || !!unknown} className="form-grid">
          <label>인증 서버<ReferencePicker label="인증 서버" value={doc.server} disabled={!editing || revision!=null}
            required options={options.servers.map(o=>o.code)} describe={code=>options.servers.find(o=>o.code===code)?.name??''}
            onChange={server=>change({server,trades:[]})}/></label>
          <label>Scope ID<input required aria-required="true" disabled={revision!=null} value={doc.scope} maxLength={64}
            pattern="[A-Za-z0-9][A-Za-z0-9._:\-]{0,63}" onChange={e=>change({scope:e.target.value})}/></label>
          <label>Scope 이름<input required aria-required="true" value={doc.name} maxLength={80}
            onChange={e=>change({name:e.target.value})}/></label>
          <label>사용 여부<select value={doc.enabled?'Y':'N'} disabled={revision!=null && !original?.status}
            onChange={e=>change({enabled:e.target.value==='Y'})}><CodeOptions group="USE_YN"/></select></label>
          <label>설명<textarea value={doc.description??''} maxLength={500} onChange={e=>change({description:e.target.value})}/></label>
          <label>허용 거래<ReferencePicker label="허용 거래" multiple value={doc.trades.join(', ')}
            disabled={!editing || !doc.server || !available.length} options={available.map(o=>o.code)}
            describe={code=>available.find(o=>o.code===code)?.name??''}
            onChange={value=>change({trades:value?value.split(', '):[]})}/></label>
        </fieldset>
        {!doc.trades.length && <p className="muted">허용 거래가 0건이면 호출할 수 없습니다. 먼저 Scope를 적용하고 거래에서 이 Scope를 참조한 뒤 연결하세요.</p>}
        <div className="action-buttons end">
          {!editing && original?.edit && <button type="button" disabled={!!unknown} onClick={()=>edit(true)}>수정</button>}
          {!editing && options.create && <button type="button" disabled={!!unknown} onClick={()=>{
            duplicate(true);edit(true);change({...empty,name:doc.name,server:doc.server,description:doc.description});
          }}>복사등록</button>}
          {!editing && original?.remove && <button type="button" disabled={!!unknown} onClick={()=>ask('delete')}>삭제</button>}
          {editing && original && <button type="button" disabled={busy || !!unknown} onClick={()=>leave(()=>{
            set(original.document);duplicate(false);edit(false);guard(false,false);fail('');
          })}>취소</button>}
          {editing && <button type="submit" className="primary" disabled={busy || !!unknown || !doc.server}>설정 검증</button>}
        </div>
      </form>
    </Section>}
    {confirm && <ConfirmDialog title={confirm==='delete'?'Scope 삭제':'Scope 저장'}
      message={doc.server+' / '+doc.scope+' · '+doc.name+' · 허용 거래 '+doc.trades.length+'건'}
      confirmLabel={confirm==='delete'?'삭제':'저장'} confirmDisabled={!reason.trim()} busy={busy}
      onCancel={()=>{ask(undefined);explain('');}} onConfirm={()=>void save()} details={<>
        {original && !copy && <p>조회 가능한 영향 거래 · {original.impact.trades.join(', ')||'없음'}{original.impact.more?' 외 추가 대상':''}</p>}
        <label>변경 사유<input aria-required="true" maxLength={500} value={reason} disabled={busy} onChange={e=>explain(e.target.value)}/></label>
      </>}/>}
  </RecordFrame>;
}

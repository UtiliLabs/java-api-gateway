import {useEffect,useState} from 'react';
import type {PolicyPort,PolicyKind,PolicyDocument,PolicyDetail,PolicyChoices,PolicyValidation} from '../../../shared/api/contracts/oauth-policy';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {OAuthPolicyFields} from './OAuthPolicyFields';

interface Props {
  port:PolicyPort;id?:string;kind:PolicyKind;
  close:(message?:string)=>void;
  guard:(dirty:boolean,busy:boolean)=>void;
  leave:(action:()=>void)=>void;
}

const empty=(kind:PolicyKind,defaults?:PolicyChoices['defaults']):PolicyDocument=>kind==='AUTH_SERVER'
  ? {name:'',enabled:false,server:{issuer:'',grants:[],defaultPolicy:'',failures:defaults?.failures??{window:NaN,attempts:NaN,lock:NaN}}}
  : {name:'',enabled:false,access:{format:'',seconds:defaults?.seconds??NaN,skew:defaults?.skew??NaN,audiences:[]}};

/** 정책 입력과 검증 근거를 묶는다. 변경 후에는 이전 세대의 검증 결과로 저장하지 않는다. */
export function OAuthPolicyPage({port,id,kind,close,guard,leave}:Props) {
  const [original,setOriginal]=useState<PolicyDetail>();
  const [choices,setChoices]=useState<PolicyChoices>();
  const [code,setCode]=useState(id??'');
  const [document,setDocument]=useState<PolicyDocument>(()=>empty(kind));
  const [editing,edit]=useState(!id);
  const [copy,setCopy]=useState(false);
  const [busy,work]=useState(false);
  const [error,fail]=useState('');
  const [reason,explain]=useState('');
  const [validation,validate]=useState<PolicyValidation>();
  const [unknown,track]=useState('');
  const [switchTo,switchKind]=useState<PolicyKind>();
  const selected=document.server?'AUTH_SERVER':'ACCESS_POLICY';
  const revision=copy?undefined:original?.revision;
  const failure=(e:unknown)=>{
    if (e instanceof ApiFailure && [401,403].includes(e.status)) {setChoices(undefined);setOriginal(undefined);}
    fail(e instanceof ApiFailure?[e.summary,...e.fields.map(f=>f.path+' · '+f.message)].join(' '):'요청 결과를 확인하지 못했습니다.');
  };
  useEffect(()=>{
    let alive=true;
    void Promise.all([port.options(),id?port.read(kind,id):undefined]).then(([options,item])=>{
      if (!alive) return;
      if (!item && !options.create) {fail('신규 등록 권한이 없습니다.');return;}
      if (item) {setOriginal(item);setDocument(item.document);}
      else setDocument(empty(kind,options.defaults));
      setChoices(options);
    },e=>{if (alive) failure(e);});
    return ()=>{alive=false;};
  },[port,id,kind]);
  const change=(next:PolicyDocument)=>{
    validate(undefined);setDocument(next);guard(true,false);fail('');
  };
  const check=async()=>{
    if (busy || unknown) return;
    fail('');work(true);guard(true,true);
    try {validate(await port.validate(selected,code,document,revision));}
    catch(e) {failure(e);}
    finally {work(false);guard(true,false);}
  };
  const save=async()=>{
    if (!validation || busy || !reason.trim() || unknown) return;
    const key=crypto.randomUUID();
    work(true);guard(true,true);fail('');
    try {
      const receipt=await port.save(selected,code,document,revision,validation,reason.trim(),key);
      guard(false,false);
      close(receipt.deployment?'적용 요청을 접수했습니다. 적용 ID '+receipt.deployment:'운영 설정과 같습니다.');
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) track(key);
      failure(e);guard(true,false);
    } finally {work(false);validate(undefined);explain('');}
  };
  const result=async()=>{
    work(true);fail('');
    try {
      if (await port.result(unknown)) {guard(false,false);close('요청 처리를 확인했습니다. 적용 이력을 확인하세요.');}
      else fail('아직 처리 여부를 확인할 수 없습니다. 잠시 후 다시 조회하세요.');
    } catch(e) {failure(e);}
    finally {work(false);}
  };
  return <RecordFrame label="인증 정책 관리" title={'인증 정책 관리 · '+(copy?'복사등록':id??'신규 등록')}
    actions={<button disabled={busy} onClick={()=>leave(()=>close())}>목록으로</button>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 ID {unknown} · 처리 결과 확인 전 다시 저장하지 마세요.
      <button disabled={busy} onClick={()=>void result()}>요청 결과 조회</button></Feedback>}
    {!choices && !error && <p>정책과 사용 가능한 참조를 확인하고 있습니다.</p>}
    {choices && <Section title="정책 정보">
      <form onSubmit={e=>{e.preventDefault();if (editing) void check();}}>
        <fieldset disabled={!editing || !!unknown || busy} className="form-grid">
          <label>정책 ID<input required aria-required="true" maxLength={64} disabled={revision!=null} value={code}
            onChange={e=>{setCode(e.target.value);change(document);}}/></label>
          <label>정책 이름<input required aria-required="true" maxLength={200} value={document.name}
            onChange={e=>change({...document,name:e.target.value})}/></label>
          <label>유형<select aria-required="true" disabled={!!id} value={selected==='AUTH_SERVER'?selected:'TOKEN'}
            onChange={e=>switchKind(e.target.value==='TOKEN'?'ACCESS_POLICY':'AUTH_SERVER')}>
            <CodeOptions group="AUTH_POLICY_TYPE" only={['TOKEN','AUTH_SERVER']}/></select></label>
          <label>사용 여부<select aria-required="true" disabled={revision!=null && !original?.status}
            value={document.enabled?'Y':'N'} onChange={e=>change({...document,enabled:e.target.value==='Y'})}>
            <CodeOptions group="USE_YN"/></select></label>
          <OAuthPolicyFields policy={document} choices={choices} change={change}/>
        </fieldset>
        <div className="action-buttons end">
          {!editing && original?.edit && <button type="button" onClick={()=>edit(true)}>수정</button>}
          {!editing && choices.create && <button type="button" onClick={()=>{
            setCopy(true);edit(true);setCode('');change({...document,name:'',enabled:false,
              server:document.server?{...document.server,signingKey:undefined,defaultPolicy:'',issuer:''}:undefined});
          }}>복사등록</button>}
          {editing && <button className="primary" disabled={busy || !!unknown} type="submit">설정 검증</button>}
        </div>
      </form>
    </Section>}
    {switchTo && <ConfirmDialog title="정책 유형 변경" message="유형별 입력을 초기화합니다. 정책 ID와 이름은 유지합니다."
      confirmLabel="변경" onCancel={()=>switchKind(undefined)} onConfirm={()=>{
        change({...empty(switchTo,choices?.defaults),name:document.name});switchKind(undefined);
      }}/>}
    {validation && <ConfirmDialog title="인증 정책 저장" message={code+' · '+document.name+' · '+codeName('USE_YN',document.enabled?'Y':'N')}
      confirmLabel="저장" confirmDisabled={!reason.trim()} busy={busy} onCancel={()=>{validate(undefined);explain('');}}
      onConfirm={()=>void save()} details={<>
        <p>운영 설정 {validation.generation}세대를 기준으로 검증했습니다. 저장 후 적용 이력에서 서버별 결과를 확인하세요.</p>
        {!copy && original && <p>조회 가능한 영향 거래 · {original.impact.trades.join(', ')||'없음'}{original.impact.more?' 외 추가 대상':''}</p>}
        <label>변경 사유<input maxLength={500} disabled={busy} aria-required="true" value={reason} onChange={e=>explain(e.target.value)}/></label>
      </>}/>}
  </RecordFrame>;
}

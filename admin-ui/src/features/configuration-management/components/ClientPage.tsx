import {useEffect,useState} from 'react';
import type {ClientDetail,ClientDocument,ClientOptions,ClientPort} from '../../../shared/api/contracts/client-registration';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {ClientFields} from './ClientFields';
import {useConfigurationChange} from './useConfigurationChange';

interface Props {
  port:ClientPort;id?:string;close:(message?:string)=>void;
  guard:(dirty:boolean,busy:boolean)=>void;leave:(action:()=>void)=>void;
}

// 신규 Client는 비활성이고 가상 응답 권한도 상속하지 않는다.
const empty:ClientDocument={name:'',enabled:false,certificates:[],registration:{
  serverId:'',server:'',type:'',method:'',grants:[],system:'',channel:'',networks:[],scopes:[],audiences:[],
  redirects:[],virtualUse:'DENY'
}};

/** 설정 검증과 변경 확인을 분리한다. 기본 정보 저장은 인증 수단 발급이나 거래 사용 승인을 뜻하지 않는다. */
export function ClientPage({id,port,close,guard,leave}:Props) {
  const [options,select]=useState<ClientOptions>();
  const [original,load]=useState<ClientDetail>();
  const [code,setCode]=useState(id??'');
  const [doc,set]=useState(empty);
  const [editing,edit]=useState(!id);
  const [copy,duplicate]=useState(false);
  const revision=copy?undefined:original?.revision;
  const input={code,revision,document:doc};
  const {error,fail,busy,unknown,confirm,ask,reason,explain,failure,check,save,result,changed}=useConfigurationChange({
    guard,close,editing,clear:()=>{load(undefined);select(undefined);set(empty);},
    check:()=>port.check(input),save:(validation,text,key)=>port.save(input,validation,text,key),
    result:key=>port.result(key)
  });
  useEffect(()=>{
    let current=true;
    void Promise.all([port.options(),id?port.read(id):undefined]).then(([choices,detail])=>{
      if (!current) return;
      if (!detail && !choices.create) {fail('신규 등록 권한이 없습니다.');return;}
      if (detail) {load(detail);set(detail.document);}
      select(choices);
    },e=>{if (current) failure(e);});
    return ()=>{current=false;};
  },[port,id]);

  const p=doc.registration;
  const waiting=busy||!!unknown;
  const unavailable=!p.serverId?'인증 서버를 선택하세요.':!p.scopes.length?'발급할 Scope를 선택하세요.':
    !p.audiences.length?'Audience를 선택하세요.':p.grants.includes('AUTHORIZATION_CODE')&&!p.identityProvider?
      '인가 코드 방식에는 업무 IdP가 필요합니다.':'';
  return <RecordFrame label="Client 관리" title={'Client 관리 · '+(copy?'복사등록':id??'신규 등록')}
    actions={<button disabled={busy} onClick={()=>leave(()=>close())}>목록으로</button>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 ID {unknown} · 처리 결과 확인 전 다시 저장하지 마세요.
      <button disabled={busy} onClick={()=>void result()}>요청 결과 조회</button></Feedback>}
    {!options && !error && <p>Client와 발급 조건을 확인하고 있습니다.</p>}
    {options && <Section title="기본 정보">
      {editing && !options.issuers.length && <Feedback kind="warning">활성 인증 서버와 기본 토큰 정책의 적용 상태 및 조회 권한을 확인하세요.</Feedback>}
      <form onSubmit={e=>{e.preventDefault();if (!unavailable) void check();}}>
        <ClientFields options={options} doc={doc} code={code} locked={revision!=null} status={!!original?.status}
          disabled={!editing||waiting} change={(document,next)=>{set(document);if (next!=null) setCode(next);changed();}}/>
        <p className="muted">저장해도 Secret 발급, 거래 사용 승인, 긴급 차단 해제는 수행되지 않습니다.</p>
        <div className="action-buttons end">
          {!editing && original?.edit && <button disabled={waiting} type="button" onClick={()=>edit(true)}>수정</button>}
          {!editing && options.create && <button disabled={waiting} type="button" onClick={()=>{
            duplicate(true);edit(true);setCode('');
            set({...empty,registration:{...empty.registration,type:p.type,server:p.server,serverId:p.serverId,
              method:p.method,system:p.system,channel:p.channel,grants:p.grants}});
            changed();
          }}>복사등록</button>}
          {editing && original && <button type="button" disabled={waiting} onClick={()=>leave(()=>{
            set(original.document);setCode(id??'');duplicate(false);edit(false);guard(false,false);fail('');
          })}>취소</button>}
          {editing && <button className="primary" type="submit" disabled={waiting||!!unavailable} title={unavailable}>설정 검증</button>}
        </div>
      </form>
    </Section>}
    {confirm && <ConfirmDialog title="Client 저장" message={code+' · '+doc.name+' · '+p.server+' · Scope '+p.scopes.length+'건'}
      confirmLabel="저장" confirmDisabled={!reason.trim()} busy={busy} onConfirm={()=>void save()}
      onCancel={()=>{ask(undefined);explain('');}} details={<>
        {revision!=null && original?.document.registration.serverId!==p.serverId &&
          <p>인증 서버를 변경합니다. 새 서버의 Scope와 정책을 다시 확인하세요.</p>}
        <label>변경 사유<input aria-required="true" maxLength={500} disabled={busy} value={reason} onChange={e=>explain(e.target.value)}/></label>
      </>}/>}
  </RecordFrame>;
}

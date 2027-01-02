import type {ClientDocument,ClientOptions,Registration} from '../../../shared/api/contracts/client-registration';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {ReferencePicker} from '../../../shared/ui/forms/ReferencePicker';

interface Props {
  options:ClientOptions;doc:ClientDocument;code:string;locked:boolean;status:boolean;disabled:boolean;
  change:(doc:ClientDocument,code?:string)=>void;
}
const selected=(input:HTMLSelectElement)=>Array.from(input.selectedOptions,item=>item.value);
const lines=(value:string)=>value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);

/** 서버·정책·유형 변경 시 종속된 선택값을 무효화한다. 승인된 참조만 선택할 수 있다. */
export function ClientFields({options,doc,code,locked,status,disabled,change}:Props) {
  const p=doc.registration;
  const issuer=options.issuers.find(i=>i.id===p.serverId && i.code===p.server);
  const policy=options.policies.find(t=>t.code===(p.accessPolicy||issuer?.policy));
  const isPublic=p.type==='PUBLIC';
  const interactive=p.grants.includes('AUTHORIZATION_CODE');
  const grants=(issuer?.grants??[]).filter(g=>
    !(isPublic && g==='CLIENT_CREDENTIALS') && !(g==='REFRESH_TOKEN' && !policy?.refresh));
  const patch=(changes:Partial<Registration>,certificates=doc.certificates)=>
    change({...doc,certificates,registration:{...p,...changes}});
  return <fieldset className="form-grid" disabled={disabled}>
    <label>Client ID<input required aria-required maxLength={64} minLength={2} readOnly={locked}
      value={code} onChange={e=>change(doc,e.target.value)}/></label>
    <label>Client 이름<input required aria-required maxLength={200} value={doc.name}
      onChange={e=>change({...doc,name:e.target.value})}/></label>
    <label>호출 시스템<select required aria-required value={p.system} onChange={e=>patch({system:e.target.value})}>
      <option value="">시스템 선택</option><CodeOptions group="SYSTEM_CODE"/></select></label>
    <label>허용 채널<select required aria-required value={p.channel} onChange={e=>patch({channel:e.target.value})}>
      <option value="">채널 선택</option><CodeOptions group="CHANNEL"/></select></label>
    <label>사용 여부<select disabled={!locked||!status} value={doc.enabled?'Y':'N'}
      onChange={e=>change({...doc,enabled:e.target.value==='Y'})}><CodeOptions group="USE_YN"/></select>
      {!locked && <small>신규 등록 후 별도로 사용을 설정하세요.</small>}</label>
    <label>Client 유형<select required aria-required disabled={locked} value={p.type} onChange={e=>{
      const type=e.target.value;
      patch({type,method:type==='PUBLIC'?'NONE':'',grants:[],redirects:[],identityProvider:undefined,networks:[]},[]);
    }}><option value="">유형 선택</option><CodeOptions group="CLIENT_TYPE"/></select></label>
    <label>인증 서버<ReferencePicker label="인증 서버" required disabled={disabled}
      value={p.server} options={options.issuers.map(i=>i.code)}
      describe={id=>options.issuers.find(i=>i.code===id)?.name??''}
      onChange={server=>{
        if (p.server===server) return;
        const found=options.issuers.find(i=>i.code===server);
        patch({server,serverId:found?.id??'',method:isPublic?'NONE':'',grants:[],scopes:[],audiences:[],
          accessPolicy:undefined,identityProvider:undefined,redirects:[]},[]);
      }}/><small>서버를 바꾸면 인증 방식과 발급 조건을 다시 선택합니다.</small></label>
    <label>인증 방식<select required aria-required disabled={!issuer||!p.type||isPublic} value={p.method}
      onChange={e=>patch({method:e.target.value},[])}>
      <option value="">방식 선택</option><CodeOptions group="CLIENT_AUTH_METHOD" disabled={isPublic?[]:['NONE']}/></select></label>
    {p.method==='TLS_CLIENT_AUTH' && <label>연결 인증서<ReferencePicker label="연결 인증서" required multiple
      disabled={disabled} options={options.certificates} describe={()=>''} value={doc.certificates.join(', ')}
      onChange={v=>patch({},v?v.split(', '):[])}/></label>}
    <label>Access 정책<ReferencePicker label="Access 정책" disabled={disabled||!issuer}
      options={options.policies.map(t=>t.code)} value={p.accessPolicy??''}
      describe={id=>options.policies.find(t=>t.code===id)?.name??''}
      onChange={value=>patch({accessPolicy:value||undefined,audiences:[],grants:p.grants.filter(g=>g!=='REFRESH_TOKEN')})}/>
      {issuer && <small>비우면 서버 기본 정책 {issuer.policy} 적용</small>}</label>
    <label>허용 Grant<select required aria-required multiple disabled={!issuer||!p.type} value={p.grants}
      onChange={e=>{
        const values=selected(e.target);
        patch({grants:values,...(!values.includes('AUTHORIZATION_CODE')?{redirects:[],identityProvider:undefined}:{})});
      }}><CodeOptions group="OAUTH_GRANT" only={grants}/></select></label>
    <label>Scope<ReferencePicker label="Scope" multiple required disabled={disabled||!issuer}
      options={issuer?.scopes??[]} value={p.scopes.join(', ')} describe={()=>issuer?.name??''}
      onChange={v=>patch({scopes:v?v.split(', '):[]})}/></label>
    <label>Audience<select required aria-required multiple value={p.audiences} disabled={!policy}
      onChange={e=>patch({audiences:selected(e.target)})}><CodeOptions group="AUDIENCE" only={policy?.audiences??[]}/></select></label>
    {interactive && <>
      <label>업무 IdP<ReferencePicker label="업무 IdP" required disabled={disabled} value={p.identityProvider??''}
        options={options.providers} describe={()=>''} onChange={v=>patch({identityProvider:v||undefined})}/></label>
      <label>Redirect URI<textarea required aria-required value={p.redirects.join('\n')}
        onChange={e=>patch({redirects:e.target.value.split('\n')})} onBlur={e=>patch({redirects:lines(e.target.value)})}/>
        <small>한 줄에 한 주소를 입력하세요. PKCE는 S256이 필수입니다.</small></label>
    </>}
    <label>허용 IP/CIDR<textarea required={!isPublic} aria-required={!isPublic} value={p.networks.join('\n')}
      onChange={e=>patch({networks:e.target.value.split('\n')})} onBlur={e=>patch({networks:lines(e.target.value)})}/>
      <small>한 줄에 한 주소 또는 대역을 입력하세요.</small></label>
    <label>가상 응답 이용<select required aria-required value={p.virtualUse} onChange={e=>patch({virtualUse:e.target.value})}>
      <CodeOptions group="VIRTUAL_USE"/></select><small>운영 환경에서는 항상 차단됩니다.</small></label>
  </fieldset>;
}

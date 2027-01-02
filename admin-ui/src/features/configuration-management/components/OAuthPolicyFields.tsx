import {useContext} from 'react';
import type {PolicyChoices,PolicyDocument} from '../../../shared/api/contracts/oauth-policy';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {CodeOptions} from '../../../shared/codes/CodeOptions';

interface Props {
  policy:PolicyDocument;
  choices:PolicyChoices;
  change:(policy:PolicyDocument)=>void;
}

/** 유형을 바꾸면 종속 선택을 지운다. 키와 토큰 정책은 권한이 검증된 서버 목록만 사용한다. */
export function OAuthPolicyFields({policy,choices,change}:Props) {
  const book=useContext(CodeBookContext);
  const server=policy.server,access=policy.access;
  const selected=choices.policies.find(p=>p.code===server?.defaultPolicy);
  if (server) return <>
    <label className="wide">issuer<input aria-required="true" required type="url" maxLength={2048} value={server.issuer}
      onChange={e=>change({...policy,server:{...server,issuer:e.target.value}})}/></label>
    <label>기본 토큰 정책<select required aria-required="true" value={server.defaultPolicy}
      onChange={e=>change({...policy,server:{...server,defaultPolicy:e.target.value,signingKey:undefined}})}>
      <option value="">선택하세요</option>
      {choices.policies.map(p=><option key={p.code} value={p.code}>{p.code} · {p.name} · {p.format}</option>)}
    </select></label>
    {selected?.format==='JWT' && <label>서명 키<select required aria-required="true" value={server.signingKey??''}
      onChange={e=>change({...policy,server:{...server,signingKey:e.target.value}})}>
      <option value="">선택하세요</option>
      {choices.keys.filter(k=>k.algorithm===selected.algorithm).map(k=>
        <option key={k.code} value={k.code}>{k.code} · {k.name} · {k.algorithm}</option>)}
    </select></label>}
    {!choices.policies.length && <p className="wide">선택할 수 있는 토큰 정책이 없습니다. 사용 중인 토큰 정책과 조회 권한을 확인하세요.</p>}
    <label>실패 집계 시간(초)<input required aria-required="true" type="number" min={60} max={3600}
      value={server.failures.window||''} onChange={e=>change({...policy,server:{...server,
        failures:{...server.failures,window:e.target.valueAsNumber}}})}/></label>
    <label>실패 제한(회)<input required aria-required="true" type="number" min={3} max={100}
      value={server.failures.attempts||''} onChange={e=>change({...policy,server:{...server,
        failures:{...server.failures,attempts:e.target.valueAsNumber}}})}/></label>
    <label>잠금 시간(초)<input required aria-required="true" type="number" min={60} max={3600}
      value={server.failures.lock||''} onChange={e=>change({...policy,server:{...server,
        failures:{...server.failures,lock:e.target.valueAsNumber}}})}/></label>
    <div className="wide">허용 Grant
      {book.OAUTH_GRANT?.map(g=><label key={g.code}><input type="checkbox" checked={server.grants.includes(g.code)}
        onChange={e=>change({...policy,server:{...server,grants:e.target.checked?[...server.grants,g.code]:
          server.grants.filter(v=>v!==g.code)}})}/>{g.name}</label>)}
    </div>
  </>;
  if (!access) return null;
  const refresh=access.refresh;
  const updateRefresh=(field:'absolute'|'idle'|'renewals',value:number)=>{
    if (refresh) change({...policy,access:{...access,refresh:{...refresh,[field]:value}}});
  };
  return <>
    <label>토큰 형식<select required aria-required="true" value={access.format}
      onChange={e=>change({...policy,access:{...access,format:e.target.value,algorithm:undefined}})}>
      <option value="">선택하세요</option><CodeOptions group="TOKEN_FORMAT"/>
    </select></label>
    {access.format==='JWT' && <label>서명 알고리즘<select required aria-required="true" value={access.algorithm??''}
      onChange={e=>change({...policy,access:{...access,algorithm:e.target.value}})}>
      <option value="">선택하세요</option><CodeOptions group="SIGN_ALGORITHM"/>
    </select></label>}
    <label>Access 유효 시간(초)<input required aria-required="true" type="number" min={60} max={86400}
      value={access.seconds||''} onChange={e=>change({...policy,access:{...access,seconds:Number(e.target.value)}})}/></label>
    <label>허용 시계 오차(초)<input required aria-required="true" type="number" min={0} max={120}
      value={Number.isFinite(access.skew)?access.skew:''} onChange={e=>change({...policy,access:{...access,skew:e.target.valueAsNumber}})}/></label>
    <label>Refresh 토큰<select required aria-required="true" value={refresh?'Y':'N'}
      onChange={e=>change({...policy,access:{...access,refresh:e.target.value==='Y'?{
        absolute:choices.defaults.absolute,idle:choices.defaults.idle,renewals:NaN}:undefined}})}>
      <CodeOptions group="USE_YN"/></select></label>
    {refresh && <>
      <label>Refresh 절대 유효 시간(초)<input required aria-required="true" type="number" min={3600} max={7776000}
        value={refresh.absolute||''} onChange={e=>updateRefresh('absolute',e.target.valueAsNumber)}/></label>
      <label>Refresh 유휴 유효 시간(초)<input required aria-required="true" type="number" min={600} max={refresh.absolute||7776000}
        value={refresh.idle||''} onChange={e=>updateRefresh('idle',e.target.valueAsNumber)}/></label>
      <label>갱신 한도(회)<input required aria-required="true" type="number" min={1} max={2147483647}
        value={refresh.renewals||''} onChange={e=>updateRefresh('renewals',e.target.valueAsNumber)}/></label>
      <p className="wide">사용자 인증 코드 방식에만 발급합니다. 갱신할 때마다 교체하며 이미 쓴 토큰이 재사용되면 같은 계열의 토큰을 모두 폐기합니다.</p>
    </>}
    <div className="wide">Audience
      {book.AUDIENCE?.map(a=><label key={a.code}><input type="checkbox" checked={access.audiences.includes(a.code)}
        onChange={e=>change({...policy,access:{...access,audiences:e.target.checked?[...access.audiences,a.code]:
          access.audiences.filter(v=>v!==a.code)}})}/>{a.name}</label>)}
    </div>
  </>;
}

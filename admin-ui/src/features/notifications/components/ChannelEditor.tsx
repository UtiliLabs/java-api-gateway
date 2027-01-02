import {useState} from 'react';
import type {ChannelEdit} from '../../../shared/api/contracts/alert-group';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';

interface Props {current?:ChannelEdit;duplicate:(id:string)=>boolean;apply:(item:ChannelEdit)=>void;cancel:()=>void}

/** 보호 값은 읽어 오지 않는다. 교체를 선택한 경우에만 주소와 필요한 인증정보를 한 번에 입력한다. */
export function ChannelEditor({current,duplicate,apply,cancel}:Props) {
  const [code,identify]=useState(current?.code??'');
  const [name,rename]=useState(current?.name??'');
  const [transport,choose]=useState(current?.transport??'');
  const [replace,toggle]=useState(!current?.revision);
  const [address,setAddress]=useState('');
  const [credential,setCredential]=useState('');
  const email=transport==='EMAIL';
  const repeated=!!code && duplicate(code);
  const blocked=!code.trim()||repeated||!name.trim()||!transport||(replace&&!address.trim());
  const confirm=()=>{
    const replacement=replace?{address:address.trim(),credential:email||!credential?undefined:credential}:current?.replacement;
    apply({code,name,transport,revision:current?.revision,replacement});
  };
  return <ConfirmDialog formLayout title={current?'전달 채널 수정':'전달 채널 추가'} message="수신 그룹을 저장할 때 함께 반영됩니다."
    confirmLabel="확인" confirmDisabled={blocked} onConfirm={confirm} onCancel={cancel} details={<div className="form-grid">
      <label>채널 ID<input required aria-required maxLength={64} disabled={!!current?.revision} value={code}
        onChange={e=>identify(e.target.value)}/>{repeated && <small className="field-error" role="alert">이미 추가한 채널 ID입니다.</small>}</label>

      <label>채널 이름<input required aria-required maxLength={80} value={name} onChange={e=>rename(e.target.value)}/></label>
      <label>유형<select required aria-required disabled={!!current?.revision} value={transport}
        onChange={e=>{choose(e.target.value);setAddress('');setCredential('');}}>
        <option value="">선택하세요</option><CodeOptions group="ALERT_CHANNEL" only={['SLACK','MATTERMOST','EMAIL','WEBHOOK']}/></select></label>
      {current?.revision && <label className="check-line"><input type="checkbox" checked={replace}
        onChange={e=>{toggle(e.target.checked);setAddress('');setCredential('');}}/>주소·인증정보 교체</label>}
      {transport && replace && <>
        <label className="wide">{email?'수신 메일 주소':'HTTPS 주소'}<input type="password" autoComplete="new-password" required aria-required
          maxLength={email?254:2048} value={address} onChange={e=>setAddress(e.target.value)}/></label>
        {!email && <label className="wide">{transport==='WEBHOOK'?'서명 비밀 (선택)':'인증정보 (선택)'}<input type="password"
          autoComplete="new-password" maxLength={2048} value={credential} onChange={e=>setCredential(e.target.value)}/></label>}
      </>}
    </div>}/>;
}

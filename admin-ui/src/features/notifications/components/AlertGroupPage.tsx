import {useContext,useEffect,useState} from 'react';
import type {AlertGroupPort,ChannelEdit,Member,RecipientGroup} from '../../../shared/api/contracts/alert-group';
import {CodeBookContext} from '../../../shared/codes/code-book';
import {ReferencePicker} from '../../../shared/ui/forms/ReferencePicker';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {Section} from '../../../shared/ui/pages/Section';
import {PolicyRecord,type PolicyProps} from '../../configuration-management/components/PolicyRecord';
import {ChannelEditor} from './ChannelEditor';

interface MemberProps {port:AlertGroupPort;members:Member[];disabled:boolean;update:(next:Member[])=>void}

/** 저장에는 로그인 이름을 쓰지 않고 조회 권한이 있는 불변 계정 ID를 사용한다. */
function MemberPicker({port,members,disabled,update}:MemberProps) {
  const [term,find]=useState('');
  const [choices,list]=useState<Member[]>([]);
  const [error,fail]=useState(false);
  useEffect(()=>{
    if(disabled)return;
    let live=true;
    list([]);fail(false);
    const timer=window.setTimeout(()=>void port.members(term).then(data=>{
      if(live)list(data);
    },()=>{if(live)fail(true);}),250);
    return ()=>{live=false;window.clearTimeout(timer);};
  },[disabled,port,term]);
  const known=new Map([...choices,...members].map(row=>[row.login,row]));
  return <div className="form-field" role="group" aria-label="수신자">
    <span className="form-name">수신자</span><div className="form-control">
      {disabled ? <span>{members.map(row=>row.login+(row.enabled?'':' (사용 불가)')).join(', ') || '없음'}</span> :
      <ReferencePicker multiple label="수신자" disabled={disabled} value={members.map(m=>m.login).join(', ')}
        options={choices.map(row=>row.login)} describe={id=>known.get(id)?.enabled===false?'계정 중지':''}
        onSearch={find} onChange={text=>update(text.split(', ').flatMap(id=>{const row=known.get(id);return row?[row]:[];}))}/>}
      {error && <small role="alert">계정 조회 권한과 검색 조건을 확인하세요.</small>}
    </div>
  </div>;
}

interface ChannelProps {channels:ChannelEdit[];editing:boolean;disabled:boolean;update:(next:ChannelEdit[])=>void}

/** 추가·수정은 부모 그룹의 입력에만 반영한다. 연결을 해제해도 다른 그룹이 쓰는 채널은 삭제하지 않는다. */
function Channels({channels,editing,disabled,update}:ChannelProps) {
  const [index,select]=useState<number>();
  const book=useContext(CodeBookContext);
  const label=(code:string)=>book.ALERT_CHANNEL?.find(row=>row.code===code)?.name??code;
  return <Section title="전달 채널" caption={channels.length+'개'} action={editing&&
    <button type="button" disabled={disabled} onClick={()=>select(channels.length)}>＋ 채널 추가</button>}>
    <DetailTable label="전달 채널" empty="외부 전달 채널이 없습니다." columns={['채널 ID','채널 이름','유형','주소',...(editing?['조치']:[])]}
      rows={channels.map((row,i)=>[row.code,row.name,label(row.transport),row.replacement?'입력 완료':'보호됨',
        ...(editing?[<div className="action-buttons" key={row.code}>
          <button type="button" disabled={disabled} onClick={()=>select(i)}>수정</button>
          <button type="button" disabled={disabled} onClick={()=>update(channels.filter((_,n)=>n!==i))}>연결 해제</button>
        </div>]:[])])}/>
    {editing && index!==undefined && <ChannelEditor current={channels[index]} cancel={()=>select(undefined)}
      duplicate={code=>channels.some((row,i)=>i!==index&&row.code.toUpperCase()===code.toUpperCase())}
      apply={row=>{const next=channels.slice();next[index]=row;update(next);select(undefined);}}/>}
  </Section>;
}

/** 외부 채널이 없는 환경에서는 콘솔 수신자만 지정해 그룹을 만든다. */
export function AlertGroupPage(props:PolicyProps<AlertGroupPort>&{accounts:boolean}) {
  const initial:RecipientGroup={name:'',enabled:false,owner:'',members:[],channels:[]};
  return <PolicyRecord<RecipientGroup> {...props} initial={initial} title="알림 수신 대상" subject="그룹"
    kind="ALERT_CHANNEL" hideDescription invalid={doc=>!doc.members.length&&!doc.channels.length?'수신자 또는 전달 채널을 선택하세요.':undefined}
    fields={(doc,update,editing,disabled)=><>
      <label>담당 부서<input required aria-required maxLength={80} value={doc.owner} onChange={e=>update({owner:e.target.value})}/></label>
      {props.accounts && <MemberPicker port={props.port} members={doc.members} disabled={disabled||!editing} update={members=>update({members})}/>}
    </>}
    sections={(doc,update,editing,disabled)=><Channels channels={doc.channels} editing={editing}
      disabled={disabled} update={channels=>update({channels})}/>}/>;
}

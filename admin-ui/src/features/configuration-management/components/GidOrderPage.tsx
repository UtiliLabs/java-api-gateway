import {ValueSamplePanel} from './ValueSamplePanel';
import {useEffect,useState,useMemo} from 'react';
import type {GidDetail,GidEntry,GidPort,ValueEvidence} from '../../../shared/api/contracts/value-item';
import {TablePagination} from '../../../shared/ui/tables/TablePagination';
import {defaultPageSize,serverPageCap} from '../../../shared/ui/tables/table-preferences';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {useConfigurationChange} from './useConfigurationChange';

interface Props {
  port:GidPort;guard:(dirty:boolean,busy:boolean)=>void;leave:(action:()=>void)=>void;
  close:(message?:string)=>void;syncItem?:(kind:string,code:string,revision:number)=>React.ReactNode;
}

/** SRC가 별도 순서를 두지 않을 때 쓰는 후보만 편집한다. 행을 제거해도 추출 항목 자체는 보존한다. */
export function GidOrderPage({port,guard,leave,close,syncItem}:Props) {
  const [detail,load]=useState<GidDetail>();
  const [entries,set]=useState<readonly GidEntry[]>([]);
  const [requestedPage,pageTo]=useState(1);
  const size=Math.min(defaultPageSize,serverPageCap);
  const pages=Math.max(1,Math.ceil(entries.length/size));
  const page=Math.min(requestedPage,pages);
  const offset=(page-1)*size;
  const [editing,edit]=useState(false);
  const [immediate,choose]=useState(false);
  const input=useMemo(()=>({revision:detail?.revision,document:{entries}}),[detail?.revision,entries]);
  const {busy,error,unknown,result,confirm,ask,reason,explain,failure,changed,check,save}=useConfigurationChange<ValueEvidence>({
    guard,close,editing,clear:()=>{load(undefined);set([]);edit(false);},
    check:async()=>{
      const evidence=await port.check(input);
      choose(evidence.checks[0].instantAllowed && evidence.checks[0].decisionRequired);
      return evidence;
    },
    save:(evidence,text,key)=>port.save(input,evidence,text,immediate,key),result:key=>port.result(key)
  });
  useEffect(()=>{
    let live=true;
    void port.read().then(data=>{if(live){load(data);set(data.document.entries);}},e=>{if(live) failure(e);});
    return ()=>{live=false;};
  },[port]);
  const disabled=busy || !!unknown;
  const update=(next:readonly GidEntry[])=>{set(next);changed();};
  const move=(index:number,step:number)=>{
    const next=entries.slice();
    next.splice(index+step,0,...next.splice(index,1));
    pageTo(Math.floor((index+step)/size)+1);
    update(next);
  };
  const names=new Map(detail?.choices.map(row=>[row.code,row.name]));
  const selected=new Set(entries.map(row=>row.item));
  const available=detail?.choices.filter(row=>!selected.has(row.code))??[];
  const policy=confirm && confirm!=='delete'?confirm.checks[0]:undefined;
  return <RecordFrame label="값 추출 관리" title="GID 설정"
    actions={!editing && <>
      <button disabled={busy} onClick={()=>leave(()=>close())}>목록으로</button>
      {detail?.edit && <button className="primary" disabled={disabled} onClick={()=>edit(true)}>수정</button>}
    </>}
    footer={editing && detail && <>
      <button disabled={disabled} onClick={()=>leave(()=>{set(detail.document.entries);edit(false);guard(false,false);})}>취소</button>
      <button className="primary" disabled={disabled} onClick={()=>void check()}>설정 검증</button>
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 ID {unknown} <button disabled={busy} onClick={()=>void result()}>요청 결과 조회</button></Feedback>}
    {detail && <Section title="환경 공통 후보" caption={'운영 '+(detail.appliedRevision??'미설정')+' · 변경 번호 '+(detail.revision??'없음')}>
      {editing && <div className="form-grid"><label className="wide">후보 추가
        <select disabled={disabled || !available.length} value="" onChange={e=>{
          if (e.target.value) {
            pageTo(Math.floor(entries.length/size)+1);
            update([...entries,{item:e.target.value,enabled:true}]);
          }
        }}>
          <option value="">{available.length?'추출 항목 선택':'추가할 수 있는 요청 항목이 없습니다.'}</option>
          {available.map(o=><option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
        </select>
      </label></div>}
      <DetailTable label="GID 후보 순서" columns={['순서','항목 ID','항목 이름','사용 여부',...(editing?['순서 변경 · 제거']:[])]}
        rows={entries.slice(offset,offset+size).map((row,index)=>{
          const i=offset+index;
          return [String(i+1),row.item,names.get(row.item)??'—',
          editing?<input type="checkbox" aria-label={row.item+' 사용'} checked={row.enabled} disabled={disabled}
            onChange={e=>update(entries.map(x=>x===row?{...x,enabled:e.target.checked}:x))}/>:row.enabled?'사용':'미사용',
          ...(editing?[<div className="action-buttons">
            <button disabled={disabled || !i} title={!i?'첫 후보입니다.':undefined} onClick={()=>move(i,-1)}>위로</button>
            <button disabled={disabled || i===entries.length-1} title={i===entries.length-1?'마지막 후보입니다.':undefined}
              onClick={()=>move(i,1)}>아래로</button>
            <button disabled={disabled} onClick={()=>update(entries.filter(x=>x!==row))}>제거</button>
          </div>]:[])];})} empty="등록한 공통 후보가 없습니다."/>
      {pages>1 && <TablePagination page={page} pages={pages} total={entries.length} size={size} onChange={pageTo}/>}
      <p>수신 설정에 별도 후보가 없으면 위 순서로 확인합니다. 유효한 GID가 없으면 JAG가 발급합니다.</p>
      {!editing && detail.sync && detail.revision!=null && syncItem?.('GID_ORDER',detail.code,detail.revision)}
    </Section>}
    {editing && detail && <ValueSamplePanel gid item={input} port={port} disabled={disabled} failure={failure}/>}
    {policy && <ConfirmDialog title="GID 설정 저장" busy={busy} confirmDisabled={!reason.trim()}
      message={'공통 순서를 상속하는 수신 설정에 적용됩니다. 사용 후보 '+entries.filter(e=>e.enabled).length+'개'}
      confirmLabel={policy.decisionRequired?immediate?'저장 후 즉시 승인':'저장 후 신청':'저장'}
      onCancel={()=>{ask(undefined);explain('');}} onConfirm={()=>void save()}
      details={<>
        {policy.decisionRequired && policy.instantAllowed && <label className="inline-check">
          <input type="checkbox" checked={immediate} disabled={busy} onChange={e=>choose(e.target.checked)}/> 즉시 승인</label>}
        <div className="form-grid"><label className="wide">변경 사유<input aria-required="true" disabled={busy} maxLength={500}
          value={reason} onChange={e=>explain(e.target.value)}/></label></div>
      </>}/>}
  </RecordFrame>;
}

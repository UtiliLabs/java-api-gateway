import type {DeploymentSchedule} from '../../../shared/api/contracts/pending-deployment';
import {useEffect,useRef,useState} from 'react';
import type {PendingDeploymentPort,PendingScope,PendingGroup,DeploymentPreview} from '../../../shared/api/contracts/pending-deployment';
import type {ListQuery} from '../../../shared/api/list-query';
import type {Row} from '../../../shared/api/ui-port';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import type {RecordsTableProps} from '../../../shared/ui/tables/records-table-contract';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {PendingPlanDialog} from './PendingPlanDialog';

interface Options {
  port?:PendingDeploymentPort;
  rows:readonly Row[];
  single?:boolean;
  loading:boolean;
  query?:ListQuery;
  title:(menu:string)=>string;
  reload:()=>Promise<void>;
  result?:(id:string)=>void;
}

/** 적용 대기는 서버가 봉인한 묶음을 사용한다. 페이지 이동 시 선택을 비우고 검색 전체는 서버에서 다시 계산한다. */
export function usePendingDeployment({port,rows,loading,query,title,reload,result,single}:Options) {
  const [menus,setMenus]=useState<readonly string[]>([]);
  const [menu,setMenu]=useState('');
  const [picked,pick]=useState(new Set<Row>());
  const [detail,show]=useState<PendingGroup>();
  const [preview,ask]=useState<{scope:PendingScope;plan:DeploymentPreview}>();
  const [notice,notify]=useState('');
  const [error,fail]=useState('');
  const [job,setJob]=useState('');
  const [unknown,setUnknown]=useState('');
  const [busy,working]=useState(false);
  const generation=useRef(0);
  useEffect(()=>{
    let live=true;
    if (port && !single) void port.menus().then(ids=>{if(live) setMenus(ids);},()=>{if(live) fail('적용 권한을 조회하지 못했습니다. 다시 조회하세요.');});
    return ()=>{live=false;};
  },[port,rows,single]);
  useEffect(()=>{generation.current++;pick(new Set());show(undefined);ask(undefined);},[rows]);
  if (!port) return {};
  const selected=rows.filter(r=>picked.has(r)).map(r=>port.group(r)!).filter(g=>g?.executable);
  const open=(row:Row)=>show(port.group(row));
  const selection:RecordsTableProps['selection']=menus.length ? {
    label:'적용 대상',isSelected:r=>picked.has(r),
    blocked:r=>port.group(r)?.executable?'':'묶음 전체의 적용 권한이 필요합니다.',
    onChange:(r,on)=>pick(old=>{
      const next=new Set(old);
      if (on) next.add(r); else next.delete(r);
      return next;
    })
  }:undefined;
  const failure=(e:unknown)=>fail(e instanceof ApiFailure?e.summary:'처리 결과를 확인할 수 없습니다. 다시 조회하세요.');
  const previewScope=async(scope:PendingScope)=>{
    const current=generation.current;
    working(true);fail('');notify('');setJob('');
    try {
      const plan=await port.preview(scope);
      if (generation.current===current) ask({scope,plan});
    } catch(e) {failure(e);}
    finally {working(false);}
  };
  const usePicked=(cancel:boolean)=>void previewScope({cancel,all:false,selected:selected.map(({id,digest})=>({id,digest}))});
  const execute=async(reason:string,mode:'ALL'|'ROLLING',schedule?:DeploymentSchedule,minimum?:number)=>{
    if (!preview || !reason || busy || unknown) return;
    const key=crypto.randomUUID();
    working(true);fail('');
    try {
      const receipt=await port.execute(preview.scope,preview.plan,reason,key,mode,schedule,minimum);
      if (!receipt) {
        notify('요청이 처리되었습니다. 최신 적용 대기와 이력을 확인하세요.');
      } else if (receipt.deployment) {
        setJob(receipt.deployment);
        notify((schedule?'적용을 예약했습니다. 적용 이력에서 실행 전까지 취소할 수 있습니다. 적용 ID ':'적용을 요청했습니다. 인스턴스별 결과를 확인하세요. 적용 ID ')+receipt.deployment);
      } else if (receipt.cancelled) notify('선택한 변경의 적용 대기를 취소했습니다.');
      else if (receipt.approval) notify('승인을 다시 신청했습니다. 신청 ID '+receipt.approval);
      else setUnknown(key);
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) setUnknown(key);
      failure(e);
    } finally {ask(undefined);working(false);await reload();}
  };
  const check=async()=>{
    working(true);fail('');
    try {
      if (await port.result(unknown)) {
        setUnknown('');notify('요청 처리가 확인됐습니다. 최신 적용 대기와 이력을 확인하세요.');await reload();
      } else fail('요청 결과가 아직 확인되지 않습니다. 잠시 후 다시 확인하세요.');
    } catch(e) {failure(e);}
    finally {working(false);}
  };
  const locked=busy || loading || !!unknown;
  const missing=!selected.length?'적용할 설정을 선택하세요.':undefined;
  const actions=menus.length ? <>
    <button disabled={locked || !!missing} title={missing} onClick={()=>usePicked(true)}>적용 대기 취소</button>
    <button className="primary" disabled={locked || !!missing} title={missing} onClick={()=>usePicked(false)}>선택 적용 ({selected.length})</button>
    {!!query?.conditions.length && <button disabled={locked}
      onClick={()=>void previewScope({all:true,cancel:false,filters:port.filters(query)})}>검색 결과 전체 적용</button>}
    <select aria-label="적용할 메뉴" value={menu} disabled={locked} onChange={e=>setMenu(e.target.value)}>
      <option value="">메뉴 선택</option>
      {menus.map(id=><option key={id} value={id}>{title(id)}</option>)}
    </select>
    <button disabled={locked || !menus.includes(menu)} title="선택한 메뉴의 신규 항목만 포함한 묶음을 적용합니다."
      onClick={()=>void previewScope({all:true,cancel:false,menu,filters:{newOnly:['true']}})}>신규만 적용</button>
    <button disabled={locked || !menus.includes(menu)} title={!menu?'적용할 메뉴를 선택하세요.':undefined}
      onClick={()=>void previewScope({all:true,cancel:false,menu})}>메뉴 적용</button>
    <button disabled={locked} onClick={()=>void previewScope({all:true,cancel:false})}>시스템 전체 적용</button>
  </>:null;
  return {actions,selection,open,previewScope,locked,feedback:<>
    {error && <Feedback kind="error">{error}</Feedback>}
    {unknown && <Feedback kind="warning">요청 결과를 확인 중입니다. 자동으로 다시 실행하지 않습니다.
      <button disabled={busy} onClick={()=>void check()}>요청 결과 조회</button></Feedback>}
    {notice && <Feedback kind="success">{notice}
      {job && result && <button onClick={()=>result(job)}>적용 결과 보기</button>}</Feedback>}
    {(preview || detail) && <PendingPlanDialog plan={preview?.plan} rows={preview?.plan.rows??[detail!]} title={title}
      busy={busy} close={()=>{show(undefined);ask(undefined);}} execute={(reason,mode,schedule,minimum)=>void execute(reason,mode,schedule,minimum)}/>}
  </>};
}

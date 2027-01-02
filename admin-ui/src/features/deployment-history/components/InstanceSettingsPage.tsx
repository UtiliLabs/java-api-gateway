import {GidSettings} from './GidSettings';
import {useEffect,useState} from 'react';
import type {InstanceSettingsPort,InstanceStatus} from '../../../shared/api/contracts/instance-settings';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {codeName} from '../../../shared/codes/built-in-codes';

interface Props {
  port:InstanceSettingsPort;
  name:string;
  close:()=>void;
  pending?:()=>void;
  history?:(id:string)=>void;
}

const jobState=(value?:string)=>value==='SUCCESS'?'적용 확인':value==='FAILED'?'실패':
  value==='RUNNING'||value==='PENDING'?'진행 중':'미확인';

/** 이력에서 이동해도 현재 노드의 권한과 기동을 먼저 다시 읽는다. 재적재는 이 화면에서만 실행한다. */
export function InstanceSettingsPage({name,port,close,history,pending}:Props) {
  const [detail,setDetail]=useState<InstanceStatus>();
  const [refresh,update]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  const [notice,notify]=useState('');
  const [unknown,setUnknown]=useState('');
  const [reason,explain]=useState('');
  const [managing,manage]=useState(false);
  const [retired,verify]=useState(false);
  const [domain,choose]=useState('');
  const [confirm,ask]=useState(false);
  const failure=(e:unknown)=>fail(e instanceof ApiFailure?e.summary:'응답을 확인하지 못했습니다. 다시 조회하세요.');
  useEffect(()=>{
    let live=true;
    setBusy(true);setDetail(undefined);choose('');ask(false);explain('');
    void port.read(name).then(r=>{if(live)setDetail(r);},e=>{if(live)failure(e);}).finally(()=>{if(live)setBusy(false);});
    return ()=>{live=false;};
  },[port,name,refresh]);
  const cancel=()=>{ask(false);manage(false);verify(false);explain('');};
  const membership=async()=>{
    if (!detail?.allowed || detail.membershipBlock || (detail.row.managed && !retired) || !reason.trim() || busy || unknown) return;
    const key=crypto.randomUUID();
    setBusy(true);fail('');notify('');
    try {
      await port.membership(detail,retired,reason.trim(),key);
      notify(detail.row.managed?'관리 대상에서 제외했습니다. 목록에서 관리 대상을 미사용으로 검색하면 복원할 수 있습니다.':
        '관리 대상으로 복원했습니다. 서버는 직접 기동해야 합니다.');
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) setUnknown(key);
      failure(e);
    } finally {cancel();update(v=>v+1);}
  };
  const reload=async()=>{
    if (!detail?.resyncAllowed || detail.blocked || !reason.trim() || busy || unknown) return;
    const key=crypto.randomUUID();
    setBusy(true);fail('');notify('');
    try {
      const id=await port.reload(detail,reason.trim(),key,domain || undefined);
      notify(id?'재적재 요청을 접수했습니다. 적용 ID '+id:'요청 처리가 확인됐습니다. 최근 재적재 결과를 확인하세요.');
    } catch(e) {
      if (!(e instanceof ApiFailure) || !e.status || e.status>=500) setUnknown(key);
      failure(e);
    } finally {cancel();update(v=>v+1);}
  };
  const check=async()=>{
    setBusy(true);fail('');
    try {
      if (await port.result(unknown)) {setUnknown('');notify('요청 처리를 확인했습니다. 최신 상태를 확인하세요.');update(v=>v+1);}
      else fail('요청 처리 여부가 아직 확인되지 않았습니다. 잠시 후 다시 조회하세요.');
    } catch(e) {failure(e);}
    finally {setBusy(false);}
  };
  const row=detail?.row;
  const application=detail?.application;
  const waiting=detail?.lastState==='RUNNING'||detail?.lastState==='PENDING';
  return <RecordFrame label="인스턴스 관리" title={'인스턴스 관리 · '+name} recordId={name}
    actions={<>
      {pending && <button disabled={busy} onClick={pending} title="적용 대기에서 승인 묶음과 대상 서버를 확인한 후 예약합니다.">설정 적용 관리</button>}
      <button disabled={busy} onClick={close}>목록으로</button>
      <button disabled={busy} onClick={()=>{fail('');update(v=>v+1);}}>새로고침</button>
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {notice && <Feedback kind="success">{notice}</Feedback>}
    {unknown && <Feedback kind="warning">처리 여부를 확인한 뒤 조치하세요.
      <button disabled={busy} onClick={()=>void check()}>요청 결과 조회</button></Feedback>}
    {busy && !detail && <p>현재 기동과 설정 버전을 확인하고 있습니다.</p>}
    {detail && row && <>
      <Section title="기본 정보"><DetailFields fields={[
        ['인스턴스 ID',name],['관리 대상',codeName('USE_YN',row.managed?'Y':'N')],['서버 주소',row.address??'미확인'],['운영 상태',codeName('NODE_STATE',row.state)],
        ['상태 보고일시',row.heartbeat?formatTimestamp(row.heartbeat):'미확인'],
        ['실행 역할',codeName('NODE_ROLE',row.role)],['운영 모드',codeName('ENV',row.environment)],
        ['업무 포트',String(row.servicePort??'해당 없음')],['관리 포트',String(row.managementPort??'해당 없음')],
        ['소프트웨어 버전',row.software],['기동 ID',detail.evidence.boot??'미확인']
      ]}/></Section>
      {row.role!=='ADMIN' && <GidSettings detail={detail} port={port} disabled={busy || !!unknown}
        uncertain={setUnknown} saved={()=>{fail('');notify('GID 발급 설정을 저장했습니다. 새로고침으로 반영 여부를 확인하세요.');update(v=>v+1);}}/>}
      {row.role==='ADMIN' ? <Section title="관리 전용">
        <p>업무 설정 재적재 대상이 아닙니다.</p>
      </Section> : <Section title="설정 적용"><DetailFields fields={[
        ['설정 일치',codeName('NODE_MATCH',row.match)],['설정 적용일시',row.applied?formatTimestamp(row.applied):'미확인'],
        ['설정 버전',String(row.generation??'미확인')],['목표 버전',String(row.target)],['환경 운영 버전',String(row.operating)],
        ['최근 재적재',detail.lastJob?jobState(detail.lastState):'조회된 작업 없음'],
        ['적용 요약값',detail.evidence.observedDigest??'미확인'],['목표 요약값',detail.evidence.digest]
      ]}/>
      {history && detail.lastJob && detail.lastJob!==application?.job &&
        <button onClick={()=>history(detail.lastJob!)}>재적재 결과 보기</button>}
      </Section>}
      {history && application && <Section title="최근 설정 적용 이력">
        <DetailFields fields={[
          ['적용 ID',application.job],['요청일시',formatTimestamp(application.requested)],
          ['당시 목표 버전',String(application.generation??'미확인')],['당시 기동 ID',application.boot]
        ]}/>
        {application.boot!==detail.evidence.boot && <p>이전 기동에 배정된 작업입니다. 현재 서버 상태는 기본 정보에서 확인하세요.</p>}
        <button disabled={busy} onClick={()=>history(application.job)}>적용 결과 보기</button>
      </Section>}
      {detail.resyncAllowed && row.managed && row.role!=='ADMIN' && <Section title="이 인스턴스 설정 맞추기">
        {!!detail.domains.length && <label>재적재 범위 <select value={domain} disabled={busy || waiting || !!unknown || !!detail.blocked}
          onChange={e=>choose(e.target.value)}>
          <option value="">운영 설정 전체</option>
          {detail.domains.map(d=><option key={d.menu} value={d.menu}>{d.name}</option>)}
        </select></label>}
        {detail.blocked && <Feedback kind="warning">{detail.blocked}</Feedback>}
        <button disabled={!!detail.blocked || busy || !!unknown || waiting}
          title={detail.blocked || (waiting?'재적재가 진행 중입니다.':undefined)} onClick={()=>ask(true)}>재적재</button>
      </Section>}
      {detail.allowed && <Section title="관리 대상 변경">
        <p>{row.managed?'철거한 서버만 제외하세요. 정상 연결이 확인되면 자동으로 다시 표시됩니다.':
          '기본 목록에서 제외된 서버입니다. 복원하면 상태를 다시 추적하며 서버를 직접 기동하지 않습니다.'}</p>
        {detail.membershipBlock && <p>{detail.membershipBlock}</p>}
        <button disabled={busy || !!unknown || !!detail.membershipBlock} title={detail.membershipBlock}
          onClick={()=>manage(true)}>{row.managed?'관리 대상에서 제외':'관리 대상 복원'}</button>
      </Section>}
      {managing && <ConfirmDialog title={row.managed?'관리 대상에서 제외':'관리 대상 복원'} busy={busy}
        confirmLabel={row.managed?'제외':'복원'} confirmDisabled={!reason.trim() || row.managed && !retired}
        message={name+' · '+codeName('NODE_ROLE',row.role)+' · '+codeName('ENV',row.environment)}
        details={<>
          <p>마지막 상태 보고 · {row.heartbeat?formatTimestamp(row.heartbeat):'미확인'} · 기동 ID {detail.evidence.boot??'미확인'}</p>
          <p>과거 거래와 감사·적용 이력 및 인스턴스 ID는 유지합니다.</p>
          {row.managed && <label><input type="checkbox" checked={retired} onChange={e=>verify(e.target.checked)}/>
            실제 서버의 중지와 철거를 확인했습니다.</label>}
          <div className="form-grid"><label className="wide">사유<input aria-required="true" value={reason}
            maxLength={500} disabled={busy} onChange={e=>explain(e.target.value)}/></label></div>
        </>} onCancel={cancel} onConfirm={()=>void membership()}/>}
      {confirm && <ConfirmDialog title="재적재" busy={busy} confirmLabel="재적재" confirmDisabled={!reason.trim()}
        message={name+' · '+(detail.domains.find(d=>d.menu===domain)?.name ?? '운영 설정 전체')+' · '+row.target+'세대를 다시 적재합니다. 다른 서버와 승인 대기 변경은 유지됩니다.'}
        details={<><p>기동 ID · {detail.evidence.boot}</p>
          <div className="form-grid"><label className="wide">사유<input aria-required="true" value={reason}
            maxLength={500} onChange={e=>explain(e.target.value)}/></label></div></>}
        onCancel={cancel} onConfirm={()=>void reload()}/>}
    </>}
  </RecordFrame>;
}

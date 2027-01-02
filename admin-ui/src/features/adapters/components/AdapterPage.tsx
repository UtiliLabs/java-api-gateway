import * as React from 'react';
import {codeName} from '../../../shared/codes/built-in-codes';
import {idError} from '../../../shared/config/id-standards';
import type {Adapter, AdapterDetail, AdapterPort, Connector, TraceOption, AdapterValidation} from '../../../shared/api/contracts/adapter-management';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {ActionRow,ActionTable} from '../../../shared/ui/pages/ActionTable';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {AdapterForm} from './AdapterForm';

interface Props {
  syncItem?:(kind:string,code:string,revision:number)=>React.ReactNode;
  port: AdapterPort; id?: string; canCreate: boolean;
  close: (message?: string, denied?: boolean) => void; guard: (dirty: boolean, busy: boolean) => void; leave: (action: () => void) => void;
}

/** 설정을 확인하고 변경한다. 적용 작업 접수와 운영 상태를 구분하고, 회수된 권한의 화면을 닫는다. */
export function AdapterPage({port, id, syncItem, canCreate, close, guard, leave}: Props) {
  const [loaded, setLoaded] = React.useState<AdapterDetail>();
  const [doc, update] = React.useState<Adapter>({name: '', enabled: false, protocol: 'HTTP', channels: []});
  const [code, setCode] = React.useState(id ?? '');
  const [traceOptions, setTraceOptions] = React.useState<TraceOption[]>([]);
  const [connectors, setConnectors] = React.useState<Connector[]>([]);
  const [editing, edit] = React.useState(!id);
  const [copy, setCopy] = React.useState(false);
  const [pending, ask] = React.useState<'저장' | '삭제' | '사용 중지' | '사용 재개'>();
  const [busy, work] = React.useState(false);
  const [reason, explain] = React.useState('');
  const [error, fail] = React.useState('');
  const form = React.useRef<HTMLFormElement>(null);
  const item = copy ? undefined : loaded;
  React.useEffect(() => {
    if (!id) return;
    let current = true;
    void port.read(id).then(result => {
      if (current) {setLoaded(result); update(result.document);}
    }, () => {if (current) fail('Adapter를 읽지 못했습니다. 조회 권한과 최신 상태를 확인하세요.');});
    return () => {current = false;};
  }, [id, port]);
  React.useEffect(() => {
    if (!editing) return;
    let current = true;
    void port.traceOptions().then(list => {if (current) setTraceOptions(list);},
      () => {if (current) fail('거래 로그 추출 항목을 조회하지 못했습니다.');});
    void port.connectors().then(list => {if (current) setConnectors(list);},
      () => {if (current) fail('수신 Connector를 조회하지 못했습니다. 업무 노드 상태를 확인하세요.');});
    return () => {current = false;};
  }, [editing, port]);
  const begin = (duplicate: boolean) => {
    if (duplicate) {
      setCode(''); setCopy(true);
      update({...doc, enabled: false, channels: doc.channels.map(c => c.function === 'SERVER' ? {...c,enabled: false}
        : {...c,enabled: false,endpoints: c.endpoints.map(e => ({...e,id: crypto.randomUUID()}))})});
    }
    edit(true); guard(true, false);
  };
  const [checked, setChecked] = React.useState<AdapterValidation>();
  // 편집 중 체크 상태는 이름과 무관하게 통신 설정을 따라간다. 저장 문서에는 제외 키 목록만 넣는다.
  const body = (): Adapter => ({...doc,
    dashboardHidden:doc.channels.filter(c => !(c.dashboardDefault ?? !doc.dashboardHidden?.includes(c.key))).map(c => c.key),
    channels:doc.channels.map(({dashboardDefault, ...c}) => c.function === 'SERVER'
      ? {...c,allowedNetworks:c.allowedNetworks.map(s => s.trim()).filter(Boolean)} : c)});
  const cancel = () => leave(() => {
    if (!loaded) return close();
    setCode(loaded.code); update(loaded.document); setCopy(false); edit(false);
    setChecked(undefined); fail(''); guard(false,false);
  });
  const confirm = async (save: boolean, toggle=false) => {
    if (busy) return;
    if (!toggle && !form.current?.reportValidity()) return;
    const invalid = idError('adapters', code);
    if (invalid) return fail(invalid);
    fail(''); explain(''); work(true); guard(editing,true);
    try {
      const validation = await port.validate(code,toggle ? {...doc,enabled:!doc.enabled} : body(),item?.revision);
      if (item && item.impact.generation !== validation.generation) {
        throw new Error('운영 구성이 바뀌었습니다. 상세에서 영향 거래를 다시 확인하세요.');
      }
      setChecked(validation);
      if (save) ask(toggle ? doc.enabled ? '사용 중지' : '사용 재개' : '저장');
    } catch (e) {
      setChecked(undefined);
      if (e instanceof ApiFailure && e.status === 403) return close('권한이 변경되어 화면을 닫았습니다.', true);
      fail(e instanceof ApiFailure ? [e.message, ...e.fields.map(f => f.message)].join(' · ')
        : e instanceof Error ? e.message : '설정을 검증하지 못했습니다.');
    } finally {work(false); guard(editing,false);}

  };
  const run = async () => {
    if (busy || !pending || !reason.trim()) return;
    work(true); guard(editing, true);
    try {
      if (pending !== '삭제' && !checked) throw new Error('다시 검증하세요.');
      const result = pending === '삭제' && item ? await port.retire(item, reason.trim())
        : await port.save(code,pending==='저장' ? body() : {...doc,enabled:pending==='사용 재개'},reason.trim(),item ?? null,checked!);
      close(code + ' · ' + (result.deployment ? '변경을 저장하고 적용을 요청했습니다. 적용 ID ' + result.deployment
        : result.approval ? '승인 처리를 접수했습니다. 신청 ID ' + result.approval : result.items[0].changed ? '변경을 저장했습니다.' : '변경 사항이 없습니다.'));
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 403) return close('권한이 변경되어 Adapter 화면을 닫았습니다.', true);
      ask(undefined); work(false); guard(editing,false);
      fail(e instanceof ApiFailure ? [e.message, ...e.fields.map(f => f.message)].join(' · ')
        : e instanceof Error ? e.message : '처리 결과를 다시 확인하세요.');
    }
  };
  const stopLabel = doc.enabled ? '사용 중지' : '사용 재개';
  const stateReason = item && !item.applied ? '변경 중인 설정을 먼저 적용하거나 취소하세요.' : '';
  const deleteReason = stateReason || (item?.referenced ? '삭제하려면 사용처에서 연결을 해제하고 사용 중지를 적용하세요.'
    : doc.enabled ? '사용 중지를 적용한 뒤 삭제할 수 있습니다.' : '');
  const impacts = item?.impact.trades.join(', ') || '조회 가능한 영향 거래 없음';
  return <RecordFrame label="Adapter 관리" recordId={code} title={editing ? item ? 'Adapter 수정' : 'Adapter 등록' : doc.name + ' · ' + code}
    actions={<>
      <button disabled={busy} onClick={editing ? cancel : () => close()}>{editing ? '취소' : '목록으로'}</button>
      {!editing && item && canCreate && <button onClick={() => begin(true)}>복사등록</button>}
      {!editing && item?.edit && <button onClick={() => begin(false)}>수정</button>}

    </>}
    footer={editing && <>
      <button disabled={busy} onClick={() => void confirm(false)}>설정 검증</button>
      <button className="primary" disabled={busy} onClick={() => void confirm(true)}>저장</button>
    </>}>
    {editing && checked && !error && <Feedback kind="success">설정 검증을 통과했습니다. 아직 저장되지 않았습니다.</Feedback>}
    {error && <Feedback kind="error">{error}</Feedback>}
    {editing ? <form ref={form} onSubmit={e => e.preventDefault()} onChange={() => guard(true,false)}>
      <fieldset disabled={busy || !!pending} style={{border: 0, margin: 0, padding: 0, minWidth: 0}}>
      <AdapterForm code={code} setCode={value => {setCode(value); setChecked(undefined);}} document={doc}
        update={next => {setChecked(undefined); update(next); guard(true,false);}}
        existing={item?.document} traceOptions={traceOptions} connectors={connectors} status={!item || item.status}/>
      </fieldset>
    </form> : item ? <>
      <Section title="기본 정보"><DetailFields fields={[[ 'Adapter ID',code],['Adapter 이름',doc.name],
        ['설정 버전',String(item.revision)],['사용 여부',doc.enabled ? '사용' : '미사용'],['프로토콜','HTTP/HTTPS']]}/></Section>
      <Section title="통신 설정"><DetailTable label="통신 설정" columns={['통신 설정 ID','통신 설정 이름','기능','사용 여부','대시보드 기본 표시','연결 주소']}
        rows={doc.channels.map(c => [c.key,c.name,c.function === 'SERVER' ? 'Server' : 'Client',c.enabled ? '사용' : '미사용',!doc.dashboardHidden?.includes(c.key) ? '표시' : '—',
          c.function === 'SERVER' ? c.host + ':' + c.port : c.endpoints.map(e => e.base).join(', ')])}/></Section>
      {doc.channels.map(c => <Section key={c.key} title={c.name + ' · ' + c.key}>
        {c.function === 'SERVER' ? <DetailFields fields={[
          ['수신 주소', c.host + ':' + c.port], ['전송 방식', c.scheme], ['HTTP 버전',codeName('HTTP_VERSION',c.httpVersion)],
          ['Client 인증서',codeName('CLIENT_CERT',c.clientCertificate)], ['본문 상한',c.maxBodyBytes + ' B'],
          ['헤더 상한',c.maxHeaderBytes + ' B'], ['허용 IP · CIDR',c.allowedNetworks.join(', ') || 'IP 제한 없음']
        ]}/> : <>
          <DetailFields fields={[[ '분배 방식',codeName('TARGET_BALANCE',c.balance)],['연결 제한 시간',c.connectMillis + ' ms'],
            ['응답 제한 시간',c.readMillis + ' ms'],['전체 제한 시간',c.totalMillis + ' ms'],
            ['연결 대기 시간',c.poolWaitMillis + ' ms'],['서버별 최대 연결 수',String(c.connectionsPerServer)]]}/>
          <DetailTable label="대상 서버" columns={['연결 주소','사용 여부','우선순위','가중치']}
            rows={c.endpoints.map(ep => [ep.base,ep.enabled ? '사용' : '미사용',String(ep.priority),String(ep.weight)])}/>
        </>}
      </Section>)}
      {((item.edit && item.status) || item.delete) && <Section title="업무 조치">
        <ActionTable><ActionRow name={[item.edit && item.status && stopLabel,item.delete && '삭제'].filter(Boolean).join(' · ')}
          note={stateReason || (item.delete && deleteReason) || undefined}>
          {item.edit && item.status && <button disabled={busy || !!stateReason} title={stateReason || undefined}
            onClick={()=>void confirm(true,true)}>{stopLabel}</button>}
          {item.delete && <button className="danger" disabled={busy || !!deleteReason} title={deleteReason || undefined}
            onClick={()=>{explain('');setChecked(undefined);ask('삭제');}}>삭제</button>}
        </ActionRow></ActionTable>
      </Section>}
      <Section title="변경·적용 처리"><DetailFields fields={[[ '영향 거래',impacts + (item.impact.more ? ' 외 추가 거래 있음' : '')]]}/>
        {item.sync && syncItem?.('ADAPTER',item.code,item.revision)}</Section>
    </> : !error && <p role="status">Adapter를 읽고 있습니다…</p>}
    {pending && <ConfirmDialog title={'Adapter ' + pending} message={code + ' · ' + doc.name + (pending!=='삭제' && checked?.required
        ? checked.instant ? ' · 즉시 승인하고 권한에 따라 동기화를 요청합니다.' : ' · 승인 후 운영에 반영됩니다.'
        : ' · 영향 거래를 검증하고 동기화를 요청합니다.')}
      details={<>
        {pending==='사용 중지' && <p>적용 후 이 Adapter의 새 수신·송신만 차단합니다. 진행 중인 거래는 마무리하며 거래 설정은 유지합니다.</p>}
        {pending==='사용 재개' && <p>적용 후 사용 중인 통신 설정만 다시 처리합니다.</p>}
        {item && <p>영향 거래 {impacts}{item.impact.more && ' 외 추가 거래 있음'}</p>}
        <div className="form-grid"><label className="wide">변경 사유<input required aria-required maxLength={500}
          value={reason} onChange={e => explain(e.target.value)}/></label></div></>}
      confirmLabel={pending!=='삭제' && checked?.required ? checked.instant ? '저장 후 즉시 승인' : '저장 후 신청' : pending} confirmDisabled={!reason.trim()} busy={busy} onCancel={() => {ask(undefined);setChecked(undefined);}} onConfirm={() => void run()}/>}
  </RecordFrame>;
}

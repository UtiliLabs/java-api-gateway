import {channelOptions} from '../../../shared/ui/forms/channel-options';
import {encodeFile} from '../../../shared/api/http/file-encoding';
import * as React from 'react';
import {useTransferPolicy} from '../model/use-transfer-policy';
import type {TransferInfo, TransferInput, TransferPort, TransferReceipt, TransferRef, TransferReview} from '../../../shared/api/contracts/config-transfer';
import type {TradePort} from '../../../shared/api/contracts/trade-candidate';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {defaultPageSize} from '../../../shared/ui/tables/table-preferences';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

interface Props {
  port: TransferPort; trades?: TradePort;
  guard: (dirty: boolean,busy: boolean) => void; leave: (action: () => void) => void; close: () => void;
}
const key = (r: TransferRef) => JSON.stringify([r.function,r.adapter,r.channel]);
const label = (r: TransferRef) => r.adapter + ' · ' + r.channel;

/** 패키지 바이트를 문자 인코딩 변환 없이 관리 API에 전달한다. */
async function encode(file: File,maximum:number) {
  if (!file.name.toLowerCase().endsWith('.jagpkg') || !file.size || file.size > maximum * 1024 * 1024)
    throw new Error(maximum+'MiB 이하의 .jagpkg 파일을 선택하세요.');
  return encodeFile(file);
}

/** 대상 환경에 등록된 채널만 대체할 수 있다. 변경 때마다 이전 비교와 저장 동의를 버린다. */
export function TransferImportPage({port,trades,guard,leave,close}: Props) {
  const [input,setInput] = React.useState<TransferInput>({file:'',mappings:[],renames:[],conflict:'STOP'});
  const [info,inspect] = React.useState<TransferInfo>();
  const [comparison,review] = React.useState<TransferReview>();
  const [receipt,finish] = React.useState<TransferReceipt>();
  const [immediate,approve] = React.useState(false);
  const [reason,explain] = React.useState('');
  const policy = useTransferPolicy();
  const [busy,work] = React.useState(false);
  const [error,fail] = React.useState('');
  const [options,choices] = React.useState<TransferRef[]>([]);
  const searchId = React.useId();
  const channels = channelOptions(options);
  const [keyword,search] = React.useState('');
  const [page,move] = React.useState(0);
  const [row,select] = React.useState(0);
  const [confirmed,confirm] = React.useState(false);
  const changed = comparison?.preview.items.filter(i => i.check.changed) ?? [];
  const conflict = input.conflict === 'STOP' && changed.some(i => i.check.revision != null);
  const approval = changed.some(i => i.check.decisionRequired ?? i.check.approval);
  const update = (patch: Partial<TransferInput>) => {
    setInput(old => ({...old,...patch})); review(undefined); approve(false); confirm(false); select(0); fail(''); guard(true,false);
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    work(true); guard(true,true); fail('');
    try {await action();}
    catch (e) {
      if (e instanceof ApiFailure && e.status === 403) {guard(false,false); close(); return;}
      review(undefined); approve(false); confirm(false);
      fail(e instanceof ApiFailure ? [e.summary,...e.fields.map(f => f.path + ' · ' + f.message)].join(' ') :
        e instanceof Error ? e.message : '가져오기 결과를 확인하세요.');
    } finally {work(false);}
  };
  React.useEffect(() => {guard(!receipt && !!(input.file || reason),busy);},[busy,input,receipt,reason]);
  const load = (file?: File) => {
    update({file:'',mappings:[],renames:[]}); inspect(undefined); choices([]); search(''); move(0); explain('');
    if (file) void run(async () => {
      const next = {...input,file: await encode(file,policy.mib),mappings:[],renames:[]};
      const data = await port.inspect(next);
      setInput(next); inspect(data);
    });
  };
  const item = comparison?.preview.items[row];
  const blocked = busy ? '작업 중입니다.' : !policy.valid ? '이관 제한을 확인하세요.'
    : !comparison ? '먼저 검증하세요.' : conflict ? '충돌 처리 방식을 확인하고 다시 검증하세요.'
    : !changed.length ? '저장할 변경이 없습니다.' : !reason.trim() ? '사유를 입력하세요.'
    : !confirmed ? '변경 대상과 적용 방식을 확인하세요.' : '';
  return <RecordFrame label="설정 이관 관리" title="설정 가져오기"
    actions={<button disabled={busy} onClick={() => leave(close)}>목록으로</button>}
    footer={!receipt && <>
      <button disabled={busy || !info || !policy.valid} title={!info ? "이관 패키지를 선택하세요." : undefined} onClick={() => void run(async () => {
        approve(false); confirm(false); select(0); review(await port.validate(input));
      })}>검증</button>
      <button className="primary" disabled={!!blocked} title={blocked || undefined}
        onClick={() => void run(async () => {
          if (!comparison || blocked) return;
          const saved = await port.save(input,comparison,reason.trim(),immediate);
          finish(saved); review(undefined); setInput({...input,file:'',mappings:[],renames:[]}); inspect(undefined); guard(false,false);
        })}>{approval ? immediate ? '저장 및 즉시 승인' : '저장 및 승인 신청' : '변경 저장'}</button>
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {receipt ? <Section title="저장 결과">
      <p>작업 {receipt.id} · {receipt.result.pendingApproval?'승인 대기':receipt.result.deployment?'적용 접수':'적용 대기'}</p>
      {receipt.result.approval && <p>신청 ID {receipt.result.approval}</p>}
      {receipt.result.deployment && <p>적용 ID {receipt.result.deployment}</p>}
      <DetailTable columns={['업무 ID','변경 번호']} rows={receipt.result.saved.map(i => [i.code,String(i.revision)])}/>
    </Section> : <>
      <Section title="이관 패키지">
        {policy.valid ? <p>참조 포함 최대 {policy.items}개 · 파일 {policy.mib}MiB 이하</p> : <Feedback kind="error">설정 이관 제한 공통 코드를 확인하세요.</Feedback>}
        <div className="form-grid">
          <label>파일<input type="file" accept=".jagpkg" required aria-required disabled={busy || !policy.valid}
            onChange={e => {load(e.target.files?.[0]);}}/></label>
          <label>충돌 처리<select value={input.conflict} disabled={busy} onChange={e => update({conflict:e.target.value})}>
            <CodeOptions group="TRANSFER_CONFLICT"/></select></label>
        </div>
        {info && <p>{info.id} · {info.source} → {info.destination}</p>}
      </Section>
      {info && <Section title="대상 ID">
        <p>빈칸은 원본 ID를 유지합니다. 새 Adapter ID를 지정하면 별도 매핑이 없는 거래 참조도 함께 변경됩니다.</p>
        <DetailTable columns={['유형','원본 ID','신규 ID']} rows={info.keys.map(from => {
          const same = (r:TransferInput['renames'][number]) => r.from.kind===from.kind && r.from.code===from.code;
          return [from.kind,from.code,<input aria-label={from.code+' 신규 ID'} maxLength={97} disabled={busy}
            value={input.renames.find(same)?.code ?? ''} placeholder="원본 ID 유지" onChange={event=>{
              const code = event.target.value;
              const rest = input.renames.filter(r=>!same(r));
              update({renames:code ? [...rest,{from,code}] : rest});
            }}/>];
        })}/>
      </Section>}
      {info && !!info.refs.length && <Section title="통신 설정 매핑">
        <div className="action-buttons">
          <label htmlFor={searchId}>대상 검색</label>
          <span><input id={searchId} type="search" maxLength={97} value={keyword} disabled={busy} onChange={e => {search(e.target.value); choices([]);}}/></span>
          <button disabled={!trades || busy} onClick={() => void run(async () => {
            if (trades) choices(await trades.channels(keyword));
          })}>조회</button>
          {channels.notice && <small>{channels.notice}</small>}
        </div>
        <DetailTable columns={['구분','원본 통신 설정','대상 통신 설정']} rows={info.refs.slice(page*defaultPageSize,(page+1)*defaultPageSize).map(from => {
          const chosen = input.mappings.find(m => key(m.from) === key(from))?.to;
          const rows = [...channels[from.function]];
          if (chosen && !rows.some(o => key(o) === key(chosen))) rows.unshift(chosen);
          return [from.function === 'SERVER' ? '수신' : '송신',label(from),
            <select aria-label={label(from) + ' 대상'} value={chosen ? key(chosen) : ''} disabled={busy}
              onChange={e => {
                const to = rows.find(o => key(o) === e.target.value);
                const mappings = input.mappings.filter(m => key(m.from) !== key(from));
                update({mappings:to ? [...mappings,{from,to}] : mappings});
              }}><option value="">원본 참조 유지</option>
              {rows.map(o => <option key={key(o)} value={key(o)}>{label(o)}</option>)}</select>];
        })}/>
        {info.refs.length > defaultPageSize && <><button disabled={!page} onClick={() => move(page-1)}>이전</button>
          <span> {page+1} / {Math.ceil(info.refs.length/defaultPageSize)} </span>
          <button disabled={(page+1)*defaultPageSize >= info.refs.length} onClick={() => move(page+1)}>다음</button></>}
      </Section>}
      {comparison && <Section title="검증 결과">
        <DetailTable columns={['유형','업무 ID','대상 변경 번호','검증 결과','비교']} rows={comparison.preview.items.map(({check},i) =>
          [check.kind,check.code,String(check.revision ?? '신규'),check.changed ? '변경' : '동일',
            <button onClick={() => select(i)}>비교</button>])}/>
        {item && <details open key={row}><summary>{item.check.code} 설정 비교</summary>
          {([['운영',item.active],['최신 후보',item.latest],['이관 입력',item.incoming]] as const).map(([name,data]) =>
            <div key={name}><b>{name}</b><pre className="transfer-compare">{JSON.stringify(data ?? null,null,2)}</pre></div>)}</details>}
        {conflict ? <Feedback kind="error">기존 ID가 있습니다. 신규 ID를 입력하거나 충돌 처리를 변경하고 다시 검증하세요.</Feedback> :
          !changed.length ? <p>저장할 변경이 없습니다.</p> : <>
          {approval && comparison.preview.canApprove && <label>
            <input type="checkbox" checked={immediate} disabled={busy} onChange={e => {approve(e.target.checked);confirm(false);}}/>
            신청과 함께 전체 즉시 승인
          </label>}
          <label>사유<input required aria-required disabled={busy} maxLength={500} value={reason} onChange={e => {explain(e.target.value); confirm(false);}}/></label>
          <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => confirm(e.target.checked)}/>
            변경 {changed.length}건을 함께 {approval ? immediate ? '즉시 승인' : '승인 신청' : '저장'}합니다.</label>
        </>}
      </Section>}
    </>}
  </RecordFrame>;
}

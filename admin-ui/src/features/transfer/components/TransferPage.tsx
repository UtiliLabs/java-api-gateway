import * as React from 'react';
import {useTransferPolicy} from '../model/use-transfer-policy';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import type {TransferChoice, TransferPort, TransferRow} from '../../../shared/api/contracts/config-transfer';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {codeName,codeOf} from '../../../shared/codes/built-in-codes';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {Section} from '../../../shared/ui/pages/Section';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

interface Props {
  port: TransferPort; id?: string; environment: string; editable: boolean;
  guard: (dirty: boolean,busy: boolean) => void; leave: (action: () => void) => void; close: () => void;
}
const identity = (item: TransferChoice) => item.key.kind + '/' + item.key.code;
const scopes: Record<string,string> = {ADAPTER: 'ADAPTER', API: 'TRADE', COMMON_CODE: 'COMMON_CODE', COMMON_MESSAGE: 'COMMON_MESSAGE'};

/** 원본 환경은 세션으로 고정하며 다른 메뉴를 검색해도 명시적으로 선택한 항목을 유지한다. */
export function TransferPage({port,id,environment,editable,guard,leave,close}: Props) {
  const [job,setJob] = React.useState(id);
  const [detail,setDetail] = React.useState<TransferRow>();
  const [destination,select] = React.useState('');
  const [menu,setMenu] = React.useState('ADAPTER');
  const [keyword,search] = React.useState('');
  const [rows,list] = React.useState<TransferChoice[]>([]);
  const [selected,pick] = React.useState<TransferChoice[]>([]);
  const [refs,include] = React.useState('INCLUDE');
  const [confirmed,confirm] = React.useState(false);
  const [error,fail] = React.useState('');
  const policy = useTransferPolicy();
  const [busy,work] = React.useState(false);
  const source = codeOf('ENV',environment);
  const message = (e: unknown) => {
    if (e instanceof ApiFailure && e.status === 403) {close(); return;}
    fail(e instanceof ApiFailure ? e.summary : e instanceof Error ? e.message : '이관 상태를 확인하세요.');
  };
  React.useEffect(() => {
    let current = true;
    if (job) {
      void port.read(job).then(d => {if (current) setDetail(d);},e => {if (current) message(e);});
      return () => {current = false;};
    }
    list([]); fail('');
    if (!policy.valid) return;
    const timer = window.setTimeout(() => void port.options(scopes[menu],keyword).then(
      options => {if (current) list(options);},e => {if (current) message(e);}),250);
    return () => {current = false; window.clearTimeout(timer);};
  },[job,port,keyword,menu,policy.valid,policy.items]);
  // 다른 메뉴로 이동해도 남아 있는 선택을 한 곳에서 취소할 수 있게 한다.
  const remove = (item: TransferChoice) => {
    pick(current => current.filter(s => identity(s) !== identity(item)));
    confirm(false);
    guard(true,false);
  };
  const blocked = busy ? '작업 중입니다.' : !policy.valid ? '설정 이관 제한 공통 코드를 확인하세요.'
    : !destination ? '대상 환경을 선택하세요.' : !selected.length ? '내보낼 설정을 선택하세요.'
    : selected.length > policy.items ? '선택한 설정 수가 상한을 넘었습니다.'
    : !confirmed ? '선택한 설정과 보호 정보 제외 여부를 확인하세요.' : '';
  const run = async () => {
    if (busy || !editable || (!job && blocked)) return;
    work(true); fail(''); guard(!job,true);
    try {
      if (job) await port.download(job,policy.mib);
      else {
        const created = await port.create(destination,selected.map(({key,revision}) => ({key,revision})),refs === 'INCLUDE');
        setJob(created); pick([]); list([]);
      }
      guard(false,false);
    } catch (e) {guard(!job,false); message(e);}
    finally {work(false);}
  };
  return <RecordFrame label="설정 이관 관리" title={job ? '설정 이관 · ' + job : '설정 내보내기'} recordId={job}
    actions={<button disabled={busy} onClick={() => leave(close)}>목록으로</button>}
    footer={!job && editable && <button className="primary" disabled={!!blocked} title={blocked || undefined}
      onClick={() => void run()}>패키지 내보내기</button>}>
    {!job && (policy.valid ? <p>참조 포함 최대 {policy.items}개 · {policy.mib}MiB · 생성 후 {policy.hours}시간 보관</p> : <Feedback kind="error">설정 이관 제한 공통 코드를 확인하세요.</Feedback>)}
    {error && <Feedback kind="error">{error}</Feedback>}
    {job ? detail ? <Section title="패키지 정보">
      <DetailFields fields={[['작업 ID',detail.id],['패키지 ID',detail.packageId],['방향',detail.direction === 'EXPORT' ? '내보내기' : '가져오기'],['원본 환경',codeName('ENV',detail.source)],
        ['대상 환경',codeName('ENV',detail.destination)],['생성일시',formatTimestamp(detail.created)],
        ['승인 신청',detail.approval ?? '—'],['적용 작업',detail.deployment ?? '—'],['만료일시',detail.direction === 'EXPORT' ? formatTimestamp(detail.expires) : '—'],['검증 상태',codeName('TRANSFER_STATE',detail.status)],
        ['설정 건수',String(detail.items)],['SHA-256',detail.digest]]}/>
      {detail.direction === 'IMPORT' && <Section title="조회 가능한 저장 결과">
        {detail.saved?.length ? <DetailTable columns={['설정 종류','업무 ID','변경 번호']}
          rows={detail.saved.map(i => [codeName('TRANSFER_SCOPE',i.kind === 'TRADE' ? 'API' : i.kind),i.code,String(i.revision)])}/>
          : <p>현재 조회할 수 있는 저장 결과가 없습니다.</p>}
      </Section>}
      {editable && detail.direction === 'EXPORT' && <button className="primary" disabled={busy || !policy.valid || !detail.available}
        title={!policy.valid ? '설정 이관 제한 공통 코드를 확인하세요.' : !detail.available ? '보관 기한 또는 내려받기 가능 여부를 확인하세요.' : undefined} onClick={() => void run()}>패키지 내려받기</button>}
    </Section> : !error && <p role="status">패키지를 조회하고 있습니다…</p> : <>
      <Section title="이관 범위">
        <div className="form-grid">
          <label>원본 환경<input readOnly value={codeName('ENV',source)}/></label>
          <label>대상 환경<select required aria-required value={destination} disabled={busy}
            onChange={e => {select(e.target.value);confirm(false);guard(true,false);}}>
            <option value="">대상 환경 선택</option><CodeOptions group="ENV" disabled={[source]}/></select></label>
          <label>대상 메뉴<select value={menu} disabled={busy} onChange={e => {setMenu(e.target.value);search('');}}>
            <CodeOptions group="TRANSFER_SCOPE" only={Object.keys(scopes)}/></select></label>
          <label>참조 설정 포함<select value={refs} disabled={busy} onChange={e => {include(e.target.value);confirm(false);guard(true,false);}}>
            <CodeOptions group="TRANSFER_REFS"/></select></label>
          <label className="wide">설정 검색<input type="search" value={keyword} disabled={busy} maxLength={97}
            placeholder="ID 또는 이름" onChange={e => search(e.target.value)}/></label>
        </div>
        <DetailTable label="대상 설정" columns={['선택','ID','이름','버전']} empty="선택 가능한 설정이 없습니다."
          rows={rows.slice(0,policy.items).map(r => {
            const checked = selected.some(s => identity(s) === identity(r));
            return [<input key={identity(r)} type="checkbox" aria-label={r.key.code} checked={checked}
              disabled={busy || (!checked && selected.length >= policy.items)} onChange={() => {
                if (checked) { remove(r); return; }
                pick([...selected,r]); confirm(false); guard(true,false);
              }}/>,r.key.code,r.name,String(r.revision)];
          })}/>
        {rows.length>policy.items && <small>앞 {policy.items}건만 보입니다. 검색어를 더 입력하세요.</small>}
      </Section>
      <Section title={'선택한 설정 · ' + selected.length + '건'}>
        {selected.length > 0 && <DetailTable label="선택한 설정" columns={['대상 메뉴','ID','이름','버전','선택 해제']}
          rows={selected.map(item => [codeName('TRANSFER_SCOPE',item.key.kind === 'TRADE' ? 'API' : item.key.kind),
            item.key.code,item.name,String(item.revision),
            <button key={identity(item)} disabled={busy} aria-label={item.key.code + ' 선택 해제'}
              onClick={() => remove(item)}>선택 해제</button>])}/>}
        <label><input type="checkbox" disabled={busy} checked={confirmed} onChange={e => confirm(e.target.checked)}/>
          선택한 설정에 비밀·개인정보가 없으며 대상 환경에서 필요한 자산을 다시 연결해야 함을 확인했습니다.</label>
      </Section>
    </>}
  </RecordFrame>;
}

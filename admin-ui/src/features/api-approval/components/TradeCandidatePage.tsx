import * as React from 'react';
import type {Trade, TradeAction, TradeDetail, TradePort, ApplyPreview} from '../../../shared/api/contracts/trade-candidate';
import {idError} from '../../../shared/config/id-standards';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {codeName} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {Section} from '../../../shared/ui/pages/Section';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {TradeCandidateForm} from './TradeCandidateForm';
import {tradeFields} from '../model/trade-approval-view';

interface Props {
  port: TradePort; id?: string; can: (name: 'edit' | 'request' | 'approve') => boolean;
  close: (notice?: string, denied?: boolean) => void; guard: (dirty: boolean, busy: boolean) => void; leave: (action: () => void) => void;
}
const empty: Trade = {
  name: '', enabled: true, sources: [], target: {adapter: '', channel: ''}, methods: [],
  inboundPath: '', targetPath: null, timeoutMillis: 30000, transfer: 'GENERAL', requestBytes: 1048576, responseBytes: 1048576
};

/** 작성·결정·접수를 구분한다. 편집 중에는 운영본 변경이나 최신 버전으로의 자동 덮어쓰기를 하지 않는다. */
export function TradeCandidatePage({port, id, can, close, guard, leave}: Props) {
  const [item, setItem] = React.useState<TradeDetail | null>(null);
  const [editing, edit] = React.useState(!id);
  const [copy, setCopy] = React.useState(false);
  const [code, setCode] = React.useState(id ?? '');
  const [trade, setTrade] = React.useState(empty);
  const [error, fail] = React.useState('');
  const [busy, working] = React.useState(false);
  const [pending, ask] = React.useState<TradeAction>();
  const [preview, show] = React.useState<ApplyPreview>();
  const [reason, explain] = React.useState('');
  const form = React.useRef<HTMLFormElement>(null);
  const target = copy ? null : item;
  const active = item && item.revision === item.activeRevision;
  React.useEffect(() => {
    if (!id) return;
    let current = true;
    void port.read(id).then(result => {
      if (current) {setItem(result); setTrade(result.document);}
    }, () => {if (current) fail('거래 상세를 읽을 수 없습니다. 조회 권한과 최신 상태를 확인하세요.');});
    return () => {current = false;};
  }, [id, port]);
  const denied = (e: unknown) => {
    if (e instanceof ApiFailure && e.status === 403) {
      close('권한이 변경되어 거래 화면을 닫았습니다.', true);
      return;
    }
    working(false);
    guard(editing, false);
    fail(e instanceof Error ? e.message : '처리 결과를 확인할 수 없습니다. 목록에서 최신 상태를 확인하세요.');
  };
  const confirm = async (action: TradeAction) => {
    if (busy || pending || (editing && !form.current?.reportValidity())) return;
    if (editing && idError('apis', code)) {fail(idError('apis', code)); return;}
    explain(''); show(undefined); fail('');
    if (action === '적용' && item) {
      working(true); guard(false, true);
      try {show(await port.preview(item));}
      catch (e) {denied(e); return;}
      working(false); guard(false, false);
    }
    ask(action);
  };
  const run = async () => {
    if (busy || !pending) return;
    working(true); guard(editing, true);
    try {
      const out = await port.execute(pending, code, trade, target, reason.trim(), preview);
      const message = out.deployment ? '적용 요청을 접수했습니다. 설정 적용 이력에서 결과를 확인하세요. ' + out.deployment
        : out.status === 'SUBMITTED' ? '승인 대기 중입니다. 거래 신청 내역에서 확인하세요.'
        : out.status === 'APPROVED' ? '승인했습니다. 운영 반영은 상세에서 적용을 요청하세요.'
        : out.status === 'DELETED' ? '초안을 삭제했습니다.' : '초안을 저장했습니다.';
      close(code + ' · ' + message);
    } catch (e) {ask(undefined); denied(e);}
  };
  const button = (action: TradeAction, why = '', primary = false) =>
    <button type="button" className={primary ? 'primary' : action === '초안 삭제' ? 'danger' : undefined}
      title={why || undefined} disabled={busy || !!why} onClick={() => void confirm(action)}>{action}</button>;
  const draft = item && ['DRAFT','VALIDATED'].includes(item.stage);
  const editable = active || (item?.owner && (draft || item.stage === 'REJECTED'));
  const canRequest = target ? target.request : can('request');
  const canApprove = target ? target.approve : can('approve');
  const cancel = () => leave(() => {
    if (!item) return close();
    setCode(item.code); setTrade(item.document); setCopy(false); edit(false);
    fail(''); guard(false,false);
  });
  const begin = (asCopy: boolean) => {
    setCopy(asCopy); edit(true); guard(true, false);
    if (asCopy) setCode('');
  };
  const reapprove = !!preview?.changes.length;
  return <RecordFrame label="거래 등록 관리" recordId={code}
    title={editing ? target ? '거래 수정' : '거래 등록' : trade.name + ' · ' + code}
    actions={<>
      <button disabled={busy} onClick={editing ? cancel : () => close()}>{editing ? '취소' : '목록으로'}</button>
      {!editing && item && can('edit') && <button disabled={busy} onClick={() => begin(true)}>복사등록</button>}
      {!editing && item?.edit && <button disabled={busy || !editable} title={editable ? undefined : '본인 초안 또는 현재 운영본만 수정할 수 있습니다.'}
        onClick={() => begin(false)}>수정</button>}
    </>}
    footer={editing && <>
      {button('저장', '', true)}
      {canRequest && button('저장 후 신청')}
      {canRequest && canApprove && button('저장 후 즉시 승인')}
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {!active && item?.referencesChanged && <Feedback kind="warning">참조 변경됨 · 다시 검증 필요</Feedback>}
    {editing ? <form ref={form} onSubmit={e => e.preventDefault()} onChange={() => guard(true, false)}>
      <TradeCandidateForm port={port} code={code} locked={!!target} canStatus={!target || target.status} trade={trade} setCode={setCode}
        change={patch => setTrade(t => ({...t, ...patch}))}/>
    </form> : item ? <>
      <Section title={active ? '현재 적용 설정' : '변경 후보'}>
        <DetailFields fields={Object.entries(tradeFields(item.document))}/>
      </Section>
      {!active && item.active && <Section title="현재 적용 설정"><DetailFields fields={Object.entries(tradeFields(item.active))}/></Section>}
      {item.revalidations && item.revalidations.length > 0 && <Section title="영향 거래 재승인">
        <DetailTable label="최근 시스템 재승인 10건" columns={['거래 버전', '재승인일시', '원인 신청 ID', '적용 ID', '적용 결과']}
          rows={item.revalidations.map(r => [String(r.revision), formatTimestamp(r.decidedAt), r.cause, r.deployment,
            r.state === 'PENDING' ? '적용 대기' : codeName('DEPLOY_STATE', r.state === 'SUCCESS' ? 'APPLIED' : r.state)])}/>
      </Section>}
      <Section title="변경·적용 처리">
        <DetailFields fields={[[ '작성 버전', String(item.revision)],['적용 버전', item.activeRevision?.toString() ?? '미적용']]}/>
        <div className="toolbar-action-group">
          {item.request && button('신청', draft && item.owner ? '' : '본인의 작성 중인 초안만 신청할 수 있습니다.')}
          {item.request && item.approve && button('즉시 승인', draft && item.owner ? '' : '본인 초안만 신청과 함께 승인할 수 있습니다.')}
          {item.sync && button('적용', item.approval && !active ? '' : '아직 적용하지 않은 승인 버전만 가능합니다.', true)}
          {item.discard && button('초안 삭제', item.owner && item.stage === 'DRAFT' && !item.active && !item.submittedBefore ? '' : '신청한 적 없는 본인 신규 초안만 삭제할 수 있습니다.')}
        </div>
      </Section>
    </> : !error && <p role="status">거래를 읽고 있습니다…</p>}
    {pending && <ConfirmDialog title={pending + ' 확인'} confirmLabel={reapprove ? preview?.canApprove ? '재승인 후 적용' : '다시 신청' : pending}
      message={code + ' · ' + trade.name + (reapprove ? preview?.canApprove ? ' · 참조 변경을 확인하고 승인과 적용을 요청합니다.' : ' · 참조가 바뀌어 적용하지 않고 승인 대기로 돌립니다.' : ' · ' + pending)}
      details={<>
        {preview?.changes.map(c => <p key={c.kind + c.code}>{c.code} · {c.before ?? '없음'} → {c.after ?? '없음'}</p>)}
        {pending !== '저장' && <div className="form-grid"><label className="wide">사유
          <input required aria-required maxLength={500} value={reason} onChange={e => explain(e.target.value)}/>
        </label></div>}
      </>} busy={busy} confirmDisabled={pending !== '저장' && !reason.trim()} onCancel={() => ask(undefined)} onConfirm={() => void run()}/>}
  </RecordFrame>;
}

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
  syncItem?:(kind:string,code:string,revision:number)=>React.ReactNode;
  port: TradePort; id?: string; can: (name: 'edit' | 'request' | 'approve' | 'assign') => boolean;
  close: (notice?: string, denied?: boolean) => void; guard: (dirty: boolean, busy: boolean) => void; leave: (action: () => void) => void;
}
const empty: Trade = {
  name: '', enabled: true, sources: [], target: {adapter: '', channel: ''}, methods: [],
  inboundPath: '', targetPath: null, timeoutMillis: 30000, transfer: 'GENERAL', requestBytes: 1048576, responseBytes: 1048576
};

/** 운영본과 사용 여부만 다른지 확인한다. 최종 판정은 저장 시 서버에서 다시 한다. */
function tradePolicy(item: TradeDetail, next: Trade) {
  const {active, editPolicy, statusPolicy} = item;
  if (!active || active.enabled === next.enabled) return editPolicy;
  const contentChanged = (Object.keys({...active, ...next}) as Array<keyof Trade>)
    .some(key => key !== 'enabled' && JSON.stringify(active[key] ?? null) !== JSON.stringify(next[key] ?? null));
  if (!contentChanged || !editPolicy.required) return statusPolicy;
  if (!statusPolicy.required) return editPolicy;
  return {required:true, instant:editPolicy.instant && statusPolicy.instant};
}

/** 작성·결정·접수를 구분한다. 편집 중에는 운영본 변경이나 최신 버전으로의 자동 덮어쓰기를 하지 않는다. */
export function TradeCandidatePage({port, id, syncItem, can, close, guard, leave}: Props) {
  const [item, setItem] = React.useState<TradeDetail | null>(null);
  const [editing, edit] = React.useState(!id);
  const [copy, setCopy] = React.useState(false);
  const [code, setCode] = React.useState(id ?? '');
  const [trade, setTrade] = React.useState(empty);
  const [error, fail] = React.useState('');
  const [busy, working] = React.useState(false);
  const [pending, ask] = React.useState<TradeAction>();
  const [preview, show] = React.useState<ApplyPreview>();
  const [newPolicy, setPolicy] = React.useState<{required:boolean; instant:boolean}>();
  React.useEffect(() => {
    if (!can('request')) return;
    let live = true;
    void port.approval().then(value => {if (live) setPolicy(value);},
      () => {if (live) fail('결재 설정을 읽지 못했습니다. 다시 조회하세요.');});
    return () => {live = false;};
  }, [port, id, can('request')]);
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
      // 승인 후 최신 권위 상세를 재조회한다. 확인이 실패해도 처리된 신청을 다시 보내지 않는다.
      if (out.status === 'APPROVED' && !out.deployment && out.approval && out.digest) {
        const latest = await port.read(code).catch(() => null);
        if (latest?.approval !== out.approval || latest.digest !== out.digest || latest.revision !== out.revision) {
          return close(code + ' · 승인 처리 완료. 최신 버전을 다시 확인하세요.');
        }
        if (latest.sync) {
          setItem(latest); setTrade(latest.document); setCopy(false); edit(false);
          ask(undefined); show(undefined); explain(''); working(false); guard(false,false);
          return;
        }
      }
      const message = out.deployment ? '적용 요청을 접수했습니다. 설정 적용 이력에서 결과를 확인하세요. ' + out.deployment
        : out.status === 'SUBMITTED' ? '승인 대기 중입니다. 거래 신청 내역에서 확인하세요.'
        : out.status === 'APPROVED' ? '적용 대기 상태입니다. 적용 권한자가 운영 반영을 진행할 수 있습니다.'
        : out.status === 'DELETED' ? '초안을 삭제했습니다.' : '처리 상태를 다시 확인하세요.';
      close(code + ' · ' + message);
    } catch (e) {ask(undefined); denied(e);}
  };
  const policy = target ? tradePolicy(target, trade) : newPolicy;
  const label = (action: TradeAction) => {
    if (action === '적용') return '동기화';
    if (policy?.required === false && action === '저장 후 신청') return '저장';
    if (policy?.required === false && action === '신청') return '저장';
    return action;
  };
  const button = (action: TradeAction, why = '', primary = false) =>
    <button type="button" className={primary ? 'primary' : action === '초안 삭제' ? 'danger' : undefined}
      title={why || undefined} disabled={busy || !!why} onClick={() => void confirm(action)}>{label(action)}</button>;
  const draft = item && ['DRAFT','VALIDATED'].includes(item.stage);
  const editable = active || (item?.owner && (draft || item.stage === 'REJECTED' || item.stage === 'WITHDRAWN'));
  const usageBlocked = item?.active && !item.status && item.active.enabled !== item.document.enabled
    ? '운영본과 사용 여부가 달라 상태 변경 권한이 필요합니다.' : '';
  // 회수한 변경이 운영본과 다르면 직접 신청 대신 수정에서 운영본 연결로 복원한다.
  const assignmentBlocked = item && !item.assign &&
    ((item.document.requestAssignment ?? null) !== (item.active?.requestAssignment ?? null) ||
     (item.document.responseAssignment ?? null) !== (item.active?.responseAssignment ?? null))
    ? '값 설정 연결이 운영본과 다릅니다. 수정에서 운영본 연결을 유지한 뒤 신청하세요.' : '';
  const editBlocked = editable ? usageBlocked : item?.stage === 'SUBMITTED' ? '승인 대기 중에는 수정할 수 없습니다.'
    : item?.stage === 'APPROVED' ? '승인된 변경을 먼저 적용하거나 취소하세요.' : '작성자만 다시 수정할 수 있습니다.';
  const canRequest = !!policy && (target ? target.request : can('request'));
  const canApprove = policy?.required && policy.instant && (target ? target.approve : can('approve'));
  const cancel = () => leave(() => {
    if (!item) return close();
    setCode(item.code); setTrade(item.document); setCopy(false); edit(false);
    fail(''); guard(false,false);
  });
  const begin = (asCopy: boolean) => {
    setCopy(asCopy); edit(true); guard(true, false);
    if (asCopy) setCode('');
    if (!(asCopy ? can('assign') : item?.assign)) {
      // 회수·반려된 입력으로 연결을 우회하지 않고 현재 운영본만 보존한다. 복사본에는 운영본이 없다.
      const activeTrade = asCopy ? null : item?.active;
      setTrade(previous => ({...previous, requestAssignment:activeTrade?.requestAssignment ?? null,
        responseAssignment:activeTrade?.responseAssignment ?? null}));
    }
  };
  const reapprove = preview?.policyChanged || !!preview?.changes.length;
  return <RecordFrame label="거래 등록 관리" recordId={code}
    title={editing ? target ? '거래 수정' : '거래 등록' : trade.name + ' · ' + code}
    actions={<>
      <button disabled={busy} onClick={editing ? cancel : () => close()}>{editing ? '취소' : '목록으로'}</button>
      {!editing && item && can('edit') && can('request') && <button disabled={busy} onClick={() => begin(true)}>복사등록</button>}
      {!editing && item?.edit && item.request && <button disabled={busy || !!editBlocked} title={editBlocked || undefined}
        onClick={() => begin(false)}>수정</button>}
    </>}
    footer={editing && <>
      {!canRequest && <button disabled title={policy ? '신청 권한이 필요합니다.' : '결재 설정을 확인하세요.'}>저장</button>}
      {canRequest && button(canApprove ? '저장 후 즉시 승인' : '저장 후 신청', '', true)}
    </>}>
    {error && <Feedback kind="error">{error}</Feedback>}
    {!active && item?.referencesChanged && <Feedback kind="warning">참조 변경됨 · 다시 검증 필요</Feedback>}
    {editing ? <form ref={form} onSubmit={e => e.preventDefault()} onChange={() => guard(true, false)}>
      <TradeCandidateForm port={port} code={code} locked={!!target} canAssign={target ? target.assign : can('assign')} canStatus={!target || target.status} trade={trade} setCode={setCode}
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
          {canRequest && draft && item.owner && !item.approval && button(canApprove ? '즉시 승인' : '신청',
            usageBlocked || assignmentBlocked, true)}
          {item.sync && syncItem?.('TRADE',item.code,item.revision)}
          {item.sync && !syncItem && button('적용', item.approval && !active ? '' : '아직 적용하지 않은 승인 버전만 가능합니다.', !!item.approval && !active)}
          {item.discard && draft && !item.submittedBefore && button('초안 삭제', item.owner && item.stage === 'DRAFT' && !item.active && !item.submittedBefore ? '' : '신청한 적 없는 본인 신규 초안만 삭제할 수 있습니다.')}
        </div>
      </Section>
    </> : !error && <p role="status">거래를 읽고 있습니다…</p>}
    {pending && <ConfirmDialog title={label(pending) + ' 확인'} confirmLabel={reapprove ? preview?.canApprove ? '재승인 후 적용' : '다시 신청' : label(pending)}
      message={code + ' · ' + trade.name + (preview?.policyChanged ? ' · 결재 조건 변경으로 재신청합니다.' : reapprove ? preview?.canApprove ? ' · 참조 변경 후 재승인·적용' : ' · 참조 변경으로 재신청합니다.' : ' · ' + label(pending))}
      details={<>
        {preview?.changes.map(c => <p key={c.kind + c.code}>{c.code} · {c.before ?? '없음'} → {c.after ?? '없음'}</p>)}
        <div className="form-grid"><label className="wide">{label(pending).endsWith('신청') ? '신청 사유' : '사유'}
          <input required aria-required placeholder={label(pending).endsWith('신청') ? '변경 목적 및 필요한 값·응답 규칙' : undefined} maxLength={500} value={reason} onChange={e => explain(e.target.value)}/>
        </label></div>
      </>} busy={busy} confirmDisabled={!reason.trim()} onCancel={() => ask(undefined)} onConfirm={() => void run()}/>}
  </RecordFrame>;
}

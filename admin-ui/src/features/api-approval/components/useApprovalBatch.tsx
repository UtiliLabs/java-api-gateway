import * as React from 'react';
import type {Row} from '../../../shared/api/ui-port';
import type {RecordsTableProps} from '../../../shared/ui/tables/records-table-contract';
import {ApiFailure} from '../../../shared/api/http/admin-http';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {validateDecision, type ApprovalDecision, type ApprovalPort} from '../model/approval-request';

/** 현재 페이지에서 확인한 행만 결정한다. 페이지가 바뀌거나 다시 조회되면 선택과 확인창을 초기화한다. */
export function useApprovalBatch(batch: ApprovalPort['batch'], rows: readonly Row[], reload: () => Promise<void>) {
  const [picked, pick] = React.useState<Set<Row>>(new Set());
  const [pending, ask] = React.useState<ApprovalDecision>();
  const [reason, explain] = React.useState('');
  const [busy, working] = React.useState(false);
  const [error, fail] = React.useState('');
  const [notice, notify] = React.useState('');
  React.useEffect(() => {pick(new Set()); ask(undefined); explain('');}, [rows]);
  if (!batch || !rows.some(r => batch.eligible(r))) return {};
  const selected = rows.filter(r => picked.has(r));
  const selection: RecordsTableProps['selection'] = {
    label: '승인 대상', isSelected: row => picked.has(row),
    blocked: row => batch.eligible(row)?.blocked ?? '결정 권한이 없습니다.',
    onChange: (row, checked) => pick(old => {
      const next = new Set(old);
      if (checked) next.add(row); else next.delete(row);
      return next;
    })
  };
  const run = async () => {
    if (!pending || busy || !selected.length || selected.length > 100 || validateDecision(pending, reason)) return;
    working(true); fail(''); notify('');
    try {
      await batch.decide(selected, pending, reason.trim());
      notify(selected.length + '건을 ' + pending + ' 처리했습니다.');
    } catch (e) {
      const index = e instanceof ApiFailure ? e.fields[0]?.path.match(/^selected\[(\d+)\]/)?.[1] : undefined;
      const row = index ? selected[Number(index)] : undefined;
      fail((row ? row[1] + ' · ' : '') + (e instanceof ApiFailure ? e.message : '결과를 다시 확인하세요. 자동으로 재요청하지 않습니다.'));
    } finally {
      ask(undefined); explain(''); pick(new Set()); working(false);
      await reload();
    }
  };
  const action = (decision: ApprovalDecision) => {
    const blocked = !selected.length ? '처리할 신청을 선택하세요.' : selected.length > 100 ? '한 번에 100건까지 가능합니다.'
      : decision === '반려' && selected.some(r => batch.eligible(r)?.mine) ? '본인 신청은 신청 내역에서 취소하세요.' : '';
    return <button type="button" disabled={!!blocked || busy} title={blocked || undefined}
      onClick={() => {explain(''); ask(decision);}}>일괄 {decision}</button>;
  };
  return {selection, actions: <>{action('반려')}{action('승인')}</>, feedback: <>
    {error && <Feedback kind="error">{error}</Feedback>}
    {notice && <Feedback kind="success">{notice}</Feedback>}
    {pending && selected.length > 0 && <ConfirmDialog title={'일괄 ' + pending}
      message={selected.length + '건을 함께 처리합니다. 한 건이라도 처리할 수 없으면 모두 취소됩니다.'}
      details={<><ul>{selected.map(r => <li key={r[0]}>{r[1]} · {r[2]} · {r[6]}</li>)}</ul>
        <div className="form-grid"><label className="wide">{pending === '반려' ? '반려 사유' : '처리 의견'}
          <input value={reason} maxLength={500} aria-required={pending === '반려'} onChange={e => explain(e.target.value)}/>
        </label></div></>}
      confirmLabel={pending} busy={busy} confirmDisabled={!!validateDecision(pending, reason)}
      onCancel={() => ask(undefined)} onConfirm={() => void run()}/>}
  </>};
}

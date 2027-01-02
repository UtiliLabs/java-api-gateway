import * as React from 'react';
import {recommendedChoices, type OperatingChoices, type RoleGrantPort} from '../../../shared/api/contracts/role-grants';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

type Props = {
  port: RoleGrantPort;
  canEdit: boolean;
  onGuard: (dirty: boolean, busy: boolean) => void;
};

const fields = [
  ['immediateApproval', '재처리 신청 후 즉시 승인 허용', '끄면 다른 승인자가 결정합니다. 켜도 신청·승인 권한과 처리 근거가 모두 필요합니다.'],
  ['realTest', '실호출 시험 허용', '실호출 시험 권한자가 실제 대상 서버로 요청을 보낼 수 있습니다. 주문·결제 등이 발생할 수 있습니다.'],
  ['sharedRestart', 'HTTP 업무 포트 재구동 허용', '재구동 중 같은 포트를 공유하는 모든 수신 거래가 잠시 중단될 수 있습니다.'],
  ['blockNode', '권한 확인 장애 시 서버 전체의 신규 업무 차단', '끄면 권한을 확인할 수 없는 경로만 차단합니다. 관리 연결과 진행 중인 거래의 마감은 유지합니다.']
] as const;

/** 설치 환경 전체에 적용할 선택을 조회한다. 복귀도 변경 내용을 확인하고 사유와 함께 저장해야 반영된다. */
export function OperatingChoicePanel({port, canEdit, onGuard}: Props) {
  const [saved, setSaved] = React.useState<OperatingChoices>();
  const [draft, setDraft] = React.useState<OperatingChoices>();
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [reload, setReload] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    port.choices().then(value => {
      if (active) { setSaved(value); setDraft(value); setError(''); }
    }).catch(() => { if (active) setError('운영 선택을 조회하지 못했습니다.'); });
    return () => { active = false; };
  }, [port, reload]);
  if (!saved || !draft) return error ? <><Feedback kind="error">{error}</Feedback>
    <button type="button" onClick={() => setReload(n => n + 1)}>다시 조회</button></> : <p>운영 선택을 조회하고 있습니다.</p>;
  const changed = fields.filter(([key]) => saved[key] !== draft[key]);
  const change = (value: OperatingChoices) => {
    setDraft(value); setConfirm(false); setNotice(''); setError('');
    onGuard(fields.some(([key]) => saved[key] !== value[key]), false);
  };
  const save = async () => {
    if (!canEdit || busy || !changed.length) return;
    if (reason.trim().length < 2) { setError('변경 사유를 2자 이상 입력하세요.'); return; }
    setError('');
    if (!confirm) { setConfirm(true); return; }
    setBusy(true); onGuard(true, true);
    try {
      const value = await port.saveChoices(draft, reason.trim());
      setSaved(value); setDraft(value); setReason(''); onGuard(false, false);
      setNotice('운영 선택을 저장했습니다. 각 그룹의 권한은 그대로 유지됩니다.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '저장 여부를 다시 조회해 주세요.');
      onGuard(true, false);
    } finally {
      setBusy(false); setConfirm(false);
    }
  };
  return <>
    <p className="section-note">이 환경의 모든 권한 그룹에 적용합니다. 개별 권한은 이 그룹 권한에서 설정하세요.</p>
    {notice && <Feedback kind="success">{notice}</Feedback>}
    {error && <Feedback kind="error">{error}</Feedback>}
    <div className="form-grid">
      {fields.map(([key, label, help]) => <label key={key} className="wide">
        <span><input type="checkbox" checked={draft[key]} disabled={!canEdit || busy || confirm}
          onChange={e => change({...draft, [key]: e.target.checked})} /> {label}</span>
        <small className="fine">{help}</small>
      </label>)}
      {canEdit && changed.length > 0 && <label className="wide">변경 사유
        <input maxLength={500} aria-required="true" value={reason} disabled={busy || confirm} onChange={e => setReason(e.target.value)} />
      </label>}
    </div>
    {confirm && <Feedback kind="warning">환경 전체에 다음 변경을 적용합니다.
      {changed.map(([key, label]) => <div key={key}>{label} {draft[key] ? '꺼짐 → 켜짐' : '켜짐 → 꺼짐'}</div>)}
    </Feedback>}
    {canEdit && <div className="action-buttons end">
      {!confirm && <button type="button" disabled={busy} onClick={() => change({...saved, ...recommendedChoices})}>권장 기본값 불러오기</button>}
      <button type="button" disabled={busy} onClick={() => {
        if (confirm) { setConfirm(false); return; }
        change(saved); setReason(''); setSaved(undefined); setReload(n => n + 1);
      }}>{confirm ? '확인 취소' : '취소 후 다시 조회'}</button>
      <button type="button" className="primary" disabled={busy || !changed.length} onClick={() => void save()}
        title={changed.length ? undefined : '변경한 항목이 없습니다.'}>{confirm ? '변경 적용' : '저장'}</button>
    </div>}
  </>;
}

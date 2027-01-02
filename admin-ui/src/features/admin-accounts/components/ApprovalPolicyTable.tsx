import * as React from 'react';
import type {ApprovalRule, RoleGrantPort, RoleGrants} from '../../../shared/api/contracts/role-grants';
import {permActions, type PermissionMenu} from '../../../shared/auth/permission-actions';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

interface Props {
  port: RoleGrantPort;
  group: RoleGrants;
  menus: readonly PermissionMenu[];
  editable: boolean;
  onGuard: (dirty: boolean, busy: boolean) => void;
  onSaved: (group: RoleGrants) => void;
}

/** 저장 직전의 변경 요약에는 같은 정책 값이라도 기본값 복귀 여부를 구분한다. */
function summary(rule: ApprovalRule) {
  const value = !rule.required ? '생략' : rule.instant ? '필수(즉시 승인 허용)' : '필수(즉시 승인 숨김)';
  return rule.inherited ? value + ' · 기본값' : value;
}

/** 결재를 생략해도 행위 권한과 운영 적용 권한은 바뀌지 않는다. 한 번에 한 행만 수정한다. */
export function ApprovalPolicyTable({port, group, menus, editable, onGuard, onSaved}: Props) {
  const [rows, setRows] = React.useState<readonly ApprovalRule[]>();
  const [draft, setDraft] = React.useState<ApprovalRule>();
  const [reason, explain] = React.useState('');
  const [error, fail] = React.useState('');
  const [notice, notify] = React.useState('');
  const [busy, working] = React.useState(false);
  const [reload, refresh] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    let active = true;
    setRows(undefined);
    fail('');
    void port.policies(group.group).then(result => {
      if (active) setRows(result);
    }, () => {if (active) fail('결재 설정을 읽지 못했습니다. 권한과 연결 상태를 확인하세요.');});
    return () => { active = false; };
  }, [port, group.group, group.revision, reload]);
  const change = (next?: ApprovalRule) => {
    const current = rows?.find(row => row.action === next?.action);
    if (next && current && next.required === current.required && next.instant === current.instant
        && next.inherited === current.inherited) next = undefined;
    setDraft(next);
    if (!next) explain('');
    fail(''); notify('');
    onGuard(!!next, false);
  };
  const save = async () => {
    if (!draft?.editable || busy || !editable) return;
    if (reason.trim().length < 2) {fail('사유를 두 글자 이상 입력하세요.'); return;}
    working(true); onGuard(true, true);
    try {
      const updated = await port.savePolicy(group.group, draft, reason.trim(), group.revision);
      change(); onSaved(updated); refresh();
      notify('결재 설정을 저장했습니다. 이 그룹을 사용하는 계정은 다시 로그인하세요.');
    } catch (e) {
      fail(e instanceof Error ? e.message : '저장 결과를 확인할 수 없습니다. 최신 그룹을 조회하세요.');
      onGuard(true, false);
    } finally {working(false);}
  };
  const original = rows?.find(row => row.action === draft?.action);
  return <>
    {notice && <Feedback kind="success">{notice}</Feedback>}
    {error && <Feedback kind="error">{error}</Feedback>}
    {!rows && !error && <p role="status">결재 설정을 읽고 있습니다…</p>}
    {!rows && error && <button type="button" onClick={refresh}>다시 조회</button>}
    {rows?.length === 0 && <p>결재 설정 대상이 없습니다.</p>}
    {!!rows?.length && <div className="perm-scroll">
      <table className="perm-matrix" aria-label="기능별 결재 설정">
        <thead><tr><th className="perm-menu">메뉴</th><th>기능</th><th>결재</th><th>즉시 승인 버튼</th><th>설정 기준</th></tr></thead>
        <tbody>{rows.map(row => {
          const [menu, action] = row.action.split(':');
          const rule = draft?.action === row.action ? draft : row;
          const disabled = busy || (!!draft && draft.action !== row.action);
          const name = (menus.find(m => m.id === menu)?.title ?? menu) + ' ' + (permActions.find(a => a.id === action)?.label ?? action);
          return <tr key={row.action}>
            <th className="perm-menu">{menus.find(m => m.id === menu)?.title ?? menu}</th>
            <td>{permActions.find(a => a.id === action)?.label ?? action}</td>
            <td><label>{editable && row.editable && <input type="checkbox" aria-label={name + ' 결재 필수'} checked={rule.required}
              disabled={disabled} onChange={e => change({...rule, inherited:false, required:e.target.checked, instant:false})}/>} {rule.required ? '필수' : '생략'}</label></td>
            <td>{rule.required ? <label>{editable && row.editable && <input type="checkbox" aria-label={name + ' 즉시 승인 허용'}
              disabled={disabled} checked={rule.instant} onChange={e => change({...rule, inherited:false, instant:e.target.checked})}/>} {rule.instant ? '허용' : '숨김'}</label> : '해당 없음'}</td>
            <td>{rule.inherited ? '기본값' : editable && row.editable ? <button type="button" disabled={disabled}
              onClick={() => change({...row,inherited:true,required:row.defaultRequired,instant:row.defaultInstant})}>기본값 복귀</button> : '그룹 설정'}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    {draft?.editable && original && editable && <div className="perm-save">
      <p>{group.name} · {summary(original)} → {summary(draft)}{group.accounts > 0 && ` · ${group.accounts}명 재로그인 필요`}</p>
      <label>변경 사유<input required aria-required maxLength={500} disabled={busy} value={reason} onChange={e => explain(e.target.value)}/></label>
      <div className="action-buttons">
        <button type="button" disabled={busy} onClick={() => change()}>취소</button>
        <button type="button" className="primary" disabled={busy} onClick={() => void save()}>결재 설정 저장</button>
      </div>
    </div>}
  </>;
}

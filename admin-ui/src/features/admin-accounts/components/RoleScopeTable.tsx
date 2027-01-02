import * as React from 'react';
import type {RoleGrantPort, RoleGrants, RoleScope} from '../../../shared/api/contracts/role-grants';
import {permLabel, type PermissionMenu} from '../../../shared/auth/permission-actions';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {SearchConditions} from '../../../shared/ui/search/SearchConditions';
import type {SearchField, SearchSlot} from '../../../shared/ui/search/search-conditions';

const fields: readonly SearchField[] = [{key: 'code', label: '대상 ID', kind: 'text', primary: true, column: 1}];
const actions = ['view', 'edit', 'status'] as const;
interface Props {
  group: RoleGrants;
  port: RoleGrantPort;
  menus: readonly PermissionMenu[];
  editable: boolean;
  onGuard: (dirty: boolean, saving: boolean) => void;
  onSaved: (updated: RoleGrants) => void;
}

const stateOf = (scope: RoleScope, key: string) =>
  scope.denies.includes(key) ? 'deny' : scope.keys.includes(key) ? 'allow' : 'none';

/** 대상 하나의 예외만 편집한다. 전체 권한과 같은 칸 순환·사유·저장 방식을 사용한다. */
export function RoleScopeTable({group, port, menus, editable, onGuard, onSaved}: Props) {
  const [applied, setApplied] = React.useState<readonly SearchSlot[]>([]);
  const [rows, setRows] = React.useState<readonly RoleScope[]>([]);
  const [draft, setDraft] = React.useState<RoleScope>();
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const alive = React.useRef(false);
  React.useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  React.useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    setRows([]);
    void port.scopes(group.group, String(applied[0]?.value ?? '').trim()).then(result => {
      if (current) setRows(result);
    }).catch(e => {
      if (current) setError(e instanceof Error ? e.message : '대상 범위를 조회하지 못했습니다.');
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [applied, group.group, port]);

  /** 다른 행이나 검색 결과로 이동할 때 입력 중인 값을 덮어쓰지 않는다. */
  function change(original: RoleScope, key: string) {
    const row = draft ?? original;
    const state = stateOf(row, key);
    const keys = row.keys.filter(k => k !== key);
    const denies = row.denies.filter(k => k !== key);
    if (state === 'none') keys.push(key);
    if (state === 'allow') denies.push(key);
    const next = {...row, keys, denies};
    const dirty = actions.some(a => stateOf(next, row.menu + ':' + a) !== stateOf(original, row.menu + ':' + a));
    setDraft(dirty ? next : undefined);
    if (!dirty) setReason('');
    setNotice('');
    setError('');
    onGuard(dirty, false);
  }

  /** 저장에 성공한 경우에만 표시 버전과 편집 잠금을 갱신한다. */
  async function save() {
    if (!draft || busy) return;
    if (reason.trim().length < 2) return setError('변경 사유를 두 글자 이상 입력하세요.');
    setBusy(true);
    onGuard(true, true);
    try {
      const updated = await port.saveScope(group.group, draft, reason.trim(), group.revision);
      if (!alive.current) return;
      setRows(items => items.map(item => item.id === draft.id ? draft : item));
      setDraft(undefined);
      setReason('');
      setNotice('대상 범위를 저장했습니다.');
      setError('');
      onSaved(updated);
      onGuard(false, false);
    } catch (e) {
      if (!alive.current) return;
      setError(e instanceof Error ? e.message : '대상 범위를 저장하지 못했습니다.');
      onGuard(true, false);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <>
      <p className="section-note">전체 권한에 적용할 대상별 예외입니다. 거부가 허용보다 우선합니다. 공통 코드는 그룹 단위로 적용합니다.</p>
      {!draft && <SearchConditions fields={fields} applied={applied} rows={[]} valueAt={() => ''}
        onApply={slots => { setNotice(''); setApplied(slots); }} onReset={() => { setNotice(''); setApplied([]); }} />}
      {error && <Feedback kind="error">{error}</Feedback>}
      {notice && <Feedback kind="success">{notice}</Feedback>}
      {loading ? <p className="section-note">불러오는 중…</p> : !rows.length && !error
        ? <p className="section-note">조회할 수 있는 대상이 없습니다.</p> : (
        <div className="perm-scroll">
          <table className="perm-matrix" aria-label="대상별 권한">
            <thead><tr><th className="perm-menu">메뉴</th><th>대상 ID</th>
              {actions.map(a => <th key={a}>{permLabel(a)}</th>)}</tr></thead>
            <tbody>{rows.map(row => {
              const value = draft?.id === row.id ? draft : row;
              return <tr key={row.id}>
                <th className="perm-menu">{menus.find(m => m.id === row.menu)?.title ?? row.menu}</th>
                <td>{row.code}</td>
                {actions.map(a => {
                  const key = row.menu + ':' + a;
                  const state = stateOf(value, key);
                  const text = state === 'deny' ? '거부' : state === 'allow' ? '허용' : '미부여';
                  const other = !!draft && draft.id !== row.id;
                  return <td key={key} className={state !== stateOf(row, key) ? 'perm-changed' : ''}>
                    {editable ? <button type="button" className={'perm-cell ' + state} disabled={busy || other}
                      title={other ? '편집 중인 대상을 먼저 저장하거나 되돌리세요.' : '미부여 → 허용 → 거부'}
                      aria-label={row.code + ' ' + permLabel(a) + ' ' + text} onClick={() => change(row, key)}>{text}</button>
                      : <span className={'perm-cell ' + state}>{text}</span>}
                  </td>;
                })}
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
      {rows.length >= 100 && <p className="section-note">상위 100건을 표시합니다. 대상 ID로 검색 범위를 좁히세요.</p>}
      {draft && <div className="perm-save">
        <label>변경 사유<input aria-required="true" value={reason} maxLength={500} disabled={busy}
          onChange={e => setReason(e.target.value)} /></label>
        <div className="action-buttons">
          <button type="button" disabled={busy} onClick={() => {
            setDraft(undefined); setError(''); setReason(''); onGuard(false, false);
          }}>되돌리기</button>
          <button type="button" className="primary" disabled={busy} onClick={() => void save()}>저장</button>
        </div>
      </div>}
    </>
  );
}

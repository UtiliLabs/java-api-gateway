import {serverPageCap} from '../../../shared/ui/tables/table-preferences';
import {useEffect, useState} from 'react';
import type {ScopeReference, TradePort} from '../../../shared/api/contracts/trade-candidate';
import {Feedback} from '../../../shared/ui/feedback/Feedback';

interface Props {
  port: TradePort;
  selected?: ScopeReference | null;
  change: (scope: ScopeReference | null) => void;
}
const key = (ref: ScopeReference) => JSON.stringify([ref.serverId, ref.scope]);

/** 발급 서버와 Scope를 한 쌍으로 고른다. 검색 실패나 결과 변경으로 기존 인증 조건을 지우지 않는다. */
export function TradeScopePicker({port, selected, change}: Props) {
  const [term, search] = useState('');
  const [rows, update] = useState<ScopeReference[]>([]);
  const [error, fail] = useState(false);
  useEffect(() => {
    let current = true;
    update([]);
    fail(false);
    const timer = window.setTimeout(() => void port.scopes(term).then(
      result => { if (current) update(result); },
      () => { if (current) fail(true); }
    ), 250);
    return () => {current = false; window.clearTimeout(timer);};
  }, [port, term]);
  const choices = new Map(rows.slice(0, serverPageCap).map(ref => [key(ref), ref]));
  if (selected) choices.set(key(selected), selected);
  return <>
    <label>인증 서버 · Scope 검색
      <input type="search" maxLength={129} value={term} placeholder="인증 서버 ID 또는 Scope ID"
        onChange={e => search(e.target.value)}/>
      {rows.length > serverPageCap && <small>앞 {serverPageCap}건을 표시합니다. 검색어를 더 입력하세요.</small>}
    </label>
    <label>Scope
      <select value={selected ? key(selected) : ''} onChange={e => {
        const id = e.target.value;
        const ref = choices.get(id);
        if (!id) change(null);
        else if (ref) change(ref);
      }}>
        <option value="">미지정</option>
        {Array.from(choices, ([id, ref]) => <option key={id} value={id}>{ref.server} · {ref.scope}</option>)}
      </select>
      <small>{selected ? '거래 적용 후 Scope 관리에서 허용 거래를 연결하세요. Client 호출 권한은 별도로 필요합니다.'
        : '자체 OAuth 인가를 적용할 때 선택하세요. 검색되지 않으면 적용 상태와 조회 권한을 확인하세요.'}</small>
    </label>
    {error && <Feedback kind="error">Scope 조회에 실패했습니다. 기존 선택은 유지됩니다.</Feedback>}
  </>;
}

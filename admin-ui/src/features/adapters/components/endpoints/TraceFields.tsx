import * as React from 'react';
import {CodeOptions} from '../../../../shared/codes/CodeOptions';
import type {TraceBinding, TraceOption} from '../../../../shared/api/contracts/adapter-management';
import {transactionInfoColumns} from '../../../history-query/model/transaction-display';

interface Props {
  options: readonly TraceOption[];
  value: readonly TraceBinding[];
  onChange: (next: TraceBinding[]) => void;
}

/** SRC별 GID 후보는 위에서부터 판정하고 INFO는 열마다 하나의 저장 정책만 허용한다. */
export function TraceFields({options, value, onChange}: Props) {
  const automatic = value.some(row => row.field === 'GID' && row.storage === 'OFF');
  const candidates = value.filter(row => row.field === 'GID' && row.storage !== 'OFF');
  const fields = value.filter(row => row.field !== 'GID');
  const eid=fields.find(row=>row.field==='EID')?.item ?? '';
  function setGid(index: number, item: string) {
    const next = candidates.slice();
    if (!item) next.splice(index, 1);
    else next[index] = {field: 'GID', item, storage: 'PLAIN'};
    onChange([...next, ...fields]);
  }
  function setInfo(field: string, item: string, storage: string) {
    const next = value.filter(row => row.field !== field);
    if (item) next.push({field, item, storage});
    onChange(next);
  }
  function items(selected: string, gid: boolean, unique = gid) {
    const available = options.filter(o => gid ? o.gid : o.info);
    return <>
      {selected && !available.some(o => o.code === selected) && <option value={selected} disabled>기존 값 유지</option>}
      {available.map(o => <option key={o.code} value={o.code}
        disabled={unique && o.code !== selected && candidates.some(row => row.item === o.code)}>
        {o.code === o.name ? o.code : o.code + ' · ' + o.name}
      </option>)}
    </>;
  }
  return <details className="wide">
    <summary>거래 로그 · GID 및 추가 정보</summary>
    <div className="form-grid">
      {!candidates.length && <label className="check-field wide">
        JAG 자동 발급
        <input type="checkbox" checked={automatic} onChange={e => onChange(e.target.checked
          ? [{field:'GID', item:'', storage:'OFF'}, ...fields] : fields)} />
      </label>}
      {!automatic && [...candidates, undefined].map((row, i) => <label key={i} className="wide">
        {i === 0 ? 'GID' : 'GID 후보 ' + (i + 1)}
        <select value={row?.item ?? ''} onChange={e => setGid(i, e.target.value)}>
          <option value="">{row ? '선택 해제' : i ? '후보 추가' : '환경 공통 순서 상속'}</option>
          {items(row?.item ?? '', true)}
        </select>
      </label>)}
      <label className="wide">외부 거래 ID(EID)
        <select value={eid} onChange={e=>setInfo('EID',e.target.value,'PLAIN')}>
          <option value="">선택 안 함</option>
          {items(eid,true,false)}
        </select>
      </label>
      {transactionInfoColumns.map(field => {
        const row = fields.find(entry => entry.field === field);
        return <React.Fragment key={field}>
          <label>{field}
            <select value={row?.item ?? ''} onChange={e => setInfo(field, e.target.value, 'OFF')}>
              <option value="">선택 안 함</option>
              {items(row?.item ?? '', false)}
            </select>
          </label>
          <label>저장 방식
            <select aria-label={field + ' 저장 방식'} disabled={!row} value={row?.storage ?? 'OFF'}
              onChange={e => setInfo(field, row?.item ?? '', e.target.value)}>
              <CodeOptions group="TRACE_STORAGE"/>
            </select>
          </label>
        </React.Fragment>;
      })}
    </div>
  </details>;
}

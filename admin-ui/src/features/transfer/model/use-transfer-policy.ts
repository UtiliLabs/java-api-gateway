import {useContext} from 'react';
import {CodeBookContext} from '../../../shared/codes/code-book';

/** 적용된 제한을 찾지 못하면 임의 상한으로 이관을 시도하지 않는다. */
export function useTransferPolicy() {
  const codes = useContext(CodeBookContext).TRANSFER_POLICY;
  const read = (id:string) => Number(codes?.find(c=>c.code===id)?.name);
  const items = read('MAX_ITEMS'), mib = read('MAX_MIB'), hours = read('RETENTION_HOURS');
  return {items,mib,hours,valid:[items,mib,hours].every(v=>Number.isSafeInteger(v) && v>0)};
}

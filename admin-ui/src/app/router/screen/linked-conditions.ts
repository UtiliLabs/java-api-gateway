import {historyExtraFields} from '../../../features/history-query/model/history-search-fields';
import {fieldKey, type SearchSlot} from '../../../shared/ui/search/search-conditions';
import {defaultHistory, isHistory, parseKst, HistoryContext, HistoryQuery} from '../../../features/history-query/model/history-query';
import {transactionColumns} from '../../../features/history-query/model/transaction-display';
import {deploymentSearchFields} from '../../../features/deployment-history/model/deployment-search';
import type {ScreenProps as Props} from './screen-state';

/**
 * 다른 화면에서 넘어온 조회 조건(표시 이름 → 이 화면 검색 칸 키). 검색 항목 이름은 목록 열 이름과 같으므로(04 U61)
 * 다른 화면이 열 이름으로 조건을 넘기면 그대로 채워 조회한다. 이 화면에 없는 조건은 버린다.
 */
export function listConditions(props: Props): SearchSlot[] {
  const asks = props.initialConditions || [];
  if (!asks.length || isHistory(props.screen.id)) return [];
  const fields = listFields(props);
  return asks.flatMap(a => {
    const f = fields.find(x => x.label === a.label);
    return f && a.value ? [{field: fieldKey(f), value: a.value}] : [];
  });
}
/** 이 화면 목록의 검색 항목(설정 적용 이력은 표시 스키마 전용 항목). */
function listFields(props: Props) {
  return props.screen.id === 'deployment-history' ? deploymentSearchFields : props.screen.filters || [];
}
/**
 * 넘겨받은 조건 중 이 화면이 검색할 수 없는 것. 자동으로 전체 검색으로 바꾸지 않고 빠진 사실을 목록 위에 알린다.
 */
export function droppedConditions(props: Props): string[] {
  const asks = (props.initialConditions || []).filter(a => a.value && a.label !== '기간');
  if (!asks.length) return [];
  const id = props.screen.id;
  const labels = isHistory(id)
    ? historyExtraFields(id, [...(id === 'transaction-logs' ? transactionColumns : props.screen.columns), '등록일시']).map(f => f.label)
    : listFields(props).map(f => f.label);
  return asks.filter(a => !labels.includes(a.label)).map(a => `${a.label}=${a.value}`);
}
/**
 * 다른 화면이 넘긴 기간('기간' = 'yyyy-MM-ddTHH:mm:ss~yyyy-MM-ddTHH:mm:ss'). 조회 상한(24시간, 04 U56)을 넘으면
 * 원래 기간을 range로 함께 돌려주고 마지막 24시간을 기본 제안 구간으로 연다. 화면은 구간 선택(LinkedRangePicker)으로
 * 원래 기간과 지금 구간을 보이고 사용자가 다른 24시간을 고른다(04 U83: 자동 축소 금지).
 */
export function linkedPeriod(props: Props, c: HistoryContext): {query: HistoryQuery; range: {from: string; to: string} | null} | null {
  const p = (props.initialConditions || []).find(a => a.label === '기간')?.value;
  if (!p) return null;
  const [from, to] = p.split('~').map(x => x.trim());
  const a = parseKst(from), b = parseKst(to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) return null;
  const day = 24 * 3600000;
  const kst = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 19);
  if (b - a <= day) return {query: {...defaultHistory(c), from, to}, range: null};
  return {query: {...defaultHistory(c), from: kst(b - day), to}, range: {from, to}};
}
/** 넘겨받은 조건(표시 이름)을 추가 조건 칸의 키로 바꾼다. 이 화면에 없는 조건은 droppedConditions가 알린다. */
export function linkedConditions(props: Props, id: string): SearchSlot[] {
  const asks = props.initialConditions || [];
  if (!asks.length || !isHistory(id)) return [];
  const columns = id === 'transaction-logs' ? transactionColumns : props.screen.columns;
  const fields = historyExtraFields(id, [...columns, '등록일시']);
  return asks.flatMap(a => {
    const f = fields.find(x => x.label === a.label);
    return f && a.value ? [{field: fieldKey(f), value: a.value}] : [];
  });
}

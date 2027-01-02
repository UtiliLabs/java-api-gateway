import {defaultHistory, historyRows, isHistory, type HistoryContext, type HistoryQuery} from '../../../features/history-query/model/history-query';
import type {RemoteList} from '../../../shared/api/remote-list';
import type {ListCondition, ListItem} from '../../../shared/api/list-query';
import {managedAuditScreens, logRegistrationScreens} from '../../../shared/ui/tables/audit-columns';
import {linkedPeriod} from './linked-conditions';
import type {ScreenProps, ScreenState} from './screen-state';

/** 이력 화면의 기간. 목록 조회가 실패해도 남아 있어야 사용자가 기간을 바꿔 다시 조회할 수 있다. */
export type HistoryPeriod = Pick<ScreenState, 'history' | 'historyQuery' | 'linkedRange'>;
/** 한 번의 조회로 바뀌는 화면 자료. */
export type ScreenData = Pick<ScreenState, 'rows' | 'audit' | 'total' | 'references' | 'deployment' | 'fileRetention' | 'exceptionCanCreate'>;

/**
 * 이력 화면의 기준 시각과 지금 조회할 기간을 정한다. 사용자가 정한 기간이 있으면 그것을, 다른 화면이 기간을 넘겼으면
 * 그 기간을, 없으면 최근 1시간을 쓴다.
 * @returns 이력 화면이 아니면 null
 */
export async function readPeriod({port, screen, ...props}: ScreenProps, state: Readonly<ScreenState>): Promise<HistoryPeriod | null> {
  if (!isHistory(screen.id)) return null;
  const history = await port.historyContext(screen.id);
  if (!history) throw Error('기간 조회 기준을 확인하지 못했습니다.');
  const linked = state.historyQuery ? null : linkedPeriod({port, screen, ...props}, history);
  return {
    history,
    historyQuery: state.historyQuery || linked?.query || defaultHistory(history),
    linkedRange: linked ? linked.range : state.linkedRange
  };
}

/** 이력의 필수 기간 조건. 종료 시각은 포함하지 않는다. */
const periodCondition = (q: HistoryQuery): ListCondition => ({label: '발생일시', kind: 'period', value: {from: q.from, to: q.to}});

/** 목록과 그 화면이 함께 보이는 자료를 읽는다. 부가 자료의 실패는 목록을 막지 않는다. */
export async function readScreen(
  {port, screen: {id}}: ScreenProps,
  period: HistoryPeriod | null,
  remote: RemoteList | null
): Promise<ScreenData | null> {
  const [list, references, exception, deployment, fileCommon] = await Promise.all([
    remote ? remote.read(period ? [periodCondition(period.historyQuery!)] : []) : readAll(port, id),
    id === 'apis' && !port.trades ? port.listApiReferences() : Promise.resolve([]),
    id === 'log-settings' ? port.dbException.read().catch(() => null) : Promise.resolve(null),
    id === 'deployment-history' && port.readDeploymentEvidence ? port.readDeploymentEvidence().catch(() => null) : Promise.resolve(null),
    // 파일 로그 보존·정리는 환경 공통 한 곳에서 정한다: 목록 위에 요약해 어디서 바꾸는지 보인다(FL04).
    id === 'log-settings-file' && port.fileLog
      ? port.fileLog.read('FLOG-DEFAULT').then(row=>{
          const file=row.document.file;
          return file ? {retentionDays:String(file.retentionDays),totalGb:String(file.maxTotalBytes/1e9),
            compress:file.compressed?'사용':'미사용',cleanupTime:file.cleanupTime} : null;
        }).catch(()=>null)
      : id === 'log-settings-file' && port.records
      ? port.records.read('log-settings-file', 'JAG-GATEWAY').then(r => r.values).catch(() => null)
      : Promise.resolve(null),
  ]);
  if (!list) return null;
  const rows = list.items.map(r => r.row);
  // 브라우저에서 기간을 거르는 이력은 기록 시각이 빠진 행이 있으면 오류로 알린다.
  if (period && !remote) historyRows(rows, period.history as HistoryContext, period.historyQuery!);
  return {
    rows,
    audit: new Map(list.items.map(r => [r.row, r.audit])),
    total: list.total,
    references,
    deployment,
    fileRetention: fileCommon
      ? `파일 보존 ${fileCommon.retentionDays || '—'}일 · 인스턴스별 총 ${fileCommon.totalGb || '—'} GB 상한 · 지난 파일 압축 ${fileCommon.compress || '—'} · 매일 ${fileCommon.cleanupTime || '—'} 정리`
      : undefined,
    exceptionCanCreate: !!exception?.permissions.includes('proc.create')
  };
}
async function readAll(port: ScreenProps['port'], id: string): Promise<{items: readonly ListItem[]; total: number}> {
  const items: readonly ListItem[] =
    (managedAuditScreens.has(id) || logRegistrationScreens.has(id)) && port.listWithAudit
      ? await port.listWithAudit(id)
      : (await port.list(id)).map(row => ({row}));
  return {items, total: items.length};
}

import {mainList} from '../list-layout';
import {usePendingDeployment} from '../../../features/deployment-history/components/usePendingDeployment';
import {codeName} from '../../../shared/codes/built-in-codes';
import type {ListQuery} from '../../../shared/api/list-query';
import {useApprovalBatch} from '../../../features/api-approval/components/useApprovalBatch';
import {searchDefaults} from '../../../shared/ui/tables/table-preferences';
import {ExcelToolbar} from '../../../shared/ui/ExcelToolbar';
import type {PermAction} from '../permissions';
import {managedAuditScreens, logRegistrationScreens} from '../../../shared/ui/tables/audit-columns';
import {screens, screenTabs} from '../catalog';
import {ScreenTabs} from '../../../shared/ui/pages/ScreenTabs';
import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {Row} from '../../../shared/api/ui-port';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import type {RecordsTableProps} from '../../../shared/ui/tables/records-table-contract';
import {HistorySearch} from '../../../features/history-query/components/HistorySearch';
import {LinkedRangePicker} from '../../../features/history-query/components/LinkedRangePicker';
import {historyExtraFields} from '../../../features/history-query/model/history-search-fields';
import {type SearchSlot} from '../../../shared/ui/search/search-conditions';
import {eventDisplay, historyRows, isHistory, HistoryQuery} from '../../../features/history-query/model/history-query';
import {transactionInfoColumns, transactionDisplay, transactionCellClass, transactionIdentity} from '../../../features/history-query/model/transaction-display';
import {DeploymentEvidence, deploymentDisplay} from '../../../features/deployment-history/model/deployment-display';
import {deploymentSearchFields} from '../../../features/deployment-history/model/deployment-search';
import {excelDownloadHelp, excelMode} from '../../../shared/config/excel-policy';
import {excelUnavailableReason} from '../../../shared/api/excel-port';
import type {ScreenProps as Props, ScreenState as State} from './screen-state';
import {listConditions} from './linked-conditions';

interface ListProps {
  props: Props;
  state: Readonly<State>;
  update: React.Component<Props, State>['setState'];
  can: (action: PermAction) => boolean;
  open: (dialog: State['dialog']) => void;
  load: () => Promise<void>;
  applyHistory: (query: HistoryQuery, extra: SearchSlot[], redraw?: boolean) => void;
  /** 서버가 페이지 단위로 주는 목록이면 그 연결. 행은 이미 표시할 값이라 다시 거르거나 바꾸지 않는다. */
  appliedQuery?:ListQuery;
  remote: RecordsTableProps['remote'] | null;
  openWorkbook: (patch: Pick<State, 'excelFile' | 'workbookKind' | 'workbookIds'>) => void;
  startException: (copy?: boolean) => void;
  deploymentFor: (row: Row) => DeploymentEvidence | undefined;
  exportIds: (ids: readonly string[], table?: {columns: readonly string[]; values: readonly Row[]}) => void;
}

/** 목록 화면의 표시 행과 검색·이력·엑셀 조작을 연결한다. 숨겨진 목록은 상세 복귀 시에도 유지한다. */
export function ScreenList({props, state, update, open, can, load, applyHistory, remote, appliedQuery, openWorkbook,
  startException, deploymentFor, exportIds}: ListProps) {
  const referenceFor = (row: Row) => state.references.find(r => r.apiId === row[0]);
  const searchExtra = (row: Row) => {
    const ref = referenceFor(row);
    return ref ? [ref.client, ref.scope, ref.extraction, ref.format, ref.policies] : [];
  };
  const {screen, port} = props;
  const batch = useApprovalBatch(screen.id === 'approvals' ? port.approvals?.batch : undefined, state.rows, load);
  const applying=screen.id==='sync-management' && !!port.pendingDeployment;
  const pending=usePendingDeployment({port:applying?port.pendingDeployment:undefined,rows:state.rows,loading:state.busy,
    query:appliedQuery,reload:load,title:id=>screens.find(s=>s.id===id)?.title ?? id,
    result:props.tabAvailable?.('deployment-history') ? id=>props.route('deployment-history',undefined,id) : undefined});
  const workbook = port.workbook?.supports(screen.id) ? port.workbook : undefined;
  const d = state.dialog;
  const history = state.history,
    query = state.historyQuery;
  const shown = history && query && !remote ? historyRows(state.rows, history, query) : state.rows;
  const trade = screen.id === 'transaction-logs',
    deployment = screen.id === 'deployment-history';
  const displayRows = remote
    ? shown
    : trade
    ? shown.map(r => transactionDisplay(r, history))
    : deployment
      ? shown.map(r => deploymentDisplay(r, deploymentFor(r), props.environment))
      : history
        ? shown.map(r => eventDisplay(r, history))
        : shown;
  const candidates = screen.id === 'apis' && port.trades;
  const instances=screen.id==='instances' && !!port.instanceSettings;
  const layout=mainList(screen,port);
  const displayColumns=layout.columns;
  // 이력 화면의 추가 조건은 표시 열 + DB 저장 등록일시 열(마지막)에 결박한다.
  const historyFields = isHistory(screen.id) ? historyExtraFields(screen.id, [...displayColumns, '등록일시']) : undefined;
  const metadataFor = (row: Row) =>
    state.audit.get(
      trade || deployment || history ? shown.find(r => r[0] === row[trade ? transactionIdentity : 0]) || row : row
    );
  const settingsForm = (screen.id==='log-settings-file' && port.fileLog) || (screen.id==='communication-policies' && port.processing) ||
    (screen.id==='notification-recipients' && port.alertGroups) ||
    (screen.id==='notifications' && port.alertRules) ||
    (screen.id==='traffic-control' && port.traffic) ||
    (screen.id==='response-mapping' && port.responses && props.permissions?.can(screen.id,'request')) || (screen.id==='value-assignment' && port.assignments && props.permissions?.can(screen.id,'request')) || (screen.id==='value-validation' && port.validations && props.permissions?.can(screen.id,'request')) || (screen.id==='value-extraction' && port.valueItems && props.permissions?.can(screen.id,'request')) || (screen.id==='clients' && port.clients) || (screen.id==='auth-policies' && port.policies) || (screen.id==='scopes' && port.scopes);
  const edit = screen.editable || (!!settingsForm && !!props.permissions?.can(screen.id,'edit'));
  const isDb = screen.id === 'log-settings';
  return (
      <div hidden={!!d || state.exceptionCreate || state.excelOpen} className="list-region">
        {props.children?.(state.rows)}
        <ScreenTabs current={screen.id} tabs={screenTabs[screen.id]} route={id => props.route(id)} available={props.tabAvailable} />
        {/* 로그 정책 상속·권한 설정 순서 같은 설명은 화면 도움말이 안내한다(화면은 항목만, 04 U95). */}
        {state.message && <Feedback kind="success">{state.message}</Feedback>}
        {history && query && state.linkedRange && (
          <LinkedRangePicker
            range={state.linkedRange}
            current={query}
            // 구간을 바꾸면 검색 패널을 새 기간으로 다시 그리고(추가 조건 유지) 그 구간으로 조회한다.
            onPick={w => applyHistory({...query, from: w.from, to: w.to}, state.historyExtra, true)}
            onClose={() => update({linkedRange: null})}
          />
        )}
        {batch.feedback}{pending.feedback}
        <RecordsTable selection={pending.selection??batch.selection}
          // 기간 필수 이력 화면(거래 로그·인증 이력·작업 이력)도 다른 목록과 같은 자리(목록 패널 맨 위 검색 줄)에
          // 검색 조건을 둔다. 따로 떨어진 '검색 조건' 패널을 만들지 않는다(04 U90).
          searchControls={
            history && query ? (
              <HistorySearch
                key={state.historyReset}
                context={history}
                rows={state.rows}
                query={query}
                extraFields={historyFields}
                extraApplied={state.historyExtra}
                displayRows={displayRows}
                valueAt={(r, c) => r[c] || ''}
                onApply={applyHistory}
                defaults={searchDefaults(props.preferences)}
              />
            ) : undefined
          }
          leadAction={props.listAction}
          actions={
            <span className="toolbar-action-group">
              {batch.actions}{pending.actions}
              {screen.id==='value-extraction' && port.gidOrder && can('view') &&
                <button type="button" onClick={()=>open({mode:'detail',row:null,gidOrder:true})}>GID 설정</button>}
              {screen.id === 'log-settings-file' && state.fileRetention && (port.fileLog || state.rows.some(r => r[0] === 'JAG-GATEWAY')) && (
                <button type="button" title={state.fileRetention} onClick={() => {
                  const row = port.fileLog ? Object.assign(['환경 공통'],{logCode:'FLOG-DEFAULT'})
                    : state.rows.find(r => r[0] === 'JAG-GATEWAY');
                  if (row) open({mode: 'detail', row});
                }}>보존 설정 보기</button>
              )}
              {screen.id === 'instances' && props.tabAvailable?.('sync-management') &&
                <button type="button" onClick={() => props.route('sync-management')}>설정 적용 관리</button>}
              {screen.id === 'config-transfer' && port.transfer && can('edit') &&
                <>
                  <button onClick={() => open({mode: 'create',row: null})}>패키지 내보내기</button>
                  <button className="primary" onClick={() => open({mode: 'copy',row: null})}>가져오기</button>
                </>}
              {excelMode(screen.id) === 'both' && can('edit') && can('import') && (
                <ExcelToolbar
                  disabledReason={workbook?.available ? undefined : excelUnavailableReason}
                  onFile={file => openWorkbook({excelFile: file, workbookKind: null, workbookIds: state.rows.map(r => r[0])})}
                />
              )}
              {isDb && state.exceptionCanCreate && can('edit') && (
                <button className="primary" onClick={() => startException()}>
                  ＋ 예외 등록
                </button>
              )}
              {edit && can('edit') && (
                <button className="primary" onClick={() => open({mode: 'create', row: null})}>
                  ＋ 신규 등록
                </button>
              )}
              {!edit && props.createActions?.map(a => (
                <button
                  key={a.label}
                  className={a.danger ? 'danger' : 'primary'}
                  disabled={!!a.disabledReason}
                  title={a.disabledReason || undefined}
                  onClick={a.maintenance && port.maintenance ? ()=>open({mode:'create',row:null}) : a.run}
                >
                  ＋ {a.label}
                </button>
              ))}
              {!edit && !props.createActions && props.onCreate && (
                <button className="primary" onClick={props.onCreate}>
                  ＋ 신규 등록
                </button>
              )}
            </span>
          }
          onExport={excelMode(screen.id) !== 'none' && can('export') ? (rows, table) => exportIds(rows.map(r => r[trade ? transactionIdentity : 0]), table) : undefined}
          exportHelp={excelDownloadHelp(screen.id)}
          exportOptions={
            workbook && can('edit')
              ? [
                  ...(can('export') ? [{
                    label: screen.id==='service-controls' ? '편집 저장 자료' : '설정 전체',
                    help: screen.id==='service-controls' ? '점검 편집용 · 예약 및 긴급 차단 제외' : '상세 설정·하위 설정(1:N) 전체 · 고쳐서 [엑셀 업로드]',
                    disabledReason: workbook.available ? workbook.editUnavailable(screen.id) || undefined : excelUnavailableReason,
                    onSelect: (rows: readonly Row[]) => openWorkbook({workbookKind: 'EDIT', excelFile: null, workbookIds: rows.map(r => r[0])})
                  }] : []),
                  ...((props.permissions?.can(screen.id,'edit') ?? can('edit'))
                    ? [
                        {
                          label: '신규 등록 양식',
                          help: '빈 양식 · 여러 건을 한 번에 등록',
                          disabledReason: workbook.available ? undefined : excelUnavailableReason,
                          onSelect: (rows: readonly Row[]) => openWorkbook({workbookKind: 'NEW', excelFile: null, workbookIds: rows.map(r => r[0])})
                        }
                      ]
                    : [])
                ]
              : undefined
          }
          exportDisabled={state.exportBusy ? '파일을 생성하고 있습니다.'
            : props.port.excel?.available && props.port.excel.supports?.(screen.id) !== false ? undefined : excelUnavailableReason}
          preferences={props.preferences}
          preferenceScreen={screen.id}
          className={trade ? 'transaction-table' : ''}
          cellClass={trade ? transactionCellClass : undefined}
          storedFor={logRegistrationScreens.has(screen.id) ? metadataFor : undefined}
          auditFor={managedAuditScreens.has(screen.id) ? row => state.audit.get(row) : undefined}
          messages={props.messages}
          initialView={props.initialView}
          onViewChange={props.onViewChange}
          searchRevision={state.historyRevision}
          remote={remote ?? undefined}
          searchExtra={screen.id === 'apis' ? searchExtra : undefined}
          identityColumn={trade ? transactionIdentity : 0}
          hideSearch={!!historyFields}
          externalConditions={historyFields ? state.historyExtra : undefined}
          initialConditions={historyFields ? undefined : instances && !remote && !props.initialConditions?.length
            ? [{field:'11:관리 대상',value:codeName('USE_YN','Y')}] : listConditions(props)}
          filters={instances ? [...(screen.filters??[]),{column:10,label:'상태 보고일시',kind:'datetimeRange'},{column:11,label:'관리 대상',kind:'select',codeGroup:'USE_YN',primary:true}] : applying ? [{column:6,label:'승인일시',kind:'datetimeRange'}] : screen.id === 'adapters' && port.adapters ? screen.filters?.map(f => f.column === 3 ? {...f,codeGroup: 'CHANNEL_STATE' as const} : f) : candidates ? [...(screen.filters ?? []),
            {column: 6, label: '응답 제한 시간', kind: 'numberRange'},
            {column: 7, label: '사용 상태', kind: 'select', codeGroup: 'USE_STATE'},
            {column: 8, label: '진행 단계', kind: 'select', codeGroup: 'CANDIDATE_STAGE'}]
            : historyFields || (deployment ? deploymentSearchFields : screen.filters)}
          addedHidden={trade ? {'외부 거래 ID(EID)':4,GID:4,...Object.fromEntries(transactionInfoColumns.map(c=>[c,3]))} : undefined}
          defaultHidden={layout.hidden}
          unsortableColumns={screen.id === 'admin-accounts' ? ['직원명'] : undefined}
          columns={displayColumns}
          rows={displayRows}
          busy={state.busy}
          error={state.error}
          onSearch={() => void load()}
          onOpen={row => {
            if (applying) {pending.open?.(row);return;}
            const source =
              trade || deployment || history ? shown.find(r => r[0] === row[trade ? transactionIdentity : 0]) : row;
            if (source) open({mode: 'detail', row: source});
          }}
        />
      </div>
  );
}

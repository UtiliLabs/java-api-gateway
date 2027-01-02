import {managedAuditScreens, logRegistrationScreens, auditColumns, auditValues, storedValue} from '../../../shared/ui/tables/audit-columns';
import {FileLogPage} from '../../../features/log-settings/components/FileLogPage';
import {DbLogException} from '../../../features/log-settings/components/DbLogException';
import {DbLogPolicy} from '../../../features/log-settings/components/DbLogPolicy';
import * as React from 'react';
import {Row} from '../../../shared/api/ui-port';
import {eventDisplay} from '../../../features/history-query/model/history-query';
import {transactionColumns, transactionDisplay} from '../../../features/history-query/model/transaction-display';
import {DeploymentEvidence} from '../../../features/deployment-history/model/deployment-display';
import {GidOrderPage} from '../../../features/configuration-management/components/GidOrderPage';
import {ValidationPage} from '../../../features/configuration-management/components/validation/ValidationPage';
import {ProcessingPage} from '../../../features/configuration-management/components/communication/ProcessingPage';
import {AlertGroupPage} from '../../../features/notifications/components/AlertGroupPage';
import {AlertRulePage} from '../../../features/notifications/components/AlertRulePage';
import {TrafficPage} from '../../../features/traffic-control/components/traffic/TrafficPage';
import {ResponsePage} from '../../../features/configuration-management/components/response/ResponsePage';
import {AssignmentPage} from '../../../features/configuration-management/components/assignment/AssignmentPage';
import {ValueItemPage} from '../../../features/configuration-management/components/ValueItemPage';
import {OAuthPolicyPage,ScopePage,ClientPage} from '../../../features/configuration-management';
import {codeOf} from '../../../shared/codes/built-in-codes';
import {MaintenanceForm} from '../../../features/traffic-control/components/MaintenanceForm';
import {MaintenancePage} from '../../../features/traffic-control/components/MaintenancePage';
import {InstanceSettingsPage} from '../../../features/deployment-history/components/InstanceSettingsPage';
import {DeploymentHistoryPage} from '../../../features/deployment-history/components/DeploymentHistoryPage';
import {DeploymentDetail} from '../../../features/deployment-history/components/DeploymentDetail';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailSections} from '../../../shared/ui/pages/DetailSections';
import {Section} from '../../../shared/ui/pages/Section';
import {TransferPage, TransferImportPage} from '../../../features/transfer';
import {ItemSync} from '../../../features/deployment-history/components/ItemSync';
import {screens} from '../catalog';
import {AdapterPage} from '../../../features/adapters';
import {TradeCandidatePage} from '../../../features/api-approval/components/TradeCandidatePage';
import {ApprovalRequestDetail} from '../../../features/api-approval/components/ApprovalRequestDetail';
import {RecordPage} from '../../../shared/ui/pages/RecordPage';
import type {ScreenProps as Props, ScreenState as State} from './screen-state';

interface DetailProps {
  props: Props;
  state: Readonly<State>;
  update: React.Component<Props, State>['setState'];
  load: () => Promise<void>;
  loadDetail: (id: string) => void;
  detailKey: (row: Row) => string;
  close: () => void;
  closeException: () => void;
  exceptionSaved: () => void;
  startException: (copy?: boolean) => void;
  save: (values: Row) => Promise<void>;
  deploymentFor: (row: Row) => DeploymentEvidence | undefined;
}

/** 공통 상세·등록과 로그 예외·승인·설정 이력의 전용 상세를 선택한다. */
export function ScreenDetail({props, state, update, load, loadDetail, detailKey, close, closeException,
  exceptionSaved, startException, save, deploymentFor}: DetailProps) {
  /** 상세 아래 '등록 및 수정 정보'(기록 메뉴는 '기록 저장 정보'). 감사 값을 주는 메뉴만 둔다. */
  const metadataOf = (row: Row) => {
    const id = props.screen.id;
    if (!managedAuditScreens.has(id) && !logRegistrationScreens.has(id)) return undefined;
    const log = logRegistrationScreens.has(id);
    return (
      <Section title={log ? '기록 저장 정보' : '등록 및 수정 정보'}>
        <DetailFields
          fields={
            log
              ? [['등록일시', storedValue(state.audit.get(row))]]
              : auditColumns.map((c, i) => [c, auditValues(state.audit.get(row))[i]] as const)
          }
        />
      </Section>
    );
  };
  const referenceFor = (row: Row) => state.references.find(r => r.apiId === row[0]);
  /** 기존 등록 관계는 상세 조회에만 사용한다. 등록/복사 후보의 저장 입력으로 재사용하지 않는다. */
  const renderReferences = (row: Row) => {
    const r = referenceFor(row);
    return (
      r && (
        <Section title="참조 설정">
          <DetailFields
            fields={[
              ['Client / 시스템·채널', r.client],
              ['Scope', r.scope],
              ['값 추출 항목', r.extraction],
              ['요청 / 응답', r.format],
              ['참조 정책', r.policies]
            ]}
          />
        </Section>
      )
    );
  };
  const {screen, port} = props;
  const syncItem=port.pendingDeployment && props.tabAvailable?.('sync-management')
    ? (kind:string,code:string,revision:number)=><ItemSync kind={kind} key={JSON.stringify([screen.id,kind,code,revision])} port={port.pendingDeployment!}
        menu={screen.id==='log-settings-file'?'log-settings':screen.id==='notification-recipients'?'notifications':screen.id} code={code} revision={revision} title={key=>screens.find(s=>s.id===key)?.title ?? key}
        result={props.tabAvailable?.('deployment-history') ? id=>props.route('deployment-history',undefined,id) : undefined}/>
    : undefined;
  const d = state.dialog;
  const history = state.history;
  const trade = screen.id === 'transaction-logs',
    deployment = screen.id === 'deployment-history';
  const edit = screen.editable && !!props.permissions?.can(screen.id, 'edit');
  const isDb = screen.id === 'log-settings';
  const exceptionDetail = isDb && d?.row && d.row[0] !== 'LOG-DEFAULT';
  // 환경 공통 정책(LOG-DEFAULT)은 저장 방식·보존·적재 설정을 가진 전용 상세·수정 화면이다.
  const defaultPolicy = isDb && d?.mode === 'detail' && d.row?.[0] === 'LOG-DEFAULT';
  if (d && screen.id==='log-settings-file' && port.fileLog) {
    if (d.row && !d.row.logCode) return <p role="alert">파일 로그 정책을 목록에서 다시 선택하세요.</p>;
    return <FileLogPage key={d.row?.logCode??'create'} id={d.row?.logCode} port={port.fileLog}
      syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d?.gidOrder && screen.id==='value-extraction' && port.gidOrder) {
    return <GidOrderPage port={port.gidOrder} syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='communication-policies' && port.processing) {
    if (d.row && !d.row.processingKind) return <p role="alert">정책 유형을 확인할 수 없습니다. 목록에서 다시 선택하세요.</p>;
    return <ProcessingPage key={d.row?.objectId??'create'} id={d.row?.[0]} type={d.row?.processingKind} port={port.processing}
      syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='notification-recipients' && port.alertGroups) {
    return <AlertGroupPage key={d.row?.objectId??'create'} id={d.row?.[0]} port={port.alertGroups} accounts={!!props.permissions?.can('admin-accounts','view')}
      syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='notifications' && port.alertRules) {
    return <AlertRulePage key={d.row?.objectId??'create'} id={d.row?.[0]} port={port.alertRules}
      operate={!!props.permissions?.can(screen.id,'operate')} syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='traffic-control' && port.traffic) {
    if (d.row && !d.row.trafficKind) return <p role="alert">정책 유형을 확인할 수 없습니다. 목록에서 다시 선택하세요.</p>;
    return <TrafficPage key={d.row?.objectId??'create'} id={d.row?.[0]} type={d.row?.trafficKind} port={port.traffic}
      syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='response-mapping' && port.responses) {
    if (d.row && !d.row.responseKind) return <p role="alert">정책 유형을 확인할 수 없습니다. 목록에서 다시 선택하세요.</p>;
    return <ResponsePage key={d.row?.objectId??'create'} id={d.row?.[0]} type={d.row?.responseKind} port={port.responses}
      syncItem={syncItem} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='value-assignment' && port.assignments) {
    return <AssignmentPage key={d.row?.[0]??'create'} id={d.row?.[0]} port={port.assignments} syncItem={syncItem}
      guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='value-validation' && port.validations) {
    return <ValidationPage key={d.row?.[0]??'create'} id={d.row?.[0]} port={port.validations} syncItem={syncItem}
      guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='value-extraction' && port.valueItems) {
    return <ValueItemPage key={d.row?.[0]??'create'} id={d.row?.[0]} port={port.valueItems} syncItem={syncItem}
      guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='clients' && port.clients) {
    return <ClientPage key={d.row?.[0]??'create'} id={d.row?.[0]} port={port.clients}
      guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='scopes' && port.scopes) {
    if (d.row && !d.row.objectId) return <p role="alert">대상 식별자가 없습니다. 목록에서 다시 선택하세요.</p>;
    return <ScopePage key={d.row?.objectId??'create'} id={d.row?.objectId} port={port.scopes}
      guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d && screen.id==='auth-policies' && port.policies) {
    return <OAuthPolicyPage key={d.row?.[0]??'create'} id={d.row?.[0]} port={port.policies}
      kind={codeOf('AUTH_POLICY_TYPE',d.row?.[2]??'')==='AUTH_SERVER'?'AUTH_SERVER':'ACCESS_POLICY'}
      guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d?.mode==='create' && screen.id==='service-controls' && port.maintenance) {
    return <MaintenanceForm port={port.maintenance} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d?.mode==='detail' && d.row && screen.id==='service-controls' && port.maintenance &&
      codeOf('CONTROL_TYPE',d.row[2])==='MAINTENANCE') {
    return <MaintenancePage key={d.row[0]} row={d.row} port={port.maintenance} guard={props.onGuard} leave={props.requestLeave}
      close={message=>{close();if(message) update({message});void load();}}/>;
  }
  if (d?.row && screen.id==='instances' && port.instanceSettings) {
    return <InstanceSettingsPage key={d.row[0]} name={d.row[0]} port={port.instanceSettings}
      pending={props.tabAvailable?.('sync-management') ? ()=>props.route('sync-management') : undefined}
      history={props.tabAvailable?.('deployment-history') ? id=>props.route('deployment-history',undefined,id) : undefined}
      close={()=>{close();void load();}}/>;
  }
  if (d?.row && deployment && port.deployments) {
    return <DeploymentHistoryPage key={d.row[0]} id={d.row[0]} port={port.deployments}
      canSync={!!props.permissions?.can('deployment-history','sync')}
      instances={props.tabAvailable?.('instances') ? name=>props.route('instances',undefined,name) : undefined}
      close={message=>{close();if (message) update({message});void load();}}/>;
  }
  if (d && screen.id === 'adapters' && port.adapters) {
    return <AdapterPage key={d.row?.[0] ?? 'create'} port={port.adapters} syncItem={syncItem} id={d.row?.[0]}
      canCreate={!!props.permissions?.can('adapters','edit')} guard={props.onGuard} leave={props.requestLeave}
      close={(message, denied) => {close(); if (message) {update({message: denied ? '' : message}); void load().then(() => {if (denied) update({error: message});});}}}/>;
  }
  if (d && screen.id === 'config-transfer' && port.transfer) {
    if (d.mode === 'copy' && props.permissions?.can('config-transfer','edit')) {
      return <TransferImportPage port={port.transfer} trades={port.trades} guard={props.onGuard}
        leave={props.requestLeave} close={() => {close(); void load();}}/>;
    }
    return <TransferPage key={d.row?.[0] ?? 'create'} port={port.transfer} id={d.row?.[0]}
      environment={props.environment ?? ''} editable={!!props.permissions?.can('config-transfer','edit')}
      guard={props.onGuard} leave={props.requestLeave} close={() => {close(); void load();}}/>;
  }
  if (d && screen.id === 'apis' && port.trades) {
    return <TradeCandidatePage key={d.row?.[0] ?? 'create'} port={port.trades} syncItem={syncItem} id={d.row?.[0]}
      can={action => !!props.permissions?.can('apis', action) && (action !== 'assign' || !!props.permissions?.can('value-assignment','view'))} guard={props.onGuard} leave={props.requestLeave}
      close={(message, denied) => {close(); if (message) {update({message: denied ? '' : message}); void load().then(() => {if (denied) update({error: message});});}}}/>;
  }
  return state.exceptionCreate ? (
    <DbLogException
      port={port.dbException}
      id={null}
      initialCopy={state.exceptionCopy}
      onGuard={props.onGuard}
      requestLeave={props.requestLeave}
      onClose={closeException}
      onSaved={exceptionSaved}
    />
  ) : exceptionDetail ? (
    <DbLogException
      port={port.dbException}
      id={d!.row![0]}
      syncItem={syncItem}
      metadata={metadataOf(d!.row!)}
      onGuard={props.onGuard}
      requestLeave={props.requestLeave}
      onClose={close}
      onSaved={exceptionSaved}
    />
  ) : defaultPolicy ? (
    <DbLogPolicy
      port={port.dbLog}
      onCopy={state.exceptionCanCreate ? () => startException(true) : undefined}
      onClose={() => props.requestLeave(close)}
      syncItem={syncItem}
      metadata={metadataOf(d!.row!)}
      onGuard={props.onGuard}
      requestLeave={props.requestLeave}
    />
  ) : (
    d && (
      <RecordPage
        readOnlyMetadata={d.mode === 'detail' && d.row ? metadataOf(d.row) : undefined}
        customDetail={
          d.mode === 'detail' && d.row ? (
            (screen.id === 'approvals' || screen.id === 'api-requests') && port.approvals ? (
              <ApprovalRequestDetail
                key={screen.id + d.row[0]}
                port={port.approvals}
                id={d.row[0]}
                decidable={screen.id === 'approvals'}
                canApprove={!!props.permissions?.can(d.row[5] === '재처리' ? 'transaction-logs' : 'apis', 'approve')}
                user={props.user}
                onDecided={() => void load()}
              />
            ) : deployment ? (
              <DeploymentDetail
                row={d.row}
                evidence={deploymentFor(d.row)}
                environment={props.environment}
              />
            ) : state.detailStatus === 'loading' && !state.detailView ? (
              <p className="section-note" role="status">
                상세를 읽는 중입니다…
              </p>
            ) : state.detailStatus === 'error' ? (
              <div className="notice warning-notice" role="alert">
                상세를 읽지 못했습니다: {state.detailError}{' '}
                <button type="button" className="text-link" onClick={() => d.row && loadDetail(detailKey(d.row))}>
                  다시 읽기
                </button>
              </div>
            ) : state.detailView ? (
              <DetailSections view={state.detailView} />
            ) : trade ? (
              <Section title="기본 정보">
                <DetailFields
                  fields={transactionColumns.map((c, i) => [c, transactionDisplay(d.row!, history)[i]] as const)}
                />
              </Section>
            ) : history ? (
              <Section title="기본 정보">
                <DetailFields
                  fields={screen.columns.map((c, i) => [c, eventDisplay(d.row!, history)[i]] as const)}
                />
              </Section>
            ) : undefined
          ) : undefined
        }
        messages={props.messages}
        change={d.mode === 'detail' && d.row ? props.detailChange?.(d.row) : undefined}
        reference={
          screen.id === 'apis' && d.row ? (
            renderReferences(d.row)
          ) : d.mode === 'detail' && d.row ? (
            props.detailContent?.(d.row)
          ) : undefined
        }
        operations={
          d.mode === 'detail' && d.row && props.detailOperations ? props.detailOperations(d.row) : undefined
        }
        key={d.mode}
        heading={
          state.detailView?.title ||
          (trade && d.row ? `거래 ${d.row[0]}` : undefined)
        }
        title={screen.title}
        columns={screen.columns}
        row={d.row}
        mode={d.mode}
        editable={edit}
        onClose={() => props.requestLeave(close)}
        onGuard={props.onGuard}
        onMode={mode => update({dialog: {mode, row: d.row}})}
        onSave={save}
      />
    )
  );
}

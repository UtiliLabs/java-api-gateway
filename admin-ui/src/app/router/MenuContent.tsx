import {menuLists} from './list-layout';
import {RecordActions} from '../../shared/ui/pages/RecordActions';
import {manualRun} from './menus/execution/manual-run';
import {dashboardPolicy} from '../../shared/api/contracts/dashboard-policy';
import type {TablePreferenceContextValue} from '../../shared/ui/tables/table-preferences';
import {CatalogPage} from '../../features/catalog-management/pages/CatalogPage';
import * as React from 'react';
import {Feedback} from '../../shared/ui/feedback/Feedback';
import {navOwner, screen, standaloneTabs, tabParent} from './catalog';
import {CodeBookContext} from '../../shared/codes/code-book';
import {observationSteps, type WindowMinutes} from '../../shared/api/contracts/dashboard';
import {DashboardPage} from '../../features/dashboard/pages/DashboardPage';
import {AccountPage} from '../../features/my-account/pages/AccountPage';
import {NotificationPage} from './NotificationPage';
import {ScreenPage} from './ScreenPage';
import {MenuPage} from '../../features/menu-management/pages/MenuPage';
import {visibleTree} from '../../features/menu-management/model/menu-contract';
import {AccountActions} from '../../features/admin-accounts/components/AccountActions';
import {AccountForm} from '../../features/admin-accounts/components/AccountForm';
import {SpecForm} from '../../shared/ui/forms/SpecForm';
import {recordSpecs} from './record-specs';
import {Permissions} from './permissions';
import {StatisticsPage} from '../../features/statistics/pages/StatisticsPage';
import type {Screen} from './catalog';
import type {WorkspaceProps} from '../shell/Workspace';
import type {bindRecordActions} from './record-bindings';

/** 상위 메뉴 안에서 여는 입력 창의 대상 이름('거래 등록 등록'처럼 메뉴 이름이 겹치지 않게, 04 U76). */
const formTitles: Readonly<Record<string, string>> = {'notification-recipients': '알림 수신 그룹', jobs: '거래'};
interface Props {
  context: Omit<WorkspaceProps, "codes" | "dismiss">;
  current: Screen;
  account: boolean;
  permissions: Permissions;
  preferences?: TablePreferenceContextValue;
  bindings: ReturnType<typeof bindRecordActions>;
  protection?: React.ReactNode;
}

/** 업무별 전용 페이지와 공통 목록·폼의 복귀 상태를 연결한다. 메뉴 전환은 상위 탐색기를 거친다. */
export function MenuContent({context, current, account, permissions: perms, preferences, bindings, protection}: Props) {
  const {state, session, port, reviewDesign, navigation, guard, requestLeave, expire, logout, reloadMenu, reloadMessages,
    onProfile, openAccount, featureOn} = context;
  const policy = React.useContext(CodeBookContext).DASHBOARD_POLICY;
  const setting = (name: string) => Number(policy?.find(c => c.code === name)?.name);
  const initial = setting('DEFAULT_MINUTES');
  const within = (key: string, min: number, max: number) => {
    const n = setting(key);
    return Number.isInteger(n) && n >= min && n <= max;
  };
  const display = dashboardPolicy(setting);
  const safeSchedule = display.valid && within('REFRESH_SECONDS',5,3600) && within('STATUS_SECONDS',5,3600) && within('AUTO_CHART',0,1) && within('AUTO_STATUS',0,1) && within('RETENTION_MONTHS',0,99)
    && within('LEGEND_COUNT',1,6) && within('MAX_MINUTES',5,60)
    && within('HISTORY_MINUTES',setting('MAX_MINUTES'),1440);
  const maximum = Number(policy?.find(c => c.code === 'MAX_MINUTES')?.name);
  const {changeOf, specHooks} = bindings;
  const hooks = account ? {} : specHooks(current.id, perms, session.name);
  const design = port.review ? reviewDesign : undefined;
  const canDesign = !!design?.supports(current.id);
  const DesignView = design?.View;
  // 명세 기반 등록·조치(02 부록 A). 실제 포트가 연결되지 않으면 버튼 대신 '관리 API 미연결' 오류로 거부된다.
  const specForm = state.specForm && perms.can(state.specForm.screen, 'view') && perms.can(state.specForm.screen, 'edit')
    ? state.specForm : undefined;
  const formSpec = specForm ? recordSpecs[specForm.screen] : undefined;
  const records = port.records;
  const approval = specForm && records?.approvalFor?.(specForm.screen);
  return (
    <>
      {account ? (
        <AccountPage
          key={state.id + ':' + (state.navigationRevision || 0)}
          port={port.account}
          initialMode={state.id === 'my-password' ? 'password' : 'view'}
          onGuard={guard}
          requestLeave={requestLeave}
          onProfile={p => onProfile(p.displayName)}
          onExpired={expire}
          onLogout={logout}
        />
      ) : current.id === 'menu-management' ? (
        <MenuPage
          lists={route=>menuLists(route,port,design?.columnList)}
          preferences={preferences}
          messages={state.messages}
          key={current.id + ':' + (state.navigationRevision || 0)}
          port={port.menus}
          excel={port.excel}
          openRoles={perms.can('role-groups','view') && featureOn('role-groups') ? () => navigation.route('role-groups') : undefined}
          onMenu={reloadMenu}
          onGuard={guard}
          requestLeave={requestLeave}
        />
      ) : current.id === 'common-codes' || current.id === 'common-messages' ? (
        <CatalogPage
          preferences={preferences}
          messages={state.messages}
          key={current.id + ':' + (state.navigationRevision || 0)}
          kind={current.id === 'common-codes' ? 'code' : 'message'}
          workbook={port.workbook}
          environment={session.environment}
          port={port.catalog}
          excel={port.excel}
          onGuard={guard}
          requestLeave={requestLeave}
          openDeployment={featureOn('deployment-history') && perms.can('deployment-history','view')
            ? id=>navigation.route('deployment-history',undefined,id) : undefined}
          onApplied={() => void reloadMessages()}
        />
      ) : current.id === 'dashboard' && (!safeSchedule || !(initial in observationSteps) || !(maximum in observationSteps) || initial > maximum) ? (
        <Feedback kind="error">대시보드 관측 정책을 확인하세요.</Feedback>
      ) : current.id === 'dashboard' ? (
        <DashboardPage display={display} key={JSON.stringify(policy)} legendCount={setting('LEGEND_COUNT')} selection={state.dashboardSelection} remember={context.rememberChannels}
          autoChart={setting('AUTO_CHART')===1} autoStatus={setting('AUTO_STATUS')===1}
          statusSeconds={setting('STATUS_SECONDS')} refreshSeconds={setting('REFRESH_SECONDS')} months={setting('RETENTION_MONTHS')} initialWindow={initial as WindowMinutes} maximum={maximum} historyMaximum={setting('HISTORY_MINUTES')}
          exportAllowed={perms.can('statistics','view') && perms.can('statistics','export')}
          screen={screen}
          transactionLogs={() => (
            <ScreenPage
              screen={screen('transaction-logs')}
              preferences={preferences && {...preferences,screen:'transaction-logs',
                columnDefaults:state.menuNodes?.find(n=>n.route==='transaction-logs')?.columnDefaults}}
              port={port}
              route={navigation.route}
              onGuard={() => {}}
              requestLeave={fn => fn()}
            />
          )}
          preferences={preferences}
          port={port}
          environment={session.environment}
          allowed={visibleTree(state.menuNodes || []).flatMap(n => (n.route && perms.can(n.route, 'view') && featureOn(n.route) ? [n.route] : []))}
          route={navigation.route}
        />
      ) : current.id === 'statistics' && port.statistics ? (
        <StatisticsPage preferences={preferences}
          key={current.id + ':' + (state.navigationRevision || 0)}
          port={port.statistics}
          today={new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)}
          canExport={perms.can('statistics', 'export')}
          openLogs={featureOn('transaction-logs') && perms.can('transaction-logs', 'view') ? navigation.openLogs : undefined}
        />
      ) : current.id === 'notifications' ? (
        <NotificationPage
          preferences={preferences}
          messages={state.messages}
          key={current.id + ':' + (state.navigationRevision || 0)}
          screen={current}
          port={port}
          route={navigation.route}
          initialTab={state.notificationTab}
          initialConditions={state.linkConditions}
          openId={state.openId}
          onGuard={guard}
          requestLeave={requestLeave}
          hidden={!!specForm}
          revision={state.dataRevision}
          notice={state.formNotice}
          permissions={perms}
          hooks={id => specHooks(id, perms, session.name)}
        />
      ) : null}
      {state.accountForm && current.id === 'admin-accounts' && port.adminAccounts && (
        <AccountForm
          key={state.accountForm.intent + ':' + (state.accountForm.source || '')}
          port={port.adminAccounts}
          intent={state.accountForm.intent}
          source={state.accountForm.source}
          onExit={navigation.closeAccountForm}
          onGuard={guard}
          requestLeave={requestLeave}
        />
      )}
      {specForm && formSpec?.form && records && (
        <SpecForm
          key={specForm.screen + ':' + specForm.intent + ':' + (specForm.source || '') + ':' + (specForm.variant?.label || '')}
          screen={specForm.screen}
          title={formTitles[specForm.screen] ?? current.title}
          spec={formSpec}
          port={records}
          intent={specForm.intent}
          source={specForm.source}
          variant={specForm.variant}
          continuing={specForm.intent === 'edit' && !!specForm.source && !!design?.change?.(specForm.screen, specForm.source)}
          onExit={navigation.closeSpecForm}
          onGuard={guard}
          requestLeave={requestLeave}
          approval={approval}
          followUp={
            !approval?.required || !perms.can(specForm.screen,'request') ? undefined
              : approval.instant && perms.can(specForm.screen,'approve')
                ? {mode:'instant',label:'저장 후 즉시 승인'}
                : {mode:'request',label:'저장 후 신청'}
          }
        />
      )}
      {!account && !['menu-management', 'common-codes', 'common-messages', 'dashboard', 'notifications', 'statistics'].includes(current.id) && (
        <div hidden={(!!state.accountForm && current.id === 'admin-accounts') || !!specForm}>
        {state.formNotice && <Feedback kind="success">{state.formNotice}</Feedback>}
        <ScreenPage
          revision={state.dataRevision}
          preferences={preferences}
          environment={session.environment}
          messages={state.messages}
          key={current.id + ':' + (state.navigationRevision || 0)}
          screen={current}
          tabAvailable={id => featureOn(id) && perms.can(id, 'view')}
          onListReturn={tabParent[current.id] && !standaloneTabs.has(current.id) ? () => navigation.route(navOwner(current.id)) : undefined}
          permissions={perms}
          user={session.name}
          initialConditions={state.linkConditions}
          openId={state.openId}
          createActions={hooks.createActions}
          onCreate={
            hooks.onCreate
              ? hooks.onCreate
              : // 등록 권한이 없으면 신규 등록 버튼을 두지 않는다(04 U88).
                !perms.can(current.id, 'edit')
                ? undefined
                : current.id === 'admin-accounts' && port.adminAccounts
                ? perms.can(current.id, 'grant') ? () => openAccount({intent: 'create'}) : undefined
                : canDesign && design?.editable?.(current.id)
                ? () => navigation.openOperation(undefined, 'create')
                : undefined
          }
          detailContent={hooks.detailContent}
          detailChange={hooks.detailChange ?? changeOf(current.id, perms, session.name)}
          detailOperations={
            current.id === 'admin-accounts' && port.adminAccounts
              ? row => (
                  <AccountActions
                    key={row[0]}
                    revision={state.dataRevision}
                    port={port.adminAccounts!}
                    loginId={row[0]}
                    onEdit={intent => openAccount({intent, source: row[0]})}
                    onChanged={navigation.refreshData}
                    onGuard={guard}
                  />
                )
              : hooks.detailOperations
              ? hooks.detailOperations
              : canDesign && DesignView && design?.lifecycle?.(current.id)
              ? row => (
                  <>
                  {current.id === 'apis' && port.records && perms.can('apis', 'execute') && (
                    <RecordActions key={row[0]} screen="apis" row={row} actions={[manualRun(false)]}
                      port={port.records} onChanged={navigation.recordChanged} onGuard={guard} />
                  )}
                  <DesignView
                    embedded="actions"
                    permissions={perms}
                    user={session.name}
                    id={current.id}
                    active
                    selectedRow={row}
                    onEdit={design?.editable?.(current.id) ? intent => navigation.openOperation(row, intent) : undefined}
                    onChanged={navigation.recordChanged}
                    route={navigation.route}
                    onGuard={guard}
                    requestLeave={requestLeave}
                  />
                  </>
                )
              : undefined
          }
          port={port}
          route={navigation.route}
          onGuard={guard}
          requestLeave={requestLeave}
          listAction={protection || undefined}
        />
        </div>
      )}
    </>
  );
}

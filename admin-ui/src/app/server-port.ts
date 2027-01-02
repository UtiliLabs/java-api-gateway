import {fileLogApi} from '../features/log-settings/api/file-log-api';
import {databaseExceptionApi} from '../features/log-settings/api/db-exception-api';
import {databasePolicyApi} from '../features/log-settings/api/db-policy-api';
import {databaseLogList,fileLogList} from '../features/log-settings/api/log-list-api';
import {channelRef,familyChannels} from '../shared/config/adapter-channels';
import {adminAccountApi, accountList} from '../features/admin-accounts/api/admin-account-api';
import {accountDetail} from '../features/admin-accounts/model/account-detail';
import {roleGroupApi} from '../features/admin-accounts/api/role-group-api';
import {transferApi, transferList} from '../features/transfer';
import {adapterApi, adapterList} from '../features/adapters';
import {screens} from './router/catalog';
import {controlList,maintenanceApi} from '../features/traffic-control/api/maintenance-api';
import {instanceSettingsApi,instanceList} from '../features/deployment-history/api/instance-settings-api';
import {pendingDeploymentApi,pendingList} from '../features/deployment-history/api/pending-deployment-api';
import {deploymentHistoryApi,deploymentList} from '../features/deployment-history/api/deployment-history-api';
import {tradeCandidateApi, tradeList} from '../features/api-approval/api/trade-candidate-api';
import {approvalList, tradeApprovalApi} from '../features/api-approval/api/trade-approval-api';
import {adminAuditApi} from '../features/history-query/api/admin-audit-api';
import {listReportApi} from '../shared/api/http/list-report-api';
import {createPagePort} from '../shared/api/http/list-http';
import {myAccountApi} from '../features/my-account/api/my-account-api';
import {sessionApi, type Opening} from '../features/session/api/session-api';
import {clientApi,clientList} from '../features/configuration-management/api/client-api';
import {validationApi,validationList} from '../features/configuration-management/api/validation-api';
import {processingApi,processingList} from '../features/configuration-management/api/communication-api';
import {alertGroupApi,alertGroupList} from '../features/notifications/api/alert-group-api';
import {alertRuleApi,alertRuleList} from '../features/notifications/api/alert-rule-api';
import {trafficApi,trafficList} from '../features/traffic-control/api/traffic-api';
import {responsePolicyApi,responsePolicyList} from '../features/configuration-management/api/response-policy-api';
import {assignmentApi,assignmentList} from '../features/configuration-management/api/assignment-api';
import {gidOrderApi,valueItemApi,valueItemList} from '../features/configuration-management/api/value-item-api';
import {scopeApi,scopeList} from '../features/configuration-management/api/scope-api';
import {policyApi,policyList} from '../features/configuration-management/api/oauth-policy-api';
import {settingsWorkbookApi} from '../features/configuration-management/api/settings-workbook-api';
import {catalogApi,catalogFields} from '../features/catalog-management/api/catalog-api';
import {menuApi} from '../features/menu-management/api/menu-api';
import type {AdminHttp} from '../shared/api/http/admin-http';
import {TablePreferenceApi} from '../shared/api/http/table-preference-api';
import {unconnectedPort, type Session, type UiPort} from '../shared/api/ui-port';

/** 세션을 복원하거나 새로 열 때만 사용자별 표 설정을 읽는다. 권한 값은 화면 표시용이다. */
export async function serverPort(http: AdminHttp, {brand, session}: Opening): Promise<UiPort> {
  let environment = '';
  let rights = new Set<string>();
  const allowed = (key: string) => rights.has(key);
  const dbLog=databasePolicyApi(http);
  const pending=pendingList(id=>screens.find(s=>s.id===id)?.title ?? id);
  const preferences = new TablePreferenceApi(http);
  let sessionEpoch = 0;
  const bind = async (user: Session | null) => {
    sessionEpoch++;
    http.bindSession(!!user);
    environment = user?.environment ?? '';
    rights = new Set(user?.permissions);
    await preferences.bind(user);
  };
  await bind(session);
  const auth = sessionApi(http);
  // 탭 사이에는 계정명·인증 값 없이 화면을 비우라는 신호만 보낸다. 권위 판정은 서버가 맡는다.
  const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('jag-admin-' + location.pathname);
  const clearOthers = () => tabs?.postMessage('invalidate');
  const self = myAccountApi(http);
  const closed = async () => {
    clearOthers();
    await bind(null);
  };
  const accounts = adminAccountApi(http, allowed);
  const groups = roleGroupApi(http, () => environment);
  const audit = adminAuditApi(http);
  const records = (screen?: string) => screen === 'role-groups' ? groups.records : unconnectedPort.records!;
  return {
    ...unconnectedPort,
    fileLog:fileLogApi(http),dbLog,dbException:databaseExceptionApi(http,dbLog),
    purpose: brand.purpose,
    theme: {primary: brand.primary, nav: brand.navigation},
    signIn: {
      ...auth,
      async start(id, password) {
        // 추가 인증 선택 설치에서는 비밀번호 확인만으로 최종 세션이 발급될 수 있다.
        const step = await auth.start(id, password);
        clearOthers();
        if ('session' in step) await bind(step.session);
        return step;
      },
      async verify(code, recovery) {
        const step = await auth.verify(code, recovery);
        if ('session' in step) await bind(step.session);
        return step;
      },
      async current() {
        const started = sessionEpoch;
        const current = await auth.current();
        // 이전 탭 복귀 확인이 새 로그인보다 늦게 끝날 수 있다.
        if (started !== sessionEpoch) throw new Error('이미 종료된 로그인입니다.');
        rights = new Set(current?.permissions);
        return current;
      },
      async signOut() {
        await auth.signOut();
        await closed();
      },
      onEnded(listener) {
        const invalidate = () => { void bind(null); listener(); };
        if (tabs) tabs.onmessage = ev => { if (ev.data === 'invalidate') invalidate(); };
        auth.onEnded(invalidate);
      }
    },
    tablePreferences: preferences,
    adminAccounts: accounts,
    roleGrants: groups.roleGrants,
    adapters: adapterApi(http),
    async readDashboardChannels() {
      const channels = await http.get<{adapter:string;key:string;name:string;channel:string;receiving:boolean;preferred:boolean;inspect:boolean}[]>('dashboard/channels');
      return channels.map(c => ({key: JSON.stringify([c.adapter,c.key]), id: channelRef(c.adapter,c.channel), name:c.name, protocol:familyChannels.HTTP.label,
        role:(c.receiving ? familyChannels.HTTP.in : familyChannels.HTTP.out)[1],receiving:c.receiving,preferred:c.preferred,inspect:c.inspect}));
    },
    transfer: transferApi(http),
    clients:clientApi(http),
    validations:validationApi(http),assignments:assignmentApi(http),processing:processingApi(http),alertGroups:alertGroupApi(http),alertRules:alertRuleApi(http),traffic:trafficApi(http),responses:responsePolicyApi(http),valueItems:valueItemApi(http),gidOrder:gidOrderApi(http),
    scopes:scopeApi(http),
    policies:policyApi(http),
    maintenance:maintenanceApi(http),
    instanceSettings:instanceSettingsApi(http),
    pendingDeployment:pendingDeploymentApi(http,pending),
    deployments: deploymentHistoryApi(http,()=>environment),
    trades: tradeCandidateApi(http),
    approvals: tradeApprovalApi(http),
    excel: listReportApi(http,{
      'service-controls':controlList,
      clients:clientList,'communication-policies':processingList,'notification-recipients':alertGroupList,'notifications':alertRuleList,'traffic-control':trafficList,'response-mapping':responsePolicyList,'value-assignment':assignmentList,'value-validation':validationList,'value-extraction':valueItemList,scopes:scopeList,'auth-policies':policyList,instances:instanceList,'deployment-history':deploymentList,adapters:adapterList,apis:tradeList,'api-requests':approvalList(true),
      'admin-accounts':accountList,'role-groups':groups.source,'admin-audit':audit.source}),
    pages: createPagePort(http, {
      'log-settings':databaseLogList,'log-settings-file':fileLogList,'service-controls':controlList,
      clients:clientList,'communication-policies':processingList,'notification-recipients':alertGroupList,'notifications':alertRuleList,'traffic-control':trafficList,'response-mapping':responsePolicyList,'value-assignment':assignmentList,'value-validation':validationList,'value-extraction':valueItemList,scopes:scopeList,'auth-policies':policyList,instances:instanceList,'sync-management':pending,'deployment-history':deploymentList,'config-transfer': transferList, adapters: adapterList, apis: tradeList, 'api-requests': approvalList(true), approvals: approvalList(false),
      'admin-accounts': accountList, 'role-groups': groups.source, 'admin-audit': audit.source
    }),
    historyContext: audit.historyContext,
    async readDetail(screen, id) {
      if (screen === 'role-groups') return groups.detail(id);
      if (screen === 'admin-accounts') return accountDetail(await accounts.read(id), environment);
      return audit.readDetail!(screen, id);
    },
    records: {
      lists: screen => records(screen).lists(screen),
      revisionOf: groups.records.revisionOf,
      ids: screen => records(screen).ids(screen),
      read: (screen, id) => records(screen).read(screen, id),
      save: (screen, ...args) => records(screen).save(screen, ...args),
      act: (screen, ...args) => records(screen).act(screen, ...args)
    },
    menus: menuApi(http, allowed),
    catalog: catalogApi(http, allowed),
    workbook: settingsWorkbookApi(http,{'log-settings':databaseLogList.fields,'log-settings-file':fileLogList.fields,'service-controls':controlList.fields,clients:clientList.fields,'communication-policies':processingList.fields,'notifications':alertRuleList.fields,'traffic-control':trafficList.fields,'response-mapping':responsePolicyList.fields,'value-assignment':assignmentList.fields,'value-validation':validationList.fields,'value-extraction':valueItemList.fields,scopes:scopeList.fields,'auth-policies':policyList.fields,adapters:adapterList.fields,apis:tradeList.fields,
      'common-codes':catalogFields,'common-messages':catalogFields}),
    account: {
      ...self,
      async changePassword(change) {
        await self.changePassword(change);
        await closed();
      },
      async confirmMfa(pending, code) {
        const codes = await self.confirmMfa(pending, code);
        await closed();
        return codes;
      }
    }
  };
}

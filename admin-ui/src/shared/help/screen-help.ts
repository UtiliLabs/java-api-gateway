import type {ScreenHelp} from './help-contract';
export type {HelpLink, ScreenHelp} from './help-contract';
import {myAccountHelp} from './menus/administration/my-account';
import {dashboardHelp} from './menus/overview/dashboard';
import {transactionLogsHelp} from './menus/history/transaction-logs';
import {statisticsHelp} from './menus/overview/statistics';
import {adaptersHelp} from './menus/gateway/adapters';
import {apisHelp} from './menus/gateway/apis';
import {apiRequestsHelp} from './menus/gateway/api-requests';
import {trafficControlHelp} from './menus/policy/traffic-control';
import {valueExtractionHelp} from './menus/policy/value-extraction';
import {valueValidationHelp} from './menus/policy/value-validation';
import {valueAssignmentHelp} from './menus/policy/value-assignment';
import {communicationPoliciesHelp} from './menus/policy/communication-policies';
import {responseMappingHelp} from './menus/policy/response-mapping';
import {keysCertificatesHelp} from './menus/security/keys-certificates';
import {authPoliciesHelp} from './menus/security/auth-policies';
import {scopesHelp} from './menus/security/scopes';
import {clientsHelp} from './menus/security/clients';
import {tokensHelp} from './menus/security/tokens';
import {authHistoryHelp} from './menus/security/auth-history';
import {instancesHelp} from './menus/operations/instances';
import {jobsHelp} from './menus/execution/jobs';
import {schedulesHelp} from './menus/execution/schedules';
import {calendarsHelp} from './menus/execution/calendars';
import {executionsHelp} from './menus/execution/executions';
import {serviceControlsHelp} from './menus/operations/service-controls';
import {notificationsHelp} from './menus/operations/notifications';
import {logSettingsHelp} from './menus/operations/log-settings';
import {approvalsHelp} from './menus/deployment/approvals';
import {changeApprovalsHelp} from './menus/deployment/change-approvals';
import {syncManagementHelp} from './menus/deployment/sync-management';
import {deploymentHistoryHelp} from './menus/deployment/deployment-history';
import {configTransferHelp} from './menus/deployment/config-transfer';
import {adminAccountsHelp} from './menus/administration/admin-accounts';
import {roleGroupsHelp} from './menus/administration/role-groups';
import {menuManagementHelp} from './menus/administration/menu-management';
import {adminAuditHelp} from './menus/history/admin-audit';
import {commonCodesHelp} from './menus/catalog/common-codes';
import {commonMessagesHelp} from './menus/catalog/common-messages';

/** 라우트 ID와 같은 이름의 도움말을 연결한다. */
export const screenHelp: Readonly<Record<string, ScreenHelp>> = {
  'my-account': myAccountHelp,
  'dashboard': dashboardHelp,
  'transaction-logs': transactionLogsHelp,
  'statistics': statisticsHelp,
  'adapters': adaptersHelp,
  'apis': apisHelp,
  'api-requests': apiRequestsHelp,
  'traffic-control': trafficControlHelp,
  'value-extraction': valueExtractionHelp,
  'value-validation': valueValidationHelp,
  'value-assignment': valueAssignmentHelp,
  'communication-policies': communicationPoliciesHelp,
  'response-mapping': responseMappingHelp,
  'keys-certificates': keysCertificatesHelp,
  'auth-policies': authPoliciesHelp,
  'scopes': scopesHelp,
  'clients': clientsHelp,
  'tokens': tokensHelp,
  'auth-history': authHistoryHelp,
  'instances': instancesHelp,
  'jobs': jobsHelp,
  'schedules': schedulesHelp,
  'calendars': calendarsHelp,
  'executions': executionsHelp,
  'service-controls': serviceControlsHelp,
  'notifications': notificationsHelp,
  'log-settings': logSettingsHelp,
  'approvals': approvalsHelp,
  'change-approvals': changeApprovalsHelp,
  'sync-management': syncManagementHelp,
  'deployment-history': deploymentHistoryHelp,
  'config-transfer': configTransferHelp,
  'admin-accounts': adminAccountsHelp,
  'role-groups': roleGroupsHelp,
  'menu-management': menuManagementHelp,
  'admin-audit': adminAuditHelp,
  'common-codes': commonCodesHelp,
  'common-messages': commonMessagesHelp
};

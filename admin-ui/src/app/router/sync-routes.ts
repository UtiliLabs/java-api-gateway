/** 설정 변경 화면의 공통 동기화 상태 진입점. 실행 인가는 서버가 소유한다. */
export const syncRoutes = [
  'adapters',
  'apis',
  'api-requests',
  'auth-policies',
  'keys-certificates',
  'clients',
  'scopes',
  'instances',
  'service-controls',
  'log-settings',
  'log-settings-file',
  'notifications',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'response-mapping',
  'traffic-control',
  'communication-policies',
  'admin-accounts',
  'role-groups',
  'menu-management',
  'approvals',
  'config-transfer',
  'common-codes',
  'common-messages'
] as const;
export const hasSyncStatus = (id: string) => syncRoutes.some(route => route === id);

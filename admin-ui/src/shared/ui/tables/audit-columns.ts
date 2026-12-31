import {formatTimestamp, auditTimestamp} from '../timestamp-display';
/** 등록·수정 감사 메타데이터는 업무 입력과 분리한 서버 조회 전용 값이다. */
export interface RecordAuditMetadata {
  readonly updatedByName?: string | null;
  readonly createdByName?: string | null;
  readonly updatedBy?: string | null;
  readonly updatedAt?: string | null;
  readonly createdBy?: string | null;
  readonly createdAt?: string | null;
  readonly storedAt?: string | null;
}
export const auditColumns = ['수정자', '수정일시', '등록자', '등록일시'] as const;
export const managedAuditScreens = new Set([
  'adapters',
  'apis',
  'auth-policies',
  'keys-certificates',
  'clients',
  'scopes',
  'instances',
  'service-controls',
  'log-settings',
  'log-settings-file',
  'notifications',
  'notification-recipients',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'response-mapping',
  'traffic-control',
  'communication-policies',
  'admin-accounts',
  'role-groups',
  'menu-management',
  'common-codes',
  'common-messages',
  'jobs',
  'schedules',
  'calendars'
]);
/** 이력 목록의 등록일시는 거래/사건 발생시각과 다른 DB 최초 저장 시각이다. */
export const logRegistrationScreens = new Set([
  'auth-history',
  'transaction-logs',
  'admin-audit',
  'deployment-history'
]);
function actor(v?: string | null) {
  return v === null ? '—' : typeof v === 'string' && v.trim() ? v : '미확인';
}
export function auditValues(a?: RecordAuditMetadata): string[] {
  return [
    actor(a?.updatedByName ?? (a?.updatedByName === null || a?.updatedBy === null ? null : undefined)),
    auditTimestamp(a?.updatedAt),
    actor(a?.createdByName ?? (a?.createdByName === null || a?.createdBy === null ? null : undefined)),
    auditTimestamp(a?.createdAt)
  ];
}
/** 저장 시각은 전체 날짜와 시간대가 있는 권위 값만 사용한다. */
export function storedRaw(a?: RecordAuditMetadata): string {
  const v = a?.storedAt;
  return typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) &&
    Number.isFinite(Date.parse(v))
    ? v
    : '미확인';
}
export function storedValue(a?: RecordAuditMetadata): string {
  return formatTimestamp(storedRaw(a));
}
export function auditSortValues(a?: RecordAuditMetadata): string[] {
  return [
    actor(a?.updatedByName ?? (a?.updatedByName === null || a?.updatedBy === null ? null : undefined)),
    a?.updatedAt || '',
    actor(a?.createdByName ?? (a?.createdByName === null || a?.createdBy === null ? null : undefined)),
    a?.createdAt || ''
  ];
}

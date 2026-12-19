export interface TablePreference {
  hidden: readonly string[];
  size: number;
}
/** Only presentation preferences, not queries, data, credentials, or permission decisions. */
export interface TablePreferencePort {
  read(key: string): TablePreference | undefined;
  write(key: string, value: TablePreference): void;
}
export interface TablePreferenceContextValue {
  port: TablePreferencePort;
  account: string;
  environment: string;
  role: string;
  screen: string;
}
/** 목록 페이지당 건수 선택지(모든 목록 공통, 사용자 결정 2026-12-18). */
export const preferenceSizes = [10, 15, 20, 50, 100];
/** 목록 기본 페이지당 건수. 사용자가 고른 값은 표시 선호로만 저장한다. */
export const defaultPageSize = 15;
export function tablePreferenceKey(c: TablePreferenceContextValue, screen?: string, environment?: string): string {
  return JSON.stringify([c.account, environment || c.environment, c.role, screen || c.screen]);
}
export function decodePreference(
  value: unknown,
  columns: readonly string[],
  identity: number
): {hidden: number[]; size: number} | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as TablePreference;
  if (
    !Array.isArray(v.hidden) ||
    v.hidden.length > 128 ||
    v.hidden.some(x => typeof x !== 'string') ||
    !preferenceSizes.includes(v.size)
  )
    return undefined;
  return {
    hidden: columns.map((c, i) => (v.hidden.includes(c) && i !== identity ? i : -1)).filter(i => i >= 0),
    size: v.size
  };
}

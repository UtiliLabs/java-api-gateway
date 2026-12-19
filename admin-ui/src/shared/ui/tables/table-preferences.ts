export interface TablePreference {
  hidden: readonly string[];
  size: number;
  /** 사용자가 정한 기본 검색 항목(표시 이름, 04 U61). 값은 저장하지 않는다(오래된 조건으로 조회되는 일 방지). */
  conditions?: readonly string[];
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

/** 사용자·화면별 기본 검색 항목. 항목 이름만 저장하며 null 저장은 화면 기본 구성으로 되돌린다. */
export interface SearchDefaults {
  read(): readonly string[] | undefined;
  save(labels: readonly string[] | null): void;
}
/** 기본 검색 항목으로 저장할 수 있는 최대 개수(패널이 두 줄을 넘지 않게). */
export const maxDefaultConditions = 5;
/** 표 설정(열·건수)과 다른 키에 저장해 서로 덮어쓰지 않는다. 저장소 장애는 화면 기본 구성으로 계속한다. */
export function searchDefaults(c: TablePreferenceContextValue | undefined, screen?: string): SearchDefaults | undefined {
  if (!c) return undefined;
  const key = tablePreferenceKey(c, (screen || c.screen) + ':search');
  return {
    read() {
      try {
        const v = c.port.read(key)?.conditions;
        return Array.isArray(v) && v.length ? v.filter(x => typeof x === 'string').slice(0, maxDefaultConditions) : undefined;
      } catch {
        return undefined;
      }
    },
    save(labels) {
      try {
        c.port.write(key, {hidden: [], size: defaultPageSize, conditions: labels ? labels.slice(0, maxDefaultConditions) : []});
      } catch {
        /* 표시 선호 저장 실패는 업무 실패가 아니다 */
      }
    }
  };
}

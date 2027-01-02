import {builtInCodes} from '../../codes/built-in-codes';
export interface TablePreference {
  /** 표 설정 형식 버전. 없거나 낮으면 예전 기본 숨김(등록일시)을 새 기본값으로 옮긴다. */
  v?: number;
  hidden: readonly string[];
  order?: readonly string[];
  followColumns?: boolean;
  /** 사용자가 직접 고른 페이지당 건수. 0 = 공통 코드의 기본 건수를 따름(04 U78). */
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
  columnDefaults?: readonly string[];
}
/**
 * 목록 페이지당 건수(04 U78). 선택지와 기본값은 화면 코드가 아니라 공통 코드가 정한다.
 * - `LIST_PAGE_SIZE`: 선택지(표시 이름 = 건수, 표시 순서대로). 사용하지 않음으로 바꾼 코드는 선택지에서 빠진다.
 * - `LIST_PAGE_DEFAULT`: 코드 `DEFAULT` = 일반 목록 기본 건수, 코드 `CHART` = 일반 통계, 코드 `TRADE` = 거래별 통계 기본 건수.
 *   표시 이름 = 건수(선택지 안의 값만 유효, 서버도 같은 규칙으로 재검증).
 * 공통 코드가 없거나 잘못되면 아래 안전 기본값(5/10/15/20/50/100, 일반 20건 · 일반 통계 5건 · 거래별 3건)으로 계속한다.
 * 우선순위(04 U81): **서버 페이지 상한 > 사용자가 고른 건수 > 공통 기본 건수**. 서버는 모든 목록·이력 API에서 페이지당 100건을
 * 넘는 요청을 거절하고(조회 기간·건수 상한은 화면별 계약이 더 좁을 수 있음), 화면은 상한을 넘는 선택지를 보이지 않는다.
 * 사용자가 고른 건수가 선택지에서 빠지면 공통 기본 건수로, 기본 건수가 상한 밖이면 상한 안의 가장 가까운 선택지로 내린다.
 * 값은 앱 조립부가 활성 공통 코드를 읽을 때 `applyListPaging`으로 바꾸며, 모든 목록(공통 표·통계 표)이 이 값을 쓴다.
 */
// 초기 적재 전과 세션 해제 시에도 설치용 공통 코드와 같은 기본값을 쓴다.
const fallbackSizes = builtInCodes.LIST_PAGE_SIZE.map(([,name]) => Number(name));
const initial = (group: 'LIST_PAGE_DEFAULT'|'LIST_PAGE_POLICY', key: string) =>
  Number(builtInCodes[group].find(([code]) => code === key)![1]);
const fallbackPageSize = initial('LIST_PAGE_DEFAULT','DEFAULT');
const fallbackChartPageSize = initial('LIST_PAGE_DEFAULT','CHART');
export let pageBlock = initial('LIST_PAGE_POLICY','BLOCK');
/** 현재 선택지(라이브 바인딩: 공통 코드 반영 후 새로 여는 목록부터 적용). */
export let preferenceSizes: readonly number[] = fallbackSizes;
/** 현재 기본 건수. 사용자가 직접 고르지 않은 목록은 항상 이 값을 따른다. */
export let defaultPageSize = fallbackPageSize;
/** 차트가 있는 통계 화면 목록의 기본 건수. */
export let chartPageSize = fallbackChartPageSize;
/** 거래별 집계에서만 공통 선택지 앞에 작은 표용 건수를 제공한다. */
const compactTradeSize = initial('LIST_PAGE_POLICY','TRADE_EXTRA');
export let tradeSizes: readonly number[] = [compactTradeSize, ...fallbackSizes];
export let tradePageSize = compactTradeSize;
/** 표 설정 형식 버전(2 = 등록일시 기본 표시, 3 = 신규 선택 열 기본 숨김 반영). */
export const PREFERENCE_VERSION = 4;
/** 서버 페이지 상한(모든 목록·이력 API 공통, 03 §6.8 조회 부하 보호와 같은 값). */
export const serverPageCap = 100;
const sizeOf = (v: unknown) => {
  const n = Number(String(v ?? '').trim());
  return Number.isInteger(n) && n >= 5 && n <= serverPageCap ? n : undefined;
};
/** 활성 공통 코드에서 목록 건수 선택지·기본값을 읽는다. 잘못된 값은 버리고 안전 기본값으로 대체한다. */
export function applyListPaging(book: Readonly<Record<string, readonly {code: string; name: string}[]>>): void {
  const sizes = [...new Set((book.LIST_PAGE_SIZE || []).map(c => sizeOf(c.name)).filter((n): n is number => n !== undefined))];
  preferenceSizes = sizes.length ? sizes : fallbackSizes;
  const pick = (code: string, fallback: number) => {
    const chosen = sizeOf((book.LIST_PAGE_DEFAULT || []).find(c => c.code === code)?.name);
    return chosen !== undefined && preferenceSizes.includes(chosen)
      ? chosen
      : preferenceSizes.includes(fallback)
        ? fallback
        : [...preferenceSizes].filter(n => n <= fallback).pop() ?? preferenceSizes[0];
  };
  defaultPageSize = pick('DEFAULT', fallbackPageSize);
  chartPageSize = pick('CHART', fallbackChartPageSize);
  const policy = (code: string, max: number) => {
    const n = Number(book.LIST_PAGE_POLICY?.find(c => c.code === code)?.name);
    return Number.isInteger(n) && n > 0 && n <= max ? n : initial('LIST_PAGE_POLICY',code);
  };
  pageBlock = policy('BLOCK',20);
  maxDefaultConditions = policy('SEARCH_LIMIT',5);
  const extra = policy('TRADE_EXTRA',serverPageCap);
  tradeSizes = [...new Set([extra, ...preferenceSizes])].sort((a,b) => a-b);
  const trade = Number(book.LIST_PAGE_DEFAULT?.find(c => c.code === 'TRADE')?.name);
  tradePageSize = tradeSizes.includes(trade) ? trade : extra;
}
/** 저장된 건수가 0이면 '기본값 따름'이다(사용자가 고른 적 없음). */
export const followsDefault = (size: number) => size === 0;
export function tablePreferenceKey(c: TablePreferenceContextValue, screen?: string, environment?: string): string {
  return JSON.stringify([c.account, environment || c.environment, c.role, screen || c.screen]);
}
export function decodePreference(
  value: unknown,
  columns: readonly string[],
  identity: number,
  addedHidden: Readonly<Record<string,number>> = {}
): {hidden: number[]; size: number; sizeChosen: boolean} | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as TablePreference;
  if (
    !Array.isArray(v.hidden) ||
    v.hidden.length > 128 ||
    v.hidden.some(x => typeof x !== 'string') ||
    typeof v.size !== 'number'
  )
    return undefined;
  // 직접 고른 건수가 지금 선택지에 있을 때만 쓰고, 그 밖(기본값 따름·폐지된 선택지)은 현재 기본 건수를 따른다.
  const chosen = !followsDefault(v.size) && preferenceSizes.includes(v.size);
  // 버전 1(이전 형식)은 등록일시를 공통 기본으로 숨겼다. 사용자가 직접 숨겼는지 구별할 수 없으므로 등록일시만 새 기본(표시)으로
  // 옮기고, 다른 열·건수 선택은 그대로 둔다(다시 숨기면 버전 2로 저장되어 존중된다).
  const hidden = (v.v ?? 1) < 2 ? v.hidden.filter(x => x !== '등록일시') : v.hidden;
  return {
    hidden: columns.map((c, i) => ((hidden.includes(c) || ((v.v ?? 1) < (addedHidden[c]??0))) && i !== identity ? i : -1)).filter(i => i >= 0),
    size: chosen ? v.size : defaultPageSize,
    sizeChosen: chosen
  };
}

/** 사용자·화면별 기본 검색 항목. 항목 이름만 저장하며 null 저장은 화면 기본 구성으로 되돌린다. */
export interface SearchDefaults {
  read(): readonly string[] | undefined;
  save(labels: readonly string[] | null): void;
}
/** 기본 검색 항목으로 저장할 수 있는 최대 개수(패널이 두 줄을 넘지 않게). */
export let maxDefaultConditions = initial('LIST_PAGE_POLICY','SEARCH_LIMIT');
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
        c.port.write(key, {hidden: [], size: 0, conditions: labels ? labels.slice(0, maxDefaultConditions) : []});
      } catch {
        /* 표시 선호 저장 실패는 업무 실패가 아니다 */
      }
    }
  };
}

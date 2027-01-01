import {codeOf} from '../../codes/built-in-codes';
import type {CodeGroupId} from '../../codes/code-book';
import type {ListAbility, ListCondition, ListItem, ListQuery, PagePort} from '../list-query';
import {ApiFailure, type AdminHttp} from './admin-http';

/** 목록의 열 또는 검색 항목 하나가 서버의 어느 항목인지 적는다. */
export interface ListFieldMap {
  /** 서버 목록 스키마의 항목 이름. */
  readonly key: string;
  /** 공통 코드 값이면 그 그룹. 화면의 기본 이름을 서버 코드로 바꿔 보낸다. */
  readonly code?: CodeGroupId;
  /** 화면에 입력한 값을 서버가 비교하는 값으로 바꾼다. */
  readonly value?: (text: string) => string;
  /** 서버가 정렬하지 않는 항목(보호 색인·여러 값)이면 거짓. */
  readonly sortable?: boolean;
  /** 서버가 검색하지 않는 항목이면 거짓. */
  readonly searchable?: boolean;
}
/** 화면 하나의 서버 목록 연결 규격. 업무별 api 파일이 선언한다. */
export interface ListSource<T = never> {
  readonly path: string;
  /** 화면에 보이는 열·검색 항목 이름 → 서버 항목. */
  readonly fields: Readonly<Record<string, ListFieldMap>>;
  readonly item: (row: T) => ListItem;
  /** 식별자가 정확히 같은 한 건을 읽는다. 없으면 식별 항목의 정확 일치 조회를 쓴다. */
  readonly find?: (id: string) => Promise<ListItem>;
  /** find를 생략했을 때 정확히 일치시킬 서버 항목. */
  readonly identity?: string;
}
/** 서버 목록 응답. */
interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
}

/** 예·아니요 항목의 서버 값. */
export const flagOf = (yes: string) => (text: string) => String(text === yes);
/** '이름 (ID)'로 보이는 참조에서 ID만 꺼낸다. 괄호가 없으면 입력한 그대로다. */
export const idInName = (text: string) => /\(([^()]+)\)$/.exec(text.trim())?.[1] ?? text.trim();

const KST = 9 * 3_600_000;
/** 화면의 KST 일시를 시간대가 있는 값으로 바꾼다. 초를 생략한 입력도 받는다. */
const instant = (text: string, addMs = 0) => {
  const local = (text.length === 10 ? text + 'T00:00:00' : text.replace(' ', 'T')).padEnd(19, ':00').slice(0, 19);
  return new Date(Date.parse(local + 'Z') + addMs).toISOString().slice(0, 19) + '+09:00';
};
/** ISO 일시를 화면 시간대(KST)의 날짜로 자른다. */
export const kstDate = (iso: string | null | undefined): string =>
  iso ? new Date(Date.parse(iso) + KST).toISOString().slice(0, 10) : '';

/**
 * 조건 하나를 서버 질의로 옮긴다. 화면의 범위는 양 끝을 포함하고 서버의 일시 범위는 종료를 제외하므로,
 * 초 단위 종료는 1초, 날짜 종료는 하루를 더한다. 이력 기간(period)은 화면도 종료를 제외하므로 그대로 보낸다.
 */
function append(params: URLSearchParams, field: ListFieldMap, condition: ListCondition) {
  const {value, kind} = condition;
  if (typeof value === 'string') {
    const text = value.trim();
    params.append(field.key, field.value ? field.value(text) : field.code ? codeOf(field.code, text) : text);
    return;
  }
  const end = kind === 'dateRange' ? 86_400_000 : kind === 'datetimeRange' ? 1000 : 0;
  const convert = (text: string, add: number) => (kind === 'numberRange' ? text.trim() : instant(text, add));
  if (value.from) params.append(field.key + '.from', convert(value.from, 0));
  if (value.to) params.append(field.key + '.to', convert(value.to, end));
}

/** 서버가 실제 검색·정렬할 수 있는 열만 조작할 수 있다. */
export function listAbility(fields: ListSource['fields']): ListAbility {
  const names = (usable: (f: ListFieldMap) => boolean) =>
    Object.entries(fields).filter(([, f]) => usable(f)).map(([name]) => name);
  return {searchable: names(f => f.searchable !== false), sortable: names(f => f.sortable !== false)};
}

/** 전용 관리 화면과 공통 목록이 동일한 페이지·검색·정렬 규약을 쓴다. 미지원 조건을 조용히 빼지 않는다. */
export function listParams(fields: ListSource['fields'], query: ListQuery): URLSearchParams {
  const params = new URLSearchParams({page: String(query.page), size: String(query.size)});
  if (query.sort) {
    const sort = fields[query.sort.column];
    if (!sort || sort.sortable === false) throw new Error('정렬할 수 없는 항목입니다.');
    params.set('sort', (query.sort.descending ? '-' : '') + sort.key);
  }
  for (const condition of query.conditions) {
    const field = fields[condition.label];
    if (!field || field.searchable === false) throw new Error('조회할 수 없는 검색 항목입니다.');
    append(params, field, condition);
  }
  return params;
}

/** 사용자 이름은 보호 색인으로 조회한다. 시각은 표시와 같은 시간대의 범위로 보낸다. */
export const auditFields = {
  '등록자': {key: 'createdBy', sortable: false}, '등록일시': {key: 'createdAt'},
  '수정자': {key: 'updatedBy', sortable: false}, '수정일시': {key: 'updatedAt'}
};

/** 연결 규격 묶음으로 페이지 조회 포트를 만든다. 화면 하나가 늘면 규격만 더한다. */
export function createPagePort(http: AdminHttp, sources: Readonly<Record<string, ListSource>>): PagePort {
  const source = (screen: string) => {
    if (!Object.hasOwn(sources, screen)) throw new Error('목록 조회가 연결되지 않은 화면입니다.');
    return sources[screen];
  };
  return {
    supports: screen => Object.hasOwn(sources, screen),
    ability: screen => listAbility(source(screen).fields),
    async page(screen, query, signal) {
      const {path, fields, item} = source(screen);
      const params = listParams(fields, query);
      try {
        const page = await http.get<Page<never>>(path, params, signal);
        return {items: page.items.map(item), total: page.total};
      } catch (e) {
        throw e instanceof ApiFailure ? new Error(e.summary) : e;
      }
    },
    async find(screen, id) {
      const {path, item, find, identity} = source(screen);
      try {
        if (find) return await find(id);
        const page = await http.get<Page<never>>(path, new URLSearchParams({[identity!]: id, size: '1'}));
        return page.items.length ? item(page.items[0]) : null;
      } catch (e) {
        if (e instanceof ApiFailure && (e.status === 404 || e.status === 400)) return null;
        throw e instanceof ApiFailure ? new Error(e.summary) : e;
      }
    }
  };
}
